// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import collectionPage from "../../pages/collection.html?raw";
import { getAchievements } from "../api/achievements.js";
import { getCollection } from "../api/recognitions.js";
import { showRecognition } from "../recognition/recognition-dialog.js";

vi.mock("../api/achievements.js", () => ({ getAchievements: vi.fn() }));
vi.mock("../api/recognitions.js", () => ({ getCollection: vi.fn() }));
vi.mock("../recognition/recognition-dialog.js", () => ({ showRecognition: vi.fn() }));
vi.mock("../shared/page.js", () => ({ initPage: () => true, PAGE_ACCESS: {} }));

const BADGER_IMAGE = {
  id: 7,
  isVideo: false,
  mediaPath: "/api/media/badger",
  recognizedAnimal: "badger",
  predictionScore: 0.93,
  dateRecognized: "2026-12-20T10:15:00Z",
  feedback: null,
};

const COLLECTION = {
  knownCount: 3,
  foundCount: 2,
  animals: [
    { animalName: "badger", count: 2, dateFirstRecognized: "2026-12-01T09:00:00Z", bestImage: BADGER_IMAGE },
    // Found only in videos.
    { animalName: "fox", count: 1, dateFirstRecognized: "2026-12-02T09:00:00Z", bestImage: null },
    { animalName: "otter", count: 0, dateFirstRecognized: null, bestImage: null },
  ],
};

const LEVELS = [
  { number: 1, name: "Newcomer", animalsNeeded: 0, isReached: true },
  { number: 2, name: "Spotter", animalsNeeded: 2, isReached: true },
  { number: 3, name: "Explorer", animalsNeeded: 3, isReached: false },
];

const ACHIEVEMENTS = {
  knownCount: 3,
  foundCount: 2,
  levels: LEVELS,
  level: LEVELS[1],
  nextLevel: LEVELS[2],
  badges: [],
};

const cards = () => [...document.querySelectorAll(".collection-card")];
const cardNames = () => cards().map((card) => card.querySelector(".collection-card__name").textContent);
const photoButton = () => document.querySelector("button.collection-card__photo");

async function openCollection() {
  await import("./collection.js");
  await vi.waitFor(() => expect(cards().length).toBeGreaterThan(0));
}

// As giving feedback in the dialog, or deleting the image there, tells it.
async function changeInDialog(callback) {
  photoButton().click();
  showRecognition.mock.lastCall[1][callback](BADGER_IMAGE);
  await vi.waitFor(() => expect(getCollection).toHaveBeenCalledTimes(2));
}

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = collectionPage;
  getCollection.mockResolvedValue(COLLECTION);
  getAchievements.mockResolvedValue(ACHIEVEMENTS);
});

afterEach(() => vi.resetAllMocks());

describe("the collection's best images", () => {
  it("open the image's recognition in full", async () => {
    await openCollection();

    photoButton().click();

    expect(showRecognition).toHaveBeenCalledWith(
      expect.objectContaining({ id: BADGER_IMAGE.id, type: "image", animal: "badger" }),
      expect.any(Object),
    );
  });

  it("lead on to those of the other animals the filter shows", async () => {
    const [badger, fox, otter] = COLLECTION.animals;
    const foundOtter = { ...otter, count: 1, bestImage: { ...BADGER_IMAGE, id: 9, recognizedAnimal: "otter" } };
    getCollection.mockResolvedValue({ ...COLLECTION, animals: [badger, fox, foundOtter] });
    await openCollection();

    photoButton().click();

    const [recognition, { list }] = showRecognition.mock.lastCall;
    expect(list.recognitions.map(({ id }) => id)).toEqual([BADGER_IMAGE.id, 9]);
    expect(list.recognitions[0]).toBe(recognition);
  });

  it("are missing for an animal without one, which has nothing to open", async () => {
    await openCollection();

    const [badger, fox, otter] = cards();
    expect(badger.querySelector("button.collection-card__photo")).not.toBeNull();
    expect(fox.querySelector("button")).toBeNull();
    expect(otter.querySelector("button")).toBeNull();
  });

  it.each(["onFeedbackChange", "onDeleted"])(
    "have the collection and the achievements loaded again after %s",
    async (callback) => {
      await openCollection();
      const [badger, ...others] = COLLECTION.animals;
      const lostBadger = { ...badger, count: 0, dateFirstRecognized: null, bestImage: null };
      getCollection.mockResolvedValue({ ...COLLECTION, foundCount: 1, animals: [lostBadger, ...others] });

      await changeInDialog(callback);

      await vi.waitFor(() => expect(cards()[0].querySelector("button")).toBeNull());
      expect(getAchievements).toHaveBeenCalledTimes(2);
    },
  );
});

describe("the collection loaded again", () => {
  it("keeps the filter the user chose", async () => {
    await openCollection();
    document.querySelector('[data-collection-filter="found"]').click();
    expect(cardNames()).toEqual(["badger", "fox"]);
    const [badger, fox, otter] = COLLECTION.animals;
    const lostFox = { ...fox, count: 0, dateFirstRecognized: null };
    getCollection.mockResolvedValue({ ...COLLECTION, foundCount: 1, animals: [badger, lostFox, otter] });

    await changeInDialog("onFeedbackChange");

    await vi.waitFor(() => expect(cardNames()).toEqual(["badger"]));
  });

  it("draws the level's marks in place of the ones before", async () => {
    await openCollection();
    getAchievements.mockResolvedValue({ ...ACHIEVEMENTS, knownCount: 4 });

    await changeInDialog("onFeedbackChange");

    await vi.waitFor(() => {
      const marks = [...document.querySelectorAll(".collection-progress__mark")];
      expect(marks.map((mark) => mark.style.left)).toEqual(["50%"]);
    });
  });

  it("takes back the message of a load that failed", async () => {
    await openCollection();
    getCollection.mockRejectedValueOnce(new Error("Could not reach the server."));
    photoButton().click();
    showRecognition.mock.lastCall[1].onFeedbackChange(BADGER_IMAGE);
    await vi.waitFor(() => expect(document.getElementById("collectionStatus").hidden).toBe(false));

    showRecognition.mock.lastCall[1].onFeedbackChange(BADGER_IMAGE);

    await vi.waitFor(() => expect(document.getElementById("collectionStatus").hidden).toBe(true));
    expect(document.getElementById("collectionContent").hidden).toBe(false);
  });
});
