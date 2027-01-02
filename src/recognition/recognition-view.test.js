// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFeedbackPanel } from "../feedback/feedback-panel.js";
import { createNotePanel } from "../note/note-panel.js";
import { createPlacePanel } from "../place/place-panel.js";
import { showImage } from "../shared/image-viewer.js";
import { deleteAfterAsking } from "./deletion.js";
import { initRecognitionNote } from "./recognition-note.js";
import { createRecognitionView } from "./recognition-view.js";

vi.mock("../feedback/feedback-panel.js", () => ({ createFeedbackPanel: vi.fn() }));
vi.mock("../note/note-panel.js", () => ({ createNotePanel: vi.fn() }));
vi.mock("../place/place-panel.js", () => ({ createPlacePanel: vi.fn() }));
vi.mock("../shared/image-viewer.js", () => ({ showImage: vi.fn() }));
vi.mock("./deletion.js", () => ({ deleteAfterAsking: vi.fn() }));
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
  createPlacePanel.mockImplementation(() => document.createElement("div"));
  createNotePanel.mockImplementation(() => document.createElement("div"));

  // jsdom plays nothing, so it has no pause of its own.
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

// Answers the feedback given in the panel that was drawn nth.
function answerFeedback(nth, feedback) {
  createFeedbackPanel.mock.calls[nth][1].onChange(feedback);
}

const deleteButton = (view) =>
  [...view.element.querySelectorAll("button")].find((button) => button.textContent.trim() === "Delete");

const errorMessage = (view) => view.element.querySelector('[role="alert"]');

const zoomButton = (view) => view.element.querySelector('[aria-label*="full size"]');

