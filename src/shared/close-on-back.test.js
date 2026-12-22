// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { installDialogMethods } from "../test-support/dialog.js";
import { closingOnBack } from "./close-on-back.js";

beforeAll(installDialogMethods);

function createDialog() {
  const dialog = document.createElement("dialog");
  document.body.append(dialog);
  return { dialog, open: closingOnBack(dialog) };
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
