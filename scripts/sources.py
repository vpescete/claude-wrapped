"""Reads everything Claude Wrapped needs from this machine. Nothing is written, nothing is sent."""
import collections, datetime as dt, json, os, re, statistics, subprocess, sys, time
from pathlib import Path

HOME = Path.home()
CLAUDE = Path(os.environ.get("CLAUDE_CONFIG_DIR") or HOME / ".claude")
SKIP_DIRS = {"node_modules", ".git", ".venv", "venv", "Library", ".Trash", "vendor", "site-packages"}
MAX_FILES = 300  # a commit touching more files than this is an import, not work


def day(iso):
    return dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone().date().isoformat()


def read_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def read_jsonl(path):
    try:
        f = path.open(encoding="utf-8", errors="replace")
    except FileNotFoundError:  # cleaned up while we were reading
        return
    with f:
        for line in f:
            try:
                yield json.loads(line)
            except json.JSONDecodeError:  # last line still being written
                continue


def account_config():
    for p in (CLAUDE / ".claude.json", HOME / ".claude.json"):
        if p.exists():
            return read_json(p, {})
    return {}


# ---------- prompts ----------

def read_prompts(year):
    out = []
    for p in read_jsonl(CLAUDE / "history.jsonl"):
        when = dt.datetime.fromtimestamp(p.get("timestamp", 0) / 1000)
        text = (p.get("display") or "").strip()
        if when.year == year and text:
            out.append({"when": when, "text": text, "project": p.get("project") or "", "session": p.get("sessionId")})
    return out


def gaps(prompts):
    """Minutes between one prompt and the next, folder by folder."""
    by_folder = collections.defaultdict(list)
    for p in prompts:
        by_folder[p["project"]].append(p["when"])
    return [(b - a).total_seconds() / 60 for w in by_folder.values() for a, b in zip(w, w[1:])]


def on_schedule(prompts):
    """The same text opening 30+ separate sessions, mostly at the same distance. People are never that regular."""
    if len(prompts) < 30 or len({p["session"] for p in prompts if p["session"]}) < .9 * len(prompts):
        return False
    g = gaps(prompts)
    every = statistics.median(g) if g else 0
    return every > 0 and sum(abs(x - every) <= .2 * every for x in g) >= .5 * len(g)


def split_prompts(prompts):
    """(typed by hand, sent by a timer)"""
    groups = collections.defaultdict(list)
    for p in prompts:
        groups[p["text"]].append(p)
    auto = {t for t, g in groups.items() if t[0] not in "/!" and on_schedule(g)}
    hand = [p for p in prompts if p["text"] not in auto and p["text"][0] not in "/!" and p["text"].lower() not in ("exit", "quit")]
    return hand, [p for p in prompts if p["text"] in auto]


# ---------- projects ----------

class Projects:
    """Maps the folder a prompt was sent from to a project name."""

    def __init__(self, paths, aliases=None):
        self.aliases = aliases or {}
        self.launched = {c for c in (self.clean(p) for p in paths) if c}
        children = collections.defaultdict(set)
        for p in self.launched:
            parts = p.relative_to(HOME).parts
            if len(parts) > 1:
                children[HOME / parts[0]].add(parts[1])
        # ~/dev, ~/code and the like: folders that only hold projects
        self.containers = {d for d, c in children.items() if len(c) >= 3 and not (d / ".git").exists()}

    @staticmethod
    def clean(path):
        p = Path(str(path).split("/.claude/")[0].split("\\.claude\\")[0])
        return p if HOME in p.parents else None

    def name(self, path):
        p = self.clean(path)
        if p is None or p in self.containers:
            return None
        chain = [p, *p.parents]
        chain = chain[:chain.index(HOME)]
        hit = next((c for c in reversed(chain) if c not in self.containers
                    and (c in self.launched or (c / ".git").exists())), p)
        label = re.sub(r"[-_]+", " ", hit.name).strip()
        return self.aliases.get(hit.name, label.upper() if len(label) <= 3 else label[:1].upper() + label[1:])

    def roots(self):
        """Folders worth scanning for git repositories."""
        found = {HOME / p.relative_to(HOME).parts[0] for p in self.launched}
        return sorted(r for r in found if r.is_dir())


# ---------- transcripts ----------

def read_transcripts():
    t = {"sessions": collections.Counter(), "tools": collections.defaultdict(collections.Counter),
         "tokens": {}, "raw": collections.defaultdict(collections.Counter), "agents": collections.Counter(),
         "edits": collections.defaultdict(list)}
    for root, _, names in os.walk(CLAUDE / "projects"):
        for f in (Path(root, n) for n in names if n.endswith(".jsonl")):
            started = False
            for d in read_jsonl(f):
                if d.get("type") not in ("user", "assistant") or "timestamp" not in d:
                    continue
                g = day(d["timestamp"])
                if not started:
                    started = True
                    if "subagents" not in f.parts:
                        t["sessions"][g] += 1
                if d["type"] == "assistant":
                    read_answer(t, g, d.get("message") or {})
    return t


