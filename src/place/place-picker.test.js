// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installDialogMethods } from "../test-support/dialog.js";

const { createPlaceMap, map } = vi.hoisted(() => ({
  createPlaceMap: vi.fn(),
  map: { show: vi.fn() },
}));
vi.mock("./place-map.js", () => ({ createPlaceMap }));

const SOFIA = { latitude: 42.6977, longitude: 23.3219 };
const SYDNEY = { latitude: -33.8568, longitude: 151.2153 };

const dialog = () => document.querySelector("dialog.place-picker");
const part = (name) => dialog().querySelector(`[data-part="${name}"]`);
const mapShown = () => vi.waitFor(() => expect(map.show).toHaveBeenCalled());
const moveMapTo = (place) => createPlaceMap.mock.calls[0][1].onMove(place);

// As its buttons and Escape do, the one with an answer and the other without.
const save = () => dialog().close("pick");
const cancel = () => dialog().close("cancel");
const escape = () => dialog().close();

let pickPlace;

beforeEach(async () => {
  installDialogMethods();
  document.body.replaceChildren();
  vi.spyOn(console, "error").mockImplementation(() => {});
  createPlaceMap.mockReturnValue(map);

  // A fresh module each time, as it keeps the one dialog it builds.
  vi.resetModules();
  ({ pickPlace } = await import("./place-picker.js"));
});

afterEach(() => vi.resetAllMocks());

describe("pickPlace", () => {
  it("answers with the place the map was moved to", async () => {
    const picked = pickPlace(null);
    await mapShown();

    moveMapTo(SOFIA);
    save();

    expect(await picked).toEqual(SOFIA);
  });

  // The middle of the world map is no place the user chose.
  it("cannot be saved until the map is moved from the whole world", async () => {
    pickPlace(null);
    await mapShown();

    expect(map.show).toHaveBeenCalledWith(null);
    expect(part("save").disabled).toBe(true);

    moveMapTo(SOFIA);

    expect(part("save").disabled).toBe(false);
    expect(part("position").textContent).toBe("42.69770, 23.32190");
  });

  it("opens at the place there is", async () => {
    pickPlace(SOFIA);
    await mapShown();

    expect(map.show).toHaveBeenCalledWith(SOFIA);
    expect(part("save").disabled).toBe(false);
  });

  it.each([
    ["Cancel", cancel],
    ["Escape", escape],
  ])("answers with none on %s, wherever the map was moved to", async (_, close) => {
    const picked = pickPlace(SOFIA);
    await mapShown();

    moveMapTo(SYDNEY);
    close();

    expect(await picked).toBeNull();
  });

  // Escape gives the dialog no answer of its own.
  it("does not take Escape for the answer given the time before", async () => {
    pickPlace(SOFIA);
    save();

    const picked = pickPlace(SOFIA);
    escape();

    expect(await picked).toBeNull();
  });

  it("opens at the place picked last when the next has none", async () => {
    pickPlace(SOFIA);
    await mapShown();
    save();
    map.show.mockClear();

    pickPlace(null);
    await mapShown();

    expect(map.show).toHaveBeenCalledWith(SOFIA);
  });

  it("builds only one dialog and one map, however often it is asked", async () => {
    pickPlace(SOFIA);
    await mapShown();
    cancel();
    map.show.mockClear();

    pickPlace(SYDNEY);
    await mapShown();

    expect(document.querySelectorAll("dialog")).toHaveLength(1);
    expect(createPlaceMap).toHaveBeenCalledTimes(1);
  });

  it("leaves the map alone when closed before it has loaded", async () => {
    const picked = pickPlace(SOFIA);
    cancel();
    await picked;
    await vi.waitFor(() => expect(createPlaceMap).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));

    expect(map.show).not.toHaveBeenCalled();
  });

  it("says when the map could not be loaded, and tries again the next time", async () => {
    createPlaceMap.mockImplementationOnce(() => {
      throw new Error("Failed to load");
    });
    pickPlace(SOFIA);

    await vi.waitFor(() => expect(part("status").textContent).toContain("could not be loaded"));
    expect(part("save").disabled).toBe(true);
    cancel();

    pickPlace(SOFIA);
    await mapShown();

    expect(part("status").hidden).toBe(true);
    expect(part("save").disabled).toBe(false);
  });

  it("says when parts of the map are missing, and still takes a place", async () => {
    pickPlace(SOFIA);
    await mapShown();

    createPlaceMap.mock.calls[0][1].onTilesFailed();

    expect(part("status").hidden).toBe(false);
    expect(part("save").disabled).toBe(false);
  });
});
