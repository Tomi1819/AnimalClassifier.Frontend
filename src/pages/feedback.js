import { getFeedback } from "../api/feedback.js";
import { createFeedbackPanel } from "../feedback/feedback-panel.js";
import { showRecognition } from "../recognition/recognition-dialog.js";
import { markRecognition } from "../recognition/recognition-mark.js";
import { createElement } from "../shared/dom.js";
import { hideMessage, showError } from "../shared/feedback.js";
import { formatDate } from "../shared/format.js";
import { fromRecognition } from "../shared/history.js";
import { trackLatest } from "../shared/latest.js";
import { initPage, PAGE_ACCESS } from "../shared/page.js";
import { renderPager } from "../shared/pager.js";

// The page of feedback on screen, which withdrawing one, changing one in full
// or deleting its recognition reloads.
let feedbackPage = 1;

const startFeedbackRequest = trackLatest();

if (initPage(PAGE_ACCESS.SIGNED_IN)) {
  await showFeedback(collectPageElements(), 1);
}

function collectPageElements() {
  return {
    status: document.getElementById("feedbackStatus"),
    empty: document.getElementById("feedbackEmpty"),
    list: document.getElementById("feedbackList"),
    pager: document.getElementById("feedbackPager"),
  };
}

// Answers with the list as the recognition dialog moves through it, or with null
// when it could not be loaded, or has been asked for again since. Going past
// either end of the page on screen turns it, so that the page is at the same
// place once the dialog closes.
async function showFeedback(page, pageNumber) {
  const isLatest = startFeedbackRequest();
  let result;

  try {
    result = await getFeedback(pageNumber);
  } catch (error) {
    if (!isLatest()) {
      return null;
    }

    console.error("Could not load the feedback:", error);
    showError(page.status, error.message);
    return null;
  }

  if (!isLatest()) {
    return null;
  }

  // Withdrawing the last feedback on a page leaves it empty, so the one
  // before it is shown instead.
  if (result.items.length === 0 && pageNumber > 1) {
    return showFeedback(page, pageNumber - 1);
  }

  // Of a page that could not be loaded before this one.
  hideMessage(page.status);

  feedbackPage = pageNumber;
  const list = {
    recognitions: result.items.map(fromRecognition),
    page: pageNumber,
    pageSize: result.pageSize,
    totalCount: result.totalCount,
    turnTo: (next) => showFeedback(page, next),
  };
  page.list.replaceChildren(...list.recognitions.map((recognition) => createItem(page, recognition, list)));
  page.empty.hidden = result.totalCount > 0;
  page.pager.hidden = result.totalCount <= result.pageSize;
  renderPager(page.pager, result, (next) => showFeedback(page, next));

  return list;
}

function createItem(page, recognition, list) {
  const { id, url, animal, date, score, feedback } = recognition;
  const reload = () => showFeedback(page, feedbackPage);

  const image = document.createElement("img");
  image.className = "feedback-item__image";
  image.src = url;
  image.alt = "";

  // The whole recognition, where it can also be deleted.
  const open = createElement("button", "feedback-item__open");
  open.type = "button";
  open.setAttribute("aria-label", `Show the ${animal} recognised ${formatDate(date)}`);
  open.append(image);
  open.addEventListener("click", () =>
    showRecognition(recognition, { list, onFeedbackChange: reload, onDeleted: reload }),
  );

  const body = createElement("div", "feedback-item__body");
  body.append(
    createElement("h3", "feedback-item__animal", animal),
    createElement("p", "feedback-item__meta", `Recognised ${formatDate(date)} · ${Math.round(score * 100)}% sure`),
    createFeedbackPanel(
      { id, feedback },
      {
        onChange: (changed) => {
          // So that the recognition opens in full with it.
          recognition.feedback = changed;

          // A withdrawn feedback has nothing left to show here.
          if (!changed) {
            reload();
          }
        },
      },
    ),
  );

  const entry = createElement("li", "feedback-item");
  entry.append(open, body);
  // The list is drawn again after a change in full, which the focus finds its
  // way back to by it.
  markRecognition(entry, id);
  return entry;
}
