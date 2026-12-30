// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { removeNote, setNote } from "../api/notes.js";
import { editNote } from "./note-editor.js";
import { createNotePanel } from "./note-panel.js";

vi.mock("../api/notes.js", () => ({ removeNote: vi.fn(), setNote: vi.fn() }));
vi.mock("./note-editor.js", () => ({ editNote: vi.fn() }));

const NOTE = "Behind the shed.";
const WRITTEN = "Sofia Zoo.\nIt slept the whole time.";

let onChange;

beforeEach(() => {
  onChange = vi.fn();
});

afterEach(() => {
  vi.resetAllMocks();
  document.body.replaceChildren();
});

// On the page, as only what is on it takes the focus.
function addPanel(note) {
  const panel = createNotePanel({ id: 42, note }, { onChange });
  document.body.append(panel);

  const part = (name) => panel.querySelector(`[data-part="${name}"]`);
  return { add: part("add"), known: part("known"), text: part("text"), edit: part("edit") };
}

// Has the user write this in the editor, and save it.
const saveInEditor = (written) => editNote.mockImplementation((_, save) => save(written));

describe("createNotePanel", () => {
  it.each([[null], [undefined]])("offers to add a note while there is none (%s)", (note) => {
    const { add, known } = addPanel(note);

    expect(add.hidden).toBe(false);
    expect(known.hidden).toBe(true);
  });

  it("shows the note there is, and opens the editor with it", () => {
    const { add, known, text, edit } = addPanel(NOTE);

    expect(add.hidden).toBe(true);
    expect(known.hidden).toBe(false);
    expect(text.textContent).toBe(NOTE);

    edit.click();
    expect(editNote).toHaveBeenCalledWith(NOTE, expect.any(Function));
  });

  it("shows markup in a note as the text it is", () => {
    const { text } = addPanel('<img src="x" onerror="alert(1)">');

    expect(text.children).toHaveLength(0);
    expect(text.textContent).toBe('<img src="x" onerror="alert(1)">');
  });

  it("saves the note written, and shows it as the backend kept it", async () => {
    saveInEditor(WRITTEN);
    setNote.mockResolvedValue(NOTE);
    const { add, known, text, edit } = addPanel(null);

    add.click();

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(NOTE));
    expect(setNote).toHaveBeenCalledWith(42, WRITTEN);
    expect(known.hidden).toBe(false);
    expect(text.textContent).toBe(NOTE);
    // The button pressed has gone.
    await vi.waitFor(() => expect(document.activeElement).toBe(edit));
  });

  it("removes a note saved empty, and offers to add one again", async () => {
    saveInEditor("");
    removeNote.mockResolvedValue(null);
    const { add, known, edit } = addPanel(NOTE);

    edit.click();

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(null));
    expect(removeNote).toHaveBeenCalledWith(42);
    expect(setNote).not.toHaveBeenCalled();
    expect(known.hidden).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(add));
  });

  // The editor says why, so it has to be told.
  it("keeps the note there was when a change fails, and passes the failure on", async () => {
    const failure = new Error("Cannot reach the server.");
    let passedOn;
    editNote.mockImplementation((_, save) => save(WRITTEN).catch((error) => (passedOn = error)));
    setNote.mockRejectedValue(failure);
    const { text, edit } = addPanel(NOTE);

    edit.click();

    await vi.waitFor(() => expect(passedOn).toBe(failure));
    expect(text.textContent).toBe(NOTE);
    expect(onChange).not.toHaveBeenCalled();
  });
});
