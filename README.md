# Agents Monitor

A live panel, docked next to the chat, that shows what the agents in a Claude Code session are doing: the main session, the subagents running in parallel and what each one is executing, the advisor calls, a timeline of tool calls, the context window, and the pages of the project wiki that were read and written. The wires between agents and pages animate as information flows.

![The Agents Monitor panel, rendered from the demo session](media/panel.png)

## See it run

**Terminal.** A real Claude Code session in the terminal (recorded with [vhs](https://github.com/charmbracelet/vhs)): Opus plans, three Explore subagents on Haiku read the wiki in parallel, and the main session appends to the log. [MP4](media/terminal.mp4)

![Agents Monitor in the Claude Code terminal](media/terminal.gif)

**Claude desktop app (simulation).** This clip is the demo session in `demo/` played through the plugin's own reducers and renderer, frame by frame. It is the same drawing the desktop app shows, but not a screen recording of the app. [MP4](media/desktop-simulation.mp4)

![Simulation of the Agents Monitor in the Claude desktop app](media/desktop-simulation.gif)

## Install

```bash
claude plugin marketplace add allanscofield/agents-monitor
claude plugin install agents-monitor@agents-monitor
```

Then run `/reload-plugins` (or start a new session) and `/agents-monitor`.

## Usage

- Run `/agents-monitor` to open the panel. From then on it opens by itself in new sessions; closing the panel turns the auto-open off.
- In the terminal the panel is drawn as text; in the Claude desktop app it is an animated drawing.
- The terminal view needs room: give the pane a large window (about 160 columns or more). Below 20 rows it switches to a compact summary.
- In the desktop app, the buttons under the drawing (15 min, 30 min, 1 h, session) set how far back the timeline goes.

### In the desktop app

| Section | What you see |
|---|---|
| Interaction | The main session, each subagent as a card, the advisor, and the wiki. A task going down to a subagent, a message, and the reply coming back up animate on the wire between them. Background subagents use a dashed wire. |
| Timeline | One lane per agent, plus the advisor and the wiki, with every tool call, task, reply, read, and edit. |
| Context window | How full the main session context is, the slices that fill it, the distance to autocompact, and the context of each subagent. |
| Stats | Steps, tool calls and errors, tokens, and the split of tokens across models. |
| Wiki | Every wiki page read or edited in the session, with how often and how recently, plus the number of searches over the wiki. |
| Now | A `tail -f` of the latest events. |

### In the terminal

| Section | What you see |
|---|---|
| Header | Which model plans, which one executes and how many subagents, wiki pages read out of the total, session time, turns, and status. |
| Stages | Where the session is now: explore, edit, test, research, delegate, review, ship, inferred from the tool calls. |
| Main session | Model, effort, turn, tokens, and the tool it is running right now; advisor calls when there are any. |
| Tools | The tools called most, how often, their average time, the last target, failures, and the slowest call. |
| Delegation | A card per subagent (model, effort, what it is doing, tool calls, tokens, time), with animated wires while work flows down and replies come back. |
| Where the tokens go | Tokens per model, session cost, cache hit rate. |
| Wiki | Pages in `docs/`, whether a page was read before the first code edit, coverage, recent pages, reads, writes, and searches. |
| Timeline, files, tail -f | Tool calls per agent over time, lines added and removed per file, and the latest calls. Visible when the pane is tall enough. |

## What is "the wiki"?

The wiki part of the panel comes from the **[llm-wiki](https://github.com/allanscofield/llm-wiki)** pattern: a markdown wiki under `docs/`, viewed in Obsidian, that the agent itself writes, cross-links, and keeps current with the code. Its schema (`docs/AGENTS.md`), catalog (`docs/index.md`), and append-only log (`docs/log.md`) are what the agent reads before touching code and updates after.

The pattern also adds an **entry gate** to the repo-root `CLAUDE.md` / `AGENTS.md`: before editing code, the agent reads the wiki pages the task needs. The monitor makes that visible: each page lights up on the wiki card as an agent reads (blue) or edits (green) it, and the wire from that agent to the wiki animates while it happens, so you can see which pages the main session and each subagent actually opened.

To set the wiki up in your own project, install the llm-wiki plugin and ask Claude to create it:

```bash
claude plugin marketplace add allanscofield/llm-wiki
claude plugin install llm-wiki@llm-wiki
```

Then, in the repo: *"create the wiki for this project using the llm-wiki pattern"*.

The monitor works without the wiki too. A wiki page is any `.md` file inside a `docs/` folder; with no such folder the wiki section stays empty, and the rest of the panel (subagents, advisor, timeline, context) works as usual.

## Demo

`node scripts/build-demo.mjs` builds `demo/agent-monitor-demo.html`, a self-contained page that plays a fictional session through the plugin's own reducers and renderer, with play, pause, and reset.

## Development

- Tests: `claude plugin test .`
- Validation: `claude plugin validate .`
- `scripts/replay.mjs` replays a real Claude Code transcript (`.jsonl`) through the reducers and writes the pane SVG; `scripts/shoot.sh` rasterizes that SVG into a PNG (macOS, needs Pillow).

## License

[MIT](LICENSE)
