// Message timestamp labels/elements shared by live messages and history.
// Kept DOM-light so the pure label logic can be tested without booting main.

import type { LocaleId } from "./i18n.ts";
import { messageTimeLabel } from "./message-time.ts";
import type { TimeFormat } from "../ide/protocol.ts";

export interface MessageTimestampOptions {
  locale: LocaleId;
  timeFormat: TimeFormat;
  yesterday: string;
  dateSeparator: string;
  messageTimestamp: string;
}

export function messageTimestampLabel(
  timestamp: number,
  options: MessageTimestampOptions,
) {
  return messageTimeLabel(timestamp, {
    locale: options.locale,
    yesterday: options.yesterday,
    dateSeparator: options.dateSeparator,
    hour12: options.timeFormat === "12",
  });
}

export function createMessageTimestampElement(
  timestamp: number,
  options: MessageTimestampOptions,
): HTMLTimeElement {
  const label = messageTimestampLabel(timestamp, options);
  const element = document.createElement("time");
  element.className = "msg-time";
  element.dateTime = label.iso;
  element.textContent = label.short;
  element.title = label.full;
  element.setAttribute("aria-label", `${options.messageTimestamp}: ${label.full}`);
  return element;
}

export function updateMessageTimestampElement(
  element: HTMLTimeElement,
  timestamp: number,
  options: MessageTimestampOptions,
): void {
  const label = messageTimestampLabel(timestamp, options);
  element.textContent = label.short;
  element.title = label.full;
  element.setAttribute("aria-label", `${options.messageTimestamp}: ${label.full}`);
}
