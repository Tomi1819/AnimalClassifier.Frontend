// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { removePlace, setPlace } from "../api/places.js";
import { askToConfirm } from "../shared/confirm.js";
import { createPlacePanel } from "./place-panel.js";
import { pickPlace } from "./place-picker.js";

vi.mock("../api/places.js", () => ({ removePlace: vi.fn(), setPlace: vi.fn() }));
vi.mock("../shared/confirm.js", () => ({ askToConfirm: vi.fn() }));
vi.mock("./place-picker.js", () => ({ pickPlace: vi.fn() }));

const SOFIA = { latitude: 42.6977, longitude: 23.3219 };
const SYDNEY = { latitude: -33.8568, longitude: 151.2153 };
const OFFLINE = "Cannot reach the server.";

let onChange;

beforeEach(() => {
  onChange = vi.fn();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.resetAllMocks();
  document.body.replaceChildren();
});

// On the page, as only what is on it takes the focus.
function addPanel(place) {
  const panel = createPlacePanel({ id: 42, place }, { onChange });
  document.body.append(panel);

  const part = (name) => panel.querySelector(`[data-part="${name}"]`);
  return {
    add: part("add"),
    known: part("known"),
    see: part("see"),
    change: part("change"),
    remove: part("remove"),
    message: part("message"),
  };
}

describe("createPlacePanel", () => {
  it.each([[null], [undefined]])("asks for the place while there is none (%s)", (place) => {
    const { add, known } = addPanel(place);

    expect(add.hidden).toBe(false);
    expect(known.hidden).toBe(true);
  });

  it("links to the place on Google Maps, in a new tab, once there is one", () => {
    const { add, known, see } = addPanel(SOFIA);

    expect(add.hidden).toBe(true);
    expect(known.hidden).toBe(false);
    expect(new URL(see.href).searchParams.get("query")).toBe("42.6977,23.3219");
    expect(see.target).toBe("_blank");
    expect(see.rel).toBe("noreferrer");
  });

  it("saves the place picked, and shows it as the backend kept it", async () => {
    const picked = { latitude: 42.69770000001, longitude: 23.3219 };
    pickPlace.mockResolvedValue(picked);
    setPlace.mockResolvedValue(SOFIA);
    const { add, known, see, change } = addPanel(null);

    add.click();

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(SOFIA));
    expect(setPlace).toHaveBeenCalledWith(42, picked);
    expect(known.hidden).toBe(false);
    expect(new URL(see.href).searchParams.get("query")).toBe("42.6977,23.3219");
    // The button pressed has gone.
    await vi.waitFor(() => expect(document.activeElement).toBe(change));
  });

  it("opens the map at the place there is when changing it", async () => {
    pickPlace.mockResolvedValue(SYDNEY);
    setPlace.mockResolvedValue(SYDNEY);
    const { change, see } = addPanel(SOFIA);

    change.click();

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(SYDNEY));
    expect(pickPlace).toHaveBeenCalledWith(SOFIA);
    expect(new URL(see.href).searchParams.get("query")).toBe("-33.8568,151.2153");
  });

  it("changes nothing when no place is picked", async () => {
    pickPlace.mockResolvedValue(null);
    const { add } = addPanel(null);

    add.click();
    await new Promise((resolve) => setTimeout(resolve));

    expect(setPlace).not.toHaveBeenCalled();
    expect(add.hidden).toBe(false);
  });

  it("asks for the place again once it is removed", async () => {
    askToConfirm.mockResolvedValue(true);
    removePlace.mockResolvedValue(null);
    const { add, known, remove } = addPanel(SOFIA);

    remove.click();

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(null));
    expect(removePlace).toHaveBeenCalledWith(42);
    expect(known.hidden).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(add));
  });

  it("keeps the place when the user does not agree to remove it", async () => {
    askToConfirm.mockResolvedValue(false);
    const { known, remove } = addPanel(SOFIA);

    remove.click();
    await new Promise((resolve) => setTimeout(resolve));

    expect(removePlace).not.toHaveBeenCalled();
    expect(known.hidden).toBe(false);
  });

  it("keeps the place there was, and says why, when a change fails", async () => {
    pickPlace.mockResolvedValue(SYDNEY);
    setPlace.mockRejectedValue(new Error(OFFLINE));
    const { change, message, see } = addPanel(SOFIA);

    change.click();

    await vi.waitFor(() => expect(message.textContent).toBe(OFFLINE));
    expect(message.hidden).toBe(false);
    expect(new URL(see.href).searchParams.get("query")).toBe("42.6977,23.3219");
    expect(onChange).not.toHaveBeenCalled();
    // So that it can be tried again.
    expect(change.disabled).toBe(false);
  });

  it("takes no other change while one is sent", async () => {
    const saving = Promise.withResolvers();
    pickPlace.mockResolvedValue(SYDNEY);
    setPlace.mockReturnValue(saving.promise);
    const { change, remove } = addPanel(SOFIA);

    change.click();
    await vi.waitFor(() => expect(setPlace).toHaveBeenCalled());

    expect(change.disabled).toBe(true);
    expect(remove.disabled).toBe(true);
    saving.resolve(SYDNEY);
    await vi.waitFor(() => expect(change.disabled).toBe(false));
  });
});
