// What a history entry added for a dialog is marked with: how many dialogs
// were open over the page with it, which tells the entries of dialogs opened
// over one another apart.
const DEPTH_KEY = "dialogDepth";

const depthOfEntry = () => window.history.state?.[DEPTH_KEY] ?? 0;

/**
 * Has the browser's Back button close a modal dialog rather than leave the
 * page, as people on a phone expect of whatever covers it.
 *
 * Opening the dialog adds an entry to the tab's history, which Back takes
 * away. Closing it in any other way, such as with its own button, takes the
 * entry away too, so that the next Back leaves the page as it would have.
 * Dialogs opened over one another close one at a time, the last first.
 *
 * A link followed from inside an open dialog leaves its entry behind, so
 * coming back to the page takes one more Back to leave it.
 *
 * @returns a function that opens the dialog, in place of its `showModal`.
 */
export function closingOnBack(dialog) {
  // Of the entry it added, while it is open.
  let depth = 0;
  let closedByBack = false;

  window.addEventListener("popstate", () => {
    if (dialog.open && depthOfEntry() < depth) {
      closedByBack = true;
      dialog.close();
    }
  });

  dialog.addEventListener("close", () => {
    if (!closedByBack) {
      window.history.back();
    }

    closedByBack = false;
    depth = 0;
  });

  return () => {
    if (dialog.open) {
      return;
    }

    // Whatever else the page keeps in the entry stays with it.
    depth = depthOfEntry() + 1;
    window.history.pushState({ ...window.history.state, [DEPTH_KEY]: depth }, "");
    dialog.showModal();
  };
}
