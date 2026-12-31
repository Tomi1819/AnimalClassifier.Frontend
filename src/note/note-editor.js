import { MAX_NOTE_LENGTH } from "../api/notes.js";
import { closingOnBack } from "../shared/close-on-back.js";
import { askToConfirm } from "../shared/confirm.js";
import { hideMessage, showError } from "../shared/feedback.js";

const DISCARD_QUESTION = "Discard what you wrote?";

// Built on first use and kept, so that the pages carry no markup for it and
// only one editor is ever added to the document.
let editor = null;

/**
 * Has the user write a note, or change the one there is, in a modal dialog.
 *
 * What they write is theirs to lose: Escape and Back ask before it goes, a note
 * that could not be saved stays in the editor to try again, and as the editor is
 * apart from the page, whatever the page draws again meanwhile leaves it alone.
 *
 * @param note the note there is, or null for none.
 * @param save called with what the user wrote once they save a change, without
 *   the space around it, and so empty when they took the note away. The editor
 *   closes when its promise is fulfilled, and shows the message of the error
 *   when it is not.
 * @returns a promise fulfilled once the editor has closed, saved or not.
 */
export function editNote(note, save) {
  editor ??= build();
  return editor.edit(note, save);
}

function build() {
  const dialog = document.createElement("dialog");
  dialog.className = "note-editor";
  dialog.setAttribute("aria-labelledby", "noteEditorTitle");

  dialog.innerHTML = `
    <form>
      <h2 class="note-editor__title">
        <label id="noteEditorTitle" for="noteEditorText">Your note</label>
      </h2>
      <p id="noteEditorHint" class="note-editor__hint">
        Only you can see this.
        <span data-part="removal">To remove it, save it empty.</span>
      </p>
      <textarea id="noteEditorText" class="note-editor__text" data-part="text" rows="6"
        maxlength="${MAX_NOTE_LENGTH}" aria-describedby="noteEditorHint"></textarea>
      <p class="message" data-part="status" hidden></p>
      <div class="note-editor__actions">
        <button type="button" class="btn-ghost" data-part="cancel">Cancel</button>
        <button type="submit" class="btn" data-part="save">Save note</button>
      </div>
    </form>
  `;

  const part = (name) => dialog.querySelector(`[data-part="${name}"]`);
  const text = part("text");
  const status = part("status");
  const buttons = [part("cancel"), part("save")];

  // The note the editor is open for, and what saves it. Each opening has its
  // own, so that a save answered after the editor closed cannot touch the next.
  let current = null;

  const written = () => text.value.trim();
  const isChanged = () => written() !== (current.note ?? "");

  // The text stays readable while it is sent, but what is changed by then
  // would be neither saved nor asked about.
  const setSaving = (isSaving) => {
    current.isSaving = isSaving;
    text.readOnly = isSaving;
    for (const button of buttons) {
      button.disabled = isSaving;
    }
  };

  const submit = async () => {
    if (!isChanged()) {
      dialog.close();
      return;
    }

    const saved = current;
    hideMessage(status);
    setSaving(true);

    try {
      await saved.save(written());
      if (current === saved) {
        dialog.close();
      }
    } catch (error) {
      console.error("Could not save the note:", error);
      if (current === saved) {
        setSaving(false);
        showError(status, error.message);
      }
    }
  };

  part("cancel").addEventListener("click", () => dialog.close());
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    submit();
  });

  document.body.append(dialog);
  const open = closingOnBack(dialog, {
    mayClose: () => !current.isSaving && (!isChanged() || askToConfirm(DISCARD_QUESTION)),
  });

  return {
    edit: (note, save) => {
      current = { note, save };
      text.value = note ?? "";
      part("removal").hidden = note === null;
      hideMessage(status);
      setSaving(false);
      open();

      return new Promise((resolve) => {
        dialog.addEventListener("close", () => resolve(), { once: true });
      });
    },
  };
}
