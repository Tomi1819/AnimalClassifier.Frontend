// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFeedbackPanel } from "../feedback/feedback-panel.js";
import { initRecognitionNote } from "./recognition-note.js";
import { createRecognitionView } from "./recognition-view.js";

vi.mock("../feedback/feedback-panel.js", () => ({ createFeedbackPanel: vi.fn() }));
vi.mock("./recognition-note.js", () => ({ initRecognitionNote: vi.fn() }));

const IMAGE = { id: 1, type: "image", url: "/badger", animal: "badger", score: 0.9 };
const OTHER_IMAGE = { id: 2, type: "image", url: "/otter", animal: "otter", score: 0.9 };
const VIDEO = { id: 3, type: "video", url: "/fox", animal: "fox", framesProcessed: 12 };

let note;
let pause;

beforeEach(() => {
  note = { show: vi.fn(), hide: vi.fn() };
  initRecognitionNote.mockReturnValue(note);
  createFeedbackPanel.mockImplementation(() => document.createElement("div"));

  // jsdom plays nothing, so it has no pause of its own.
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

// Answers the feedback given in the panel that was drawn nth.
function answerFeedback(nth, feedback) {
  createFeedbackPanel.mock.calls[nth][1].onChange(feedback);
}

describe("createRecognitionView", () => {
  // A hidden video plays on, and would still be heard.
  it("stops the video when an image takes its place", () => {
    const view = createRecognitionView();
    view.show(VIDEO);
    pause.mockClear();

    view.show(IMAGE);

    expect(pause).toHaveBeenCalled();
  });

  it("stops the video when the view is hidden", () => {
    const view = createRecognitionView();
    view.show(VIDEO);
    pause.mockClear();

    view.hide();

    expect(pause).toHaveBeenCalled();
  });

  it("asks for the notes again once feedback on the recognition shown changes", () => {
    const view = createRecognitionView();
    view.show(IMAGE);
    note.show.mockClear();

    answerFeedback(0, { verdict: "Correct" });

    expect(note.show).toHaveBeenCalledWith(expect.objectContaining({ id: IMAGE.id }));
  });

  it("leaves the notes alone when the feedback is on a recognition no longer shown", () => {
    const onFeedbackChange = vi.fn();
    const view = createRecognitionView({ onFeedbackChange });
    view.show(IMAGE);
    view.show(OTHER_IMAGE);
    note.show.mockClear();

    answerFeedback(0, { verdict: "Correct" });

    expect(note.show).not.toHaveBeenCalled();
    // Wherever else the page shows it, such as the history, still has to say
    // so.
    expect(onFeedbackChange).toHaveBeenCalledWith(expect.objectContaining({ id: IMAGE.id }));
  });

  it("leaves the notes alone when the view was hidden before the feedback was answered", () => {
    const view = createRecognitionView();
    view.show(IMAGE);
    view.hide();
    note.show.mockClear();

    answerFeedback(0, { verdict: "Correct" });

    expect(note.show).not.toHaveBeenCalled();
  });
});
