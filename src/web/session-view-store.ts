// Per-session browser view state (opencode-style normalized view state).
// Switching sessions must not lose reading position or transient notices that
// happened while the session ran in the background.

import type { RpcEvent, SessionLiveClock } from "../ide/protocol.ts";

export interface SessionPendingNotice {
  level: "error" | "warn" | "info";
  text: string;
}

export interface BufferedRpcEvent {
  payload: RpcEvent;
  clock?: SessionLiveClock;
}

interface SessionViewState {
  scrollTop: number;
  follow: boolean;
  notices: SessionPendingNotice[];
  events: BufferedRpcEvent[];
}

const BUFFERED_EVENT_LIMIT = 12_000;

export class SessionViewStore {
  private readonly states = new Map<string, SessionViewState>();

  private state(key: string): SessionViewState {
    let state = this.states.get(key);
    if (!state) {
      state = { scrollTop: 0, follow: true, notices: [], events: [] };
      this.states.set(key, state);
    }
    return state;
  }

  rememberScroll(key: string, scrollTop: number, follow: boolean): void {
    const state = this.state(key);
    state.scrollTop = Math.max(0, scrollTop);
    state.follow = follow;
  }

  scroll(key: string): { scrollTop: number; follow: boolean } | undefined {
    const state = this.states.get(key);
    return state ? { scrollTop: state.scrollTop, follow: state.follow } : undefined;
  }

  addNotice(key: string, notice: SessionPendingNotice): void {
    if (!key || !notice.text.trim()) return;
    const state = this.state(key);
    state.notices.push(notice);
    // Keep the buffer bounded: only the latest transient notices matter.
    if (state.notices.length > 40) state.notices.splice(0, state.notices.length - 40);
  }

  takeNotices(key: string): SessionPendingNotice[] {
    const state = this.states.get(key);
    if (!state || state.notices.length === 0) return [];
    const notices = state.notices;
    state.notices = [];
    return notices;
  }

  addEvent(key: string, payload: RpcEvent, clock?: SessionLiveClock): void {
    if (!key) return;
    const events = this.state(key).events;
    const previous = events.at(-1);
    if (
      payload.type === "message_update" &&
      previous?.payload.type === "message_update"
    ) {
      const delta = payload.assistantMessageEvent as
        | { type?: string; contentIndex?: number; delta?: string }
        | undefined;
      const prevDelta = previous.payload.assistantMessageEvent as
        | { type?: string; contentIndex?: number; delta?: string }
        | undefined;
      if (
        delta?.type &&
        delta.type !== "text_start" &&
        delta.type !== "text_end" &&
        delta.type !== "thinking_start" &&
        prevDelta?.type === delta.type &&
        prevDelta.contentIndex === delta.contentIndex &&
        typeof prevDelta.delta === "string" &&
        typeof delta.delta === "string"
      ) {
        prevDelta.delta += delta.delta;
        previous.clock = clock;
        return;
      }
    }
    events.push({ payload, ...(clock ? { clock } : {}) });
    if (events.length > BUFFERED_EVENT_LIMIT) {
      events.splice(0, events.length - BUFFERED_EVENT_LIMIT);
    }
  }

  takeEvents(key: string): BufferedRpcEvent[] {
    const state = this.states.get(key);
    if (!state || state.events.length === 0) return [];
    const events = state.events;
    state.events = [];
    return events;
  }

  clearEvents(key: string): void {
    const state = this.states.get(key);
    if (state) state.events = [];
  }

  delete(key: string): void {
    this.states.delete(key);
  }
}
