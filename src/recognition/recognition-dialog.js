import { closingOnBack } from "../shared/close-on-back.js";
import { formatDate } from "../shared/format.js";
import { svgIcon } from "../shared/icons.js";
import { focusRecognition } from "./recognition-mark.js";
import { createRecognitionView } from "./recognition-view.js";

const CLOSE_LABEL = "Close";

// Built on first use and kept, so that the pages carry no markup for it and
// only one dialog is ever added to the document.
let dialog = null;

/**
 * Shows one of the signed-in user's recognitions in full over the page, as
 * `createRecognitionView` draws it, until the user closes it with its button,
 * with Escape, by clicking beside it, or with Back.
 *
 * It is a modal dialog, so the keyboard stays inside it while it is open, and
 * the browser returns focus to whatever opened it once it closes. When the
 * page has drawn that again in the meantime, such as to show the feedback
 * given in the dialog, the focus goes to what took its place, which the page
 * marks for the recognition with `markRecognition`.
 *
 * @param recognition as `fromRecognition` in `src/shared/history.js` gives it.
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
    onFeedbackChange = () => {},
    onPlaceChange = () => {},
    onNoteChange = () => {},
    onDeleted = () => {},
  } = {},
) {
  dialog ??= build();
  dialog.show(recognition, { onFeedbackChange, onPlaceChange, onNoteChange, onDeleted });
}

function build() {
  // The page that opened it last, which it reports to, and the recognition it
  // opened it for.
  let page = {};
  let shownId = null;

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

    if (isFocusLost(element)) {
      focusRecognition(shownId);
    }
  });

  document.body.append(element);
  const open = closingOnBack(element);

  return {
    show: (recognition, callbacks) => {
      page = callbacks;
      shownId = recognition.id;
      // A video's animal heading is hidden, so the dialog names the
      // recognition itself.
      element.setAttribute("aria-label", `The ${recognition.animal} recognised ${formatDate(recognition.date)}`);
      view.show(recognition, { animate: false });
      open();
      body.scrollTop = 0;
    },
  };
}

// Whether the browser found nothing to return the focus to, as what opened
// the dialog has left the page. The focus is then on the page itself, or still
// in the dialog, which is no longer shown.
function isFocusLost(dialogElement) {
  const focused = document.activeElement;
  return !focused || focused === document.body || dialogElement.contains(focused);
}
