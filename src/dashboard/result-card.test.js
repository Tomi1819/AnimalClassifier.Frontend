// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import dashboardPage from "../../pages/dashboard.html?raw";
import { createRecognitionView } from "../recognition/recognition-view.js";
import { initResultCard } from "./result-card.js";

vi.mock("../recognition/recognition-view.js", () => ({ createRecognitionView: vi.fn() }));

const IMAGE = { id: 1, type: "image", url: "/badger", animal: "badger", score: 0.9 };

const section = () => document.getElementById("resultSection");

let view;

beforeEach(() => {
  document.body.innerHTML = dashboardPage;

  view = {
    element: document.createElement("div"),
    show: vi.fn(),
    hide: vi.fn(),
    isShowing: vi.fn(),
  };
  createRecognitionView.mockReturnValue(view);
});

describe("initResultCard", () => {
  it("draws the recognition in its section", () => {
    initResultCard();

    expect(section().contains(view.element)).toBe(true);
  });

  it("shows its section with the recognition", () => {
    const card = initResultCard();

    card.show(IMAGE, { animate: true });

    expect(view.show).toHaveBeenCalledWith(IMAGE, { animate: true });
    expect(section().hidden).toBe(false);
  });

  it("hides its section with the recognition", () => {
    const card = initResultCard();
    card.show(IMAGE);

    card.hide();

    expect(view.hide).toHaveBeenCalled();
    expect(section().hidden).toBe(true);
  });
});
