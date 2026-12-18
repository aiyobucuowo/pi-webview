# AGENTS.md — pi-webview (personal fork)

## What this project is

`pi-webview` is a thin browser UI shell for the [pi](https://pi.dev) coding
agent. The real agent runs headless on the server machine as
`pi --mode rpc`; a Node bridge exposes it over WebSocket and serves the built
web UI. The shell shares the local pi config, sessions, models and extensions.
It does **not** reimplement the agent.

This fork is standalone-browser only:

- The VS Code / Visual Studio / Chrome companion installers and bundles were
  removed. Do not add companion auto-install/auto-update machinery.
- Remaining browser-extension helper code under `src/adapters/browser/` is
  legacy upstream support; the primary target is `piw` + a browser tab.

## Stack & commands

- TypeScript (Node >= 22.6, native type stripping for `src/bridge` and tests),
  Vite for the web UI, `ws` for the bridge, `marked` + `DOMPurify` +
  `highlight.js` + `KaTeX` in the UI, no UI framework.
- Package manager for development: **pnpm** (pnpm-workspace.yaml settings).
  There is no preinstall guard: `pi install` / npm installs of this git repo
  must be able to run `npm install` in the cloned repository.
- All npm packages are build/dev-only and live in `devDependencies`; the
  tracked `packages/pi-webview/dist` bundles all runtime code, so
  `npm install --omit=dev` (as used by `pi install git:...`) installs nothing.

```bash
pnpm dev             # bridge (--debug) + vite HMR + browser
pnpm dev:bridge      # bridge only, watch mode
pnpm dev:web         # vite only
pnpm build           # build UI → dist/web
pnpm start           # build + standalone bridge (--serve dist/web --open)
pnpm typecheck       # tsc --noEmit
pnpm test            # node --test "tests/**/*.test.ts"
pnpm test:watch      # tests in watch mode
pnpm smoke           # bridge smoke test against real pi (no LLM)
pnpm format          # prettier
pnpm format:check    # prettier --check
pnpm package:pi      # build + assemble packages/pi-webview (piw, piw-public, bridge, web UI)
```

Do not invent scripts that are not in `package.json`.

## Directory layout

- `src/bridge/` — standalone HTTP/WebSocket bridge, `PiProcess` RPC wrapper,
  session/history/search/child-session/filesystem helpers, config store, `piw`
  launcher (`src/bridge/piw.ts`).
- `src/ide/` — shared protocol types and pure helpers (`protocol.ts`,
  `paths.ts`, `config-normalize.ts`, `speech-config.ts`, `browser-tools.ts`,
  `local-link.ts`, `agent-stop.ts`).
- `src/web/` — browser UI (`main.ts` plus extracted modules:
  `session-sidebar.ts`, `session-picker.ts`, `session-graph.ts`,
  `chat-search.ts`, `sidebar-search.ts`, `speech-ui.ts`,
  `settings-dialog.ts`, `preferences-ui.ts`, `session-actions.ts`,
  `session-labels.ts`, `code-view.ts`, `presented-ui.ts`,
  `compaction-controller.ts`, `history-renderer.ts`, `session-content.ts`,
  `startup-banner.ts`, `waiting-response.ts`, `thinking-view.ts`, `thinking-state.ts`,
  `session-view-store.ts`, `live-clock.ts`, `collapse-footer-ui.ts`,
  `child-session-viewer.ts`,
  `child-session-bar.ts`, `message-timestamps.ts`, `history-window.ts`,
  `file-panel.ts`, `file-tabs.ts`, `templates.ts`,
  `user-rail.ts`, `markdown.ts`, `highlight.ts`, `appearance.ts`,
  `locale/{en,it}.json`, `style.css`, `index.html`).
- `src/shared/` — tiny helpers shared across modules.
- `packages/pi-webview/` — npm package assembled by `pnpm package:pi`
  (`dist/piw.js`, `dist/piw-public.js`, `dist/bridge.cjs`, `dist/web/`,
  `dist/pi-helper-extension.mjs`). The assembled `packages/pi-webview/dist/`
  IS tracked so another machine can pull and run it directly with
  `node packages/pi-webview/dist/piw.js`; run `pnpm package:pi` before
  committing bridge/UI changes so the tracked bundle stays in sync. The root
  `dist/` build directory stays gitignored.
- `tests/` — `node:test` suites, including bridge/unit tests and source-level
  assertions for UI wiring.
- `tools/` — build, package and smoke scripts.
- `docs/` — design concepts, plans and review notes.

## Runtime architecture

- **Transport**: browser ↔ bridge WebSocket `/` with token auth; HTTP serves
  `/bridge-config.json`, `/health`, `/launch-intent` and static `--serve`
  assets. Default bind is `127.0.0.1`; `piw --ip <IPv4>`/`--host` adds or
  switches bindings. Remote use needs the launch token; prefer SSH tunnel or a
  private VPN (plain HTTP is not a secure context: Clipboard API,
  notifications and microphone speech need localhost/HTTPS).
- **Sessions**: pi owns session files under `~/.pi/agent/sessions/`. The bridge
  reads history windows directly via the pi SDK `SessionManager` (fast for large
  files) and caches by `mtime:size`. Fork/clone sessions are top-level project
  `.jsonl` files; spawned child sessions live nested under the parent session
  directory and are discovered generically through header `parentSession`.
- **Background session hosts**: `src/bridge/index.ts` keeps a bridge-wide pool
  of `SessionHost` pi processes keyed by session path/id. Browser channels are
  views over a host; switching sessions binds another host instead of asking pi
  to replace its runtime (pi's `switch_session` aborts the active turn). Each
  host keeps a `PersistentSession` live snapshot, broadcasts
  `sessionRuntime` (`working`/`compacting`/`idle`) to all clients and includes
  `get_messages.live` plus absolute `liveClock` timestamps for reattached views
  (agent/waiting/compaction/stream/thinking/tool start times), so timers resume
  with real elapsed time instead of restarting. Multiple sockets can view the
  same host; idle hosts are parked briefly and busy hosts stay alive without
  viewers.
  `fork`/`clone` RPCs are intercepted too: `sessions.ts#forkSessionAt` runs pi's
  own `SessionManager` on an isolated snapshot and binds a new host, so the
  source session keeps running. Non-response host events are broadcast to all
  channels tagged with `sessionPath`/`sessionId` (opencode-style global event
  stream); the client routes background events into `session-view-store.ts`
  (per-session scroll, notices, notifications, buffered RPC events) and keeps a
  per-session rendered DOM + renderer/controller runtime in main.ts. Switching
  to a cached session replays only buffered events into the preserved DOM
  (no history rebuild, no flash, timers/scroll/expanded cards intact).
- **Workspaces**: the sidebar shows an `openWorkspaces` whitelist in stable
  configured order. Opening a folder only appends to the whitelist; per-group
  `＋` starts a new session in that workspace, `✕` closes it. Workspace groups
  are drag-reorderable and never move automatically when the active session
  changes. The active workspace is the folder of the current session.
- **Files**: workspace/folder browser and file panel read the **server**
  filesystem via bridge requests (workspace-confined with realpath checks).
  Browser attachments are read client-side and uploaded as base64 to the
  bridge temp dir; local links/file-manager buttons open on the server host.
- **Startup/modules**: `src/bridge/index.ts` handles IDE requests; keep new
  requests in `src/ide/protocol.ts` and implement handlers in the bridge. UI
  state and RPC event rendering live in `src/web/main.ts`; prefer extracting
  testable pure helpers into separate modules.

## Conventions

- Code comments in English only.
- User-visible strings must be localized via `t()` / `tpl()` in
  `src/web/locale/{en,it}.json`; add new keys to both locales.
- Keep `pnpm typecheck` (strict, `noUnusedLocals`, `noUnusedParameters`) and
  `pnpm test` green.
- Tests should prefer behaviour assertions for extracted pure functions; avoid
  adding brittle regex checks over `main.ts` when a module can be tested.
- Commit messages in English. Repository origin is this fork; upstream remains
  `MagiusCHE/pi-webview`.
- Never commit secrets (`.env*`, tokens, local config/cache).
- When changing bridge code, rebuild / package (`pnpm package:pi`) and restart
  the local bridge if it is running; avoid killing a bridge the user is using
  without restarting it.
