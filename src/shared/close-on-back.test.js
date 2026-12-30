// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { installDialogMethods } from "../test-support/dialog.js";
import { closingOnBack } from "./close-on-back.js";

beforeAll(installDialogMethods);

function createDialog(options) {
  const dialog = document.createElement("dialog");
  document.body.append(dialog);
  return { dialog, open: closingOnBack(dialog, options) };
}

// The browser moves through the history in a task of its own.
function nextHistoryMove() {
  return new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
}

async function goBack() {
  const moved = nextHistoryMove();
  window.history.back();
  await moved;
}

describe("closingOnBack", () => {
  it("closes the dialog on Back", async () => {
    const { dialog, open } = createDialog();
    open();

    await goBack();

    expect(dialog.open).toBe(false);
  });

  it("takes its entry away when the dialog is closed otherwise", async () => {
    const before = window.history.state;
    const { dialog, open } = createDialog();
    open();

    const moved = nextHistoryMove();
    dialog.close();
    await moved;

    expect(window.history.state).toEqual(before);
  });

  it("closes dialogs opened over one another one at a time, the last first", async () => {
    const below = createDialog();
    const above = createDialog();
    below.open();
    above.open();

    await goBack();
    expect(above.dialog.open).toBe(false);
    expect(below.dialog.open).toBe(true);

    await goBack();
    expect(below.dialog.open).toBe(false);
  });

  it("keeps what the page keeps in the entry", async () => {
    window.history.replaceState({ email: "tester@example.test" }, "");
    const { dialog, open } = createDialog();

    open();
    expect(window.history.state).toMatchObject({ email: "tester@example.test" });

    const moved = nextHistoryMove();
    dialog.close();
    await moved;
    expect(window.history.state).toEqual({ email: "tester@example.test" });
  });

  it("adds no second entry when opened again while open", async () => {
    const before = window.history.state;
    const { dialog, open } = createDialog();
    open();
    open();

    await goBack();

    expect(dialog.open).toBe(false);
    expect(window.history.state).toEqual(before);
  });
});

describe("closingOnBack with a dialog that may refuse to close", () => {
  // As a browser does before Escape closes a dialog, which it then does unless
  // the page holds it off.
  function pressEscape(dialog) {
    if (dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) {
      dialog.close();
    }
  }

  it.each([
    ["Back", goBack],
    ["Escape", pressEscape],
  ])("stays open on %s until it may close, and leaves the history as it was", async (_, leave) => {
    const before = window.history.state;
    const mayClose = vi.fn().mockResolvedValue(false);
    const { dialog, open } = createDialog({ mayClose });
    open();

    await leave(dialog);
    await vi.waitFor(() => expect(mayClose).toHaveBeenCalledTimes(1));
    expect(dialog.open).toBe(true);

    mayClose.mockResolvedValue(true);
    await leave(dialog);
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    await vi.waitFor(() => expect(window.history.state).toEqual(before));
  });

  it("closes without asking when the page closes it", async () => {
    const mayClose = vi.fn();
    const { dialog, open } = createDialog({ mayClose });
    open();

    const moved = nextHistoryMove();
    dialog.close();
    await moved;

    expect(dialog.open).toBe(false);
    expect(mayClose).not.toHaveBeenCalled();
  });

  // Such as the recognition the note is written on.
  it("keeps what is open below it open while it stays", async () => {
    const below = createDialog();
    const above = createDialog({ mayClose: () => false });
    below.open();
    above.open();

    await goBack();

    expect(above.dialog.open).toBe(true);
    expect(below.dialog.open).toBe(true);
  });
});
