// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installDialogMethods } from "../test-support/dialog.js";

const { askToConfirm } = vi.hoisted(() => ({ askToConfirm: vi.fn() }));
vi.mock("../shared/confirm.js", () => ({ askToConfirm }));

const NOTE = "Behind the shed.";
const WRITTEN = "Sofia Zoo.\nIt slept the whole time.";
const OFFLINE = "Cannot reach the server.";

const dialog = () => document.querySelector("dialog.note-editor");
const part = (name) => dialog().querySelector(`[data-part="${name}"]`);
const write = (text) => (part("text").value = text);
const pressSave = () => part("save").click();
const settle = () => new Promise((resolve) => setTimeout(resolve));

// As a browser does before Escape closes a dialog, which it then does unless
// the page holds it off.
function pressEscape() {
  if (dialog().dispatchEvent(new Event("cancel", { cancelable: true }))) {
    dialog().close();
  }
}

let editNote;
let save;

beforeEach(async () => {
  installDialogMethods();
  document.body.replaceChildren();
  vi.spyOn(console, "error").mockImplementation(() => {});
  save = vi.fn().mockResolvedValue(undefined);

  // A fresh module each time, as it keeps the one dialog it builds.
  vi.resetModules();
  ({ editNote } = await import("./note-editor.js"));
});

afterEach(() => vi.resetAllMocks());

describe("editNote", () => {
  it("saves what the user wrote, without the space around it, and closes", async () => {
    const closed = editNote(null, save);
    write(`  ${WRITTEN}\n`);

    pressSave();
    await closed;

    expect(save).toHaveBeenCalledWith(WRITTEN);
    expect(dialog().open).toBe(false);
  });

  it("starts from the note there is, and says how to remove it", () => {
    editNote(NOTE, save);

    expect(part("text").value).toBe(NOTE);
    expect(part("removal").hidden).toBe(false);
  });

  it("starts empty when there is none, whatever was written the last time", () => {
    editNote(null, save);
    write(WRITTEN);
    part("cancel").click();

    editNote(null, save);

    expect(part("text").value).toBe("");
    expect(part("removal").hidden).toBe(true);
    expect(document.querySelectorAll("dialog")).toHaveLength(1);
  });

  it("saves an emptied note as empty", async () => {
    const closed = editNote(NOTE, save);
    write("  \n");

    pressSave();
    await closed;

    expect(save).toHaveBeenCalledWith("");
  });

  it.each([
    ["a note left as it was", NOTE],
    ["no note", null],
  ])("sends nothing when saving %s", async (_, note) => {
    const closed = editNote(note, save);

    pressSave();
    await closed;

    expect(save).not.toHaveBeenCalled();
  });

  it("keeps what was written, and says why, when it could not be saved", async () => {
    save.mockRejectedValueOnce(new Error(OFFLINE));
    const closed = editNote(null, save);
    write(WRITTEN);

    pressSave();
    await vi.waitFor(() => expect(part("status").textContent).toBe(OFFLINE));

    expect(dialog().open).toBe(true);
    expect(part("text").value).toBe(WRITTEN);

    // And it can be tried again.
    pressSave();
    await closed;
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("cannot be changed, saved again or closed while it is sent", async () => {
    const saving = Promise.withResolvers();
    save.mockReturnValue(saving.promise);
    const closed = editNote(null, save);
    write(WRITTEN);
    pressSave();

    expect(part("text").readOnly).toBe(true);
    expect(part("save").disabled).toBe(true);
    expect(part("cancel").disabled).toBe(true);
    pressEscape();
    await settle();
    expect(dialog().open).toBe(true);
    expect(askToConfirm).not.toHaveBeenCalled();

    saving.resolve();
    await closed;
  });

  // Which a browser lets a user do who keeps pressing Escape.
  it("leaves the next note alone when one is saved after the editor was closed on it", async () => {
    const saving = Promise.withResolvers();
    save.mockReturnValueOnce(saving.promise);
    editNote(null, save);
    write(WRITTEN);
    pressSave();
    dialog().close();

    editNote(NOTE, save);
    saving.resolve();
    await settle();

    expect(dialog().open).toBe(true);
    expect(part("text").value).toBe(NOTE);
    expect(part("save").disabled).toBe(false);
  });
});

describe("leaving the note editor with Escape", () => {
  it("closes it at once when nothing was written", async () => {
    const closed = editNote(NOTE, save);

    pressEscape();
    await closed;

    expect(askToConfirm).not.toHaveBeenCalled();
  });

  it("asks before what was written is lost, and stays when the user does not agree", async () => {
    askToConfirm.mockResolvedValue(false);
    editNote(NOTE, save);
    write(WRITTEN);

    pressEscape();
    await settle();

    expect(askToConfirm).toHaveBeenCalledTimes(1);
    expect(dialog().open).toBe(true);
    expect(part("text").value).toBe(WRITTEN);
  });

  it("closes without saving when the user agrees", async () => {
    askToConfirm.mockResolvedValue(true);
    const closed = editNote(NOTE, save);
    write(WRITTEN);

    pressEscape();
    await closed;

    expect(dialog().open).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });
});
