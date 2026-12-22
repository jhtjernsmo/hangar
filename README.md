# Hangar

Run Claude Code agents with their own model, rules and skills, and see and undo what they change.

Each agent is Claude Code with:

- **a Claude model**, shown as its own robot: Fable 5.2, Opus 5.6, Sonnet 5.6 or Haiku 5.5;
- **an effort level** (low, medium, high);
- **a folder** it works in;
- **rules**: Allow, Ask or Block for changing files in its folder, outside it, secret files, installing packages, other commands, the internet and pushing to Git;
- **skills**, ticked from a library: 22 starter skills that ship with Hangar, plus every Claude Code skill already on the PC (your own and those from plugins);
- **instructions** of its own.

> **Status:** early. Step 1 of 3 is done: agents, rules and the skill library. Starting agents from the app
> (step 2) and recording and undoing their changes (step 3) are next.

## How the rules and skills are enforced

Hangar will start Claude Code itself (`claude -p --model … --effort …`) with a PreToolUse hook. Before every
tool call the hook asks Hangar, and `hangar_core::rules::decide` answers Allow, Ask (shown under *Waiting for
you*) or Block. When a call touches several rules, the strictest wins.

Skills are tool calls too, so a skill that is not ticked for an agent is blocked for it, even when Claude Code
has it installed. Starter skills are loaded for the session as a plugin named `hangar` (`--plugin-dir`).

Instructions are added to the system prompt. The model may not always follow them, which is why the rules are
checked by Hangar and not left to the model.

## Develop

Needs Rust 1.90+, Node 22+ and, on Windows, the Visual Studio C++ build tools.

```sh
cd ui && npm install
npm run dev            # the UI alone in a browser, with an in-memory stand-in for the Rust side
npx tauri dev          # the desktop app
cargo test --workspace # core tests
npm test               # UI tests (in ui/)
cargo run -p hangar-core --example list_skills   # the skill library this PC would show
```

Layout: `crates/hangar-core` (agents, rules, skills, storage; no UI), `src-tauri` (window and commands),
`ui` (React). Robot renders are made with Blender from `art/robots.py`.

Agents are saved in `agents.json` in the app data folder (`%APPDATA%\dev.hangar.app` on Windows).
