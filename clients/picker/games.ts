export type GameStatus = "live" | "coming-soon";

export type GameEntry = {
  id: string;
  name: string;
  line: string;
  picture: string; // inline SVG markup, written in this file
  status: GameStatus;
  href?: string; // only for "live"
};

export const GAMES: readonly GameEntry[] = [
  {
    id: "spirit-board",
    name: "Spirit Board",
    line: "Spell the word together",
    picture:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#d9b86a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="32" r="22" stroke="#a8833f"/><path d="M32 22 L37 36 L27 36 Z"/><path d="M12 40 L16 38"/><path d="M52 40 L48 38"/><path d="M32 54 L32 50"/></svg>',
    status: "live",
    href: "/spirit-board/",
  },
  {
    id: "ghost-run",
    name: "Ghost Run",
    line: "Jump together, escape the Shroud",
    picture:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#d9b86a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 56 V28 A16 16 0 0 1 48 28 V56 L42 51 L37 56 L32 51 L27 56 L22 51 Z"/><circle cx="26" cy="32" r="2.5" stroke="#a8833f"/><circle cx="38" cy="32" r="2.5" stroke="#a8833f"/></svg>',
    status: "live",
    href: "/ghost-run/",
  },
  {
    id: "haunted-canvas",
    name: "Haunted Canvas",
    line: "Paint one picture together",
    picture:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#d9b86a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M32 10 C16 10 10 22 10 34 C10 46 20 54 30 52 C36 51 36 46 33 42 C30 38 34 34 40 34 H46 C52 34 54 30 54 24 C54 16 44 10 32 10 Z"/><circle cx="20" cy="30" r="3" stroke="#a8833f"/><circle cx="30" cy="22" r="3" stroke="#a8833f"/><circle cx="42" cy="22" r="3" stroke="#a8833f"/></svg>',
    status: "live",
    href: "/haunted-canvas/",
  },
];
