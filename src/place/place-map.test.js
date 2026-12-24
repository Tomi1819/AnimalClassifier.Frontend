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
  container.dispatchEvent(new KeyboardEvent("keydown", { key, keyCode: { ArrowLeft: 37, ArrowRight: 39 }[key], bubbles: true }));

const mouse = (type, clientX, clientY) =>
  container.dispatchEvent(new MouseEvent(type, { clientX, clientY, bubbles: true }));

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

  // The place would otherwise stay the one the map was moved to first.
  it("answers with where it started once moved back there", async () => {
    map.show(SOFIA);
    container.dispatchEvent(new FocusEvent("focus"));

    press("ArrowRight");
    await vi.waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    press("ArrowLeft");
    await vi.waitFor(() => expect(onMove).toHaveBeenCalledTimes(2));

    const place = onMove.mock.lastCall[0];
    expect(place.latitude).toBeCloseTo(SOFIA.latitude, 4);
    expect(place.longitude).toBeCloseTo(SOFIA.longitude, 4);
  });

  // The middle is at 300, 200, and at this zoom a pixel is 0.0000429 degrees.
  it("zooms in on the spot pressed twice, though the first press moves the map", async () => {
    map.show(SOFIA);

    mouse("click", 400, 200);
    mouse("click", 400, 200);
    mouse("dblclick", 400, 200);

    await vi.waitFor(() => expect(container.querySelector('img.leaflet-tile[src*="/16/"]')).not.toBeNull());
    await vi.waitFor(() => expect(onMove.mock.lastCall?.[0].longitude).toBeCloseTo(SOFIA.longitude + 0.00429, 4));
  });
});