def read_answer(t, g, m):
    for c in m.get("content") or []:
        if not isinstance(c, dict) or c.get("type") != "tool_use" or not c.get("name"):
            continue
        t["tools"][g][c["name"]] += 1
        if c["name"] in ("Agent", "Task"):
            t["agents"][g] += 1
        if c["name"] in ("Edit", "Write", "NotebookEdit"):
            t["edits"][g].append((c.get("input") or {}).get("file_path") or "")
    u = m.get("usage") or {}
    total = sum(u.get(k) or 0 for k in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"))
    t["raw"][g][m.get("model")] += total
    # one answer spans several lines: only its last one counts
    t["tokens"][m.get("id")] = (g, u.get("output_tokens") or 0)


# ---------- git ----------

def run(cmd, stdin=None):
    try:
        return subprocess.run(cmd, input=stdin, capture_output=True, text=True, encoding="utf-8", errors="replace")
    except FileNotFoundError:
        sys.exit(f"{cmd[0]} is not installed")


def git(repo, *args, stdin=None):
    return run(["git", "-C", str(repo), "-c", "core.quotepath=off", *args], stdin).stdout


def find_repos(roots, depth=5):
    repos = []
    for root in roots:
        for r, dirs, _ in os.walk(root):
            if ".git" in dirs:
                repos.append(Path(r))
            deep = len(Path(r).relative_to(root).parts) >= depth
            dirs[:] = [] if deep else [d for d in dirs if d not in SKIP_DIRS]
    return repos


def commit_key(date, title):
    """Same instant and title: the same commit in another clone, or after a rebase."""
    return dt.datetime.fromisoformat(date.replace("Z", "+00:00")).astimezone(dt.timezone.utc).isoformat(), title


def log(repo, year):
    out = git(repo, "log", "--all", f"--since={year - 1}-12-31T00:00:00", "--format=%H%x1f%ae%x1f%an%x1f%aI%x1f%P%x1f%s")
    for line in out.splitlines():
        row = line.split("\x1f")
        if len(row) == 6 and day(row[3]).startswith(str(year)):  # the day on this computer's clock
            yield row


def identities(repos, year):
    """[(commits, email, name, configured here?)]"""
    mine = {git(r, "config", "user.email").strip().lower() for r in repos} - {""}
    seen = {}
    for r in repos:
        for sha, mail, name, *_ in log(r, year):
            seen[sha] = (mail, name)
    return [(n, mail, name, mail.lower() in mine) for (mail, name), n in collections.Counter(seen.values()).most_common()]


def read_commits(repos, year, author):
    """{key: {"merge": bool, "files": [...]}}"""
    commits = {}
    for r in repos:
        fresh = {}
        for sha, mail, name, date, parents, title in log(r, year):
            key = commit_key(date, title)
            if key not in commits and re.search(author, f"{mail} {name}", re.I):
                commits[key] = {"merge": " " in parents, "files": []}
                if " " not in parents:
                    fresh[sha] = key
        if not fresh:
            continue
        sha = None
        for line in git(r, "diff-tree", "--stdin", "-r", "--root", "--name-only", stdin="\n".join(fresh) + "\n").splitlines():
            if line in fresh:
                sha = line
            elif sha:
                commits[fresh[sha]]["files"].append(line)
    return {k: {**c, "files": c["files"] if len(c["files"]) <= MAX_FILES else []} for k, c in commits.items()}


def read_github(login, year):
    """Commits of the account on GitHub default branches, including repos not cloned here."""
    def gh(*args):
        for _ in range(6):
            p = run(["gh", "api", *args])
            if "rate limit" not in p.stderr:
                break
            print("GitHub asked for a pause, retrying in a minute", file=sys.stderr)
            time.sleep(60)
        if p.returncode:
            sys.exit(f"GitHub did not answer: {p.stderr.strip()}")
        return json.loads(p.stdout)

    login = login or gh("user")["login"]
    commits = {}
    for month in range(1, 13):
        last = (dt.date(year, month, 28) + dt.timedelta(4)).replace(day=1) - dt.timedelta(1)
        for a, b in ((dt.date(year, month, 1), dt.date(year, month, 15)), (dt.date(year, month, 16), last)):
            page, total = 1, 1
            while a <= dt.date.today() and (page - 1) * 100 < total:
                r = gh("-X", "GET", "search/commits", "-f", f"q=author:{login} author-date:{a}..{b}", "-f", "per_page=100", "-f", f"page={page}")
                total = min(r["total_count"], 1000)  # the search API never returns more
                for c in r["items"]:
                    if not day(c["commit"]["author"]["date"]).startswith(str(year)):
                        continue
                    key = commit_key(c["commit"]["author"]["date"], c["commit"]["message"].split("\n")[0])
                    commits[key] = {"merge": len(c["parents"]) > 1, "files": []}
                page += 1
                time.sleep(2.1)  # 30 searches a minute
    return commits
