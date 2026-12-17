// Right-edge minimap rail: one numbered tick per user message of the session
// (full history, even before those messages are loaded). Hovering shows the
// list; clicking a tick/item asks main.ts to load (if needed) and jump.

export interface UserRailItem {
  /** index in the full session message array */
  index: number;
  text: string;
}

export interface UserRailState {
  items: UserRailItem[];
  total: number;
}

export interface UserRailDeps {
  t: (key: string) => string;
  getState: () => UserRailState;
  onJump: (index: number, dom: boolean) => void;
  onFork: (index: number) => void;
  isDomFallback: () => boolean;
}

export interface UserRailController {
  refresh(): void;
}

export function initUserRail(deps: UserRailDeps): UserRailController {
  const messagesEl = document.getElementById("messages") as HTMLElement | null;
  const railEl = document.getElementById("user-rail") as HTMLDivElement | null;
  const trackEl = document.getElementById("user-rail-track") as HTMLDivElement | null;
  const popoverEl = document.getElementById("user-rail-popover") as HTMLDivElement | null;
  if (!messagesEl || !railEl || !trackEl || !popoverEl) {
    return { refresh() {} };
  }

  let entries: Array<{ index: number; text: string; tick: HTMLButtonElement }> = [];
  let frame: number | null = null;
  let hideTimer: number | null = null;

  function positionRail(): void {
    const rect = messagesEl!.getBoundingClientRect();
    // keep the rail on the right edge of the conversation column (left of the
    // file panel when it is open), not on the window edge
    railEl!.style.left = `${Math.round(rect.right - 26)}px`;
    railEl!.style.top = `${Math.round(Math.max(0, rect.top + 8))}px`;
    railEl!.style.height = `${Math.round(Math.max(0, rect.height - 16))}px`;
  }

  function clearActive(): void {
    for (const entry of entries) entry.tick.classList.remove("active");
  }

  function renderPopover(): void {
    popoverEl!.textContent = "";
    const head = document.createElement("div");
    head.className = "user-rail-popover-head";
    head.textContent = deps.t("userRailTitle");
    popoverEl!.appendChild(head);
    entries.forEach((entry, ordinal) => {
      const row = document.createElement("div");
      row.className = "user-rail-item-row";
      const item = document.createElement("button");
      item.type = "button";
      item.className = "user-rail-item";
      const num = document.createElement("span");
      num.className = "user-rail-num";
      num.textContent = String(ordinal + 1);
      const text = document.createElement("span");
      text.className = "user-rail-item-text";
      const label = entry.text.trim() || "…";
      text.textContent = label.length > 140 ? `${label.slice(0, 140)}…` : label;
      item.append(num, text);
      item.title = `#${ordinal + 1} ${label}`;
      item.addEventListener("click", () => {
        deps.onJump(entry.index, deps.isDomFallback());
      });
      item.addEventListener("mouseenter", () => {
        for (const other of entries) other.tick.classList.toggle("active", other === entry);
      });
      const fork = document.createElement("button");
      fork.type = "button";
      fork.className = "user-rail-fork";
      fork.title = deps.t("forkFromMessage");
      fork.setAttribute("aria-label", fork.title);
      fork.textContent = "⑂";
      fork.addEventListener("click", (event) => {
        event.stopPropagation();
        deps.onFork(entry.index);
      });
      row.append(item, fork);
      entry.tick.dataset.popoverItem = String(ordinal);
      popoverEl!.appendChild(row);
    });
  }

  function rebuild(): void {
    const state = deps.getState();
    const items = state.items;
    railEl!.hidden = items.length === 0;
    if (items.length === 0) {
      entries = [];
      trackEl!.textContent = "";
      popoverEl!.hidden = true;
      return;
    }
    positionRail();
    const trackHeight = Math.max(40, trackEl!.clientHeight || messagesEl!.clientHeight - 16);
    const total = Math.max(1, state.total);
    trackEl!.textContent = "";
    entries = [];
    const MIN_GAP = 15;
    let lastY = -MIN_GAP;
    items.forEach((item, ordinal) => {
      const ratio = Math.min(1, Math.max(0, item.index / total));
      let y = Math.round(ratio * (trackHeight - 14));
      if (y < lastY + MIN_GAP) y = lastY + MIN_GAP;
      if (y > trackHeight - 14) y = Math.max(lastY + 1, trackHeight - 14);
      lastY = y;
      const tick = document.createElement("button");
      tick.type = "button";
      tick.className = "user-rail-tick";
      tick.style.top = `${y}px`;
      tick.textContent = String(ordinal + 1);
      const text = item.text;
      tick.title = `#${ordinal + 1} ${text.length > 200 ? `${text.slice(0, 200)}…` : text}`;
      tick.addEventListener("click", (event) => {
        event.stopPropagation();
        deps.onJump(item.index, deps.isDomFallback());
      });
      tick.addEventListener("mouseenter", () => {
        for (const other of entries) other.tick.classList.toggle("active", other.tick === tick);
      });
      trackEl!.appendChild(tick);
      entries.push({ index: item.index, text, tick });
    });
    renderPopover();
  }

  function scheduleRebuild(): void {
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      rebuild();
    });
  }

  railEl.addEventListener("mouseenter", () => {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    popoverEl.hidden = false;
    positionRail();
  });
  railEl.addEventListener("mouseleave", () => {
    hideTimer = window.setTimeout(() => {
      popoverEl.hidden = true;
      clearActive();
    }, 150);
  });

  window.addEventListener("resize", scheduleRebuild);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => scheduleRebuild()).observe(messagesEl);
  }
  scheduleRebuild();

  return {
    refresh: scheduleRebuild,
  };
}
