import { createFeedbackPanel } from "../feedback/feedback-panel.js";
import { formatDate } from "../shared/format.js";
import { initAchievementNote } from "../recognition/achievement-note.js";
import { initCollectionNote } from "../recognition/collection-note.js";
import { renderVideoBreakdown } from "../recognition/video-breakdown.js";

const LOW_CONFIDENCE_THRESHOLD = 0.5;
const HIGH_CONFIDENCE_THRESHOLD = 0.75;

/**
 * The card at the top of the dashboard that shows a recognition: the image or
 * video, what the model made of it, what it did for the user's collection and
 * what it earned them, and for an image, what the user says of that.
 *
 * @param onFeedbackChange called with the recognition once the user gives,
 *   changes or withdraws their feedback on it, which is then its `feedback`.
 * @param onDelete called with the recognition shown when the user asks to
 *   delete it. Deleting it is the caller's to do, as is hiding the card after.
 * @returns `show(recognition, { animate })`, `hide()` and
 *   `isShowing(recognitionId)`. A result that has just arrived is shown
 *   animated; one loaded back from the history appears settled, as it is not
 *   new.
 */
export function initResultCard({ onFeedbackChange = () => {}, onDelete = () => {} } = {}) {
  const card = collectCardElements();
  const notes = [initCollectionNote(card.collectionSlot), initAchievementNote(card.achievementSlot)];
  let shown = null;

  const showNotes = (recognition) => notes.forEach((note) => note.show(recognition));

  const isShowing = (recognitionId) => shown?.id === recognitionId;

  // What the user says of the animal decides whether it is found, and so what
  // it earns them, so the lines are asked for again, unless the user has moved
  // on to another recognition while the feedback was sent.
  const onChange = (recognition) => {
    onFeedbackChange(recognition);

    if (isShowing(recognition.id)) {
      showNotes(recognition);
    }
  };

  card.deleteButton.addEventListener("click", () => onDelete(shown));

  return {
    show: (recognition, options) => {
      shown = recognition;
      render(card, recognition, { ...options, onFeedbackChange: onChange });
      showNotes(recognition);
    },
    isShowing,
    hide: () => {
      shown = null;
      card.section.hidden = true;
      card.video.pause();
      card.videoStatsSlot.replaceChildren();
      card.feedbackSlot.replaceChildren();
      notes.forEach((note) => note.hide());
    },
  };
}

function collectCardElements() {
  return {
    section: document.getElementById("resultSection"),
    image: document.getElementById("resultImage"),
    video: document.getElementById("resultVideo"),
    predictedLabel: document.getElementById("predictedLabel"),
    dateRecognized: document.getElementById("dateRecognized"),
    predictionScore: document.getElementById("predictionScore"),
    confidenceBlock: document.getElementById("confidenceBlock"),
    confidenceFill: document.getElementById("confidenceFill"),
    lowConfidenceMessage: document.getElementById("lowConfidenceMessage"),
    videoStatsSlot: document.getElementById("videoStatsSlot"),
    collectionSlot: document.getElementById("collectionSlot"),
    achievementSlot: document.getElementById("achievementSlot"),
    feedbackSlot: document.getElementById("feedbackSlot"),
    deleteButton: document.getElementById("deleteRecognition"),
  };
}

function render(card, recognition, { animate, onFeedbackChange }) {
  const isVideo = recognition.type === "video";

  // Hiding a video does not stop it, and it would still be heard.
  card.video.pause();
  card.image.hidden = isVideo;
  card.video.hidden = !isVideo;
  (isVideo ? card.video : card.image).src = recognition.url;

  card.dateRecognized.textContent = formatDate(recognition.date);
  card.videoStatsSlot.replaceChildren();

  if (isVideo) {
    // A video has no single prediction, so the animal heading and the
    // accuracy meter give way to the per-animal breakdown.
    card.predictedLabel.hidden = true;
    card.confidenceBlock.hidden = true;
    card.lowConfidenceMessage.hidden = true;
    renderVideoBreakdown(card.videoStatsSlot, recognition, animate);
  } else {
    renderPrediction(card, recognition, animate);
  }

  renderFeedback(card, recognition, onFeedbackChange);
  card.section.hidden = false;
}

// Only an image's recognition takes feedback, as a video's names only the
// animal seen in it most.
function renderFeedback(card, recognition, onFeedbackChange) {
  card.feedbackSlot.replaceChildren();

  if (recognition.type !== "image") {
    return;
  }

  card.feedbackSlot.append(
    createFeedbackPanel(recognition, {
      // The recognition is the history's own, so the change reaches its card
      // there, and shows again if the user comes back to it.
      onChange: (feedback) => {
        recognition.feedback = feedback;
        onFeedbackChange(recognition);
      },
    }),
  );
}

function renderPrediction(card, recognition, animate) {
  card.predictedLabel.textContent = recognition.animal;
  card.predictedLabel.hidden = false;

  // Recognitions stored before the score was recorded have none, so the meter
  // is left out rather than reporting them as a confident failure.
  const hasScore = recognition.score > 0;
  card.confidenceBlock.hidden = !hasScore;
  card.lowConfidenceMessage.hidden =
    !hasScore || recognition.score >= LOW_CONFIDENCE_THRESHOLD;

  if (!hasScore) {
    return;
  }

  const percentage = recognition.score * 100;
  card.confidenceBlock.className = `confidence ${confidenceVariant(recognition.score)}`;
  card.predictionScore.textContent = `${percentage.toFixed(2)}%`;

  if (!animate) {
    card.confidenceFill.style.width = `${percentage}%`;
    return;
  }

  // Restarting from zero on the next frame lets the width transition run,
  // rather than the bar jumping straight to its new length.
  card.confidenceFill.style.width = "0%";
  requestAnimationFrame(() => {
    card.confidenceFill.style.width = `${percentage}%`;
  });
}

function confidenceVariant(score) {
  if (score >= HIGH_CONFIDENCE_THRESHOLD) {
    return "confidence--high";
  }

  return score >= LOW_CONFIDENCE_THRESHOLD ? "confidence--medium" : "confidence--low";
}
