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
 * @param mayClose asked before Back or Escape closes the dialog, for one that
 *   holds something the user would lose. Answers whether it may, at once or
 *   with a promise. A browser lets a page hold Escape off only so often, so a
 *   user who keeps pressing it still gets out. The dialog's own buttons close
 *   it without asking.
 * @returns a function that opens the dialog, in place of its `showModal`.
 */
export function closingOnBack(dialog, { mayClose } = {}) {
  // Of the entry it added, while it is open.
  let depth = 0;
  let closedByBack = false;

  // Whatever else the page keeps in the entry stays with it.
  const addEntry = () => {
    depth = depthOfEntry() + 1;
    window.history.pushState({ ...window.history.state, [DEPTH_KEY]: depth }, "");
  };

  const closeIfAllowed = async () => {
    if (await mayClose()) {
      dialog.close();
    }
  };

  window.addEventListener("popstate", () => {
    if (!dialog.open || depthOfEntry() >= depth) {
      return;
    }

    if (mayClose) {
      // Back has taken the entry away already, and the dialog may stay.
      addEntry();
      closeIfAllowed();
      return;
    }

    closedByBack = true;
    dialog.close();
  });

  if (mayClose) {
    // What Escape sends before it closes the dialog.
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeIfAllowed();
    });
  }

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

    addEntry();
    dialog.showModal();
  };
}
