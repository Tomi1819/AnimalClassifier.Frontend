import { createRecognitionView } from "../recognition/recognition-view.js";

/**
 * The card at the top of the dashboard that shows the latest recognition in
 * full, as `createRecognitionView` draws one.
 *
 * @param options as `createRecognitionView` takes them.
 * @returns `show(recognition, { animate })`, `hide()` and
 *   `isShowing(recognitionId)`, which also show and hide the card itself.
 */
export function initResultCard(options) {
  const section = document.getElementById("resultSection");
  const view = createRecognitionView(options);
  section.append(view.element);

  return {
    show: (recognition, showOptions) => {
      view.show(recognition, showOptions);
      section.hidden = false;
    },
    isShowing: view.isShowing,
    hide: () => {
      section.hidden = true;
      view.hide();
    },
  };
}
