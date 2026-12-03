import { describe, expect, it } from "vitest";
import { isAppMessage, isExtensionMessage } from "../src/sync";

describe("sync protocol guards", () => {
  it("accepts well formed messages only", () => {
    expect(isAppMessage({ source: "iytdb-app", type: "hello", id: "1" })).toBe(true);
    expect(isAppMessage({ source: "iytdb-app", type: "sync", id: "1", data: {} })).toBe(true);
    expect(isAppMessage({ source: "iytdb-app", type: "sync", id: "1" })).toBe(false);
    expect(isAppMessage({ source: "other", type: "hello", id: "1" })).toBe(false);
    expect(isExtensionMessage({ source: "iytdb-extension", type: "hello", id: "1", version: "0.1.0" })).toBe(true);
    expect(isExtensionMessage("nope")).toBe(false);
  });
});
