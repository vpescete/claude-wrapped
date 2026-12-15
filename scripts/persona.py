"""What kind of work, and what kind of habits: pure functions over the collected data."""
import collections, os, re, statistics

LANGUAGES = {".py": "Python", ".ts": "TypeScript", ".tsx": "TypeScript", ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript",
             ".cjs": "JavaScript", ".go": "Go", ".rs": "Rust", ".java": "Java", ".kt": "Kotlin", ".swift": "Swift", ".rb": "Ruby",
             ".php": "PHP", ".cs": "C#", ".c": "C", ".h": "C", ".cpp": "C++", ".hpp": "C++", ".sh": "Shell", ".sql": "SQL", ".css": "CSS",
             ".scss": "CSS", ".html": "HTML", ".xml": "XML", ".vue": "Vue", ".svelte": "Svelte", ".dart": "Dart", ".tf": "Terraform",
             ".ipynb": "Jupyter", ".r": "R", ".lua": "Lua", ".ex": "Elixir", ".scala": "Scala", ".md": "Markdown"}
FRONT = {".tsx", ".jsx", ".vue", ".svelte", ".css", ".scss", ".less", ".html"}
BACK = {".py", ".go", ".rs", ".java", ".rb", ".php", ".cs", ".c", ".h", ".cpp", ".hpp", ".sql", ".ex", ".scala", ".lua"}
MOBILE = {".kt", ".kts", ".swift", ".dart"}
DATA = {".ipynb", ".r"}
DOCS = {".md", ".mdx", ".rst", ".tex", ".docx"}
INFRA = {".tf", ".sh", ".yml", ".yaml", ".toml", ".nix"}
SERVER_PATH = re.compile(r"(^|/)(server|api|backend|functions|prisma|migrations|scripts)/", re.I)
VIEW_PATH = re.compile(r"(^|/)(views|templates|static|report)/", re.I)


def area(path):
    ext = os.path.splitext(path)[1].lower()
    if os.path.basename(path).lower().startswith(("dockerfile", "docker-compose", "makefile", "justfile")):
        return "infra"
    if ext in (".ts", ".js", ".mjs", ".cjs"):
        return "backend" if SERVER_PATH.search(path) else "frontend"
    if ext == ".xml":
        return "frontend" if VIEW_PATH.search(path) else "backend"
    for name, group in (("frontend", FRONT), ("backend", BACK), ("mobile", MOBILE), ("data", DATA), ("docs", DOCS), ("infra", INFRA)):
        if ext in group:
            return name
    return None


def shares(groups, label):
    """Each group (a commit, an edit) weighs one, split across what it touches."""
    total = collections.Counter()
    for files in groups:
        hits = [x for x in map(label, files) if x]
        for x in hits:
            total[x] += 1 / len(hits)
    n = sum(total.values())
    return [[k, round(v / n, 4)] for k, v in total.most_common()] if n else []


def kind(areas):
    s = dict(areas)
    if not s:
        return None
    if s.get("docs", 0) > .6:
        return "docs"
    code = {k: v for k, v in s.items() if k != "docs"}
    n = sum(code.values())
    front, back = code.get("frontend", 0) / n, code.get("backend", 0) / n
    if min(front, back) >= .25 * (front + back) and front + back >= .6:
        return "fullstack"
    return max(code, key=code.get)


def describe(commit_files, edits):
    groups = [f for f in commit_files if f]
    source = "commits"
    if len(groups) < 20:  # no git history to speak of: use the files Claude edited
        groups, source = [[e] for e in edits if e and "/.claude/" not in e], "edits"
    areas = shares(groups, area)
    langs = shares(groups, lambda p: LANGUAGES.get(os.path.splitext(p)[1].lower()))
    return {"kind": kind(areas), "areas": areas, "languages": [l for l in langs if l[0] != "Markdown"][:5], "source": source}


def badges(hours, weekend, words, feat, fix, agents, agent_prompts, projects, thanks):
    """[[key, *evidence]]: at most one badge per habit, each with the number that earned it."""
    n = sum(hours)
    if not n:
        return []
    out = []
    night, dawn, office = (sum(hours[h] for h in r) / n for r in ([22, 23, 0, 1, 2, 3, 4], range(5, 9), range(9, 19)))
    out.append(["owl", night] if night >= .15 else ["lark", dawn] if dawn >= .15 else ["office", office] if office >= .7 else ["anytime", office])
    if weekend / n >= .2:
        out.append(["weekend", weekend / n])
    m = statistics.median(words)
    out.append(["telegraph" if m <= 6 else "clear" if m <= 30 else "novel", m])
    if feat + fix >= 20:
        r = fix / (feat + fix)
        out.append(["medic" if r >= .5 else "builder" if r <= .3 else "both", feat, fix])
    if agents >= 10 and agents / max(agent_prompts, 1) >= .1:
        out.append(["conductor", agents])
    if projects:
        top, count = projects[0][1] / n, len(projects)
        if top >= .6:
            out.append(["devoted", top])
        elif count >= 8:
            out.append(["juggler", count])
    out.append(["polite", round(n / thanks)] if thanks and n / thanks <= 40 else ["blunt", thanks])
    return out


def longest_streak(days):
    best = run = 0
    prev = None
    for d in sorted(days):
        run = run + 1 if prev and (d - prev).days == 1 else 1
        best, prev = max(best, run), d
    return best
