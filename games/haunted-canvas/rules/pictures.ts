// The Picture_List of Haunted Canvas, in Choice order. Choice index = Picture index.
// Each `d` is SVG path data in a 0 0 120 120 box, copied from the mockup P_PhoneVote.
// This file imports nothing.

export type Picture = { id: string; name: string; d: string; dashed: boolean };

export const PICTURES: readonly Picture[] = [
  { id: "pumpkin", name: "Pumpkin", dashed: false, d: "M56 30 V16 H64 V30 M60 30 C40 22 14 30 12 66 C10 98 34 110 60 106 C86 110 110 98 108 66 C106 30 80 22 60 30 Z M38 56 H50 L44 68 Z M70 56 H82 L76 68 Z M36 80 L44 90 L52 80 L60 90 L68 80 L76 90 L84 80" },
  { id: "ghost", name: "Ghost", dashed: false, d: "M32 104 V52 C32 24 88 24 88 52 V104 L79 96 L70 104 L60 96 L50 104 L41 96 Z M43 56 a5 7 0 1 0 10 0 a5 7 0 1 0 -10 0 M67 56 a5 7 0 1 0 10 0 a5 7 0 1 0 -10 0 M54 76 a6 8 0 1 0 12 0 a6 8 0 1 0 -12 0" },
  { id: "bat", name: "Bat", dashed: false, d: "M52 64 a8 14 0 1 0 16 0 a8 14 0 1 0 -16 0 M54 52 L55 40 L60 48 L65 40 L66 52 M52 60 C40 46 22 46 8 54 C16 58 18 64 16 72 C24 66 30 68 34 76 C38 68 46 68 52 72 M68 60 C80 46 98 46 112 54 C104 58 102 64 104 72 C96 66 90 68 86 76 C82 68 74 68 68 72" },
  { id: "house", name: "Haunted House", dashed: false, d: "M16 108 V62 L42 40 L68 62 V108 Z M68 108 V50 L85 22 L102 50 V108 M34 108 V86 H50 V108 M76 60 H94 V74 H76 Z M28 62 H40 V72 H28 Z M8 108 H112 M16 22 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0" },
  { id: "cat", name: "Black Cat", dashed: false, d: "M44 108 C34 108 30 96 34 84 C38 72 40 62 44 54 L40 32 L53 44 C57 42 63 42 67 44 L80 32 L76 54 C80 62 82 72 86 84 C90 96 86 108 76 108 Z M86 100 C102 100 108 86 98 76 M50 56 L56 58 M64 58 L70 56 M58 64 L60 66 L62 64" },
  { id: "hat", name: "Witch Hat", dashed: false, d: "M12 96 a48 10 0 1 0 96 0 a48 10 0 1 0 -96 0 M34 92 C44 70 52 40 72 16 C70 30 76 40 88 46 C80 56 82 74 86 92 M36 84 C52 90 70 90 84 84 M54 80 H66 V90 H54 Z" },
  { id: "blank", name: "Blank", dashed: true, d: "M20 16 H100 V104 H20 Z" },
];
