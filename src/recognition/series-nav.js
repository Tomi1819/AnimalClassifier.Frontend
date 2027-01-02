import { svgIcon } from "../shared/icons.js";

const LOAD_FAILED = "Could not load more. Try again.";

/**
 * The arrows that move between the recognitions of a list, and the count of
 * where the user is in it.
 *
 * @param onMove called with 1 when the user asks for the next one, and with -1
 *   for the previous.
 * @returns `element`, with `show(series, animal)`, which draws them for the
 *   place a `createSeries` is at and hides them when there is nowhere to go,
 *   `showFailure()`, which says that the list could not be read further, and
 *   `focus(step)`, which moves the focus to the arrow for that step, or to the
 *   other one at the end of the list.
 */
export function createSeriesNav({ onMove }) {
  const element = document.createElement("div");
  element.className = "series-nav";
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", "More of your recognitions");

  // The count is announced, as moving changes the whole recognition shown
  // while the focus stays on the arrow.
  element.innerHTML = `
    <button type="button" class="series-nav__arrow series-nav__arrow--previous" aria-label="Previous">
      ${svgIcon("chevronLeft", "series-nav__icon")}
    </button>
    <p class="series-nav__count" aria-live="polite"></p>
    <button type="button" class="series-nav__arrow series-nav__arrow--next" aria-label="Next">
      ${svgIcon("chevronRight", "series-nav__icon")}
    </button>
  `;

  const previous = element.querySelector(".series-nav__arrow--previous");
  const next = element.querySelector(".series-nav__arrow--next");
  const count = element.querySelector(".series-nav__count");

  previous.addEventListener("click", () => onMove(-1));
  next.addEventListener("click", () => onMove(1));

  const focus = (step) => {
    const [wanted, other] = step > 0 ? [next, previous] : [previous, next];
    (wanted.disabled ? other : wanted).focus();
  };

  return {
    element,
    show: (series, animal) => {
      const focused = document.activeElement;

      element.hidden = series.total <= 1;
      previous.disabled = !series.canMove(-1);
      next.disabled = !series.canMove(1);

      // The animal is on screen already, so only a screen reader is told it.
      const name = document.createElement("span");
      name.className = "visually-hidden";
      name.textContent = `${animal}, `;
      count.replaceChildren(name, `${series.position} of ${series.total}`);

      // A disabled button gives up the focus, which would leave the dialog.
      if ((focused === previous || focused === next) && focused.disabled) {
        focus(focused === next ? 1 : -1);
      }
    },
    showFailure: () => {
      count.textContent = LOAD_FAILED;
    },
    focus,
  };
}
