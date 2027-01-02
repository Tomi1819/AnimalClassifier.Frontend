import { clearHistory, getHistory } from "../api/recognitions.js";
import { initResultCard } from "../dashboard/result-card.js";
import { initUploadForms } from "../dashboard/upload-form.js";
import { deleteAfterAsking } from "../recognition/deletion.js";
import { showRecognition } from "../recognition/recognition-dialog.js";
import { findRecognition } from "../recognition/recognition-mark.js";
import { askToConfirm } from "../shared/confirm.js";
import { hideMessage, showError } from "../shared/feedback.js";
import { createHistoryCard, fromRecognition } from "../shared/history.js";
import { trackLatest } from "../shared/latest.js";
import { initPage, PAGE_ACCESS } from "../shared/page.js";
import { pageAfterRemovingOne, renderPager } from "../shared/pager.js";

// The page of the history on screen, and how long the whole history is, which
// an upload adds to. Until the history loads nothing is known of its pages,
// so an upload is only added to the top.
let shownHistory = { page: 1, pageSize: Infinity, totalCount: 0 };

// The recognitions on that page, in its order.
let shownRecognitions = [];

// The page last asked for, which may still be on its way. A deletion reloads
// it, as reloading the one on screen would drop it.
let requestedPage = 1;

const startHistoryRequest = trackLatest();

if (initPage(PAGE_ACCESS.SIGNED_IN)) {
  const page = collectPageElements();
  const resultCard = initResultCard({
    onFeedbackChange: (recognition) => replaceHistoryCard(page, resultCard, recognition),
    onPlaceChange: (recognition) => replaceHistoryCard(page, resultCard, recognition),
    onNoteChange: (recognition) => replaceHistoryCard(page, resultCard, recognition),
    onDeleted: (recognition) => removeEntry(page, resultCard, recognition),
  });

  initUploadForms({
    status: page.uploadStatus,
    onRecognised: (recognition) => addRecognition(page, resultCard, recognition),
  });
  initClearButton(page, resultCard);

  const [latest] = await showHistory(page, resultCard, 1);
  // A stored result is not new, so it appears settled rather than counting and
  // filling as though it had just been recognised.
  if (latest) {
    resultCard.show(latest, { animate: false });
  }
}

function collectPageElements() {
  return {
    uploadStatus: document.getElementById("uploadStatus"),
    historyStatus: document.getElementById("historyStatus"),
    historyList: document.getElementById("historyList"),
    historyEmpty: document.getElementById("historyEmpty"),
    historyPager: document.getElementById("historyPager"),
    clearHistory: document.getElementById("clearHistory"),
  };
}

/* -------------------------------------------------------------------------
   History

   The history lives on the server, so it is the same in every tab and on every
   device. An upload and a stored entry render through the same path, so the
   page looks the same whether the result has just arrived or was loaded back.
   Only the animations differ.
   ------------------------------------------------------------------------- */

// Answers with the recognitions it shows, most recent first, which are none
// when the history could not be loaded, or has been asked for again or cleared
// since.
async function showHistory(page, resultCard, pageNumber) {
  const isLatest = startHistoryRequest();
  requestedPage = pageNumber;
  let result;

  try {
    result = await getHistory(pageNumber);
  } catch (error) {
    if (!isLatest()) {
      return [];
    }

    requestedPage = shownHistory.page;
    console.error("Could not load the history:", error);
    showError(page.historyStatus, error.message);
    // Not being able to load the history does not make it empty.
    page.historyEmpty.hidden = true;
    return [];
  }

  if (!isLatest()) {
    return [];
  }

  hideMessage(page.historyStatus);

  shownRecognitions = result.items.map(fromRecognition);
  shownHistory = { page: result.page, pageSize: result.pageSize, totalCount: result.totalCount };
  page.historyList.replaceChildren(
    ...shownRecognitions.map((recognition) => createEntry(page, resultCard, recognition)),
  );
  renderHistoryPager(page, resultCard);
  renderHistoryControls(page);

  return shownRecognitions;
}

// The newest entry tops the first page, pushing its last one onto the next.
// Another page keeps its entries until it is turned.
function addRecognition(page, resultCard, recognition) {
  resultCard.show(recognition, { animate: true });

  shownHistory.totalCount += 1;
  if (shownHistory.page === 1) {
    shownRecognitions = [recognition, ...shownRecognitions].slice(0, shownHistory.pageSize);
    page.historyList.prepend(createEntry(page, resultCard, recognition));
    page.historyList.children[shownHistory.pageSize]?.remove();
  }

  renderHistoryPager(page, resultCard);
  renderHistoryControls(page);
}