describe("createRecognitionView", () => {
  it("hides the image until it has loaded, as the one before would show under its name", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(false);
    const view = createRecognitionView();
    const image = view.media.querySelector("img");

    view.show(IMAGE, {});
    expect(image.classList).toContain("is-loading");

    image.dispatchEvent(new Event("load"));
    expect(image.classList).not.toContain("is-loading");
  });

  // Such as the result card, drawn again once feedback is given.
  it("does not blink when the recognition it shows is drawn again", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(false);
    const view = createRecognitionView();
    const image = view.media.querySelector("img");
    view.show(IMAGE, {});
    image.dispatchEvent(new Event("load"));

    view.show({ ...IMAGE, url: "/badger-again" }, {});

    expect(image.classList).not.toContain("is-loading");
  });

  it("asks about the one the user stays on, not those they pass by", () => {
    vi.useFakeTimers();
    const view = createRecognitionView();

    view.show(IMAGE, { linesDelay: 250 });
    vi.advanceTimersByTime(100);
    view.show(OTHER_IMAGE, { linesDelay: 250 });
    expect(note.hide).toHaveBeenCalled();
    vi.advanceTimersByTime(250);

    const asked = note.show.mock.calls.map(([recognition]) => recognition);
    expect(new Set(asked)).toEqual(new Set([OTHER_IMAGE]));
    vi.useRealTimers();
  });

  it("asks about nothing once hidden", () => {
    vi.useFakeTimers();
    const view = createRecognitionView();
    view.show(IMAGE, { linesDelay: 250 });

    view.hide();
    vi.advanceTimersByTime(250);

    expect(note.show).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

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

describe("deleting from createRecognitionView", () => {
  it("tells the page once the recognition shown is deleted", async () => {
    deleteAfterAsking.mockResolvedValue(true);
    const onDeleted = vi.fn();
    const view = createRecognitionView({ onDeleted });
    view.show(IMAGE);

    deleteButton(view).click();

    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledWith(IMAGE));
    expect(deleteAfterAsking).toHaveBeenCalledWith(IMAGE);
  });

  it("tells the page nothing when the user does not agree", async () => {
    const asked = Promise.withResolvers();
    deleteAfterAsking.mockImplementation(() => {
      asked.resolve();
      return Promise.resolve(false);
    });
    const onDeleted = vi.fn();
    const view = createRecognitionView({ onDeleted });
    view.show(IMAGE);

    deleteButton(view).click();
    await asked.promise;
    await new Promise((resolve) => setTimeout(resolve));

    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("says why the recognition could not be deleted, until another is shown", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    deleteAfterAsking.mockRejectedValue(new Error("Cannot reach the server."));
    const view = createRecognitionView();
    view.show(IMAGE);

    deleteButton(view).click();

    await vi.waitFor(() => expect(errorMessage(view)?.textContent).toBe("Cannot reach the server."));
    view.show(OTHER_IMAGE);
    expect(errorMessage(view).hidden).toBe(true);
  });

  it("says nothing of a failure once the user has moved on to another recognition", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const deletion = Promise.withResolvers();
    deleteAfterAsking.mockReturnValue(deletion.promise);
    const view = createRecognitionView();
    view.show(IMAGE);

    deleteButton(view).click();
    view.show(OTHER_IMAGE);
    deletion.reject(new Error("Cannot reach the server."));
    await new Promise((resolve) => setTimeout(resolve));

    expect(errorMessage(view)).toBeNull();
  });

  it("asks only once when pressed again while deleting", async () => {
    const deletion = Promise.withResolvers();
    let asked = 0;
    deleteAfterAsking.mockImplementation(() => {
      asked += 1;
      return deletion.promise;
    });
    const view = createRecognitionView();
    view.show(IMAGE);

    deleteButton(view).click();
    deleteButton(view).click();
    deletion.resolve(false);
    await deletion.promise;

    expect(asked).toBe(1);
  });
});

describe("the image in createRecognitionView", () => {
  it("opens full size when pressed", () => {
    const view = createRecognitionView();
    view.show(IMAGE);

    zoomButton(view).click();

    expect(showImage).toHaveBeenCalledWith(expect.stringContaining(IMAGE.url), IMAGE.animal);
  });

  it("names the animal it shows", () => {
    const view = createRecognitionView();
    view.show(IMAGE);

    expect(zoomButton(view).getAttribute("aria-label")).toBe("View the image of the badger full size");
  });

  it("gives way to the video for a video", () => {
    const view = createRecognitionView();
    view.show(IMAGE);
    view.show(VIDEO);

    expect(zoomButton(view).hidden).toBe(true);
    expect(view.element.querySelector("video").hidden).toBe(false);
  });
});

describe.each([
  ["place", createPlacePanel, "onPlaceChange", { latitude: 42.6977, longitude: 23.3219 }],
  ["note", createNotePanel, "onNoteChange", "Behind the shed."],
])("the %s in createRecognitionView", (name, createPanel, callback, changed) => {
  const panelDrawn = () => createPanel.mock.results.at(-1).value;

  // Unlike the feedback, which only an image takes.
  it.each([
    ["an image", IMAGE],
    ["a video", VIDEO],
  ])("is shown for %s", (_, recognition) => {
    const view = createRecognitionView();
    view.show(recognition);

    expect(createPanel).toHaveBeenLastCalledWith(recognition, expect.anything());
    expect(view.element.contains(panelDrawn())).toBe(true);
  });

  it("is kept on the recognition once changed, and the page is told", () => {
    const recognition = { ...IMAGE };
    const onChange = vi.fn();
    const view = createRecognitionView({ [callback]: onChange });
    view.show(recognition);

    createPanel.mock.lastCall[1].onChange(changed);

    expect(recognition[name]).toEqual(changed);
    expect(onChange).toHaveBeenCalledWith(recognition);
  });

  it("goes when the view is hidden", () => {
    const view = createRecognitionView();
    view.show(IMAGE);

    view.hide();

    expect(view.element.contains(panelDrawn())).toBe(false);
  });
});

describe("the link in createRecognitionView", () => {
  const more = (view) => view.element.querySelector(".recognition-view__more");
  const link = (view) => more(view).querySelector("a");

  it("leads to the user's other images of the animal", () => {
    const view = createRecognitionView();
    view.show(IMAGE);

    expect(link(view).getAttribute("href")).toBe("/pages/search.html?q=badger");
    expect(link(view).textContent).toBe("See all your badger images");
    expect(more(view).hidden).toBe(false);
  });

  // The search finds images alone.
  it("is left out for a video", () => {
    const view = createRecognitionView();
    view.show(VIDEO);

    expect(more(view).hidden).toBe(true);
  });
});
