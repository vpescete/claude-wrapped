---
name: claude-wrapped
description: Builds the user's year in review for Claude Code, a "Wrapped" story with Clawd in 3D - commits, prompts, peak hours, most called skill, projects, models, work profile (frontend, backend, fullstack, infra, mobile, data) and habit badges, all read locally. Use when someone asks for their Claude Wrapped, a yearly recap or statistics of their Claude Code use ("fammi il wrapped", "quanto ho usato Claude quest'anno"). Not for billing or a team's usage.
---

# Claude Wrapped

`scripts/wrapped.py` reads the local history and writes one HTML page. It needs Python 3.9+ and nothing else. Run it from any folder; `<skill>` below is the folder of this file.

## Steps

1. **Who is the user in git?** Run `python3 <skill>/scripts/wrapped.py --identities`. Rows marked `*` are configured on this machine, but people also commit from GitHub's website, old laptops and other emails. Pick every row that looks like the user and have them confirm the list in one question. Watch for colleagues who share a first name.
2. **Commits that are only on GitHub?** If `gh auth status` works, add `--github`. GitHub limits searches, so it takes a few minutes: run it in the background and say so.
3. **Build it:**
   ```bash
   python3 <skill>/scripts/wrapped.py --author 'jane\.doe|jdoe' --lang en --name Jane --json > wrapped.json
   ```
   `--author` is a regex matched on `email name`. `--lang` is `it` if the user writes Italian, otherwise `en`. The page is `claude-wrapped-<year>.html` in the current folder.
4. **Read `wrapped.json` before showing anything.** Do the totals make sense? Is a project name ugly? Fix it with `--alias folder=Name`. No git identity means no commit screen, which is fine.
5. **Deliver.** If you can publish artifacts, publish the HTML file as it is, private, titled "Claude Wrapped <year>", and declare the `downloads` capability as `true` if a tool lets you: without it the page cannot save images. Otherwise open the file in the browser, where downloads just work.
6. **Offer the images.** The last screen has a "Download the images" button: every screen as a PNG for stories (1080x1920), posts (1080x1350), squares (1080x1080) and landscape (1920x1080), one at a time or all in a ZIP. Tell the user. If saving fails in the artifact, open the local HTML file instead.
7. **Report** the five or six most telling numbers, the period they cover, and the notes below that apply.

## Say it when it applies

- **History shorter than the year.** Claude Code deletes old transcripts. If `since` is not in January, say from when the data starts. Offer to raise `cleanupPeriodDays` in `~/.claude/settings.json` so next year is complete; change it only on a yes.
- **Sharing.** The page shows project and skill names and, if a timer was running, the text of its prompt. Before the user shares it outside, offer `--anonymous`, which hides all of them. The downloaded images leave out project names and prompt text unless the user unticks the box, but they do show skill names.
- **Commits are not "commits by Claude".** Git only knows when the co-author line was left on.

## Other options

`--year 2025` · `--repos DIR` (repeatable, when repositories live where Claude Code was never launched) · `--out FILE` · `python3 <skill>/scripts/wrapped.py --help`

## Traps already handled, do not undo them

- The token counts in `stats-cache.json` repeat a message for every streamed line, about 2.5 times too many. Only shares between models come from there; absolute tokens are counted from transcripts, one per message.
- Its `messageCount` includes attachments. Prompts are counted from `history.jsonl`.
- The same prompt opening 30 or more sessions at regular intervals is a timer, not the user.
- The same commit lives in several clones and survives rebases with a new hash, so commits are matched by date and title.
