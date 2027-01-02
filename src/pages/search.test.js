// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import searchPage from "../../pages/search.html?raw";
import { searchAnimals } from "../api/recognitions.js";
import { showRecognition } from "../recognition/recognition-dialog.js";

vi.mock("../api/recognitions.js", () => ({ searchAnimals: vi.fn() }));
vi.mock("../recognition/recognition-dialog.js", () => ({ showRecognition: vi.fn() }));
vi.mock("../shared/page.js", () => ({ initPage: () => true, PAGE_ACCESS: {} }));

const BADGER = {
  id: 3,
  isVideo: false,
  mediaPath: "/api/media/badger",
  recognizedAnimal: "badger",
  predictionScore: 0.93,
  dateRecognized: "2026-12-20T10:15:00Z",
  feedback: null,
};

const tiles = () => document.querySelectorAll(".gallery__tile");

// As a link from another page opens it.
async function openSearchFor(term) {
  window.history.replaceState(null, "", `/pages/search.html?q=${term}`);
  await import("./search.js");
  await vi.waitFor(() => expect(tiles().length).toBeGreaterThan(0));
}

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = searchPage;
  searchAnimals.mockResolvedValue([{ animalName: "badger", count: 1, images: [BADGER] }]);
});

afterEach(() => vi.resetAllMocks());

describe("the search's images", () => {
  it("show each image the search found", async () => {
    await openSearchFor("badger");

    const [tile] = tiles();
    expect(tile.querySelector("img").getAttribute("src")).toContain(BADGER.mediaPath);
    expect(tile.getAttribute("aria-label")).toBe("Open badger image 1 of 1");
  });

  it("open the image's recognition in full", async () => {
    await openSearchFor("badger");

    tiles()[0].click();

    expect(showRecognition).toHaveBeenCalledWith(
      expect.objectContaining({ id: BADGER.id, type: "image", animal: "badger" }),
      expect.any(Object),
    );
  });

  it("lead on to the animal's other images, the ones not shown yet included", async () => {
    const images = Array.from({ length: 10 }, (_, index) => ({ ...BADGER, id: index + 1 }));
    searchAnimals.mockResolvedValue([{ animalName: "badger", count: 10, images }]);
    await openSearchFor("badger");

    tiles()[1].click();

    const [recognition, { list }] = showRecognition.mock.lastCall;
    expect(tiles()).toHaveLength(8);
    expect(list.recognitions).toHaveLength(10);
    expect(list.recognitions[1]).toBe(recognition);
  });

  it("search again once one is deleted there", async () => {
    await openSearchFor("badger");
    tiles()[0].click();

    showRecognition.mock.calls[0][1].onDeleted(BADGER);

    await vi.waitFor(() => expect(searchAnimals).toHaveBeenCalledTimes(2));
    expect(searchAnimals).toHaveBeenLastCalledWith("badger", expect.anything());
  });
});
