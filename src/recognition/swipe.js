// How far a finger has to go, in CSS pixels, and how much more across than up
// or down, for it to be a swipe rather than a tap or a scroll.
const MIN_DISTANCE = 50;
const MIN_SLANT = 1.5;

// A swipe from the edge of the screen is the phone's own gesture for Back.
const SCREEN_EDGE = 24;

/**
 * Tells when the user swipes across an element with one finger.
 *
 * The element's stylesheet has to leave the sideways gestures to the page with
 * `touch-action: pan-y pinch-zoom`, or the browser may take them for its own.
 *
 * @param onMove called with 1 for a swipe to the left, which brings on what
 *   comes next, and with -1 for one to the right.
 */
export function onSwipe(element, onMove) {
  let start = null;

  element.addEventListener(
    "touchstart",
    (event) => {
      start = event.touches.length === 1 && !isZoomedIn() ? startOf(event.touches[0]) : null;
    },
    { passive: true },
  );

  element.addEventListener("touchcancel", () => {
    start = null;
  });

  element.addEventListener("touchend", (event) => {
    if (!start) {
      return;
    }

    const [touch] = event.changedTouches;
    const across = touch.clientX - start.x;
    const along = touch.clientY - start.y;
    start = null;

    if (Math.abs(across) >= MIN_DISTANCE && Math.abs(across) >= MIN_SLANT * Math.abs(along)) {
      onMove(across < 0 ? 1 : -1);
    }
  });
}

function startOf({ clientX, clientY }) {
  const isAtEdge = clientX < SCREEN_EDGE || clientX > window.innerWidth - SCREEN_EDGE;
  return isAtEdge ? null : { x: clientX, y: clientY };
}

// One finger then moves around the page rather than across the image.
function isZoomedIn() {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}
