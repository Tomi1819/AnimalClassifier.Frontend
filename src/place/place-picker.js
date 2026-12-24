import { closingOnBack } from "../shared/close-on-back.js";
import { hideMessage, showError } from "../shared/feedback.js";
import { svgIcon } from "../shared/icons.js";

const PICKED = "pick";
const NO_MAP = "The map could not be loaded. Check your connection, then close this and try again.";
const MISSING_TILES = "Parts of the map could not be loaded, so the pin may be hard to place.";

// About a metre, which is as near as a map can be pressed.
const SHOWN_DECIMAL_PLACES = 5;

// Built on first use and kept, so that the pages carry no markup for it and
// only one picker is ever added to the document.
let picker = null;

/**
 * Asks the user for a place on a map, which they move until the pin in its
 * middle is where they mean.
 *
 * It is a modal dialog, so the keyboard stays inside it while it is open, and
 * Escape and Back close it as its Cancel does.
 *
 * @param current the place the map opens at, `{ latitude, longitude }`. For
 *   null it opens at the one picked last on this page, as animals are often
 *   found near one another, and otherwise at the whole world.
 * @returns the place picked, or null when the user picked none.
 */
export function pickPlace(current) {
  picker ??= build();
  return picker.pick(current);
}

function build() {
  const dialog = document.createElement("dialog");
  dialog.className = "place-picker";
  dialog.setAttribute("aria-labelledby", "placePickerTitle");
  dialog.setAttribute("aria-describedby", "placePickerHint");

  // A dialog form closes the dialog on submit and reports which button was
  // used, so neither needs a handler of its own.
  dialog.innerHTML = `
    <form method="dialog">
      <h2 id="placePickerTitle" class="place-picker__title">Where did you find it?</h2>
      <p id="placePickerHint" class="place-picker__hint">
        Tap the spot, or move the map until the pin is on it. Zoom in to be exact.
      </p>
      <div class="place-picker__frame">
        <div data-part="map" class="place-picker__map" role="application"
          aria-label="Map. The arrow keys move it, and plus and minus zoom."></div>
        ${svgIcon("mapPin", "place-picker__pin")}
      </div>
      <p data-part="position" class="place-picker__position" aria-live="polite"></p>
      <p data-part="status" class="message" hidden></p>
      <div class="place-picker__actions">
        <button class="btn-ghost" value="cancel">Cancel</button>
        <button data-part="save" class="btn" value="${PICKED}">Save place</button>
      </div>
    </form>
  `;

  const part = (name) => dialog.querySelector(`[data-part="${name}"]`);
  const save = part("save");
  const position = part("position");
  const status = part("status");

  document.body.append(dialog);
  const open = closingOnBack(dialog);

  // Where the pin is, which is nowhere until the user has moved the map from
  // the whole world.
  let place = null;
  let lastPicked = null;

  const setPlace = (next) => {
    place = next;
    save.disabled = place === null;
    position.textContent = place ? describePosition(place) : "No place picked yet";
  };

  const loadMap = loadOnce(async () => {
    const { createPlaceMap } = await import("./place-map.js");
    return createPlaceMap(part("map"), {
      onMove: setPlace,
      onTilesFailed: () => showError(status, MISSING_TILES),
    });
  });

  const showMap = async () => {
    try {
      const map = await loadMap();
      // The user may have closed the picker while the map was on its way, and
      // a map cannot be put into a dialog that is not on screen.
      if (dialog.open) {
        map.show(place);
      }
    } catch (error) {
      console.error("Could not load the map:", error);
      setPlace(null);
      showError(status, NO_MAP);
    }
  };

  return {
    pick: (current) => {
      hideMessage(status);
      setPlace(current ?? lastPicked);
      // Escape and Back close the dialog without a button, and would
      // otherwise leave the answer given the last time it was opened.
      dialog.returnValue = "";
      open();
      showMap();

      return new Promise((resolve) => {
        const answer = () => {
          const picked = dialog.returnValue === PICKED ? place : null;
          lastPicked = picked ?? lastPicked;
          resolve(picked);
        };
        dialog.addEventListener("close", answer, { once: true });
      });
    },
  };
}

// Runs the work the first time it is asked for, and answers with the same
// result after. Work that failed is done again.
function loadOnce(work) {
  let result = null;

  return () => {
    result ??= work().catch((error) => {
      result = null;
      throw error;
    });
    return result;
  };
}

function describePosition({ latitude, longitude }) {
  return `${latitude.toFixed(SHOWN_DECIMAL_PLACES)}, ${longitude.toFixed(SHOWN_DECIMAL_PLACES)}`;
}
