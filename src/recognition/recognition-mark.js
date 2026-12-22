const FOCUSABLE = "a[href], button:not([disabled])";

/**
 * Marks an element as what stands for one of the user's recognitions on the
 * page, such as a history entry or an image that opens it, so that it can be
 * found again when the recognition changes, by the element the page draws in
 * its place too.
 */
export function markRecognition(element, recognitionId) {
  element.dataset.recognitionId = recognitionId;
}

/**
 * The element marked for the recognition, if `within` holds one.
 */
export function findRecognition(recognitionId, within = document) {
  // Compared rather than put into a selector, which would need escaping.
  return [...within.querySelectorAll("[data-recognition-id]")].find(
    (element) => element.dataset.recognitionId === String(recognitionId),
  );
}

/**
 * Moves the focus to what stands for the recognition on the page: the element
 * marked for it when it can take the focus, and otherwise the first control
 * inside it. Nothing happens when the page shows no such element.
 */
export function focusRecognition(recognitionId) {
  const marked = findRecognition(recognitionId);
  const target = marked?.matches(FOCUSABLE) ? marked : marked?.querySelector(FOCUSABLE);

  target?.focus();
}
