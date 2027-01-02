import { createFeedbackPanel } from "../feedback/feedback-panel.js";
import { createNotePanel } from "../note/note-panel.js";
import { createPlacePanel } from "../place/place-panel.js";
import { hideMessage, showError } from "../shared/feedback.js";
import { formatDate } from "../shared/format.js";
import { showImage } from "../shared/image-viewer.js";
import { animalSearchPage } from "../shared/pages.js";
import { initAchievementNote } from "./achievement-note.js";
import { initCollectionNote } from "./collection-note.js";
import { deleteAfterAsking } from "./deletion.js";
import { renderVideoBreakdown } from "./video-breakdown.js";

const LOW_CONFIDENCE_THRESHOLD = 0.5;
const HIGH_CONFIDENCE_THRESHOLD = 0.75;

const LOADING_CLASS = "is-loading";

/**
 * One recognition shown in full: the image or video, what the model made of
 * it, where the user found the animal, their note, what it did for their
 * collection and what it earned them, and for an image, what the user says of
 * that.
 *
 * @param onFeedbackChange called with the recognition once the user gives,
 *   changes or withdraws their feedback on it, which is then its `feedback`.
 * @param onPlaceChange called with the recognition once the user sets, changes
 *   or removes where they found it, which is then its `place`.
 * @param onNoteChange called with the recognition once the user writes, changes
 *   or removes their note, which is then its `note`.
 * @param onDeleted called with the recognition once the user has deleted it,
 *   which the view asks before doing. Hiding the view after is the caller's,
 *   as is taking the recognition off the page.
 * @returns `element`, the view to place on the page, and `media`, the part of
 *   it that holds the image or video, with `show(recognition, { animate,
 *   linesDelay })`, `hide()` and `isShowing(recognitionId)`. A result that has
 *   just arrived is shown animated; one loaded back appears settled, as it is
 *   not new. `linesDelay` is how many milliseconds to wait before asking the
 *   backend for the lines on the collection and the achievements, so that one
 *   the user only passes by on the way to another is not asked about.
 */
export function createRecognitionView({
  onFeedbackChange = () => {},
  onPlaceChange = () => {},
  onNoteChange = () => {},
  onDeleted = () => {},
} = {}) {
  const view = build();
  const lines = [initCollectionNote(view.collectionSlot), initAchievementNote(view.achievementSlot)];
  let shown = null;

  let waitingLines;
  const showLines = (recognition, delay = 0) => {
    clearTimeout(waitingLines);

    if (delay === 0) {
      lines.forEach((line) => line.show(recognition));
      return;
    }

    // Those of the recognition shown before do not wait with it.
    lines.forEach((line) => line.hide());
    waitingLines = setTimeout(() => showLines(recognition), delay);
  };

  const isShowing = (recognitionId) => shown?.id === recognitionId;

  // What the user says of the animal decides whether it is found, and so what
  // it earns them, so the lines are asked for again, unless the user has moved
  // on to another recognition while the feedback was sent.
  const onChange = (recognition) => {
    onFeedbackChange(recognition);

    if (isShowing(recognition.id)) {
      showLines(recognition);
    }
  };

  // A failure is said in the view, unless the user has moved on from the
  // recognition meanwhile. A second press while one is under way is ignored,
  // as it would ask to delete what is already going.
  let deleting = false;
  // The image is shown cropped to the space it has, so it opens whole, as
  // large as the window allows.
  view.zoomButton.addEventListener("click", () => showImage(view.image.src, shown.animal));

  for (const settled of ["load", "error"]) {
    view.image.addEventListener(settled, () => view.image.classList.remove(LOADING_CLASS));
  }

  view.deleteButton.addEventListener("click", async () => {
    if (deleting) {
      return;
    }

    const recognition = shown;
    deleting = true;
    hideMessage(view.status);

    try {
      if (await deleteAfterAsking(recognition)) {
        onDeleted(recognition);
      }
    } catch (error) {
      console.error("Could not delete the recognition:", error);
      if (isShowing(recognition.id)) {
        showError(view.status, error.message);
      }
    } finally {
      deleting = false;
    }
  });

  return {
    element: view.root,
    media: view.media,
    show: (recognition, { animate, linesDelay } = {}) => {
      const isAnother = !isShowing(recognition.id);
      shown = recognition;
      render(view, recognition, { animate, isAnother, onFeedbackChange: onChange, onPlaceChange, onNoteChange });
      showLines(recognition, linesDelay);
    },
    isShowing,
    hide: () => {
      shown = null;
      clearTimeout(waitingLines);
      view.video.pause();
      view.videoStatsSlot.replaceChildren();
      view.placeSlot.replaceChildren();
      view.noteSlot.replaceChildren();
      view.feedbackSlot.replaceChildren();
      lines.forEach((line) => line.hide());
    },
  };
}

