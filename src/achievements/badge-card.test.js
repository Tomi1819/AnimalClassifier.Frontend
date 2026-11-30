// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { svgIcon } from "../shared/icons.js";
import { createBadgeCard } from "./badge-card.js";

const badge = (overrides) => ({
  id: "teacher",
  name: "Teacher",
  description: "Tell us whether the model was right 10 times.",
  goal: 10,
  progress: 4,
  isEarned: false,
  dateEarned: null,
  ...overrides,
});

const iconOf = (card) => card.querySelector(".badge-card__icon").innerHTML;

// The icon as the browser writes it back once it is part of a page.
function drawn(iconName) {
  const element = document.createElement("div");
  element.innerHTML = svgIcon(iconName, "badge-card__svg");
  return element.innerHTML;
}

describe("createBadgeCard", () => {
  it("shows how far the user is towards a badge they have not earned", () => {
    const card = createBadgeCard(badge());

    expect(card.classList.contains("is-earned")).toBe(false);
    expect(card.querySelector(".badge-card__name").textContent).toBe("Teacher");
    expect(card.querySelector(".badge-card__description").textContent).toBe(
      "Tell us whether the model was right 10 times.",
    );
    expect(card.querySelector(".badge-card__fill").style.width).toBe("40%");
    expect(card.querySelector(".badge-card__status").textContent).toBe("4 of 10");
  });

  it("shows an earned badge with when it was earned, and no bar", () => {
    const card = createBadgeCard(badge({ progress: 10, isEarned: true, dateEarned: "2026-10-03T12:00:00Z" }));

    expect(card.classList.contains("is-earned")).toBe(true);
    expect(card.querySelector(".badge-card__track")).toBeNull();
    expect(card.querySelector(".badge-card__status").textContent).toMatch(/^Earned on .*2026/);
  });

  it("shows no bar for a badge done only once", () => {
    const card = createBadgeCard(badge({ goal: 1, progress: 0 }));

    expect(card.querySelector(".badge-card__track")).toBeNull();
  });

  it.each([
    ["first-find", "pawPrint"],
    ["sharp-eye", "eye"],
    ["film-maker", "video"],
    ["teacher", "graduationCap"],
    ["corrector", "pencil"],
    ["discoverer", "compass"],
    ["helping-hand", "heart"],
    ["on-a-roll", "flame"],
  ])("gives %s its own picture", (id, iconName) => {
    const icon = iconOf(createBadgeCard(badge({ id })));

    expect(icon).toBe(drawn(iconName));
    // What an icon that does not exist is drawn as.
    expect(icon).not.toContain("undefined");
  });

  it("gives a badge it does not know the plain picture", () => {
    expect(iconOf(createBadgeCard(badge({ id: "brand-new" })))).toBe(drawn("award"));
  });

  it("shows the backend's words as text, never as markup", () => {
    const card = createBadgeCard(badge({ name: "<b>Teacher</b>", description: "<img src=x>" }));

    expect(card.querySelector(".badge-card__name").textContent).toBe("<b>Teacher</b>");
    expect(card.querySelector("b, img")).toBeNull();
  });
});
