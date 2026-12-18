// Deterministic multi-session RPC child for background-host tests.
import { join } from "node:path";

const args = process.argv.slice(2);
let sessionFile;
const sessionFlag = args.indexOf("--session");
if (sessionFlag >= 0) sessionFile = args[sessionFlag + 1];
if (!sessionFile) {
  sessionFile = join(process.env.PIW_TEST_SESSION_DIR || ".", `new-${process.pid}.jsonl`);
}
const sessionId = `session-${process.pid}-${Math.random().toString(16).slice(2)}`;
const messages = [];
let active = false;
let streamText = "";
const emit = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const message = (role, text) => ({
  role,
  content: [{ type: "text", text }],
  timestamp: Date.now(),
});
const delta = (text) => {
  streamText += text;
  emit({
    type: "message_update",
    assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: text },
  });
};

function respond({ type, id }) {
  let data = {};
  if (type === "get_state") {
    data = {
      sessionId,
      sessionFile,
      isStreaming: active,
      pid: process.pid,
      model: { id: "fake", provider: "fake" },
    };
  } else if (type === "get_messages") {
    data = { messages };
  } else if (type === "get_entries") {
    data = { entries: [] };
  } else if (type === "prompt") {
    active = true;
    streamText = "";
    emit({ type: "agent_start" });
    const user = message("user", "work");
    messages.push(user);
    emit({ type: "message_start", message: user });
    emit({ type: "turn_start" });
    const assistant = message("assistant", "");
    emit({ type: "message_start", message: assistant });
    delta(`session ${sessionFile} working`);
  } else if (type === "say") {
    delta(" additional");
  } else if (type === "finish") {
    active = false;
    emit({ type: "agent_settled" });
  } else if (type === "switch_session" || type === "new_session") {
    // Real pi aborts the active turn inside switchSession/newSession. The
    // bridge pool must intercept these commands instead of forwarding them.
    if (active) {
      active = false;
      emit({ type: "agent_settled" });
    }
  }
  emit({ type: "response", command: type, id, success: true, data });
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  const lines = (buffer + chunk).split("\n");
  buffer = lines.pop();
  for (const line of lines) respond(JSON.parse(line));
});
