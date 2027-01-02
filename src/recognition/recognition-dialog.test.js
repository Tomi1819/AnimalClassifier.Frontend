// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installDialogMethods } from "../test-support/dialog.js";
import { markRecognition } from "./recognition-mark.js";
import { createRecognitionView } from "./recognition-view.js";

vi.mock("./recognition-view.js", () => ({ createRecognitionView: vi.fn() }));

const IMAGE = { id: 1, type: "image", url: "/badger", animal: "badger", date: "2026-12-20T10:15:00Z" };
const OTHER_IMAGE = { id: 2, type: "image", url: "/otter", animal: "otter", date: "2026-12-21T16:40:00Z" };

const VIDEO = { id: 3, type: "video", url: "/fox", animal: "fox", date: "2026-12-22T08:00:00Z" };
const LIST = { recognitions: [IMAGE, OTHER_IMAGE, VIDEO] };

const dialog = () => document.querySelector("dialog.recognition-dialog");

function addButton(recognitionId) {
  const button = document.createElement("button");
  if (recognitionId !== undefined) {
    markRecognition(button, recognitionId);
  }

  document.body.append(button);
  return button;
}

const arrow = (label) => dialog().querySelector(`[aria-label="${label}"]`);
const count = () => dialog().querySelector("[aria-live]").textContent;
const shown = () => view.show.mock.lastCall[0];
const settle = () => new Promise((resolve) => setTimeout(resolve));

async function press(key, { target = document.activeElement, ...options } = {}) {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
  await settle();
}

let view;
let viewOptions;
let showRecognition;

beforeEach(async () => {
  installDialogMethods();
  document.body.innerHTML = "";

  view = {
    element: document.createElement("div"),
    media: document.createElement("div"),
    show: vi.fn(),
    hide: vi.fn(),
  };
  view.element.append(view.media);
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

describe("moving on from a recognition", () => {
  it("is not offered for one without a list", () => {
    showRecognition(IMAGE);

    expect(arrow("Next").closest("[hidden]")).not.toBeNull();
  });

  it("shows the next one, in the same dialog and the same history entry", async () => {
    showRecognition(IMAGE, { list: LIST });
    const entries = window.history.length;
    expect(count()).toBe("badger, 1 of 3");

    arrow("Next").click();
    await settle();

    expect(shown()).toBe(OTHER_IMAGE);
    expect(count()).toBe("otter, 2 of 3");
    expect(dialog().getAttribute("aria-label")).toContain("otter");
    expect(window.history.length).toBe(entries);
  });

  it("stops at either end, keeping the focus on an arrow", async () => {
    showRecognition(OTHER_IMAGE, { list: LIST });
    arrow("Next").focus();

    arrow("Next").click();
    await settle();

    expect(shown()).toBe(VIDEO);
    expect(arrow("Next").disabled).toBe(true);
    expect(document.activeElement).toBe(arrow("Previous"));

    view.show.mockClear();
    await press("ArrowRight");
    expect(view.show).not.toHaveBeenCalled();
  });

  it("follows the arrow keys", async () => {
    showRecognition(IMAGE, { list: LIST });

    await press("ArrowRight");
    expect(shown()).toBe(OTHER_IMAGE);

    await press("ArrowLeft");
    expect(shown()).toBe(IMAGE);
  });

  it.each(["input", "textarea", "video"])("leaves the arrow keys to %s", async (tag) => {
    showRecognition(IMAGE, { list: LIST });
    const field = document.createElement(tag);
    view.element.append(field);

    await press("ArrowRight", { target: field });

    expect(shown()).toBe(IMAGE);
  });

  it("leaves the arrow keys to the browser with Alt, and to a dialog opened over it", async () => {
    showRecognition(IMAGE, { list: LIST });
    await press("ArrowRight", { altKey: true });
    expect(shown()).toBe(IMAGE);

    const over = document.createElement("dialog");
    document.body.append(over);
    over.showModal();
    await press("ArrowRight");
    expect(shown()).toBe(IMAGE);
  });

  it("does not follow the arrow keys once closed", async () => {
    showRecognition(IMAGE, { list: LIST });
    dialog().close();
    view.show.mockClear();

    await press("ArrowRight");

    expect(view.show).not.toHaveBeenCalled();
  });

  it("keeps the focus in the dialog when what had it goes", async () => {
    showRecognition(IMAGE, { list: LIST });
    const button = document.createElement("button");
    view.element.append(button);
    button.focus();
    view.show.mockImplementation(() => button.remove());

    await press("ArrowRight");

    expect(document.activeElement).toBe(arrow("Next"));
  });

  it("returns the focus to what stands for the one the user ended on", async () => {
    const opener = addButton(IMAGE.id);
    const ended = addButton(OTHER_IMAGE.id);
    opener.focus();
    showRecognition(IMAGE, { list: LIST });

    await press("ArrowRight");
    opener.focus();
    dialog().close();

    expect(document.activeElement).toBe(ended);
  });

  it("says when the rest of the list could not be loaded", async () => {
    const list = { recognitions: [IMAGE], page: 1, pageSize: 1, totalCount: 2, turnTo: async () => null };
    showRecognition(IMAGE, { list });

    await press("ArrowRight");

    expect(shown()).toBe(IMAGE);
    expect(count()).toContain("Could not load more");
    expect(arrow("Next").disabled).toBe(false);
  });

  it("shows nothing more when closed while the page is turned", async () => {
    const turned = Promise.withResolvers();
    const list = { recognitions: [IMAGE], page: 1, pageSize: 1, totalCount: 2, turnTo: () => turned.promise };
    showRecognition(IMAGE, { list });
    arrow("Next").click();

    dialog().close();
    view.show.mockClear();
    turned.resolve({ ...list, recognitions: [OTHER_IMAGE], page: 2 });
    await settle();

    expect(view.show).not.toHaveBeenCalled();
  });
});
