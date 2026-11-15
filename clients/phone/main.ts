import { createDemoController } from "./demo-controller.ts";
import type { DemoController } from "./demo-controller.ts";
import { startPhoneShell } from "./shell.ts";
import type { PhoneShellParts } from "./shell.ts";

/** The kit demo game: one Demo_Controller per join, with its four inputs. */
function createDemoGame(parts: PhoneShellParts): { dispose(): void } {
  const { doc, win, link, view, grants, feedback, soundStatus, now, setTimer, signal } = parts;
  let controller: DemoController | null = null;

  function disposeController(): void {
    controller?.dispose();
    controller = null;
  }

  const cancel = link.on((ev) => {
    switch (ev.e) {
      case "joined":
        disposeController();
        controller = createDemoController({
          doc,
          win,
          player: { name: ev.name, slot: ev.slot },
          grants,
          now,
          setTimer,
          link,
          feedback,
          soundStatus,
        });
        view.replaceChildren(controller.element);
        return;
      case "delay":
        controller?.showDelay(ev.ms);
        return;
      case "private":
      case "broadcast":
        if (controller?.command(ev.e, ev.p) === "signal") signal();
        return;
      case "status":
        if (ev.status === "joining" || ev.status === "reconnecting") disposeController();
        return;
      case "ended":
        disposeController();
        return;
      default:
        return;
    }
  });

  return {
    dispose() {
      cancel();
      disposeController();
    },
  };
}

startPhoneShell({ doc: document, win: window, createGame: createDemoGame });
