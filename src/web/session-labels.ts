// Session display label: an explicit session name always wins (including
// CJK user-chosen names); otherwise fall back to the first message or
// workspace/date summary.

import type { SessionInfo } from "../ide/protocol.ts";
import { currentLocale } from "./i18n.ts";
import { sessionDirectoryName } from "./session-picker.ts";

export function sessionLabel(s: SessionInfo): string {
  const name = s.name?.trim();
  if (name) return name;
  if (s.firstMessage) {
    const oneLine = s.firstMessage.replace(/\s+/g, " ");
    return oneLine.length > 48 ? oneLine.slice(0, 48) + "…" : oneLine;
  }
  const cwd = sessionDirectoryName(s.cwd);
  const activity = s.lastActivity ?? s.mtime;
  const date = activity
    ? new Date(activity).toLocaleDateString(currentLocale === "it" ? "it-IT" : "en-US")
    : "";
  const base = [cwd, date].filter(Boolean).join(" · ");
  return base || (s.path.split(/[\\/]/).pop() ?? s.path);
}
