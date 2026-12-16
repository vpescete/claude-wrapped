#!/usr/bin/env python3
"""Claude Wrapped: turns local Claude Code history into one self-contained HTML story.

python3 wrapped.py --identities            who commits in your repositories
python3 wrapped.py --author 'jane|j.doe'   build claude-wrapped-<year>.html
"""
import argparse, collections, datetime as dt, json, re, statistics, sys
from pathlib import Path

import persona, sources as src

TEMPLATE = Path(__file__).resolve().parent.parent / "template"
TOOLS = [  # first match wins
    (r"Bash|PowerShell|BashOutput|Monitor", "terminal"), (r"Edit|Write|NotebookEdit|MultiEdit", "write"), (r"Read|Grep|Glob|LS", "read"),
    (r".*(chrome|playwright|browser).*", "browser"), (r"Web(Fetch|Search)", "web"), (r"Artifact.*|.*artifacts__.*", "artifact"),
    (r"Agent|Task|SendMessage|ListAgents|SubagentHandback", "agents"), (r"mcp__.*", "connectors"),
]
DULL = {"/exit", "/quit", "/login", "/logout"}
THANKS = r"\b(grazie|thanks|thank you|thx)\b"


def tool_group(name):
    return next((g for r, g in TOOLS if re.fullmatch(r, name)), "other")


def model_name(m):
    """claude-opus-4-5-20251101, claude-3-5-sonnet-20241022 and us.anthropic.claude-... all read the same way."""
    parts = re.sub(r"^.*claude-|\[.*?\]|-\d{8}.*$", "", m).split("-")
    family = next((p for p in parts if not p[:1].isdigit()), "Claude")
    return f"{family.capitalize()} {'.'.join(p for p in parts if p[:1].isdigit())}".strip()


def coverage_start(cache, disk):
    """First day from which the transcripts on disk match Claude Code's own counts, without gaps."""
    start = None
    for g in sorted(cache, reverse=True):
        if cache[g] != disk.get(g, 0):
            break
        start = g
    return start


def top_skills(config, year):
    """Claude Code's own counter. The same skill shipped by two plugins counts as one."""
    total = collections.Counter()
    for name, u in (config.get("skillUsage") or {}).items():
        if dt.datetime.fromtimestamp((u.get("lastUsedAt") or 0) / 1000).year >= year:
            total[name.split(":")[-1]] += u.get("usageCount") or 0
    return [[k, v] for k, v in total.most_common() if v]


def automation(auto, projects):
    if not auto:
        return None
    text, n = collections.Counter(p["text"] for p in auto).most_common(1)[0]
    runs = [p for p in auto if p["text"] == text]
    names = collections.Counter(filter(None, (projects.name(p["project"]) for p in runs)))
    return {"text": text[:80], "count": n, "every": max(round(statistics.median(src.gaps(runs))), 1), "since": runs[0]["when"].date().isoformat(),
            "projects": [k for k, _ in names.most_common(2)]}


def collect(o):
    year = o.year
    prompts = src.read_prompts(year)
    hand, auto = src.split_prompts(prompts)
    projects = src.Projects((p["project"] for p in prompts), dict(o.alias))
    repos = src.find_repos(o.repos or projects.roots())
    t = src.read_transcripts()
    cache = src.read_json(src.CLAUDE / "stats-cache.json", {})
    config = src.account_config()
    in_year = lambda g: g.startswith(str(year))

    cached = {d["date"]: d for d in cache.get("dailyActivity", []) if in_year(d["date"])}
    last = cache.get("lastComputedDate") or ""
    disk = {g: sum(c.values()) for g, c in t["tools"].items() if in_year(g)}
    covered = coverage_start({g: d.get("toolCallCount", 0) for g, d in cached.items()}, disk) or min(disk, default=None)
    recent = lambda g: covered and in_year(g) and g >= covered
    tools, models = collections.Counter(), collections.Counter()
    for g, c in t["tools"].items():
        if recent(g):
            for name, n in c.items():
                tools[tool_group(name)] += n
    for d in cache.get("dailyModelTokens", []):
        if in_year(d["date"]):
            models.update(d.get("tokensByModel") or {})
    for g, c in t["raw"].items():
        if in_year(g) and g > last:
            models.update(c)

    commits = {**(src.read_github(o.github, year) if o.github is not None else {}), **(src.read_commits(repos, year, o.author) if o.author else {})}
    commit_days = collections.Counter(src.day(d) for d, _ in commits)
    kinds = collections.Counter(m[1] for m in (re.match(r"(\w+)(\(.*?\))?!?:", title) for _, title in commits) if m)

    days = collections.Counter(p["when"].date().isoformat() for p in hand)
    hours = [sum(p["when"].hour == h for p in hand) for h in range(24)]
    weekend = sum(p["when"].weekday() > 4 for p in hand)
    words = [len(p["text"].split()) for p in hand]
    text = " ".join(p["text"].lower() for p in hand)
    thanks = len(re.findall(THANKS, text))
    by_project = collections.Counter(n for p in hand for n in [projects.name(p["project"])] if n).most_common()
    robot = automation(auto, projects)
    skills = top_skills(config, year)[:6]
    commands = collections.Counter(p["text"].split()[0] for p in prompts if re.match(r"/[a-z][\w:-]*(\s|$)", p["text"]))
    commands = [c for c in commands.most_common() if c[0] not in DULL][:3]
    if o.anonymous:  # skills and commands are often named after a company or a client
        skills, commands = [], []
        by_project = [[f"#{i + 1}", v] for i, (_, v) in enumerate(by_project)]
        robot = robot and {**robot, "text": None, "projects": []}
    agents = sum(n for g, n in t["agents"].items() if recent(g))
    edits = [e for g, e in t["edits"].items() if in_year(g)]
    auto_sessions = len({p["session"] for p in auto if p["session"]})
    sessions = sum(d.get("sessionCount", 0) for d in cached.values()) + sum(n for g, n in t["sessions"].items() if in_year(g) and g > last)

    by_model = collections.Counter()
    for m, n in models.items():
        if m and n and not m.startswith("<"):
            by_model[model_name(m)] += n

    return {
        "year": year, "today": min(dt.date.today(), dt.date(year, 12, 31)).isoformat(), "lang": o.lang, "name": o.name,
        "since": min((p["when"] for p in prompts), default=dt.datetime(year, 1, 1)).date().isoformat(), "covered": covered,
        "commits": {
            "total": len(commits), "merges": sum(c["merge"] for c in commits.values()), "days": len(commit_days),
            "months": [sum(n for g, n in commit_days.items() if int(g[5:7]) == m) for m in range(1, 13)],
            "best": commit_days.most_common(1)[0], "feat": kinds["feat"], "fix": kinds["fix"], "github": o.github is not None} if commits else None,
        "prompts": {"total": len(hand), "days": days, "best": days.most_common(1)[0], "words": sum(words), "hours": hours,
                             "weekend": weekend, "streak": persona.longest_streak({p["when"].date() for p in hand}), "thanks": thanks} if hand else None,
        "projects": by_project[:6], "project_count": len(by_project),
        "models": by_model.most_common(),
        "skills": skills, "commands": commands,
        "tools": [x for x in tools.most_common() if x[0] != "other"][:6], "tools_recent": sum(tools.values()),
        "actions": sum(d.get("toolCallCount", 0) for d in cached.values()) + sum(n for g, n in disk.items() if g > last),
        "sessions": max(sessions - auto_sessions, 0), "agents": agents, "automation": robot,
        "tokens": {"out": sum(n for g, n in t["tokens"].values() if recent(g))},
        "persona": persona.describe([c["files"] for c in commits.values()], [e for group in edits for e in group]),
        "badges": persona.badges(hours, weekend, words, kinds["feat"], kinds["fix"], agents,
                                 sum(n for g, n in days.items() if recent(g)), by_project, thanks),
    }