function renderHistoryPager(page, resultCard) {
  page.historyPager.hidden = shownHistory.totalCount <= shownHistory.pageSize;
  renderPager(page.historyPager, shownHistory, (next) => showHistory(page, resultCard, next));
}

// Choosing an entry shows it in full over the page, which is where the user
// says whether the model was right about an older one, and can move on through
// the whole history. The result card keeps the latest.
function createEntry(page, resultCard, recognition) {
  return createHistoryCard(recognition, {
    onSelect: () =>
      showRecognition(recognition, {
        list: listHistory(page, resultCard),
        onFeedbackChange: (changed) => showChange(page, resultCard, changed),
        onPlaceChange: (changed) => showChange(page, resultCard, changed),
        onNoteChange: (changed) => showChange(page, resultCard, changed),
        onDeleted: (deleted) => removeEntry(page, resultCard, deleted),
      }),
    onDelete: () => deleteEntry(page, resultCard, recognition),
  });
}

// The history as the dialog moves through it. Going past either end of the page
// on screen turns it, so that the page is at the same place once it closes.
function listHistory(page, resultCard) {
  return {
    ...shownHistory,
    recognitions: shownRecognitions,
    turnTo: async (pageNumber) => {
      const recognitions = await showHistory(page, resultCard, pageNumber);
      return recognitions.length > 0 ? listHistory(page, resultCard) : null;
    },
  };
}

// What the user said in the dialog, of the animal or of where they found it,
// or noted there, reaches the result card too, when it shows the same
// recognition.
function showChange(page, resultCard, recognition) {
  replaceHistoryCard(page, resultCard, recognition);

  if (resultCard.isShowing(recognition.id)) {
    resultCard.show(recognition, { animate: false });
  }
}

// From the entry's own button in the history; the result card deletes what it
// shows itself, and says why if it could not.
async function deleteEntry(page, resultCard, recognition) {
  try {
    if (!(await deleteAfterAsking(recognition))) {
      return;
    }
  } catch (error) {
    console.error("Could not delete the recognition:", error);
    showError(page.uploadStatus, error.message);
    return;
  }

  await removeEntry(page, resultCard, recognition);
}

// The page is read again once an entry is deleted, so that one from the next
// page moves up into the gap.
async function removeEntry(page, resultCard, recognition) {
  // The upload's message, if any, was about the result shown.
  if (resultCard.isShowing(recognition.id)) {
    resultCard.hide();
    hideMessage(page.uploadStatus);
  }

  await showHistory(page, resultCard, pageAfterRemovingOne({ ...shownHistory, page: requestedPage }));
}

function replaceHistoryCard(page, resultCard, recognition) {
  const entry = findRecognition(recognition.id, page.historyList);
  entry?.replaceWith(createEntry(page, resultCard, recognition));
}

// The note in place of an empty history, or the button that empties it.
function renderHistoryControls(page) {
  const isEmpty = shownHistory.totalCount === 0;
  page.historyEmpty.hidden = !isEmpty;
  page.clearHistory.hidden = isEmpty;
}

// Asked first, as it takes in the whole history rather than the page shown,
// and says how it differs from deleting.
function initClearButton(page, resultCard) {
  page.clearHistory.addEventListener("click", async () => {
    const agreed = await askToConfirm(
      "Clear your whole history?",
      "Your recognitions leave this list and the search, and your notes on them and the places you saved are deleted. Your statistics, collection and achievements still count them. To remove one for good, delete it instead.",
    );

    if (!agreed) {
      return;
    }

    page.clearHistory.disabled = true;

    try {
      // The recognitions are kept on the server, where the statistics page
      // still counts them; this history and the search leave them out.
      await clearHistory();
    } catch (error) {
      console.error("Could not clear the history:", error);
      showError(page.uploadStatus, error.message);
      return;
    } finally {
      page.clearHistory.disabled = false;
    }

    // A page still on its way would fill the history again.
    startHistoryRequest();
    requestedPage = 1;
    shownHistory = { ...shownHistory, page: 1, totalCount: 0 };
    shownRecognitions = [];
    page.historyList.replaceChildren();
    renderHistoryPager(page, resultCard);
    renderHistoryControls(page);
    resultCard.hide();
    hideMessage(page.uploadStatus);
    hideMessage(page.historyStatus);
  });
}
