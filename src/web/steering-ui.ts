// Steering queue panel + attachment sidecar: pi owns the queue; this module
// mirrors queue_update/clear_queue into the read-only panel and restores
// attachments/text when the user clicks dequeue.

import type { RpcCommand, RpcEvent } from "../ide/protocol.ts";
import { rpc } from "../ide/protocol.ts";
import { t, tpl } from "./i18n.ts";
import { attachFileIcon } from "./icons.ts";
import type { PendingAttachment } from "./attachments-ui.ts";
import { stripEditorSelectionContext } from "./selection-context.ts";
import {
  pairQueuedAttachments,
  SteeringAttachmentTracker,
  stripRestoredAttachmentMentions,
  type QueuedAttachmentEntry,
} from "./steering-attachments.ts";

export interface SteeringUiDeps {
  input: HTMLTextAreaElement;
  steerPanel: HTMLElement;
  request: (command: RpcCommand, timeoutMs?: number) => Promise<RpcEvent>;
  getAttachments: () => PendingAttachment[];
  clearAttachments: () => void;
  appendAttachments: (list: PendingAttachment[]) => void;
  getModelSupportsVision: () => boolean;
  getWorking: () => boolean;
  getCompacting: () => boolean;
  setSessionHasMessages: (value: boolean) => void;
  pushMessageHistory: (text: string) => void;
  attachVisibleContext: (message: string) => string;
  addStatusLine: (text: string) => void;
  resetInputHeight: () => void;
  autogrowInput: () => void;
  scrollToBottom: (force?: boolean) => void;
  getMessageHistoryLength: () => number;
}

export interface SteeringUiController {
  submit(): void;
  updateQueues(steeringMessages: string[], followUpMessages: string[]): void;
  userDelivered(messageText: string): void;
  clear(): void;
  updatePlaceholder(): void;
  dequeue(): Promise<void>;
}

