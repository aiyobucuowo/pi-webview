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
- **Split frontend**: `main.ts` helpers extracted into `format.ts`,
  `collapse-footer-ui.ts`, `inline-dialogs.ts`, `appearance.ts`,
  `session-sidebar.ts`.

## Run

Requires Node.js >= 22.6 and `pi` on your `PATH`.

```bash
pnpm install
pnpm build
pnpm package:pi          # assembles packages/pi-webview (piw, piw-public, bridge, web UI)
node packages/pi-webview/dist/piw.js            # starts the bridge and opens the browser
node packages/pi-webview/dist/piw.js --no-open --port 8900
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
