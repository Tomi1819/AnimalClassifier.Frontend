import { removeNote, setNote } from "../api/notes.js";
import { createElement } from "../shared/dom.js";
import { svgIcon } from "../shared/icons.js";
import { editNote } from "./note-editor.js";

/**
 * The part of a recognition that holds what the user wrote down about it for
 * themselves: a button that has them write a note until there is one, and then
 * the note, with the way to change it.
 *
 * @param recognition `{ id, note }`, where `note` is null when there is none.
 * @param onChange called with the note as the backend kept it, or with null
 *   once it is removed.
 * @returns the panel's element.
 */
export function createNotePanel(recognition, { onChange = () => {} } = {}) {
  const parts = build();
  let note = recognition.note ?? null;

  const render = () => {
    parts.add.hidden = note !== null;
    parts.known.hidden = note === null;
    parts.text.textContent = note ?? "";
  };

  const save = async (written) => {
    note = written === "" ? await removeNote(recognition.id) : await setNote(recognition.id, written);
    render();
    onChange(note);
  };

  const edit = async () => {
    await editNote(note, save);
    // What was pressed may have just gone.
    (note === null ? parts.add : parts.edit).focus();
  };

  parts.add.addEventListener("click", edit);
  parts.edit.addEventListener("click", edit);

  render();
  return parts.panel;
}

function build() {
  const panel = createElement("div", "note-panel");
  panel.innerHTML = `
    <button type="button" class="btn-ghost btn-ghost--icon" data-part="add">
      ${svgIcon("note", "btn-ghost__icon")}
      Add a note
    </button>

    <div data-part="known">
      <div class="note-panel__head">
        <span class="note-panel__label">Your note</span>
        <button type="button" class="btn-quiet" data-part="edit" aria-label="Edit your note">Edit</button>
      </div>
      <p class="note-panel__text" data-part="text"></p>
    </div>
  `;

  const part = (name) => panel.querySelector(`[data-part="${name}"]`);

  return { panel, add: part("add"), known: part("known"), text: part("text"), edit: part("edit") };
}
