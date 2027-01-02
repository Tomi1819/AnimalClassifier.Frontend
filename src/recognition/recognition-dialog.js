import { closingOnBack } from "../shared/close-on-back.js";
import { formatDate } from "../shared/format.js";
import { svgIcon } from "../shared/icons.js";
import { focusRecognition } from "./recognition-mark.js";
import { createRecognitionView } from "./recognition-view.js";
import { createSeries } from "./series.js";
import { createSeriesNav } from "./series-nav.js";
import { onSwipe } from "./swipe.js";

const CLOSE_LABEL = "Close";

// What the arrow keys do, unless the focus is somewhere they mean something
// else: a field, or a video, which they wind.
const KEY_STEPS = { ArrowLeft: -1, ArrowRight: 1 };
const USES_ARROW_KEYS = "input, select, textarea, video";

// How long the user has to stay on a recognition they moved to before the
// backend is asked what it found and earned.
const LINES_DELAY_MS = 250;

// Built on first use and kept, so that the pages carry no markup for it and
// only one dialog is ever added to the document.
let dialog = null;

/**
 * Shows one of the signed-in user's recognitions in full over the page, as
 * `createRecognitionView` draws it, until the user closes it with its button,
 * with Escape, by clicking beside it, or with Back. From there they can move
 * on to the others of the list it is in, with the arrows beside the image, the
 * arrow keys or a swipe.
 *
 * It is a modal dialog, so the keyboard stays inside it while it is open, and
 * the browser returns focus to whatever opened it once it closes. When the
 * page has drawn that again in the meantime, such as to show the feedback
 * given in the dialog, the focus goes to what took its place, which the page
 * marks for the recognition with `markRecognition`. When the user has moved
 * on, it goes to what is marked for the one they ended on.
 *
 * The callbacks are called with whichever recognition the change is to, which
 * need not be the one the dialog was opened for.
 *
 * @param recognition as `fromRecognition` in `src/shared/history.js` gives it.
 * @param list the list the page shows it in, as `createSeries` takes one. Left
 *   out, there is nowhere to move on to.
 * @param onFeedbackChange called with the recognition once the user gives,
 *   changes or withdraws their feedback on it, which is then its `feedback`,
 *   so that the page can show the change wherever else it shows it.
 * @param onPlaceChange called with the recognition once the user sets, changes
 *   or removes where they found it, which is then its `place`.
 * @param onNoteChange called with the recognition once the user writes, changes
 *   or removes their note, which is then its `note`.
 * @param onDeleted called with the recognition once the user has deleted it,
 *   when the dialog has closed, so that the page can take it away.
 */
export function showRecognition(
  recognition,
  {
    list = { recognitions: [recognition] },
    onFeedbackChange = () => {},
    onPlaceChange = () => {},
    onNoteChange = () => {},
    onDeleted = () => {},
  } = {},
) {
  dialog ??= build();
  dialog.show(recognition, list, { onFeedbackChange, onPlaceChange, onNoteChange, onDeleted });
}

function build() {
  // The page that opened it last, which it reports to, the recognition it
  // opened it for and the one shown now, and the place of that one in the
  // page's list, while the dialog is open.
  let page = {};
  let openedId = null;
  let shownId = null;
  let series = null;

  const element = document.createElement("dialog");
  element.className = "recognition-dialog";

  // A dialog form closes the dialog on submit, so the button needs no handler
  // of its own.
  element.innerHTML = `
    <form method="dialog">
      <button class="recognition-dialog__close">
        ${svgIcon("close", "recognition-dialog__close-icon")}
      </button>
    </form>
    <div class="recognition-dialog__body"></div>
  `;
  element.querySelector(".recognition-dialog__close").setAttribute("aria-label", CLOSE_LABEL);
  const body = element.querySelector(".recognition-dialog__body");

  const view = createRecognitionView({
    onFeedbackChange: (recognition) => page.onFeedbackChange(recognition),
    onPlaceChange: (recognition) => page.onPlaceChange(recognition),
    onNoteChange: (recognition) => page.onNoteChange(recognition),
    onDeleted: (recognition) => {
      element.close();
      page.onDeleted(recognition);
    },
  });
  body.append(view.element);

  const nav = createSeriesNav({ onMove: move });
  view.media.append(nav.element);
  onSwipe(view.media, move);

  function display(recognition, options) {
    shownId = recognition.id;
    // A video's animal heading is hidden, so the dialog names the
    // recognition itself.
    element.setAttribute("aria-label", `The ${recognition.animal} recognised ${formatDate(recognition.date)}`);
    view.show(recognition, { animate: false, ...options });
    nav.show(series, recognition.animal);
    body.scrollTop = 0;
    preload(series.beside(1));
    preload(series.beside(-1));
  }

  async function move(step) {
    if (!series?.canMove(step)) {
      return;
    }

    const moved = series;
    const recognition = await moved.move(step);

    // The user has closed the dialog while the page's list was turned.
    if (series !== moved) {
      return;
    }

    if (!recognition) {
      nav.showFailure();
      return;
    }

    display(recognition, { linesDelay: LINES_DELAY_MS });

    // It was in what the recognition before had, such as its feedback.
    if (!element.contains(document.activeElement)) {
      nav.focus(step);
    }
  }

  // On the document, as the focus is on nothing in the dialog once the user
  // has clicked on its text.
  document.addEventListener("keydown", (event) => {
    const step = KEY_STEPS[event.key];

    if (step && isOnTop(element) && !hasModifier(event) && !event.target.closest?.(USES_ARROW_KEYS)) {
      event.preventDefault();
      move(step);
    }
  });

  // The dialog has no padding of its own, so a click lands on it only beside
  // the box, on the backdrop.
  element.addEventListener("click", (event) => {
    if (event.target === element) {
      element.close();
    }
  });

  // However it closes, a video in it stops, as it would otherwise still be
  // heard, and the lines still on their way are dropped.
  element.addEventListener("close", () => {
    view.hide();
    series = null;

    if (shownId !== openedId || isFocusLost(element)) {
      focusRecognition(shownId);
    }
  });

  document.body.append(element);
  const open = closingOnBack(element);

  return {
    show: (recognition, list, callbacks) => {
      page = callbacks;
      openedId = recognition.id;
      series = createSeries(recognition, list);
      open();
      display(recognition);
    },
  };
}

// So that it is there at once when the user moves on to it. A video is left
// until then, as it is far larger.
function preload(recognition) {
  if (recognition?.type === "image") {
    new Image().src = recognition.url;
  }
}

// Whether no other dialog is open over it, such as the one to write a note in.
function isOnTop(dialogElement) {
  const open = document.querySelectorAll("dialog[open]");
  return open.length === 1 && open[0] === dialogElement;
}

// Alt and an arrow key is the browser's own Back and Forward.
function hasModifier({ altKey, ctrlKey, metaKey, shiftKey }) {
  return altKey || ctrlKey || metaKey || shiftKey;
}

// Whether the browser found nothing to return the focus to, as what opened
// the dialog has left the page. The focus is then on the page itself, or still
// in the dialog, which is no longer shown.
function isFocusLost(dialogElement) {
  const focused = document.activeElement;
  return !focused || focused === document.body || dialogElement.contains(focused);
}
