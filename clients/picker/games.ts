export type GameStatus = "live" | "coming-soon";

export type GameEntry = {
  id: string;
  name: string;
  line: string;
  image: string; // "/tiles/<id>.jpg", a file in clients/public/tiles/
  status: GameStatus;
  href?: string; // only for "live"
};

export const GAMES: readonly GameEntry[] = [
  {
    id: "spirit-board",
    name: "Spirit Board",
    line: "Spell the word together",
    image: "/tiles/spirit-board.jpg",
    status: "live",
    href: "/spirit-board/",
  },
  {
    id: "ghost-run",
    name: "Ghost Run",
    line: "Jump together, escape the Shroud",
    image: "/tiles/ghost-run.jpg",
    status: "live",
    href: "/ghost-run/",
  },
  {
    id: "haunted-canvas",
    name: "Haunted Canvas",
    line: "Paint one picture together",
    image: "/tiles/haunted-canvas.jpg",
    status: "live",
    href: "/haunted-canvas/",
  },
];
