// New-session welcome banner rendered from getStartupInfo: context files,
// skills, extensions and the delayed update-available note. Pure UI, never
// persisted into the session.

import type {
  IdeRequest,
  IdeResponse,
  StartupInfo,
  UpdateAvailable,
} from "../ide/protocol.ts";
import { t, tpl } from "./i18n.ts";

export interface StartupBannerDeps {
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  addStatusMessage: () => HTMLElement;
  prependToThread: (element: HTMLElement) => void;
  scrollToBottom: () => void;
  getSessionHasMessages: () => boolean;
}

export interface StartupBannerController {
  maybeShow(): Promise<void>;
  refreshUpdate(): Promise<void>;
}

function buildStartupBanner(data: StartupInfo): HTMLElement {
  const card = document.createElement("div");
  card.className = "startup-card";
  const section = (label: string, items: string[] | undefined): void => {
    if (!items || items.length === 0) return;
    const row = document.createElement("div");
    row.className = "startup-section";
    const tag = document.createElement("span");
    tag.className = "startup-label";
    tag.textContent = label;
    row.appendChild(tag);
    const text = document.createElement("span");
    text.className = "startup-items";
    text.textContent = items.join(", ");
    row.appendChild(text);
    card.appendChild(row);
  };
  section(t("startupContext"), data.contextFiles);
  section(t("startupSkills"), data.skills);
  section(t("startupExtensions"), data.extensions);
  // outdated pi core / npm extensions: highlighted note(s) (the header
  // button performs the update)
  if (data.updateAvailable) appendStartupUpdateRow(card, data.updateAvailable);
  return card;
}

// the pi-side check may finish AFTER the startup-info file was written:
// append the row to the already-rendered banner when the second request
// finally reports an available update (pi core and/or npm extensions)
function appendStartupUpdateRow(card: HTMLElement, ua: UpdateAvailable): void {
  if (ua.core && !card.querySelector(".startup-update-core")) {
    const row = document.createElement("div");
    row.className = "startup-section startup-update startup-update-core";
    row.textContent = tpl(t("startupUpdateNote"), {
      current: ua.core.current,
      latest: ua.core.latest,
    });
    card.appendChild(row);
  }
  if (ua.extensions.length > 0 && !card.querySelector(".startup-update-exts")) {
    const row = document.createElement("div");
    row.className = "startup-section startup-update startup-update-exts";
    row.textContent = tpl(t("startupExtensionsUpdateNote"), {
      list: ua.extensions
        .map((e) => `${e.name}: v${e.current} → v${e.latest}`)
        .join(", "),
    });
    card.appendChild(row);
  }
}

export function createStartupBanner(
  deps: StartupBannerDeps,
): StartupBannerController {
  // last rendered startup banner card (null → not rendered this session)
  let startupBannerCard: HTMLElement | null = null;

  async function maybeShow(): Promise<void> {
    const res = await deps.request({ type: "getStartupInfo" });
    if (!res?.ok) return;
    const info = (res.data as { info?: StartupInfo | null } | undefined)?.info;
    if (!info) return;
    // one delayed re-request: the pi-side update check (npm registry lookups)
    // may complete right after the startup-info file was written for this
    // session (or a resumed one, after a window reload)
    if (!info.updateAvailable) {
      setTimeout(() => {
        void refreshUpdate();
      }, 4000);
    }
    const hasResources =
      info.contextFiles.length > 0 ||
      info.skills.length > 0 ||
      info.extensions.length > 0;
    if (!hasResources && !info.updateAvailable) return;
    // welcome banner: only while the chat has no real messages yet (new/empty
    // session): the check is on the DATA (set by loadHistory), not the DOM —
    // boot/loading log boxes may already sit in the thread
    if (deps.getSessionHasMessages()) return;
    const wrapper = deps.addStatusMessage();
    const card = buildStartupBanner(info);
    startupBannerCard = card;
    wrapper.appendChild(card);
    // above any boot/loading log boxes flushed at the end of the resume
    deps.prependToThread(wrapper);
    deps.scrollToBottom();
  }

  // second pass: if the update check finished after the first startup-info
  // read, surface the header button (any session) and the banner note while
  // the chat is still empty
  async function refreshUpdate(): Promise<void> {
    const res = await deps.request({ type: "getStartupInfo" });
    if (!res?.ok) return;
    const info = (res.data as { info?: StartupInfo | null } | undefined)?.info;
    if (!info?.updateAvailable) return;
    if (deps.getSessionHasMessages()) return; // the banner is new-session-only
    if (startupBannerCard) {
      appendStartupUpdateRow(startupBannerCard, info.updateAvailable);
    } else {
      const wrapper = deps.addStatusMessage();
      const card = buildStartupBanner(info);
      startupBannerCard = card;
      wrapper.appendChild(card);
      deps.prependToThread(wrapper);
    }
    deps.scrollToBottom();
  }

  return { maybeShow, refreshUpdate };
}
