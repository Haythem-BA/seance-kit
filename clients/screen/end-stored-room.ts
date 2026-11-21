// The sessionStorage key and the shape of a stored Screen room. Kept apart from
// shell.ts so the Picker can read the same key without importing the Screen shell.

export const STORE_KEY = "seance-screen";

export type StoredRoom = {
  tok: string; // Screen_Token
  room: string; // Room_Code
  game: string; // Game_Id: "spirit-board", "ghost-run" or "demo"
};
