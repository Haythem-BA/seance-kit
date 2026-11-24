/** The line above the Ready_Steps list. */
export const READY_LEAD = "Get ready to haunt!";

/** The three things to check before the Start_Tap. Icons are emoji, so no file is needed. */
export const READY_STEPS: readonly { icon: string; title: string; detail: string }[] = [
  { icon: "🔔", title: "Silent mode off", detail: "Silent mode mutes sounds and buzzes." },
  { icon: "🔊", title: "Volume up", detail: "The spirits talk through your phone." },
  { icon: "📱", title: "Allow motion", detail: "Tap Allow when your phone asks." },
];

/**
 * The Ready_Steps block for the phone's Start_View. Inline styles only, so the games'
 * look files and the shared shell need no new stylesheet. Colours follow the page's
 * text colour through `currentColor`.
 */
export function renderReadySteps(doc: Document): HTMLElement {
  const root = doc.createElement("div");
  root.className = "ready-steps";
  root.style.cssText =
    "width: 100%; max-width: 360px; margin: 8px auto 16px; font: inherit; color: inherit; text-align: left; box-sizing: border-box";

  const lead = doc.createElement("p");
  lead.textContent = READY_LEAD;
  lead.style.cssText = "margin: 0 0 10px; font-weight: 700; font-size: 1.15em; text-align: center";

  const list = doc.createElement("ul");
  list.style.cssText = "list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px";

  for (const step of READY_STEPS) {
    const item = doc.createElement("li");
    item.style.cssText =
      "display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; background: color-mix(in srgb, currentColor 10%, transparent); overflow-wrap: anywhere; min-width: 0";

    const icon = doc.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = step.icon;
    icon.style.cssText = "flex: none; font-size: 1.5em; line-height: 1";

    const text = doc.createElement("span");
    text.style.cssText = "display: flex; flex-direction: column; min-width: 0";

    const title = doc.createElement("b");
    title.textContent = step.title;

    const detail = doc.createElement("span");
    detail.textContent = step.detail;
    detail.style.cssText = "opacity: 0.8; font-size: 0.85em";

    text.append(title, detail);
    item.append(icon, text);
    list.append(item);
  }

  root.append(lead, list);
  return root;
}
