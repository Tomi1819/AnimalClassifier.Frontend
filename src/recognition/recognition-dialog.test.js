// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installDialogMethods } from "../test-support/dialog.js";
import { markRecognition } from "./recognition-mark.js";
import { createRecognitionView } from "./recognition-view.js";

vi.mock("./recognition-view.js", () => ({ createRecognitionView: vi.fn() }));

const IMAGE = { id: 1, type: "image", url: "/badger", animal: "badger", date: "2026-12-20T10:15:00Z" };
const OTHER_IMAGE = { id: 2, type: "image", url: "/otter", animal: "otter", date: "2026-12-21T16:40:00Z" };

const dialog = () => document.querySelector("dialog.recognition-dialog");

function addButton(recognitionId) {
  const button = document.createElement("button");
  if (recognitionId !== undefined) {
    markRecognition(button, recognitionId);
  }

  document.body.append(button);
  return button;
}

let view;
let viewOptions;
let showRecognition;

beforeEach(async () => {
  installDialogMethods();
  document.body.innerHTML = "";

  view = { element: document.createElement("div"), show: vi.fn(), hide: vi.fn() };
  createRecognitionView.mockImplementation((options) => {
    viewOptions = options;
    return view;
  });

  // A fresh module each time, as it keeps the one dialog it builds.
  vi.resetModules();
  ({ showRecognition } = await import("./recognition-dialog.js"));
});

describe("showRecognition", () => {
  it("shows the recognition, settled, in a modal dialog named after it", () => {
    showRecognition(IMAGE);

    expect(dialog().open).toBe(true);
    expect(dialog().contains(view.element)).toBe(true);
    expect(view.show).toHaveBeenCalledWith(IMAGE, { animate: false });
    expect(dialog().getAttribute("aria-label")).toContain("badger");
  });

  it("builds only one dialog, whatever it shows", () => {
    showRecognition(IMAGE);
    dialog().close();
    showRecognition(OTHER_IMAGE);

    expect(document.querySelectorAll("dialog")).toHaveLength(1);
    expect(view.show).toHaveBeenLastCalledWith(OTHER_IMAGE, { animate: false });
  });

  // A video in it would otherwise still be heard.
  it("stops what it shows once closed", () => {
    showRecognition(IMAGE);

    dialog().close();

    expect(view.hide).toHaveBeenCalled();
  });

  it("closes when clicked beside it, and not when clicked inside", () => {
    showRecognition(IMAGE);

    view.element.click();
    expect(dialog().open).toBe(true);

    dialog().click();
    expect(dialog().open).toBe(false);
  });

  it.each([
    ["the feedback", "onFeedbackChange"],
    ["the place", "onPlaceChange"],
    ["the note", "onNoteChange"],
  ])("tells only the page that opened it last of a change to %s", (_, callback) => {
    const first = vi.fn();
    const second = vi.fn();
    showRecognition(IMAGE, { [callback]: first });
    dialog().close();
    showRecognition(OTHER_IMAGE, { [callback]: second });

    viewOptions[callback](OTHER_IMAGE);

    expect(second).toHaveBeenCalledWith(OTHER_IMAGE);
    expect(first).not.toHaveBeenCalled();
  });

  // Such as a history entry drawn again to show the feedback given.
  it("returns the focus to what the page drew in place of what opened it", () => {
    const opener = addButton(IMAGE.id);
    opener.focus();
    showRecognition(IMAGE);
    const redrawn = document.createElement("button");
    markRecognition(redrawn, IMAGE.id);
    opener.replaceWith(redrawn);

    dialog().close();

    expect(document.activeElement).toBe(redrawn);
  });

  it("leaves the focus where the browser returned it", () => {
    const opener = addButton();
    addButton(IMAGE.id);
    opener.focus();
    showRecognition(IMAGE);

    dialog().close();

    expect(document.activeElement).toBe(opener);
  });

  it("closes before telling the page that the recognition was deleted", () => {
    let openWhenTold;
    showRecognition(IMAGE, { onDeleted: () => (openWhenTold = dialog().open) });

    viewOptions.onDeleted(IMAGE);

    expect(openWhenTold).toBe(false);
  });
});
