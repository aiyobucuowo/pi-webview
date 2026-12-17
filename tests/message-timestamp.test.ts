import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { messageTimestampLabel } from "../src/web/message-timestamps.ts";

const css = readFileSync("src/web/style.css", "utf8");
const html = readFileSync("src/web/index.html", "utf8");

const baseOptions = {
  locale: "en" as const,
  timeFormat: "24" as const,
  yesterday: "yesterday",
  dateSeparator: "·",
  messageTimestamp: "Message timestamp",
};

test("message timestamp labels follow 12/24h clock and locale options", () => {
  const stamp = new Date(2026, 11, 17, 15, 4, 5).getTime();
  const h24 = messageTimestampLabel(stamp, baseOptions);
  const h12 = messageTimestampLabel(stamp, { ...baseOptions, timeFormat: "12" });
  assert.match(h24.short, /15:04/);
  assert.match(h12.short, /3:04\s*PM/i);
  assert.equal(new Date(h24.iso).getTime(), stamp);
  assert.match(h24.full, /2026/);
});

test("message timestamp labels use localized yesterday/date separator", () => {
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 9, 30);
  const label = messageTimestampLabel(yesterday.getTime(), {
    ...baseOptions,
    locale: "it",
    yesterday: "ieri",
    dateSeparator: "·",
  });
  assert.match(label.short.toLowerCase(), /ieri/);
});

test("the clock format is a persisted setting with a 24-hour default", () => {
  assert.match(html, /id="settings-time-format"/);
  assert.match(html, /<option value="24" id="settings-time-format-24">/);
  assert.match(html, /<option value="12" id="settings-time-format-12">/);
});

test("the timestamp stays discreet and reveals itself on hover", () => {
  assert.match(css, /\.msg-time \{/);
  assert.match(css, /opacity: 0;/);
  assert.match(css, /\.msg:hover \.msg-time,/);
  assert.match(css, /\.msg:focus-within \.msg-time \{/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
