// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { getRecognitionAchievements } from "../api/achievements.js";
import { COLLECTION_PAGE } from "../shared/pages.js";
import { userTimeZone } from "../shared/time-zone.js";
import { initAchievementNote } from "./achievement-note.js";

vi.mock("../api/achievements.js", () => ({ getRecognitionAchievements: vi.fn() }));

// What is drawn for a recognition that earned what the backend says it did.
async function show(earned) {
  getRecognitionAchievements.mockResolvedValue(earned);
  const slot = document.createElement("div");

  await initAchievementNote(slot).show({ id: 7 });
  return slot;
}

afterEach(() => vi.resetAllMocks());

describe("initAchievementNote", () => {
  it("says what the recognition earned, with a link to the collection page", async () => {
    const slot = await show({
      newLevel: { number: 2, name: "Spotter" },
      newBadges: [{ name: "First find" }],
    });

    expect(slot.querySelector(".achievement-note__text").textContent).toBe(
      "This took you up to level 2, Spotter. It also earned you the First find badge. See your achievements",
    );
    expect(slot.querySelector("a").getAttribute("href")).toBe(COLLECTION_PAGE);
  });

  it("draws nothing for a recognition that earned nothing", async () => {
    const slot = await show({ newLevel: null, newBadges: [] });

    expect(slot.childElementCount).toBe(0);
  });

  it("asks about the recognition shown, in the viewer's time zone", async () => {
    await show({ newLevel: null, newBadges: [] });

    expect(getRecognitionAchievements).toHaveBeenCalledExactlyOnceWith(7, userTimeZone());
  });
});
