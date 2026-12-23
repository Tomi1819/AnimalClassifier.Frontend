// Only tests import this module.

/**
 * Gives jsdom's dialogs the two methods it lacks, as far as the modules use
 * them: `showModal` opens one, and `close` closes it and says so with a
 * `close` event, as a browser does.
 */
export function installDialogMethods() {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };

  HTMLDialogElement.prototype.close = function close(returnValue) {
    if (!this.open) {
      return;
    }

    if (returnValue !== undefined) {
      this.returnValue = returnValue;
    }

    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
}
