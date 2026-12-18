import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createCompactionController } from "../src/web/compaction-controller.ts";
import { setLocale } from "../src/web/i18n.ts";

class TestElement {
  className = "";
  textContent = "";
  title = "";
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
    toggle: (name: string, force: boolean) => {
      if (force) this.classList.add(name);
      else this.classList.remove(name);
    },
  };

  append(...children: TestElement[]): void {
    for (const child of children) this.appendChild(child);
  }

  appendChild(child: TestElement): TestElement {
    child.parent = this;
    this.children.push(child);
    return child;
  }

  remove(): void {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }

  querySelector(selector: string): TestElement | null {
    const className = selector.slice(1);
    for (const child of this.children) {
      if (child.className.split(" ").includes(className)) return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
}

function setup(context: TestContext) {
  const document = { createElement: () => new TestElement() };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { configurable: true, value: document });
  context.after(() => {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  });
  setLocale("en");

  const events: string[] = [];
  const commands: string[] = [];
  const gauge = new TestElement();
  const wrapper = new TestElement();
  let working = false;
  let dequeueCalls = 0;
  let statsCalls = 0;
  const controller = createCompactionController({
    ctxGauge: gauge as unknown as Element,
    isWorking: () => working,
    breakInternalActivityChain: () => events.push("break"),
    setComposerActivity: (event) => events.push(event),
    updateSendButton: () => {},
    updateSteerPlaceholder: () => {},
    updateThinkingStopBtn: () => {},
    addStatusMessage: () => wrapper as unknown as HTMLElement,
    scrollToBottom: () => {},
    fetchSessionStats: async () => {
      statsCalls += 1;
      return true;
    },
    dequeueSteering: () => {
      dequeueCalls += 1;
    },
    rpcRequest: async (command) => {
      commands.push(String((command as { type?: string }).type));
      return { type: "response", success: true } as never;
    },
  });
  return {
    controller,
    gauge,
    wrapper,
    events,
    commands,
    get dequeueCalls() { return dequeueCalls; },
    get statsCalls() { return statsCalls; },
    setWorking(value: boolean) { working = value; },
  };
}

test("compaction block tracks running state and finishes with success/error label", async (context) => {
  const value = setup(context);
  value.controller.showCompactionBlock();
  assert.equal(value.controller.isCompacting(), true);
  assert.ok(value.gauge.className.includes("loading"));
  assert.deepEqual(value.events, ["break", "compaction_start"]);
  value.controller.finishCompaction(false);
  assert.equal(value.controller.isCompacting(), false);
  assert.ok(!value.gauge.className.includes("loading"));
  assert.equal(value.wrapper.querySelector(".thinking-label")?.textContent, "Compacted");
  assert.equal(value.wrapper.querySelector(".spinner"), null);
  assert.equal(value.statsCalls, 1);

  value.controller.showCompactionBlock();
  value.controller.finishCompaction(true, "boom");
  const label = value.wrapper.querySelector(".thinking-label")!;
  assert.equal(label.textContent, "Compaction failed");
  assert.ok(label.className.includes("error"));
  assert.equal(label.title, "boom");
});

test("startCompactionFromUi dequeues steering only when working and sends compact", async (context) => {
  const value = setup(context);
  value.setWorking(true);
  await value.controller.startCompactionFromUi();
  assert.equal(value.dequeueCalls, 1);
  await Promise.resolve();
  assert.deepEqual(value.commands, ["compact"]);
  assert.equal(value.controller.isCompacting(), false);
});
