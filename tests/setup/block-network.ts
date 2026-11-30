import { beforeEach, vi } from "vitest";

// Unit tests must never reach the network. Any fetch attempt fails loudly, and tests can
// assert `expect(globalThis.fetch).not.toHaveBeenCalled()`.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("Network access is blocked in unit tests.");
    }),
  );
});
