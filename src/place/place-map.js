import { map as createMap, tileLayer } from "leaflet";
import "leaflet/dist/leaflet.css";

// The Content-Security-Policy in the Caddyfile lets images load from this
// address, so the two change together.
const TILES_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

// Has to be shown on the map, by the terms the tiles are given under. It
// opens beside the page, which it would otherwise replace.
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>';

const WORLD_VIEW = { center: [25, 10], zoom: 2 };
const PLACE_ZOOM = 15;
const MIN_ZOOM = 2;
const MAX_ZOOM = 19;

// The map has no more of the world to the north and the south, while it goes
// on around it to the east and the west.
const BOUNDS = [
  [-85, -Infinity],
  [85, Infinity],
];

/**
 * A map whose middle is the place picked. Dragging it, or its arrow keys,
 * move the map under the middle, and pressing a spot brings that there, so
 * that a finger, a mouse and the keyboard all pick in the same way. Zooming
 * keeps the middle where it is.
 *
 * It loads Leaflet, so a page imports it only once the user asks for a map.
 *
 * @param container the element the map fills, which has a size of its own and
 *   is on screen.
 * @param onMove called with the place in the middle, `{ latitude, longitude }`,
 *   whenever the map has moved.
 * @param onTilesFailed called when a part of the map could not be loaded.
 * @returns `show(place)`, which moves the map to a place, or to the whole
 *   world for null, without calling `onMove`.
 */
export function createPlaceMap(container, { onMove, onTilesFailed }) {
  const map = createMap(container, {
    minZoom: MIN_ZOOM,
    maxBounds: BOUNDS,
    maxBoundsViscosity: 1,
    scrollWheelZoom: "center",
    doubleClickZoom: "center",
    touchZoom: "center",
  });
  map.attributionControl.setPrefix(false);

  tileLayer(TILES_URL, { maxZoom: MAX_ZOOM, attribution: ATTRIBUTION })
    .on("tileerror", onTilesFailed)
    .addTo(map);

  // Where the map was put rather than moved to.
  let start = null;

  map.on("click", (event) => map.panTo(event.latlng));
  map.on("moveend", () => {
    const center = map.getCenter();
    if (start && !center.equals(start)) {
      onMove(toPlace(center));
    }
  });

  return {
    show: (place) => {
      start = null;
      // Its container may have been hidden, or another size, since.
      map.invalidateSize({ animate: false });

      const { center, zoom } = place
        ? { center: [place.latitude, place.longitude], zoom: PLACE_ZOOM }
        : WORLD_VIEW;
      map.setView(center, zoom, { animate: false });
      start = map.getCenter();
    },
  };
}

// Once around the world is the same place, but its longitude is not.
function toPlace(center) {
  const { lat, lng } = center.wrap();
  return { latitude: lat, longitude: lng };
}
