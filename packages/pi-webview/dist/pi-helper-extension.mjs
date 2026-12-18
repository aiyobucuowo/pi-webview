// pi-webview helper extension: RPC mode has no navigate_tree command, but an
// extension command handler receives a context with navigateTree(). The bridge
// loads this file with --extension and the web UI triggers the command through
// a regular `prompt` (`/piw-tree-goto <entryId>`).

export default function piWebviewHelper(pi) {
  pi.registerCommand("piw-tree-goto", {
    description: "Internal: navigate the session tree to an entry",
    handler: async (args, ctx) => {
      const target = String(args ?? "").trim().split(/\s+/)[0];
      if (!target) {
        ctx.ui.notify("piw-tree-goto: error missing target", "error");
        return;
      }
      try {
        await ctx.waitForIdle?.();
        const result = await ctx.navigateTree(target, { summarize: false });
        ctx.ui.notify(
          `piw-tree-goto: ${result && result.cancelled ? "cancelled" : "ok"}`,
          "info",
        );
      } catch (error) {
        const message = error && error.message ? error.message : String(error);
        ctx.ui.notify(`piw-tree-goto: error ${message}`, "error");
      }
    },
  });
}
