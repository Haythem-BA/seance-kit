import type { GameEntry } from "./games.ts";

const TITLE = "SÉANCE KIT";
const COMING_SOON = "Coming soon";

// Draws the title and one card per game into `root`, in list order.
// Live entries with an href become links. Every other entry (coming-soon,
// or live with no href) becomes a plain box with no link and no tab stop.
export function renderPicker(
  doc: Document,
  root: HTMLElement,
  games: readonly GameEntry[],
): void {
  const title = doc.createElement("h1");
  title.className = "title";
  title.textContent = TITLE;

  const cards = games.map((game) => renderCard(doc, game));
  root.replaceChildren(title, ...cards);
}

function renderCard(doc: Document, game: GameEntry): HTMLElement {
  const isLive = game.status === "live" && game.href !== undefined;

  let card: HTMLElement;
  if (isLive) {
    const link = doc.createElement("a");
    link.className = "card card-live";
    link.setAttribute("href", game.href as string);
    card = link;
  } else {
    const box = doc.createElement("div");
    box.className = "card card-soon";
    box.setAttribute("aria-disabled", "true");
    card = box;
  }

  const picture = doc.createElement("span");
  picture.className = "picture";
  picture.innerHTML = game.picture;
  const svg = picture.querySelector("svg");
  if (svg !== null) svg.setAttribute("aria-hidden", "true");

  const name = doc.createElement("h2");
  name.textContent = game.name;

  const line = doc.createElement("p");
  line.className = "line";
  line.textContent = game.line;

  card.append(picture, name, line);

  if (!isLive) {
    const label = doc.createElement("p");
    label.className = "status";
    label.textContent = COMING_SOON;
    card.append(label);
  }

  return card;
}
