import { describe, expect, it } from "vitest";
import { isToggleKey } from "./delay-panel.ts";
import type { ToggleKeyEvent } from "./delay-panel.ts";

function key(key: string, over: Partial<ToggleKeyEvent> = {}): ToggleKeyEvent {
  return { key, ctrlKey: false, altKey: false, metaKey: false, repeat: false, ...over };
}

describe("isToggleKey", () => {
  // Feature: lobby-sync, Requirement 13.16 (example test)
  it("accepts d and D", () => {
    expect(isToggleKey(key("d"))).toBe(true);
    expect(isToggleKey(key("D"))).toBe(true);
  });

  // Feature: lobby-sync, Requirement 13.16 (example test)
  it("rejects other keys", () => {
    expect(isToggleKey(key("e"))).toBe(false);
    expect(isToggleKey(key("Enter"))).toBe(false);
    expect(isToggleKey(key(""))).toBe(false);
  });

  // Feature: lobby-sync, Requirement 13.16 (example test)
  it("rejects d with Ctrl, Alt or Meta", () => {
    expect(isToggleKey(key("d", { ctrlKey: true }))).toBe(false);
    expect(isToggleKey(key("d", { altKey: true }))).toBe(false);
    expect(isToggleKey(key("D", { metaKey: true }))).toBe(false);
  });

  // Feature: lobby-sync, Requirement 13.16 (example test)
  it("rejects auto-repeated d", () => {
    expect(isToggleKey(key("d", { repeat: true }))).toBe(false);
  });
});
