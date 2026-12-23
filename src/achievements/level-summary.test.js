// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderLevelSummary } from "./level-summary.js";

const levels = [
  { number: 1, name: "Newcomer", animalsNeeded: 0, isReached: true },
  { number: 2, name: "Spotter", animalsNeeded: 3, isReached: true },
  { number: 3, name: "Explorer", animalsNeeded: 10, isReached: false },
  { number: 4, name: "Master of the Wild", animalsNeeded: 20, isReached: false },
];

function render(achievements) {
  const slot = document.createElement("div");
  slot.innerHTML = '<span class="skeleton"></span>';
  const track = document.createElement("div");
  track.innerHTML = '<div class="fill"></div>';

  renderLevelSummary(slot, track, { knownCount: 20, levels, ...achievements });
  return { slot, track };
}

const markPositions = (track) =>
  [...track.querySelectorAll(".collection-progress__mark")].map((mark) => mark.style.left);

describe("renderLevelSummary", () => {
  it("says the user's level and what the next one needs, in place of the placeholder", () => {
    const { slot } = render({ foundCount: 4, level: levels[1], nextLevel: levels[2] });

    expect([...slot.children].map((line) => line.textContent)).toEqual([
      "Level 2 of 4 Spotter",
      "6 more animals to Explorer",
    ]);
  });

  it("says so at the highest level", () => {
    const { slot } = render({ foundCount: 20, level: levels[3], nextLevel: null });

    expect(slot.querySelector(".level-summary__next").textContent).toBe("The highest level there is");
  });

  it("marks the levels along the bar, and keeps what fills it", () => {
    const { track } = render({ foundCount: 4, level: levels[1], nextLevel: levels[2] });

    expect(markPositions(track)).toEqual(["15%", "50%"]);
    expect(track.querySelector(".fill")).not.toBeNull();
  });

  // As when the page loads the achievements again.
  it("replaces the marks it drew before when shown again", () => {
    const { slot, track } = render({ foundCount: 4, level: levels[1], nextLevel: levels[2] });

    const moreAnimals = { knownCount: 40, foundCount: 4, levels, level: levels[1], nextLevel: levels[2] };
    renderLevelSummary(slot, track, moreAnimals);

    expect(markPositions(track)).toEqual(["7.5%", "25%"]);
    expect(track.querySelector(".fill")).not.toBeNull();
  });
});
