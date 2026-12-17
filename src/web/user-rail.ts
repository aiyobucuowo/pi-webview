// Right-edge minimap rail: one tick per user message. Hovering reveals the
// list of user messages; clicking a tick or an entry scrolls to that message.

export interface UserRailDeps {
  t: (key: string) => string;
}

export interface UserRailController {
  refresh(): void;
}

interface RailEntry {
  el: HTMLElement;
  text: string;
  tick: HTMLElement;
  item?: HTMLButtonElement;
}

function messageText(el: HTMLElement): string {
  const bubble = el.querySelector<HTMLElement>(".bubble.user");
  const raw = bubble?.textContent ?? el.textContent ?? "";
  return raw.replace(/\s+/g, " ").trim();
}

export function initUserRail(deps: UserRailDeps): UserRailController {
  const messagesEl = document.getElementById("messages") as HTMLElement | null;
  const threadEl = document.getElementById("thread") as HTMLElement | null;
  const railEl = document.getElementById("user-rail") as HTMLDivElement | null;
  const trackEl = document.getElementById("user-rail-track") as HTMLDivElement | null;
  const popoverEl = document.getElementById("user-rail-popover") as HTMLDivElement | null;
  if (!messagesEl || !threadEl || !railEl || !trackEl || !popoverEl) {
    return { refresh() {} };
  }

  let entries: RailEntry[] = [];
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

  function jumpTo(entry: RailEntry): void {
    const messagesRect = messagesEl!.getBoundingClientRect();
    const msgRect = entry.el.getBoundingClientRect();
    const target = messagesEl!.scrollTop + (msgRect.top - messagesRect.top) - 16;
    messagesEl!.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
    entry.el.classList.remove("user-rail-flash");
    // restart the flash animation
    void entry.el.offsetWidth;
    entry.el.classList.add("user-rail-flash");
    window.setTimeout(() => entry.el.classList.remove("user-rail-flash"), 1200);
  }

  function renderPopover(): void {
    popoverEl!.textContent = "";
    const head = document.createElement("div");
    head.className = "user-rail-popover-head";
    head.textContent = deps.t("userRailTitle");
    popoverEl!.appendChild(head);
    entries.forEach((entry, index) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "user-rail-item";
      const num = document.createElement("span");
      num.className = "user-rail-num";
      num.textContent = String(index + 1);
      const text = document.createElement("span");
      text.className = "user-rail-item-text";
      const label = entry.text.trim() || "…";
      text.textContent = label.length > 140 ? `${label.slice(0, 140)}…` : label;
      item.append(num, text);
      item.title = `#${index + 1} ${label}`;
      item.addEventListener("click", () => jumpTo(entry));
      item.addEventListener("mouseenter", () => {
        for (const other of entries) other.tick.classList.toggle("active", other === entry);
      });
      entry.item = item;
      popoverEl!.appendChild(item);
    });
  }

  function rebuild(): void {
    const userEls = Array.from(threadEl!.querySelectorAll<HTMLElement>(".msg.user"));
    railEl!.hidden = userEls.length === 0;
    if (userEls.length === 0) {
      entries = [];
      trackEl!.textContent = "";
      popoverEl!.hidden = true;
      return;
    }
    positionRail();
    const messagesRect = messagesEl!.getBoundingClientRect();
    const contentHeight = Math.max(1, messagesEl!.scrollHeight);
    const trackHeight = Math.max(40, trackEl!.clientHeight || messagesRect.height - 16);
    trackEl!.textContent = "";
    entries = [];
    const MIN_GAP = 15;
    let lastY = -MIN_GAP;
    userEls.forEach((el, index) => {
      const rect = el.getBoundingClientRect();
      const top = rect.top - messagesRect.top + messagesEl!.scrollTop;
      const ratio = Math.min(1, Math.max(0, top / contentHeight));
      let y = Math.round(ratio * (trackHeight - 14));
      if (y < lastY + MIN_GAP) y = lastY + MIN_GAP;
      if (y > trackHeight - 14) y = Math.max(lastY + 1, trackHeight - 14);
      lastY = y;
      const tick = document.createElement("button");
      tick.type = "button";
      tick.className = "user-rail-tick";
      tick.style.top = `${y}px`;
      tick.textContent = String(index + 1);
      const text = messageText(el);
      const entry: RailEntry = { el, text, tick };
      tick.title = `#${index + 1} ${text.length > 200 ? `${text.slice(0, 200)}…` : text}`;
      tick.addEventListener("click", (event) => {
        event.stopPropagation();
        jumpTo(entry);
      });
      tick.addEventListener("mouseenter", () => {
        for (const other of entries) other.tick.classList.toggle("active", other === entry);
      });
      trackEl!.appendChild(tick);
      entries.push(entry);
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
      for (const entry of entries) entry.tick.classList.remove("active");
    }, 150);
  });

  const observer = new MutationObserver(scheduleRebuild);
  observer.observe(threadEl, { childList: true, subtree: true });
  window.addEventListener("resize", scheduleRebuild);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => scheduleRebuild()).observe(messagesEl);
  }
  messagesEl.addEventListener("scroll", () => {
    if (!railEl.hidden) positionRail();
  });
  scheduleRebuild();

  return { refresh: scheduleRebuild };
}
