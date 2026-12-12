// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import dashboardPage from "../../pages/dashboard.html?raw";
import { createFeedbackPanel } from "../feedback/feedback-panel.js";
import { initRecognitionNote } from "./recognition-note.js";
import { initResultCard } from "./result-card.js";

vi.mock("../feedback/feedback-panel.js", () => ({ createFeedbackPanel: vi.fn() }));
vi.mock("./recognition-note.js", () => ({ initRecognitionNote: vi.fn() }));

const IMAGE = { id: 1, type: "image", url: "/badger", animal: "badger", score: 0.9 };
const VIDEO = { id: 3, type: "video", url: "/fox", animal: "fox", framesProcessed: 12 };

let note;
let pause;

beforeEach(() => {
  document.body.innerHTML = dashboardPage;

  note = { show: vi.fn(), hide: vi.fn() };
  initRecognitionNote.mockReturnValue(note);
  createFeedbackPanel.mockImplementation(() => document.createElement("div"));

  // jsdom plays nothing, so it has no pause of its own.
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe("initResultCard", () => {
  // A hidden video plays on, and would still be heard.
  it("stops the video when an image takes its place", () => {
    const card = initResultCard();
    card.show(VIDEO);
    pause.mockClear();

    card.show(IMAGE);

    expect(pause).toHaveBeenCalled();
  });

  it("stops the video when the card is hidden", () => {
    const card = initResultCard();
    card.show(VIDEO);
    pause.mockClear();

    card.hide();

    expect(pause).toHaveBeenCalled();
  });
});
