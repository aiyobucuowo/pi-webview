// Per-session browser view state (opencode-style normalized view state).
// Switching sessions must not lose reading position or transient notices that
// happened while the session ran in the background.

export interface SessionPendingNotice {
  level: "error" | "warn" | "info";
  text: string;
}

interface SessionViewState {
  scrollTop: number;
  follow: boolean;
  notices: SessionPendingNotice[];
}

export class SessionViewStore {
  private readonly states = new Map<string, SessionViewState>();

  private state(key: string): SessionViewState {
    let state = this.states.get(key);
    if (!state) {
      state = { scrollTop: 0, follow: true, notices: [] };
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

  delete(key: string): void {
    this.states.delete(key);
  }
}
