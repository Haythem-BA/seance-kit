// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { READY_LEAD, READY_STEPS, renderReadySteps } from "./ready-steps.ts";

describe("renderReadySteps", () => {
  it("returns a div with the ready-steps class and the lead text first", () => {
    const root = renderReadySteps(document);
    expect(root.tagName).toBe("DIV");
    expect(root.className).toBe("ready-steps");
    const lead = root.querySelector("p")!;
    expect(lead.textContent).toBe(READY_LEAD);
    expect(lead.textContent).toBe("Get ready to haunt!");
  });

  it("renders one list item per step, in order, with icon, title and detail", () => {
    const root = renderReadySteps(document);
    const items = [...root.querySelectorAll("li")];
    expect(items.length).toBe(READY_STEPS.length);
    expect(items.length).toBe(3);
    items.forEach((item, i) => {
      const step = READY_STEPS[i]!;
      const icon = item.querySelector("span[aria-hidden='true']")!;
      expect(icon.textContent).toBe(step.icon);
      expect(item.querySelector("b")!.textContent).toBe(step.title);
      expect(item.textContent).toContain(step.detail);
    });
    expect(items[0]!.querySelector("b")!.textContent).toBe("Silent mode off");
    expect(items[1]!.querySelector("b")!.textContent).toBe("Volume up");
    expect(items[2]!.querySelector("b")!.textContent).toBe("Allow motion");
  });

  it("hides each icon from assistive tech", () => {
    const root = renderReadySteps(document);
    const icons = root.querySelectorAll("li > span:first-child");
    expect(icons.length).toBe(3);
    for (const icon of icons) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
    }
  });
});