function build() {
  const root = document.createElement("div");
  root.className = "recognition-view";

  root.innerHTML = `
    <div data-part="media" class="recognition-view__media">
      <!-- The button names the image, so the image itself stays silent. -->
      <button data-part="zoom" class="recognition-view__zoom" type="button" hidden>
        <img data-part="image" src="" alt="" />
      </button>
      <video data-part="video" controls hidden>
        Your browser does not support the video tag.
      </video>
    </div>

    <div class="recognition-view__details">
      <div class="recognition-view__head">
        <p class="eyebrow">Recognition result</p>
        <button data-part="delete" class="btn-ghost btn-ghost--danger" type="button">
          Delete
        </button>
      </div>
      <p data-part="status" class="message" hidden></p>
      <h2 data-part="animal" class="recognition-view__animal"></h2>

      <div data-part="confidence" class="confidence">
        <div class="confidence__head">
          <span class="confidence__label">Prediction accuracy</span>
          <span data-part="score" class="confidence__value"></span>
        </div>
        <div class="confidence__track">
          <div data-part="fill" class="confidence__fill"></div>
        </div>
      </div>

      <p class="recognition-view__date">
        Recognised <time data-part="date"></time>
      </p>

      <!-- Where the user found the animal, or a way to say so. -->
      <div data-part="place"></div>

      <!-- What the user wrote down about it, or a way to. -->
      <div data-part="note"></div>

      <p data-part="low-confidence" class="callout" hidden>
        The model is not confident in this classification. Try another file.
      </p>

      <!-- What the recognition did for the user's collection, which changes
           with what they say of it below, so it is announced. -->
      <div data-part="collection" aria-live="polite"></div>

      <!-- What the recognition earned the user, which changes the same way,
           so it is announced too. -->
      <div data-part="achievement" aria-live="polite"></div>

      <!-- An image's recognition asks here whether the model was right. -->
      <div data-part="feedback"></div>

      <!-- The search shows the user's other images of the animal, but no
           videos, so only an image's recognition leads there. -->
      <p data-part="more" class="recognition-view__more" hidden>
        <a data-part="more-link"></a>
      </p>
    </div>

    <!-- A video's frame and animal breakdown. -->
    <div data-part="video-stats" class="recognition-view__extras"></div>
  `;

  const part = (name) => root.querySelector(`[data-part="${name}"]`);

  return {
    root,
    media: part("media"),
    zoomButton: part("zoom"),
    image: part("image"),
    video: part("video"),
    deleteButton: part("delete"),
    status: part("status"),
    predictedLabel: part("animal"),
    confidenceBlock: part("confidence"),
    predictionScore: part("score"),
    confidenceFill: part("fill"),
    dateRecognized: part("date"),
    placeSlot: part("place"),
    noteSlot: part("note"),
    lowConfidenceMessage: part("low-confidence"),
    collectionSlot: part("collection"),
    achievementSlot: part("achievement"),
    feedbackSlot: part("feedback"),
    more: part("more"),
    moreLink: part("more-link"),
    videoStatsSlot: part("video-stats"),
  };
}

