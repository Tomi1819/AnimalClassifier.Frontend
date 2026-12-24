import { removePlace, setPlace } from "../api/places.js";
import { askToConfirm } from "../shared/confirm.js";
import { createElement } from "../shared/dom.js";
import { hideMessage, showError } from "../shared/feedback.js";
import { svgIcon } from "../shared/icons.js";
import { googleMapsLink } from "./map-link.js";
import { pickPlace } from "./place-picker.js";

const REMOVE_QUESTION = "Remove where you found it?";

/**
 * The part of a recognition that says where the user found the animal: a
 * button that asks them for the place until there is one, and then a link that
 * opens it in Google Maps, with the ways to change and remove it.
 *
 * @param recognition `{ id, place }`, where `place` is
 *   `{ latitude, longitude }`, or null when it is not known.
 * @param onChange called with the place as the backend kept it, or with null
 *   once it is removed.
 * @returns the panel's element.
 */
export function createPlacePanel(recognition, { onChange = () => {} } = {}) {
  const parts = build();
  let place = recognition.place ?? null;

  const render = () => {
    parts.add.hidden = place !== null;
    parts.known.hidden = place === null;
    if (place) {
      parts.see.href = googleMapsLink(place);
    }
  };

  // Sends a change, and shows it once the backend has made it. One that fails
  // leaves the place as it was, and says why.
  const change = async (send) => {
    hideMessage(parts.message);
    setBusy(parts, true);

    try {
      place = await send();
      onChange(place);
      render();
    } catch (error) {
      console.error("Could not change where the animal was found:", error);
      showError(parts.message, error.message);
    } finally {
      setBusy(parts, false);
    }

    // What was pressed may have just gone, and a disabled button loses the
    // focus either way.
    (place ? parts.change : parts.add).focus();
  };

  const pick = async () => {
    const picked = await pickPlace(place);
    if (picked) {
      await change(() => setPlace(recognition.id, picked));
    }
  };

  const remove = async () => {
    if (await askToConfirm(REMOVE_QUESTION)) {
      await change(() => removePlace(recognition.id));
    }
  };

  parts.add.addEventListener("click", pick);
  parts.change.addEventListener("click", pick);
  parts.remove.addEventListener("click", remove);

  render();
  return parts.panel;
}

function build() {
  const panel = createElement("div", "place-panel");
  panel.innerHTML = `
    <button type="button" class="btn-ghost place-panel__action" data-part="add">
      ${svgIcon("mapPin", "place-panel__icon")}
      Add where you found it
    </button>

    <div class="place-panel__known" data-part="known">
      <a class="btn-ghost place-panel__action" data-part="see" target="_blank" rel="noreferrer">
        ${svgIcon("mapPin", "place-panel__icon")}
        See where you found it
        <span class="visually-hidden">on Google Maps, in a new tab</span>
      </a>
      <button type="button" class="place-panel__edit" data-part="change"
        aria-label="Change where you found it">Change</button>
      <button type="button" class="place-panel__edit" data-part="remove"
        aria-label="Remove where you found it">Remove</button>
    </div>

    <p class="message" data-part="message" hidden></p>
  `;

  const part = (name) => panel.querySelector(`[data-part="${name}"]`);

  return {
    panel,
    add: part("add"),
    known: part("known"),
    see: part("see"),
    change: part("change"),
    remove: part("remove"),
    message: part("message"),
  };
}

function setBusy({ add, change, remove }, isBusy) {
  for (const button of [add, change, remove]) {
    button.disabled = isBusy;
  }
}
