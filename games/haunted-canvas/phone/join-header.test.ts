// @vitest-environment happy-dom
// Tests of the Join_Header (Requirements 10.1, 10.3). The room line and the has-room class come
// from the page address, so each test sets the address first.
import { afterEach, describe, expect, it } from "vitest";
import { buildJoinHeader } from "./join-header.ts";

function headerAt(path: string): HTMLElement {
  window.history.replaceState(null, "", path);
  return buildJoinHeader(document);
}

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("buildJoinHeader (10.1)", () => {
  it("has the brand, the heading, the line and the motion note", () => {
    const header = headerAt("/haunted-canvas/phone/");
    expect(header.querySelector(".hc-join-brand-name")?.textContent).toBe("Haunted Canvas");
    expect(header.querySelector("h1.hc-join-title")?.textContent).toBe("What is your name?");
    expect(header.querySelector("p.hc-join-line")?.textContent).toBe(
      "It shows next to your brush on the big screen.",
    );
    expect(header.querySelector(".hc-join-note p")?.textContent).toBe(
      "You point your brush by moving the phone. Allow motion when the phone asks.",
    );
  });

  it("with ?room=kxqp shows the line Room KXQP and the class has-room", () => {
    const header = headerAt("/haunted-canvas/phone/?room=kxqp");
    expect(header.querySelector(".hc-join-room")?.textContent).toBe("Room KXQP");
    expect(header.classList.contains("has-room")).toBe(true);
  });

  it("with no room shows no room line and no has-room class", () => {
    const header = headerAt("/haunted-canvas/phone/");
    expect(header.querySelector(".hc-join-room")).toBeNull();
    expect(header.classList.contains("has-room")).toBe(false);
  });
});