function render(view, recognition, { animate, isAnother, onFeedbackChange, onPlaceChange, onNoteChange }) {
  const isVideo = recognition.type === "video";

  // Hiding a video does not stop it, and it would still be heard.
  view.video.pause();
  view.zoomButton.hidden = isVideo;
  view.video.hidden = !isVideo;
  (isVideo ? view.video : view.image).src = recognition.url;
  // The browser shows the image before until this one arrives, which would be
  // under the wrong name.
  if (isAnother) {
    view.image.classList.toggle(LOADING_CLASS, !isVideo && !view.image.complete);
  }

  view.dateRecognized.textContent = formatDate(recognition.date);
  view.videoStatsSlot.replaceChildren();
  // Of the recognition shown before.
  hideMessage(view.status);

  view.more.hidden = isVideo;

  if (isVideo) {
    // A video has no single prediction, so the animal heading and the
    // accuracy meter give way to the per-animal breakdown.
    view.predictedLabel.hidden = true;
    view.confidenceBlock.hidden = true;
    view.lowConfidenceMessage.hidden = true;
    renderVideoBreakdown(view.videoStatsSlot, recognition, animate);
  } else {
    renderPrediction(view, recognition, animate);
  }

  renderPlace(view, recognition, onPlaceChange);
  renderNote(view, recognition, onNoteChange);
  renderFeedback(view, recognition, onFeedbackChange);
}

function renderPlace(view, recognition, onPlaceChange) {
  view.placeSlot.replaceChildren(
    createPlacePanel(recognition, {
      // Kept on the page's own recognition, as its feedback is below.
      onChange: (place) => {
        recognition.place = place;
        onPlaceChange(recognition);
      },
    }),
  );
}

function renderNote(view, recognition, onNoteChange) {
  view.noteSlot.replaceChildren(
    createNotePanel(recognition, {
      // Kept on the page's own recognition, as its place is above.
      onChange: (note) => {
        recognition.note = note;
        onNoteChange(recognition);
      },
    }),
  );
}

// Only an image's recognition takes feedback, as a video's names only the
// animal seen in it most.
function renderFeedback(view, recognition, onFeedbackChange) {
  view.feedbackSlot.replaceChildren();

  if (recognition.type !== "image") {
    return;
  }

  view.feedbackSlot.append(
    createFeedbackPanel(recognition, {
      // The recognition is the page's own, so the change reaches wherever
      // else the page shows it, and shows again if the user comes back to it.
      onChange: (feedback) => {
        recognition.feedback = feedback;
        onFeedbackChange(recognition);
      },
    }),
  );
}

function renderPrediction(view, recognition, animate) {
  view.zoomButton.setAttribute("aria-label", `View the image of the ${recognition.animal} full size`);
  view.moreLink.href = animalSearchPage(recognition.animal);
  view.moreLink.textContent = `See all your ${recognition.animal} images`;
  view.predictedLabel.textContent = recognition.animal;
  view.predictedLabel.hidden = false;

  // Recognitions stored before the score was recorded have none, so the meter
  // is left out rather than reporting them as a confident failure.
  const hasScore = recognition.score > 0;
  view.confidenceBlock.hidden = !hasScore;
  view.lowConfidenceMessage.hidden =
    !hasScore || recognition.score >= LOW_CONFIDENCE_THRESHOLD;

  if (!hasScore) {
    return;
  }

  const percentage = recognition.score * 100;
  view.confidenceBlock.className = `confidence ${confidenceVariant(recognition.score)}`;
  view.predictionScore.textContent = `${percentage.toFixed(2)}%`;

  if (!animate) {
    view.confidenceFill.style.width = `${percentage}%`;
    return;
  }

  // Restarting from zero on the next frame lets the width transition run,
  // rather than the bar jumping straight to its new length.
  view.confidenceFill.style.width = "0%";
  requestAnimationFrame(() => {
    view.confidenceFill.style.width = `${percentage}%`;
  });
}

function confidenceVariant(score) {
  if (score >= HIGH_CONFIDENCE_THRESHOLD) {
    return "confidence--high";
  }

  return score >= LOW_CONFIDENCE_THRESHOLD ? "confidence--medium" : "confidence--low";
}
