// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPlaceMap } from "./place-map.js";

const SOFIA = { latitude: 42.6977, longitude: 23.3219 };

let container;
let onMove;
let map;

// jsdom lays nothing out, so the map is told a size to work with.
beforeEach(() => {
  container = document.createElement("div");
  Object.defineProperties(container, { clientWidth: { value: 600 }, clientHeight: { value: 400 } });
  document.body.append(container);

  onMove = vi.fn();
  map = createPlaceMap(container, { onMove, onTilesFailed: vi.fn() });
});

afterEach(() => document.body.replaceChildren());

const press = (key) =>
  container.dispatchEvent(new KeyboardEvent("keydown", { key, keyCode: { "+": 187, ArrowRight: 39 }[key], bubbles: true }));

describe("createPlaceMap", () => {
  // Where the map opens is not a place the user picked.
  it("says nothing of being put somewhere", () => {
    map.show(null);
    map.show(SOFIA);

    expect(onMove).not.toHaveBeenCalled();
  });

  it("credits OpenStreetMap, beside the page rather than in its place", () => {
    map.show(null);

    const credit = container.querySelector(".leaflet-control-attribution a");
    expect(credit.textContent).toBe("OpenStreetMap contributors");
    expect(credit.target).toBe("_blank");
  });

  it("loads its tiles from OpenStreetMap", () => {
    map.show(SOFIA);

    const tiles = [...container.querySelectorAll("img.leaflet-tile")];
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.every((tile) => tile.src.startsWith("https://tile.openstreetmap.org/15/"))).toBe(true);
  });

  it("answers with the place in the middle once moved with the keyboard", async () => {
    map.show(SOFIA);
    container.dispatchEvent(new FocusEvent("focus"));

    press("ArrowRight");

    await vi.waitFor(() => expect(onMove).toHaveBeenCalled());
    const place = onMove.mock.lastCall[0];
    expect(place.latitude).toBeCloseTo(SOFIA.latitude, 4);
    expect(place.longitude).toBeGreaterThan(SOFIA.longitude);
  });
});
