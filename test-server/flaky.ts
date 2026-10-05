/**
 * Remembers which Range values each page load has asked the flaky route for
 * (item 32). The session is part of the path, so every page load starts with
 * nothing seen and its first attempts fail again — without it, a second run
 * would find every range already seen and never exercise a retry.
 */
export function createFlakyGate(): { firstAttempt(session: string, range: string): boolean } {
  const seen = new Map<string, Set<string>>();
  return {
    firstAttempt(session, range) {
      let ranges = seen.get(session);
      if (ranges === undefined) {
        ranges = new Set();
        seen.set(session, ranges);
      }
      if (ranges.has(range)) return false;
      ranges.add(range);
      return true;
    },
  };
}
