// The Settings_Sheet of the Haunted Canvas Game_Phone (Requirements 6.1 to 6.5): "Your brush" with
// the Speed and Size options, a preview dot and a "Done" button. It covers the Paint view. The
// sheet keeps the marks and the summary; the phone part owns the Brush and the Point_Input and
// reacts through the handlers. Labels go through textContent only.
import type { SpeedSetting } from "../../../kit/inputs/point.ts";
import { COLOURS, SIZES } from "../rules/brush.ts";

export type SettingsSheetHandlers = {
  /** A Speed option was tapped. The phone part passes it to point.setSpeed. */
  onSpeed(s: SpeedSetting): void;
  /** A Size option was tapped: the index into SIZES. */
  onSize(size: number): void;
  /** The sheet opened (true) or closed (false). Open means the down flag must be 0. */
  onOpenChange(open: boolean): void;
};

/** What the sheet shows when it opens. */
export type SettingsState = {
  speed: SpeedSetting;
  size: number; // index into SIZES
  colour: string; // the Brush colour as #rrggbb, for the preview dot
};

export type SettingsSheet = {
  /** The overlay. It is hidden while the sheet is closed. */
  element: HTMLElement;
  /** True while the sheet is open. */
  readonly open: boolean;
  /** Opens the sheet with the given state and reports it through onOpenChange. */
  show(state: SettingsState): void;
  /** Closes the sheet and reports it through onOpenChange. */
  hide(): void;
};

const SPEEDS: readonly { id: SpeedSetting; name: string }[] = [
  { id: "slow", name: "Slow" },
  { id: "normal", name: "Normal" },
  { id: "fast", name: "Fast" },
];
const TITLE_TEXT = "Your brush";
const SPEED_HINT = "How far your dot moves when you turn the phone.";
const DONE_TEXT = "Done";

export function createSettingsSheet(doc: Document, handlers: SettingsSheetHandlers): SettingsSheet {
  const element = doc.createElement("div");
  element.className = "hc-sheet-dim";
  element.hidden = true;

  const dialog = doc.createElement("div");
  dialog.className = "hc-sheet";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "hc-sheet-title");

  // The handle is decoration only, so screen readers skip it.
  const handle = doc.createElement("div");
  handle.className = "hc-sheet-handle";
  handle.setAttribute("aria-hidden", "true");

  // Head row: the preview box with the dot, then the text block with the title over the summary.
  const head = doc.createElement("div");
  head.className = "hc-sheet-head";
  const preview = doc.createElement("div");
  preview.className = "hc-sheet-preview";
  const dot = doc.createElement("div");
  dot.className = "hc-sheet-dot";
  preview.append(dot);

  const headText = doc.createElement("div");
  headText.className = "hc-sheet-head-text";
  const title = doc.createElement("h2");
  title.className = "hc-sheet-title";
  title.id = "hc-sheet-title";
  title.textContent = TITLE_TEXT;
  const summary = doc.createElement("p");
  summary.className = "hc-sheet-summary";
  headText.append(title, summary);
  head.append(preview, headText);

  // Speed group: Slow, Normal, Fast, then the hint.
  const speedGroup = doc.createElement("div");
  speedGroup.className = "hc-sheet-group";
  speedGroup.setAttribute("role", "group");
  speedGroup.setAttribute("aria-label", "Speed");
  const speedLabel = doc.createElement("p");
  speedLabel.className = "hc-sheet-label";
  speedLabel.textContent = "Speed";
  const speedOptions = doc.createElement("div");
  speedOptions.className = "hc-sheet-options";
  const speedHint = doc.createElement("p");
  speedHint.className = "hc-sheet-hint";
  speedHint.textContent = SPEED_HINT;
  speedGroup.append(speedLabel, speedOptions, speedHint);

  // Size group: Small, Medium, Big.
  const sizeGroup = doc.createElement("div");
  sizeGroup.className = "hc-sheet-group";
  sizeGroup.setAttribute("role", "group");
  sizeGroup.setAttribute("aria-label", "Size");
  const sizeLabel = doc.createElement("p");
  sizeLabel.className = "hc-sheet-label";
  sizeLabel.textContent = "Size";
  const sizeOptions = doc.createElement("div");
  sizeOptions.className = "hc-sheet-options";
  sizeGroup.append(sizeLabel, sizeOptions);

  const done = doc.createElement("button");
  done.type = "button";
  done.className = "hc-sheet-done";
  done.textContent = DONE_TEXT;

  dialog.append(handle, head, speedGroup, sizeGroup, done);
  element.append(dialog);

  let open = false;
  let speed: SpeedSetting = "normal";
  let size = 1;
  let colour: string = COLOURS[0].hex;

  // One button per option. A tap updates the sheet state and reports it through the handlers.
  const speedButtons = SPEEDS.map((option) => {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "hc-sheet-option";
    button.textContent = option.name;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      speed = option.id;
      render();
      handlers.onSpeed(option.id);
    });
    return { id: option.id, button };
  });
  speedOptions.append(...speedButtons.map((b) => b.button));

  // Each Size option has a dot of its phonePx in the Brush colour, before the name.
  const sizeButtons = SIZES.map((option, index) => {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "hc-sheet-option hc-sheet-option-size";
    const sizeDot = doc.createElement("span");
    sizeDot.className = "hc-sheet-option-dot";
    sizeDot.setAttribute("aria-hidden", "true");
    button.append(sizeDot, doc.createTextNode(option.name));
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      size = index;
      render();
      handlers.onSize(index);
    });
    return { button, sizeDot, phonePx: option.phonePx };
  });
  sizeOptions.append(...sizeButtons.map((b) => b.button));

  done.addEventListener("click", () => {
    hide();
  });

  // Marks the options, sets the summary text and sizes the preview dot.
  function render(): void {
    for (const { id, button } of speedButtons) {
      button.setAttribute("aria-pressed", id === speed ? "true" : "false");
    }
    sizeButtons.forEach(({ button, sizeDot, phonePx }, index) => {
      button.setAttribute("aria-pressed", index === size ? "true" : "false");
      sizeDot.style.width = `${phonePx}px`;
      sizeDot.style.height = `${phonePx}px`;
      sizeDot.style.background = colour;
    });
    const sizeOption = SIZES[size] ?? SIZES[0];
    const speedOption = SPEEDS.find((s) => s.id === speed) ?? SPEEDS[1];
    summary.textContent = `${sizeOption.name} brush · ${speedOption.name} speed`;
    const diameter = `${sizeOption.phonePx}px`;
    dot.style.width = diameter;
    dot.style.height = diameter;
    dot.style.background = colour;
  }

  function show(state: SettingsState): void {
    speed = state.speed;
    size = state.size;
    colour = state.colour;
    render();
    element.hidden = false;
    if (!open) {
      open = true;
      handlers.onOpenChange(true);
    }
  }

  function hide(): void {
    element.hidden = true;
    if (open) {
      open = false;
      handlers.onOpenChange(false);
    }
  }

  return {
    element,
    get open() {
      return open;
    },
    show,
    hide,
  };
}
