// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { createMute } from "../../kit/outputs/mute.ts";
import type { Mute } from "../../kit/outputs/mute.ts";
import { createMuteToggle, mountMuteToggle, muteLabel, SOUND_OFF_TEXT, SOUND_ON_TEXT, TOGGLE_CSS } from "./mute-toggle.ts";
import type { MuteToggle } from "./mute-toggle.ts";

// A storage object backed by a Map, so the Mute state can be written and read back.
function memoryStorage(initial: Record<string, string> = {}): Pick<Storage, "getItem" | "setItem"> {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

const toggles: MuteToggle[] = [];
afterEach(() => {
  for (const t of toggles.splice(0)) t.dispose();
  document.body.replaceChildren();
});

function mounted(mute: Mute): MuteToggle {
  const t = mountMuteToggle(document, mute);
  toggles.push(t);
  return t;
}

describe("Mute_Toggle label and aria-pressed", () => {
  // **Validates: Requirements 2.2**
  it("reads 'Sound on' with aria-pressed false while not muted", () => {
    const toggle = mounted(createMute(memoryStorage()));
    expect(toggle.element.textContent).toBe(SOUND_ON_TEXT);
    expect(toggle.element.getAttribute("aria-pressed")).toBe("false");
  });

  // **Validates: Requirements 2.2**
  it("reads 'Sound off' with aria-pressed true while muted", () => {
    const toggle = mounted(createMute(memoryStorage({ "seance-sound-muted": "1" })));
    expect(toggle.element.textContent).toBe(SOUND_OFF_TEXT);
    expect(toggle.element.getAttribute("aria-pressed")).toBe("true");
    expect(muteLabel(true)).toBe("Sound off");
    expect(muteLabel(false)).toBe("Sound on");
  });

  it("is a type=button element", () => {
    const toggle = createMuteToggle(document, createMute(null));
    expect(toggle.element.tagName).toBe("BUTTON");
    expect(toggle.element.type).toBe("button");
  });
});

describe("Mute_Toggle placement", () => {
  // **Validates: Requirements 2.1**
  it("is not on the page before mountMuteToggle, and is on the page after it", () => {
    const mute = createMute(memoryStorage());
    const toggle = createMuteToggle(document, mute);
    expect(toggle.element.isConnected).toBe(false);
    toggles.push(toggle);

    mountMuteToggle(document, mute);
    const shown = document.body.querySelector("button");
    expect(shown).not.toBeNull();
    expect(shown?.textContent).toBe(SOUND_ON_TEXT);
  });

  // **Validates: Requirements 2.1**
  it("is fixed at the bottom right, above the page, with no wrapping and a 44 px target", () => {
    const toggle = mounted(createMute(memoryStorage()));
    expect(toggle.element.style.position).toBe("fixed");
    expect(toggle.element.style.zIndex).toBe("20");
    expect(toggle.element.style.whiteSpace).toBe("nowrap");
    expect(toggle.element.style.minWidth).toBe("44px");
    expect(toggle.element.style.minHeight).toBe("44px");
    // happy-dom drops env() values from the parsed style, so the placement is checked on the source string.
    expect(TOGGLE_CSS).toContain("right:max(8px, env(safe-area-inset-right))");
    expect(TOGGLE_CSS).toContain("bottom:max(8px, env(safe-area-inset-bottom))");
  });
});

describe("Mute_Toggle click", () => {
  // **Validates: Requirements 2.3**
  it("a click flips the state, the label and aria-pressed, and stores the new state", () => {
    const storage = memoryStorage();
    const mute = createMute(storage);
    const toggle = mounted(mute);

    toggle.element.click();
    expect(mute.isMuted()).toBe(true);
    expect(toggle.element.textContent).toBe(SOUND_OFF_TEXT);
    expect(toggle.element.getAttribute("aria-pressed")).toBe("true");
    expect(storage.getItem("seance-sound-muted")).toBe("1");

    toggle.element.click();
    expect(mute.isMuted()).toBe(false);
    expect(toggle.element.textContent).toBe(SOUND_ON_TEXT);
    expect(toggle.element.getAttribute("aria-pressed")).toBe("false");
    expect(storage.getItem("seance-sound-muted")).toBe("0");
  });
});

describe("Mute_Toggle press", () => {
  it("a pointerdown on the toggle does not reach the document, so it is not a game tap", () => {
    const toggle = mounted(createMute(memoryStorage()));
    let reached = 0;
    const listener = (): void => {
      reached += 1;
    };
    document.addEventListener("pointerdown", listener);
    toggle.element.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    document.removeEventListener("pointerdown", listener);
    expect(reached).toBe(0);
  });
});

describe("Mute_Toggle look", () => {
  // **Validates: Requirements 2.4**
  it("reads the four --mute-* properties, with the old values as fallbacks", () => {
    expect(TOGGLE_CSS).toContain("var(--mute-bg, rgba(7,6,10,0.85))");
    expect(TOGGLE_CSS).toContain("var(--mute-fg, #eadfc4)");
    expect(TOGGLE_CSS).toContain("var(--mute-line, #a8833f)");
    expect(TOGGLE_CSS).toContain("var(--mute-radius, 6px)");
  });

  // **Validates: Requirements 2.1**
  it("has 14 px side padding", () => {
    expect(TOGGLE_CSS).toContain("padding:0 14px");
    expect(TOGGLE_CSS).not.toContain("padding:0 12px");
  });
});
