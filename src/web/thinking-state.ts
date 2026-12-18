// Per-chat thinking expansion memory. Session switches rebuild the thinking
// cards from history/live snapshots, so the user's open/collapsed choices must
// live outside the DOM and be restored by stable content keys.

export const LIVE_THINKING_KEY = "__live__";

export function thinkingContentKey(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash) ^ text.charCodeAt(index);
  }
  return `t:${text.length}:${(hash >>> 0).toString(36)}`;
}

interface ChatThinkingState {
  /** explicit expand-all/collapse-all choice for the chat */
  expansionOverride: boolean | null;
  /** per-body remembered choices keyed by content hash / LIVE_THINKING_KEY */
  overrides: Map<string, boolean>;
}

export class ThinkingExpansionState {
  private readonly states = new Map<string, ChatThinkingState>();
  private chatKey = "__default__";

  syncChat(key: string): void {
    this.chatKey = key;
  }

  private current(): ChatThinkingState {
    let state = this.states.get(this.chatKey);
    if (!state) {
      state = { expansionOverride: null, overrides: new Map() };
      this.states.set(this.chatKey, state);
    }
    return state;
  }

  blocksExpandedByDefault(): boolean {
    return this.current().expansionOverride ?? false;
  }

  expandedByDefault(bodyKey?: string): boolean {
    const state = this.current();
    if (bodyKey && state.overrides.has(bodyKey)) {
      return state.overrides.get(bodyKey)!;
    }
    return state.expansionOverride ?? false;
  }

  remember(bodyKey: string | undefined, expanded: boolean): void {
    if (!bodyKey) return;
    this.current().overrides.set(bodyKey, expanded);
  }

  /** Remember the live streaming card choice and transfer it to the final
   *  content-keyed card once the thought finishes. */
  rememberLive(content: string): void {
    const state = this.current();
    const liveChoice = state.overrides.get(LIVE_THINKING_KEY);
    const contentKey = thinkingContentKey(content);
    if (liveChoice !== undefined && !state.overrides.has(contentKey)) {
      state.overrides.set(contentKey, liveChoice);
    }
    return;
  }

  setExpansionOverride(expand: boolean): void {
    this.current().expansionOverride = expand;
  }

  toggleAllExpanded(expand: boolean): void {
    const state = this.current();
    state.expansionOverride = expand;
    state.overrides.clear();
  }
}
