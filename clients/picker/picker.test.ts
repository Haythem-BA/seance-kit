// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { GAMES } from "./games.ts";
import type { GameEntry } from "./games.ts";
import {
  COMING_SOON,
  FUN_TIP_LEAD,
  PLAYERS_TEXT,
  PLAY_TEXT,
  SHELF_TEXT,
  TAG_TEXT,
  TITLE,
  renderPicker,
} from "./picker.ts";

// Renders into a fresh root and returns the root element.
function render(games: readonly GameEntry[]): HTMLElement {
  const root = document.createElement("div");
  renderPicker(document, root, games);
  return root;
}

function cards(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(".shelf > .card"));
}

function cardNamed(root: HTMLElement, name: string): HTMLElement | undefined {
  return cards(root).find((card) => card.querySelector("h2")?.textContent === name);
}

describe("renderPicker", () => {
  // **Validates: Requirements 1.4**
  it("starts with a header.logo holding the ghost SVG and h1 Séance Kit with Kit in span.kit", () => {
    const root = render(GAMES);

    const logo = root.firstElementChild as HTMLElement;
    expect(logo.tagName).toBe("HEADER");
    expect(logo.classList.contains("logo")).toBe(true);
    expect(logo.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");

    const h1 = logo.querySelector("h1") as HTMLElement;
    expect(h1.textContent).toBe(TITLE);
    expect(TITLE).toBe("Séance Kit");
    expect(h1.querySelector("span.kit")?.textContent).toBe("Kit");
  });

  // **Validates: Requirements 1.5, 1.6**
  it("shows the tag line under the h1 and the shelf title text", () => {
    const root = render(GAMES);

    expect(root.querySelector(".logo .tag")?.textContent).toBe(TAG_TEXT);
    expect(root.querySelector("p.shelf-title")?.textContent).toBe(SHELF_TEXT);
    expect(SHELF_TEXT).toBe("Pick a game");
  });

  // **Validates: Requirements 2.1**
  it("renders one card per entry in list order, with h2 name and p.line", () => {
    const root = render(GAMES);

    expect(cards(root).map((card) => card.querySelector("h2")?.textContent)).toEqual(
      GAMES.map((game) => game.name),
    );
    expect(cards(root).map((card) => card.querySelector("p.line")?.textContent)).toEqual(
      GAMES.map((game) => game.line),
    );
  });

  // **Validates: Requirements 2.2**
  it("renders each Tile_Image as a square-sized lazy img with the entry image and empty alt", () => {
    const root = render(GAMES);

    const images = cards(root).map((card) => card.querySelector("img.picture"));
    expect(images.map((img) => img?.getAttribute("src"))).toEqual(GAMES.map((game) => game.image));
    for (const img of images) {
      expect(img?.getAttribute("alt")).toBe("");
      expect(img?.getAttribute("width")).toBe("600");
      expect(img?.getAttribute("height")).toBe("600");
      expect(img?.getAttribute("loading")).toBe("lazy");
    }
  });

  // **Validates: Requirements 2.5**
  it("shows PLAYERS_TEXT in the foot of every card", () => {
    const root = render(GAMES);

    expect(PLAYERS_TEXT).toBe("Up to 8 players");
    for (const card of cards(root)) {
      expect(card.querySelector(".foot .players")?.textContent).toBe(PLAYERS_TEXT);
    }
  });

  // **Validates: Requirements 2.2, 2.3**
  it("renders a live card as an <a> whose href is the entry's href, with a Play pill", () => {
    const root = render(GAMES);

    const live = cards(root)[0];
    expect(live.tagName).toBe("A");
    expect(live.classList.contains("card-live")).toBe(true);
    expect(live.getAttribute("href")).toBe("/spirit-board/");
    expect(live.querySelector(".foot .play")?.textContent).toBe(PLAY_TEXT);
    expect(PLAY_TEXT).toBe("Play");
  });

  // **Validates: Requirements 2.4, 6.2**
  it("renders a coming-soon card with the text Coming soon, no link, no href and no tabindex", () => {
    const root = render([
      { id: "later", name: "Later Game", line: "Not yet", image: "/tiles/later.jpg", status: "coming-soon" },
    ]);

    const soon = cards(root)[0];
    expect(soon.tagName).toBe("DIV");
    expect(soon.classList.contains("card-soon")).toBe(true);
    expect(soon.querySelector(".foot .status")?.textContent).toBe(COMING_SOON);
    expect(COMING_SOON).toBe("Coming soon");
    expect(soon.querySelector("a")).toBeNull();
    expect(soon.hasAttribute("href")).toBe(false);
    expect(soon.hasAttribute("tabindex")).toBe(false);
    expect(soon.getAttribute("aria-disabled")).toBe("true");
    expect(soon.querySelector(".play")).toBeNull();
  });

  // **Validates: Requirements 4.3**
  it("renders a live entry with no href as coming-soon", () => {
    const root = render([
      { id: "no-link", name: "No Link", line: "Has no href", image: "/tiles/no-link.jpg", status: "live" },
    ]);

    const card = cards(root)[0];
    expect(card.tagName).toBe("DIV");
    expect(card.classList.contains("card-soon")).toBe(true);
    expect(card.querySelector("a")).toBeNull();
    expect(card.hasAttribute("href")).toBe(false);
    expect(card.hasAttribute("tabindex")).toBe(false);
    expect(card.querySelector(".foot .status")?.textContent).toBe(COMING_SOON);
  });

  // **Validates: Requirements 1.4**
  it("renders the Ghost Run Live_Tile as an <a> with href /ghost-run/", () => {
    const root = render(GAMES);

    const ghost = cardNamed(root, "Ghost Run");
    expect(ghost).toBeDefined();
    expect(ghost?.tagName).toBe("A");
    expect(ghost?.classList.contains("card-live")).toBe(true);
    expect(ghost?.getAttribute("href")).toBe("/ghost-run/");
  });

  // **Validates: Requirements 2.4**
  it("renders no Coming_Soon_Tile for Ghost Run", () => {
    const root = render(GAMES);

    const ghost = cardNamed(root, "Ghost Run");
    expect(ghost?.classList.contains("card-soon")).not.toBe(true);
    expect(ghost?.textContent).not.toContain("Coming soon");
  });

  // **Validates: Requirements 2.1, 2.4**
  it("renders a fourth entry added to the list as a fourth card, with no other code change", () => {
    const fourGames: GameEntry[] = [
      ...GAMES,
      { id: "third", name: "Third Game", line: "A test entry", image: "/tiles/third.jpg", status: "coming-soon" },
      { id: "fourth", name: "Fourth Game", line: "A test entry", image: "/tiles/fourth.jpg", status: "coming-soon" },
    ];
    expect(fourGames).toHaveLength(GAMES.length + 2);
    const root = render(fourGames);

    const rendered = cards(root);
    expect(rendered).toHaveLength(GAMES.length + 2);
    expect(rendered[rendered.length - 1].querySelector("h2")?.textContent).toBe("Fourth Game");
    expect(rendered[rendered.length - 1].textContent).toContain("Coming soon");
  });

  // **Validates: Requirements 4.1**
  it("ends with p.fun-tip whose bold lead is For the most fun:", () => {
    const root = render(GAMES);

    const last = root.lastElementChild as HTMLElement;
    expect(last.tagName).toBe("P");
    expect(last.classList.contains("fun-tip")).toBe(true);
    expect(last.querySelector("b")?.textContent).toBe(FUN_TIP_LEAD);
    expect(FUN_TIP_LEAD).toBe("For the most fun:");
  });
});
