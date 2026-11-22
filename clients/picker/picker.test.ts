// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { GAMES } from "./games.ts";
import type { GameEntry } from "./games.ts";
import { renderPicker } from "./picker.ts";

// Renders into a fresh root and returns the root element.
function render(games: readonly GameEntry[]): HTMLElement {
  const root = document.createElement("div");
  renderPicker(document, root, games);
  return root;
}

function cards(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(".card"));
}

describe("renderPicker", () => {
  // **Validates: Requirements 1.1**
  it("writes the title SÉANCE KIT first, then one card per entry in order", () => {
    const root = render(GAMES);

    const title = root.firstElementChild as HTMLElement;
    expect(title.tagName).toBe("H1");
    expect(title.textContent).toBe("SÉANCE KIT");

    const names = cards(root).map((card) => card.querySelector("h2")?.textContent);
    expect(names).toEqual(GAMES.map((game) => game.name));
  });

  // **Validates: Requirements 2.2**
  it("renders a live card as an <a> whose href is the entry's href", () => {
    const root = render(GAMES);

    const live = cards(root)[0];
    expect(live.tagName).toBe("A");
    expect(live.classList.contains("card-live")).toBe(true);
    expect(live.getAttribute("href")).toBe("/spirit-board/");
  });

  // **Validates: Requirements 2.3, 3.1, 4.1, 4.2**
  it("renders a coming-soon card with the text Coming soon, no link, no href and no tabindex", () => {
    const root = render([
      { id: "later", name: "Later Game", line: "Not yet", picture: "<svg></svg>", status: "coming-soon" },
    ]);

    const soon = cards(root)[0];
    expect(soon.classList.contains("card-soon")).toBe(true);
    expect(soon.textContent).toContain("Coming soon");
    expect(soon.querySelector("a")).toBeNull();
    expect(soon.hasAttribute("href")).toBe(false);
    expect(soon.hasAttribute("tabindex")).toBe(false);
    expect(soon.getAttribute("aria-disabled")).toBe("true");
  });

  // **Validates: Requirements 4.3**
  it("renders a live entry with no href as coming-soon", () => {
    const root = render([
      { id: "no-link", name: "No Link", line: "Has no href", picture: "<svg></svg>", status: "live" },
    ]);

    const card = cards(root)[0];
    expect(card.tagName).toBe("DIV");
    expect(card.classList.contains("card-soon")).toBe(true);
    expect(card.querySelector("a")).toBeNull();
    expect(card.hasAttribute("href")).toBe(false);
    expect(card.hasAttribute("tabindex")).toBe(false);
    expect(card.textContent).toContain("Coming soon");
  });

  // **Validates: Requirements 1.2, 1.3**
  it("renders the Ghost Run Live_Card as an <a> with href /ghost-run/", () => {
    const root = render(GAMES);

    const ghost = cards(root).find((card) => card.querySelector("h2")?.textContent === "Ghost Run");
    expect(ghost).toBeDefined();
    expect(ghost?.tagName).toBe("A");
    expect(ghost?.classList.contains("card-live")).toBe(true);
    expect(ghost?.getAttribute("href")).toBe("/ghost-run/");
  });

  // **Validates: Requirements 1.4**
  it("renders no Coming_Soon_Card for Ghost Run", () => {
    const root = render(GAMES);

    const ghost = cards(root).find((card) => card.querySelector("h2")?.textContent === "Ghost Run");
    expect(ghost?.classList.contains("card-soon")).not.toBe(true);
    expect(ghost?.textContent).not.toContain("Coming soon");
  });

  // **Validates: Requirements 1.1, 2.3**
  it("renders a fourth entry added to the list as a fourth card, with no other code change", () => {
    const fourGames: GameEntry[] = [
      ...GAMES,
      { id: "third", name: "Third Game", line: "A test entry", picture: "<svg></svg>", status: "coming-soon" },
      { id: "fourth", name: "Fourth Game", line: "A test entry", picture: "<svg></svg>", status: "coming-soon" },
    ];
    expect(fourGames).toHaveLength(GAMES.length + 2);
    const root = render(fourGames);

    const rendered = cards(root);
    expect(rendered).toHaveLength(GAMES.length + 2);
    expect(rendered[rendered.length - 1].querySelector("h2")?.textContent).toBe("Fourth Game");
    expect(rendered[rendered.length - 1].textContent).toContain("Coming soon");
  });
});
