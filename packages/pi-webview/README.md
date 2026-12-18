# pi-webview

A standalone web UI for [pi](https://pi.dev), the coding agent. The browser is
only the UI; the real `pi` process runs on the machine that starts the bridge
(`pi --mode rpc`), using your local pi config, models, sessions and extensions.

> Personal fork: standalone browser use only. VS Code / Visual Studio / Chrome
> companion packages are not included.

## Requirements

- Node.js >= 22.6
- `pi` available on `PATH`

## Run

The package exposes the `piw` launcher:

```bash
piw                    # start the bridge, serve the UI, open the browser
piw --port 8900        # fixed port (default: random)
piw --ip 0.0.0.0       # listen on all IPv4 interfaces (prints tokenized URLs)
piw --ip 192.168.1.20  # also listen on a specific IPv4 address (keeps 127.0.0.1)
piw --no-open          # do not open a browser; print the local URL
piw --session <id>     # resume a session by id or path
piw --no-idle          # keep the bridge alive when no tab is connected
piw --background       # start detached in the background
piw -k                 # stop the background bridge
```

A new session starts in the directory where `piw` was invoked; resuming a
session uses the workspace stored in its header. One bridge runs per user.

## Features

- Persistent left sidebar with a workspace whitelist: open folders, see their
  sessions grouped by workspace (drag groups to reorder; order stays stable
  across session switches), start a new session in any group, close groups.
- Background multi-session execution: switching sessions or opening multiple
  windows keeps each session's pi process running; the sidebar shows live
  running/compacting indicators and switching back replays the in-progress
  stream from memory, with thinking/waiting/tool/agentic/compaction timers
  continuing from their real start times; each session keeps its own rendered
  DOM, scroll position, thinking expansion and background notice buffer, so
  switching back is instant (only buffered events are replayed, no history
  rebuild/flash). Running sessions broadcast live events globally with session
  metadata. Fork/clone create an
  independent host from an isolated snapshot without aborting the source session.
- Windowed large-session history with direct SDK disk reads and "load earlier".
- **Find in chat** (Ctrl+F): literal search with highlight/navigation, plus
  `@user`, `@assistant`, `@tool`, `@bash`, `@read`, or any plugin tool name
  filters and `@` suggestions.
- Global sidebar content search across open workspaces by user/assistant/tool
  or specific tool (plugin tools auto-discovered), with click-to-jump.
- Fork/clone awareness, interactive session tree, session relationship graph,
  and read-only child-session viewer for spawned subagents (auto-discovered via
  `parentSession`, excluding forks).
- Right-hand workspace file panel and file preview tabs (server filesystem).
- Prompt templates, quick phrases, configurable font/size/thread width, warm
  dark palette (plus `cool`/`terminal` presets).
- Markdown/GFM, code highlighting with line numbers, KaTeX math.

## Remote access

The default bind is loopback only. For another machine, prefer an SSH tunnel:

```bash
ssh -L 8900:127.0.0.1:8900 user@server
# then open http://127.0.0.1:8900/
```

Alternatively `piw --ip 0.0.0.0` prints tokenized remote URLs. Treat those URLs
as secrets (the token grants full control of the pi process and server files);
use only on a trusted private network/VPN. Plain HTTP from another machine is
not a secure browser context, so clipboard API, desktop notifications and
microphone speech may be unavailable unless you use localhost via SSH tunnel or
HTTPS.

All workspace paths and file-panel/agent operations refer to the **server**
filesystem. The paperclip file picker reads files from the browser machine and
uploads their bytes to the bridge temp directory; it never sends client paths.
Links/buttons that open files with the OS open them on the server host, not on
the remote client.

## Configuration

User config: `~/.config/pi-webview/config.json` on Linux
(`$XDG_CONFIG_HOME/pi-webview`), `~/Library/Application Support/pi-webview` on
macOS, `%APPDATA%\pi-webview` on Windows. Sessions and pi settings remain in
pi's own `~/.pi/agent/` directories.

## License

MIT — see [LICENSE](./LICENSE).