def build(data):
    page = (TEMPLATE / "index.html").read_text(encoding="utf-8")
    for name in ("strings.js", "scene.js", "story.js", "zip.js", "share.js"):
        page = page.replace(f'<script src="{name}"></script>', f"<script>\n{(TEMPLATE / name).read_text(encoding='utf-8')}</script>")
    return page.replace("/*DATA*/null", json.dumps(data, ensure_ascii=False).replace("<", "\\u003c"))


def regex(s):
    try:
        re.compile(s)
    except re.error as e:
        raise argparse.ArgumentTypeError(f"not a valid regex: {e}")
    return s


def alias(s):
    folder, sep, name = s.partition("=")
    if not (folder and sep and name):
        raise argparse.ArgumentTypeError("write it as FOLDER=NAME")
    return folder, name


def options(argv=None):
    today = dt.date.today()
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--year", type=int, default=today.year - (today.month == 1), help="default: this year, or last year in January")
    a.add_argument("--author", type=regex, help="regex matched on 'email name' of your commits; without it there is no commit data")
    a.add_argument("--identities", action="store_true", help="list who commits in your repositories, then stop")
    a.add_argument("--github", nargs="?", const="", metavar="LOGIN", help="add commits that only exist on GitHub (needs gh, takes minutes)")
    a.add_argument("--repos", type=lambda s: Path(s).expanduser(), action="append", metavar="DIR", help="where to look for repositories; repeatable")
    a.add_argument("--alias", type=alias, action="append", default=[], metavar="FOLDER=NAME", help="rename a project; repeatable")
    a.add_argument("--anonymous", action="store_true", help="hide project names, skills, commands and prompt text")
    a.add_argument("--name", help="your name, shown on the last screen")
    a.add_argument("--lang", choices=("en", "it"), default="en")
    a.add_argument("--out", type=Path, help="default: claude-wrapped-<year>.html here")
    a.add_argument("--json", action="store_true", help="print all collected data")
    return a.parse_args(argv)


def main():
    for stream in (sys.stdout, sys.stderr):  # Windows consoles may not speak UTF-8
        stream.reconfigure(encoding="utf-8", errors="replace")
    o = options()
    if o.identities:
        prompts = src.read_prompts(o.year)
        repos = src.find_repos(o.repos or src.Projects(p["project"] for p in prompts).roots())
        for n, mail, name, mine in src.identities(repos, o.year)[:40]:
            print(f"{n:6} {'*' if mine else ' '} {mail} | {name}")
        return print(f"\n{len(repos)} repositories. * = email configured on this machine")
    data = collect(o)
    if not data["prompts"] and not data["commits"]:
        sys.exit(f"No Claude Code activity found for {o.year} in {src.CLAUDE}")
    out = o.out or Path(f"claude-wrapped-{o.year}.html")
    out.write_text(build(data), encoding="utf-8")
    print(json.dumps(data, ensure_ascii=False, indent=1) if o.json else f"{out.resolve()}")


if __name__ == "__main__":
    main()
