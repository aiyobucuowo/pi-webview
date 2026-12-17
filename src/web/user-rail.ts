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
    railEl!.style.top = `${Math.max(0, rect.top + 8)}px`;
    railEl!.style.height = `${Math.max(0, rect.height - 16)}px`;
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
    for (const entry of entries) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "user-rail-item";
      const label = entry.text.trim() || "…";
      item.textContent = label.length > 140 ? `${label.slice(0, 140)}…` : label;
      item.title = label;
      item.addEventListener("click", () => jumpTo(entry));
      item.addEventListener("mouseenter", () => {
        for (const other of entries) other.tick.classList.toggle("active", other === entry);
      });
      entry.item = item;
      popoverEl!.appendChild(item);
    }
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
    trackEl!.textContent = "";
    entries = [];
    for (const el of userEls) {
      const rect = el.getBoundingClientRect();
      const top = rect.top - messagesRect.top + messagesEl!.scrollTop;
      const ratio = Math.min(1, Math.max(0, top / contentHeight));
      const tick = document.createElement("button");
      tick.type = "button";
      tick.className = "user-rail-tick";
      tick.style.top = `${ratio * 100}%`;
      const text = messageText(el);
      const entry: RailEntry = { el, text, tick };
      tick.title = text.length > 200 ? `${text.slice(0, 200)}…` : text;
      tick.addEventListener("click", (event) => {
        event.stopPropagation();
        jumpTo(entry);
      });
      tick.addEventListener("mouseenter", () => {
        for (const other of entries) other.tick.classList.toggle("active", other === entry);
      });
      trackEl!.appendChild(tick);
      entries.push(entry);
    }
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
  messagesEl.addEventListener("scroll", () => {
    if (!railEl.hidden) positionRail();
  });
  scheduleRebuild();

  return { refresh: scheduleRebuild };
}