export function createSteeringUi(deps: SteeringUiDeps): SteeringUiController {
  const steeringAttachments = new SteeringAttachmentTracker<PendingAttachment>();
  let nativeFollowUpQueue: string[] = [];

  function submit(): void {
    const attachments = deps.getAttachments();
    const text = deps.input.value.trim();
    const imageAtts = deps.getModelSupportsVision()
      ? attachments.filter((a) => a.mimeType.startsWith("image/") && a.dataBase64)
      : [];
    const fileAtts = attachments.filter((a) => !imageAtts.includes(a));
    const visibleMessage = [text, ...fileAtts.map((a) => `[attachment: ${a.path}]`)]
      .filter(Boolean)
      .join("\n\n");
    if (!visibleMessage && imageAtts.length === 0) return;
    const message = deps.attachVisibleContext(visibleMessage);
    const images = imageAtts.map((a) => ({
      type: "image" as const,
      data: a.dataBase64!,
      mimeType: a.mimeType,
    }));
    deps.setSessionHasMessages(true);
    if (text) deps.pushMessageHistory(text);
    const command = deps.getCompacting()
      ? rpc.steer(message, images.length > 0 ? images : undefined)
      : rpc.prompt(message, {
          ...(images.length > 0 ? { images } : {}),
          streamingBehavior: "steer",
        });
    const ticket = steeringAttachments.stage(message, attachments);
    void deps.request(command).then(
      (response) => {
        steeringAttachments.settle(ticket);
        if (!response.success) deps.addStatusLine(t("steerSendFailed"));
      },
      () => {
        steeringAttachments.settle(ticket);
        deps.addStatusLine(t("steerSendFailed"));
      },
    );
    deps.input.value = "";
    deps.resetInputHeight();
    deps.clearAttachments();
    deps.input.focus();
  }

  function renderQueues(
    steering: QueuedAttachmentEntry<PendingAttachment>[],
    followUp: string[],
  ): void {
    renderSteerPanel([
      ...steering,
      ...followUp.map((message) => ({ message, attachments: [] })),
    ]);
  }

  function updateQueues(
    steeringMessages: string[],
    followUpMessages: string[],
  ): void {
    nativeFollowUpQueue = followUpMessages;
    renderQueues(steeringAttachments.update(steeringMessages), followUpMessages);
  }

  function userDelivered(messageText: string): void {
    const queuedBefore = steeringAttachments.snapshot();
    const queuedAfter = steeringAttachments.delivered(messageText);
    if (queuedAfter.length !== queuedBefore.length) {
      renderQueues(queuedAfter, nativeFollowUpQueue);
    }
  }

  function clear(): void {
    renderQueues([], []);
  }

  function updatePlaceholder(): void {
    if (deps.getWorking() || deps.getCompacting()) {
      deps.input.placeholder = t("steerPlaceholder");
      return;
    }
    deps.input.placeholder =
      deps.getMessageHistoryLength() > 0
        ? `${t("messagePlaceholder")} · ${t("historyHint")}`
        : t("messagePlaceholder");
  }

  function renderSteerPanel(queued: QueuedAttachmentEntry<PendingAttachment>[]): void {
    const panel = deps.steerPanel;
    const wasHidden = panel.hidden;
    panel.textContent = "";
    if (queued.length === 0) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    if (wasHidden) deps.scrollToBottom(true);
    const head = document.createElement("div");
    head.className = "steer-head";
    const title = document.createElement("span");
    title.className = "steer-title";
    title.textContent = tpl(t("steerQueueCount"), { n: String(queued.length) });
    head.appendChild(title);
    const dequeueBtn = document.createElement("button");
    dequeueBtn.type = "button";
    dequeueBtn.className = "steer-dequeue";
    dequeueBtn.textContent = t("steerDequeue");
    dequeueBtn.title = t("steerDequeueHint");
    dequeueBtn.addEventListener("click", () => void dequeue());
    head.appendChild(dequeueBtn);
    panel.appendChild(head);
    for (const entry of queued) appendSteerRow(panel, entry);
  }

  function appendSteerRow(
    panel: HTMLElement,
    entry: QueuedAttachmentEntry<PendingAttachment>,
  ): void {
    const text = stripEditorSelectionContext(entry.message);
    const row = document.createElement("div");
    row.className = "steer-row";
    const label = document.createElement("span");
    label.className = "steer-text";
    label.textContent = text;
    label.title = text;
    row.appendChild(label);
    for (const attachment of entry.attachments) {
      const chip = document.createElement("span");
      chip.className = "steer-attachment";
      const icon = document.createElement("span");
      icon.className = "steer-attachment-icon";
      icon.innerHTML = attachFileIcon();
      const name = document.createElement("span");
      name.textContent = attachment.name;
      name.title = attachment.path;
      chip.append(icon, name);
      row.appendChild(chip);
    }
    panel.appendChild(row);
  }

  async function dequeue(): Promise<void> {
    const attachmentSnapshot = steeringAttachments.snapshot();
    try {
      const response = await deps.request(rpc.clearQueue());
      if (!response.success) {
        deps.addStatusLine(t("steerDequeueFailed"));
        return;
      }
      const data = response.data as { steering?: unknown; followUp?: unknown } | undefined;
      const steering = Array.isArray(data?.steering)
        ? data.steering.filter((message): message is string => typeof message === "string")
        : [];
      const followUp = Array.isArray(data?.followUp)
        ? data.followUp.filter((message): message is string => typeof message === "string")
        : [];
      const restoredSteering = pairQueuedAttachments(steering, attachmentSnapshot);
      const restored = [
        ...restoredSteering,
        ...followUp.map((message) => ({
          message,
          attachments: [] as PendingAttachment[],
        })),
      ];
      const text = restored
        .map((entry) =>
          stripRestoredAttachmentMentions(
            stripEditorSelectionContext(entry.message),
            entry.attachments,
          ),
        )
        .filter(Boolean)
        .join("\n\n");
      const restoredAttachments = restored.flatMap((entry) => entry.attachments);
      if (!text && restoredAttachments.length === 0) return;
      const current = deps.input.value;
      deps.input.value = current.trim() && text ? `${text}\n\n${current}` : text || current;
      deps.appendAttachments(restoredAttachments);
      deps.autogrowInput();
      deps.input.focus();
    } catch {
      deps.addStatusLine(t("steerDequeueFailed"));
    }
  }

  return { submit, updateQueues, userDelivered, clear, updatePlaceholder, dequeue };
}
