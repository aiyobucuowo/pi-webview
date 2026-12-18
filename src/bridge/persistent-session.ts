import type { RpcEvent, SessionLiveClock } from "../ide/protocol.ts";

export const REMOTE_IDLE_MS = 60 * 60_000;

/** A lease on one pi process, independent of both the socket and bridge idle
 * timeout. Completed conversation history always comes from pi, not a log of
 * WebSocket frames. Keep only the presentation state missing from get_messages. */
export class PersistentSession {
  private connected = true;
  private expiry?: ReturnType<typeof setTimeout>;
  private readonly expire: () => void;
  private agent = false;
  private compacting = false;
  private stream: RpcEvent[] = [];
  private readonly tools = new Map<string, RpcEvent>();
  private readonly toolStarts = new Map<string, number>();
  private readonly toolUpdates = new Map<string, RpcEvent[]>();
  private queue?: RpcEvent;
  private question?: RpcEvent;
  private questionDeadline = 0;
  private agentStartedAt?: number;
  private waitStartedAt?: number;
  private compactionStartedAt?: number;
  private streamStartedAt?: number;
  private thinkingStartedAt?: number;
  private thinkingEndedAt?: number;

  constructor(expire: () => void) {
    this.expire = expire;
  }

  attach(): void {
    this.connected = true;
    clearTimeout(this.expiry);
    this.expiry = undefined;
  }

  detach(): void {
    if (!this.connected) return;
    this.connected = false;
    this.updateExpiry();
  }

  private updateExpiry(): void {
    clearTimeout(this.expiry);
    this.expiry = undefined;
    if (!this.connected && !this.agent && !this.compacting) {
      this.expiry = setTimeout(this.expire, REMOTE_IDLE_MS);
    }
  }

  private clearClock(): void {
    this.agentStartedAt = undefined;
    this.waitStartedAt = undefined;
    this.compactionStartedAt = undefined;
    this.streamStartedAt = undefined;
    this.thinkingStartedAt = undefined;
    this.thinkingEndedAt = undefined;
  }

  reset(): void {
    this.agent = this.compacting = false;
    this.tools.clear();
    this.toolStarts.clear();
    this.toolUpdates.clear();
    this.stream = [];
    this.question = this.queue = undefined;
    this.clearClock();
    this.updateExpiry();
  }

  dispose(): void {
    clearTimeout(this.expiry);
  }

  /** Runtime status for the bridge-wide session pool/sidebar indicator. */
  runtimeStatus(): "idle" | "working" | "compacting" {
    if (this.compacting) return "compacting";
    if (this.agent) return "working";
    return "idle";
  }

  busy(): boolean {
    return this.agent || this.compacting;
  }

  hasPendingQuestion(): boolean {
    return !!this.question && Date.now() < this.questionDeadline;
  }

  answered(id: unknown): void {
    if (this.question?.id === id) this.question = undefined;
  }

