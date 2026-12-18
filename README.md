# pi-webview (personal fork)

A standalone web UI shell for [pi](https://pi.dev) — the web layer only; the real
`pi` binary runs in the background in `--mode rpc` and loads your own pi config,
models, sessions and extensions.

This fork is trimmed down to the browser use case and restyled:

- **No companion machinery**: VS Code / Visual Studio / Chrome companions, their
  auto-install/auto-update checks and bundled VSIX/ZIP artifacts are removed.
  Only the `piw` standalone launcher, bridge and web UI remain.
- **Warm dark palette** (default) with two alternative dark presets
  (`cool`, `terminal`), selectable in Settings → Webview → Palette.
- **Configurable fonts**: bundled LXGW WenKai Screen (Chinese) and Fira Code
  (Latin/code); pick presets or a custom CSS `font-family` stack in Settings.
- **Persistent left session sidebar**: sessions grouped by workspace, search,
  new/rename/delete, quick switching; collapsible, persisted in localStorage.
- **Windowed history**: session history is read from disk through pi's SDK
  (`SessionManager.buildSessionContext`) by the bridge, cached by file
  signature and sent as a window of the last N messages; "Load earlier
  messages" pages backwards. Switching to a big session takes ~0.3-0.8s
  instead of several seconds.
- **Right-hand file panel**: lazy workspace tree, quick read-only preview for
  text, Markdown and images (toggle with the folder button in the header).
- **Prompt templates & quick phrases**: built-in + editable templates
  (icon/title/description/optional `/command`/prompt) with a picker in the
  composer, `/command args` expansion, and configurable quick phrase pills
  above the input. Stored in `config.json`.
- **Split frontend**: `main.ts` helpers extracted into `format.ts`,
  `collapse-footer-ui.ts`, `inline-dialogs.ts`, `appearance.ts`,
  `session-sidebar.ts`, `chat-search.ts`, `sidebar-search.ts`, `speech-ui.ts`,
  `settings-dialog.ts`, `preferences-ui.ts`, `session-actions.ts`,
  `history-window.ts`, `history-controller.ts`, `user-rail-controller.ts`,
  `composer-commands.ts`, `session-tree-viewer.ts`,
  `session-command-actions.ts`, `attachments-ui.ts`, `steering-ui.ts`,
  `composer-send.ts`,
  `child-session-bar.ts`,
  `child-session-viewer.ts`, `message-timestamps.ts`, `file-panel.ts`,
  `file-tabs.ts`, `templates.ts`.

## Run

Requires Node.js >= 22.6 and `pi` on your `PATH`.

```bash
# quick run after clone (the assembled packages/pi-webview/dist is tracked):
node packages/pi-webview/dist/piw.js
node packages/pi-webview/dist/piw.js --no-open --port 8900

# development / rebuild (all dependencies are devDependencies; runtime dist is self-contained):
pnpm install
pnpm build
pnpm package:pi          # assembles packages/pi-webview (piw, piw-public, bridge, web UI)
```

Development:

```bash
pnpm dev                 # bridge (--debug) + vite HMR + browser
pnpm typecheck
pnpm test                # node --test
pnpm smoke               # bridge smoke test against real pi (no LLM)
```

Configuration lives in `~/.config/pi-webview/config.json` (theme, palette,
fontSans, fontMono, …).

## License

MIT — see [LICENSE](./LICENSE).
