# Claude Wrapped

Your year in review with Claude Code, like Spotify Wrapped but acted out by Clawd in 3D.

![Claude Wrapped cover: Clawd, the Claude Code mascot, standing on the number 2026](docs/cover.png)

Claude Wrapped is a [Claude Code](https://code.claude.com/docs) skill. It reads the history already on your computer and turns your usage stats into a short story: your commits, your busiest day, your peak hour, the skill you call most, your projects and models, whether you are a frontend, backend or full stack developer, and the badges your habits earned.

| | | |
|:---:|:---:|:---:|
| ![Developer profile screen: full stack, with the share of each area](docs/persona.png) | ![Most called Claude Code skills on a podium](docs/skills.png) | ![Habit badges floating over Clawd](docs/badges.png) |

The screenshots use made-up data.

## Share it

The last screen turns your Wrapped into images ready to post. Pick one or download them all in a ZIP. Project names stay out unless you ask for them.

| Format | Size | Made for |
|---|---|---|
| Story | 1080 x 1920 | Instagram, TikTok, WhatsApp |
| Post | 1080 x 1350 | Instagram, Facebook |
| Square | 1080 x 1080 | LinkedIn, Threads |
| Landscape | 1920 x 1080 | X, LinkedIn, YouTube |

![Four downloadable images: story, post, square and landscape](docs/share.png)

## Install

```bash
git clone https://github.com/vpescete/claude-wrapped ~/.claude/skills/claude-wrapped
```

You need Python 3.9 or newer and git. Open a new Claude Code session and type:

```
/claude-wrapped
```

Claude asks which git identities are yours, builds the page and opens it. The page speaks English or Italian.

### Without Claude

```bash
cd ~/.claude/skills/claude-wrapped
python3 scripts/wrapped.py --identities
python3 scripts/wrapped.py --author 'jane\.doe|jdoe' --name Jane
```

## What it counts

| Screen | Where it comes from |
|---|---|
| Commits, profile, languages | `git log` of the repositories where you used Claude Code, plus GitHub with `--github` |
| Prompts, hours, projects | `~/.claude/history.jsonl` |
| Skills | Claude Code's own counter in `~/.claude.json` |
| Models, actions | `~/.claude/stats-cache.json` and the session transcripts |

The counts try hard to be fair. Prompts sent by a timer get their own screen and stay out of your total. A commit that lives in three clones counts once. Every screen says which period it covers, because Claude Code deletes old transcripts: to keep a full year, raise `cleanupPeriodDays` in `~/.claude/settings.json`.

## Privacy

The script only reads, and it sends nothing. With `--github` it asks GitHub for your own commits through the `gh` CLI. The page loads two fonts and three.js from public CDNs. It contains the names of your projects and skills: use `--anonymous` before you share it.

## Develop

`python3 scripts/test_wrapped.py` runs the tests. The page is `template/`: copy in `strings.js`, the 3D world in `scene.js`, the screens in `story.js`, the images to download in `share.js`. To add a language, add a block to `strings.js` and its code to `--lang` in `wrapped.py`.

Unofficial fan project, not affiliated with Anthropic. Claude and Clawd belong to Anthropic. The code is under the MIT license.