  record(event: RpcEvent): void {
    const now = Date.now();
    switch (event.type) {
      case "agent_start":
        this.agent = true;
        this.agentStartedAt ??= now;
        this.waitStartedAt = now;
        this.updateExpiry();
        break;
      case "turn_start":
        this.agent = true;
        this.agentStartedAt ??= now;
        this.waitStartedAt = now;
        this.thinkingStartedAt = undefined;
        this.thinkingEndedAt = undefined;
        this.updateExpiry();
        break;
      case "agent_settled":
        // agent_end can still be followed by retries, compaction or steering.
        this.agent = false;
        this.stream = [];
        this.tools.clear();
        this.toolStarts.clear();
        this.toolUpdates.clear();
        this.question = undefined;
        this.waitStartedAt = undefined;
        this.agentStartedAt = undefined;
        this.streamStartedAt = undefined;
        this.thinkingStartedAt = undefined;
        this.thinkingEndedAt = undefined;
        this.updateExpiry();
        break;
      case "compaction_start":
      case "compaction_end":
        this.compacting = event.type === "compaction_start";
        this.compactionStartedAt =
          event.type === "compaction_start" ? now : undefined;
        this.updateExpiry();
        break;
      case "message_start": {
        const role = (event.message as { role?: string })?.role;
        if (role === "assistant") {
          this.stream = [event];
          this.streamStartedAt = now;
          this.thinkingStartedAt = undefined;
          this.thinkingEndedAt = undefined;
        } else if (role === "user" && this.agent) {
          this.waitStartedAt = now;
        }
        if (!this.agent) this.updateExpiry();
        break;
      }
      case "message_update": {
        const delta = event.assistantMessageEvent as
          | { type?: string; contentIndex?: number }
          | undefined;
        const type = delta?.type;
        if (type === "thinking_start" || type === "thinking_delta") {
          if (this.thinkingStartedAt === undefined) {
            // The UI promotes a visible waiting card in place, so the thinking
            // timer continues from the waiting start once the 1s delay elapsed.
            const waitingElapsed =
              this.waitStartedAt !== undefined ? now - this.waitStartedAt : 0;
            this.thinkingStartedAt =
              this.waitStartedAt !== undefined && waitingElapsed >= 1000
                ? this.waitStartedAt
                : now;
          }
          if (type === "thinking_delta") this.thinkingEndedAt = undefined;
        } else if (type === "text_delta") {
          if (this.thinkingStartedAt !== undefined && this.thinkingEndedAt === undefined)
            this.thinkingEndedAt = now;
          this.waitStartedAt = now;
        } else if (type === "toolcall_start" || type === "toolcall_delta") {
          if (this.thinkingStartedAt !== undefined && this.thinkingEndedAt === undefined)
            this.thinkingEndedAt = now;
        }
        if (this.stream.length) appendDelta(this.stream, event);
        break;
      }
      case "message_end": {
        const role = (event.message as { role?: string })?.role;
        if (role === "assistant") {
          this.stream = [];
          this.streamStartedAt = undefined;
          this.thinkingStartedAt = undefined;
          this.thinkingEndedAt = undefined;
          if (this.agent) this.waitStartedAt = now;
        }
        break;
      }
      case "tool_execution_start":
        if (typeof event.toolCallId === "string") {
          this.tools.set(event.toolCallId, {
            type: event.type,
            toolCallId: event.toolCallId,
          });
          this.toolStarts.set(event.toolCallId, now);
        }
        break;
      case "tool_execution_update":
        if (typeof event.toolCallId === "string") {
          const updates = this.toolUpdates.get(event.toolCallId) ?? [];
          updates.push(event);
          if (updates.length > 200) updates.shift();
          this.toolUpdates.set(event.toolCallId, updates);
        }
        break;
      case "tool_execution_end":
        if (typeof event.toolCallId === "string") {
          this.tools.delete(event.toolCallId);
          this.toolStarts.delete(event.toolCallId);
          this.toolUpdates.delete(event.toolCallId);
        }
        break;
      case "queue_update":
        // The latest presentation snapshot from pi, never commands to resend.
        this.queue = event;
        break;
      case "extension_ui_request":
        if (["confirm", "input", "select", "editor"].includes(String(event.method))) {
          this.question = event;
          this.questionDeadline =
            typeof event.timeout === "number" && event.timeout > 0
              ? Date.now() + event.timeout
              : Infinity;
        }
        break;
    }
  }

  /** Taken synchronously at the exact get_messages response boundary. */
  snapshot(): RpcEvent[] {
    const events: RpcEvent[] = [];
    if (this.agent) events.push({ type: "agent_start" });
    if (this.compacting) events.push({ type: "compaction_start" });
    if (this.queue) events.push(this.queue);
    for (const tool of this.tools.values()) {
      events.push(tool);
      if (typeof tool.toolCallId === "string") {
        for (const update of this.toolUpdates.get(tool.toolCallId) ?? []) {
          events.push(update);
        }
      }
    }
    for (const event of this.stream) events.push(event);
    if (this.question && Date.now() < this.questionDeadline) events.push(this.question);
    return events;
  }

  /** Absolute timestamps for reconstructing live timers after a view switch. */
  clock(): SessionLiveClock {
    const toolStartedAt: Record<string, number> = {};
    for (const [id, startedAt] of this.toolStarts) toolStartedAt[id] = startedAt;
    const clock: SessionLiveClock = {
      ...(this.agentStartedAt !== undefined
        ? { agentStartedAt: this.agentStartedAt }
        : {}),
      ...(this.waitStartedAt !== undefined
        ? { waitStartedAt: this.waitStartedAt }
        : {}),
      ...(this.compactionStartedAt !== undefined
        ? { compactionStartedAt: this.compactionStartedAt }
        : {}),
      ...(this.streamStartedAt !== undefined
        ? { streamStartedAt: this.streamStartedAt }
        : {}),
      ...(this.thinkingStartedAt !== undefined
        ? { thinkingStartedAt: this.thinkingStartedAt }
        : {}),
      ...(this.thinkingEndedAt !== undefined
        ? { thinkingEndedAt: this.thinkingEndedAt }
        : {}),
      ...(Object.keys(toolStartedAt).length > 0 ? { toolStartedAt } : {}),
    };
    return clock;
  }
}

// RPC streams deltas only. Merge consecutive chunks of a block so even a long
// generation needs one copy of the current content, not a frame per token.
function appendDelta(stream: RpcEvent[], event: RpcEvent): void {
  const delta = event.assistantMessageEvent as RpcEvent | undefined;
  if (
    !delta ||
    delta.type === "text_end" ||
    delta.type === "text_start" ||
    delta.type === "thinking_start"
  )
    return;
  const previous = stream.at(-1)?.assistantMessageEvent as RpcEvent | undefined;
  if (
    previous?.type === delta.type &&
    previous.contentIndex === delta.contentIndex &&
    typeof previous.delta === "string" &&
    typeof delta.delta === "string"
  ) {
    previous.delta += delta.delta;
    return;
  }
  stream.push({ type: "message_update", assistantMessageEvent: { ...delta } });
}
