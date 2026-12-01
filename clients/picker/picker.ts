import type { GameEntry } from "./games.ts";

export const TITLE = "Séance Kit";
export const TAG_TEXT = "Apps powered by motion and feedback, built with Kiro.";
export const SHELF_TEXT = "Pick a game";
export const PLAYERS_TEXT = "Up to 8 players";
export const PLAY_TEXT = "Play";
export const COMING_SOON = "Coming soon";
export const FUN_TIP_LEAD = "For the most fun:";
export const FUN_TIP_TEXT = " silent mode off, volume up, allow motion.";

// The small smiling ghost in the logo row. Viewbox 64 x 64.
const GHOST_SVG =
  '<svg aria-hidden="true" viewBox="0 0 64 64">' +
  '<path d="M12 58 V30 A20 20 0 0 1 52 30 V58 L45 52 L38 58 L32 52 L26 58 L19 52 Z" fill="#f4f0ff"/>' +
  '<circle cx="25" cy="31" r="3.5" fill="#2a1d4f"/>' +
  '<circle cx="39" cy="31" r="3.5" fill="#2a1d4f"/>' +
  '<path d="M26 39 Q32 45 38 39" fill="none" stroke="#2a1d4f" stroke-width="2.5" stroke-linecap="round"/>' +
  '<circle cx="20" cy="38" r="3" fill="#ff9bb5" opacity="0.7"/>' +
  '<circle cx="44" cy="38" r="3" fill="#ff9bb5" opacity="0.7"/>' +
  "</svg>";

// Draws the logo row, the shelf of Tiles and the Fun_Tip into `root`, in that order.
// Live entries with an href become links. Every other entry (coming-soon,
// or live with no href) becomes a plain box with no link and no tab stop.
export function renderPicker(
  doc: Document,
  root: HTMLElement,
  games: readonly GameEntry[],
): void {
  const logo = doc.createElement("header");
  logo.className = "logo";
  logo.innerHTML = GHOST_SVG;

  const heading = doc.createElement("div");
  const h1 = doc.createElement("h1");
  // TITLE is "Séance Kit": the word "Kit" gets its own span so the CSS can colour it.
  const kit = doc.createElement("span");
  kit.className = "kit";
  kit.textContent = "Kit";
  h1.append("Séance ", kit);

  const tag = doc.createElement("p");
  tag.className = "tag";
  tag.textContent = TAG_TEXT;
  heading.append(h1, tag);
  logo.append(heading);

  const shelfTitle = doc.createElement("p");
  shelfTitle.className = "shelf-title";
  shelfTitle.textContent = SHELF_TEXT;

  const shelf = doc.createElement("div");
  shelf.className = "shelf";
  shelf.append(...games.map((game) => renderTile(doc, game)));

  const funTip = doc.createElement("p");
  funTip.className = "fun-tip";
  const lead = doc.createElement("b");
  lead.textContent = FUN_TIP_LEAD;
  funTip.append(lead, FUN_TIP_TEXT);

  root.replaceChildren(logo, shelfTitle, shelf, funTip);
}

function renderTile(doc: Document, game: GameEntry): HTMLElement {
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

  const image = doc.createElement("img");
  image.className = "picture";
  image.setAttribute("src", game.image);
  image.setAttribute("alt", "");
  image.setAttribute("width", "600");
  image.setAttribute("height", "600");
  image.setAttribute("loading", "lazy");

  const body = doc.createElement("div");
  body.className = "body";
  const name = doc.createElement("h2");
  name.textContent = game.name;
  const line = doc.createElement("p");
  line.className = "line";
  line.textContent = game.line;
  body.append(name, line);

  const foot = doc.createElement("div");
  foot.className = "foot";
  const players = doc.createElement("span");
  players.className = "players";
  players.textContent = PLAYERS_TEXT;
  foot.append(players);

  if (isLive) {
    const play = doc.createElement("span");
    play.className = "play";
    play.textContent = PLAY_TEXT;
    foot.append(play);
  } else {
    const status = doc.createElement("span");
    status.className = "status";
    status.textContent = COMING_SOON;
    foot.append(status);
  }

  card.append(image, body, foot);
  return card;
}
