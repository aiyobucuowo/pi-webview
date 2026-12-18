import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setLocale } from "../src/web/i18n.ts";
import { createWaitingResponse } from "../src/web/waiting-response.ts";

class TestElement {
  className = "";
  textContent = "";
  hidden = false;
  children: TestElement[] = [];
  parent: TestElement | null = null;

  classList = {
    add: (name: string) => {
      const set = new Set(this.className.split(" ").filter(Boolean));
      set.add(name);
      this.className = [...set].join(" ");
    },
    remove: (name: string) => {
      const set = new Set(this.className.split(" ").filter(Boolean));
      set.delete(name);
      this.className = [...set].join(" ");
    },
  };

  append(...nodes: TestElement[]): void {
    for (const node of nodes) this.appendChild(node);
  }

  appendChild(node: TestElement): TestElement {
    node.parent = this;
    this.children.push(node);
    return node;
  }

  remove(): void {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }

  closest(selector: string): TestElement | null {
    const className = selector.slice(1);
    let current: TestElement | null = this;
    while (current) {
      if (current.className.split(" ").includes(className)) return current;
      current = current.parent;
    }
    return null;
  }
}

function setup(context: TestContext, agentic = false) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => new TestElement() },
  });
  context.after(() => {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  });
  setLocale("en");
  const slot = new TestElement();
  let removedEmpty = 0;
  let wired = 0;
  let chained = 0;
  const controller = createWaitingResponse({
    isWorking: () => true,
    getAgenticThinking: () => agentic,
    getThinkingSlot: () => slot as unknown as HTMLElement,
    ensureAssistantBubble: () => {},
    ensureLiveAgenticBlock: () => null,
    markWaitingOnlyAgentic: () => {},
    wireThinkingHead: () => {
      wired += 1;
    },
    applyToolChain: () => {
      chained += 1;
    },
    scrollToBottom: () => {},
    removeEmptyActiveAgenticBlock: () => {
      removedEmpty += 1;
    },
  });
  return {
    controller,
    slot,
    get removedEmpty() { return removedEmpty; },
    get wired() { return wired; },
    get chained() { return chained; },
  };
}

test("waiting card appears after the delay and can be promoted in place", async (context) => {
  const value = setup(context);
  value.controller.arm(true, performance.now() - 5000);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(value.controller.hasCard(), true);
  assert.equal(value.wired, 1);
  assert.equal(value.chained, 1);
  const card = value.slot.children[0]!;
  assert.ok(card.className.includes("waiting-card"));
  assert.equal(card.children[0]!.children[1]!.textContent, "Waiting for response…");

  const parts = value.controller.takeForPromotion();
  assert.ok(parts);
  assert.equal(parts.card, card);
  assert.ok(parts.spinnerEl);
  assert.ok(parts.timerEl);
  assert.ok(parts.contentEl);
  assert.equal(value.controller.hasCard(), false);
  value.controller.disarm();
  assert.equal(value.removedEmpty, 1);
});

test("disarm preserves the empty agentic shell when requested", async (context) => {
  const value = setup(context);
  value.controller.disarm(true);
  assert.equal(value.removedEmpty, 0);
  value.controller.disarm(false);
  assert.equal(value.removedEmpty, 1);
});

test("suspend postpones the waiting watchdog until the session view resumes", async (context) => {
  const value = setup(context);
  value.controller.arm(true, performance.now() - 5000);
  value.controller.suspend();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(value.controller.hasCard(), false);
  value.controller.resume();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(value.controller.hasCard(), true);
  value.controller.disarm();
});
