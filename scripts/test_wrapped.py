"""python3 scripts/test_wrapped.py"""
import datetime as dt, io, json, shutil, subprocess, tempfile, zipfile
from pathlib import Path

import persona, sources as src, wrapped

D = dt.date


def prompt(text, session, minute=0, project=""):
    return {"text": text, "session": session, "project": project, "when": dt.datetime(2026, 5, 1) + dt.timedelta(minutes=minute)}


def test_names():
    assert wrapped.model_name("claude-opus-5-5") == "Opus 5.5"
    assert wrapped.model_name("claude-haiku-4-5-20251001") == "Haiku 4.5"
    assert wrapped.model_name("claude-3-5-sonnet-20241022") == "Sonnet 3.5"
    assert wrapped.model_name("us.anthropic.claude-opus-4-5-20251101-v1:0") == wrapped.model_name("claude-opus-4-5[1m]") == "Opus 4.5"
    assert wrapped.tool_group("mcp__claude-in-chrome__navigate") == "browser"
    assert wrapped.tool_group("mcp__linear__get_issue") == "connectors"
    assert wrapped.tool_group("Whatever") == "other"


def test_timer_prompts_are_not_yours():
    timer = [prompt("check the board", i, i * 30) for i in range(40)]
    typed = [prompt("go on", 1) for _ in range(40)]  # repeated, but inside one session
    typed += [prompt("continue", i, i * i * 7) for i in range(40)]  # opens many sessions, at human hours
    hand, auto = src.split_prompts(timer + typed + [prompt("/compact", 1), prompt("exit", 1)])
    assert len(auto) == 40 and len(hand) == 80
    assert wrapped.automation(auto, src.Projects([]))["every"] == 30


def test_projects():
    h = src.HOME
    p = src.Projects([h / "zz/a-b", h / "zz/c", h / "zz/d/e", h / "zz", h], {"c": "See"})
    assert p.name(h / "zz/a-b/src") == "A B" and p.name(h / "zz/c") == "See"
    assert p.name(h / "zz") is None and p.name(h) is None and p.name("/tmp/x") is None
    assert p.name(h / "zz/a-b/.claude/worktrees/w1") == "A B"


def test_coverage():
    assert wrapped.coverage_start({"1": 5, "2": 5, "3": 5}, {"1": 5, "2": 4, "3": 5}) == "3"
    assert wrapped.coverage_start({}, {}) is None


def test_persona():
    assert persona.area("web/app/page.tsx") == "frontend" and persona.area("web/app/api/route.ts") == "backend"
    assert persona.area("sale/views/order.xml") == "frontend" and persona.area("Dockerfile") == "infra" and persona.area("a.lock") is None
    assert persona.kind([["frontend", .5], ["backend", .4], ["docs", .1]]) == "fullstack"
    assert persona.kind([["backend", .8], ["frontend", .1], ["infra", .1]]) == "backend"
    assert persona.kind([["docs", .9], ["backend", .1]]) == "docs" and persona.kind([]) is None
    assert persona.describe([], [])["kind"] is None


def test_badges():
    hours = [0] * 24
    assert persona.badges(hours, 0, [], 0, 0, 0, 0, [], 0) == []
    hours[23] = 100
    keys = [b[0] for b in persona.badges(hours, 30, [3] * 100, 10, 30, 50, 100, [["x", 90]], 10)]
    assert keys == ["owl", "weekend", "telegraph", "medic", "conductor", "devoted", "polite"]


def test_streak():
    assert persona.longest_streak({D(2026, 1, 30), D(2026, 1, 31), D(2026, 2, 1), D(2026, 2, 3)}) == 3
    assert persona.longest_streak(set()) == 0


def test_commits():
    with tempfile.TemporaryDirectory() as d:
        run = lambda *a: subprocess.run(["git", "-C", d, "-c", "user.name=Ann", "-c", "user.email=ann@x.io", *a], check=True, capture_output=True)
        run("init", "-q")
        Path(d, "a.py").write_text("1")
        run("add", "."); run("commit", "-qm", "feat: one", "--date=2026-03-01T10:00:00+01:00")
        run("commit", "-qm", "fix: old", "--allow-empty", "--date=2025-03-01T10:00:00+01:00")
        found = src.read_commits([Path(d), Path(d)], 2026, "ann@")
        assert found == {("2026-03-01T09:00:00+00:00", "feat: one"): {"merge": False, "files": ["a.py"]}}
        assert src.read_commits([Path(d)], 2026, "bob") == {}


def test_zip():
    if not shutil.which("node"):
        return print("skipped: node is not installed")
    code = (wrapped.TEMPLATE / "zip.js").read_text() + """
        const parts = zip([['story/01-è.txt', new TextEncoder().encode('ciao')], ['b.bin', new Uint8Array(70000).fill(7)]]);
        process.stdout.write(Buffer.concat(parts.map(p => Buffer.from(p))));"""
    z = zipfile.ZipFile(io.BytesIO(subprocess.run(["node", "-e", code], check=True, capture_output=True).stdout))
    assert z.testzip() is None and z.namelist() == ["story/01-è.txt", "b.bin"] and z.read("story/01-è.txt") == b"ciao"


def test_empty_machine_and_anonymous():
    """No cache, no git, no history: no screen may receive half data. Anonymous pages hold no name at all."""
    with tempfile.TemporaryDirectory() as d:
        src.CLAUDE, before = Path(d), src.CLAUDE
        config, src.account_config = src.account_config, lambda: {"skillUsage": {"acme-billing": {"usageCount": 3, "lastUsedAt": 1.78e12}}}
        try:
            data = wrapped.collect(wrapped.options(["--year", "2026"]))
            assert data["commits"] is None and data["prompts"] is None and data["skills"] == [["acme-billing", 3]]
            lines = [{"display": t, "timestamp": 1.78e12 + i * 18e5, "project": str(src.HOME / "work/acme-site"), "sessionId": i}
                     for i, t in enumerate(["ping acme"] * 40 + ["fix </script> acme", "/acme-deploy now"])]
            Path(d, "history.jsonl").write_text("\n".join(map(json.dumps, lines)))
            page = wrapped.build(wrapped.collect(wrapped.options(["--year", "2026", "--anonymous"])))
            assert "acme" not in page.lower() and '"total": 1' in page
        finally:
            src.CLAUDE, src.account_config = before, config


if __name__ == "__main__":
    for name, f in list(globals().items()):
        if name.startswith("test_"):
            f()
            print("ok", name)
