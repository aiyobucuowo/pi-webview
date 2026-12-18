// Live session timers are stored as absolute epoch timestamps by the bridge so
// switching views never restarts them. Convert an epoch timestamp to the
// local performance.now() axis used by the UI timers.

export function performanceTimeForEpoch(
  epochMs: number,
  nowPerf: number = performance.now(),
  nowEpoch: number = Date.now(),
): number {
  return nowPerf - Math.max(0, nowEpoch - epochMs);
}
