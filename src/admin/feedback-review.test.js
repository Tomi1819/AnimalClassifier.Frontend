// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import adminPage from "../../pages/admin.html?raw";
import { acceptFeedback, getFeedbackForReview, getFeedbackSummary } from "../api/admin.js";
import { REVIEW_STATUS } from "../api/feedback.js";
import { initFeedbackReview } from "./feedback-review.js";

vi.mock("../api/admin.js", () => ({
  acceptFeedback: vi.fn(),
  exportTrainingData: vi.fn(),
  getFeedbackForReview: vi.fn(),
  getFeedbackSummary: vi.fn(),
  rejectFeedback: vi.fn(),
}));

const NOTHING_TO_REVIEW = { items: [], page: 1, pageSize: 20, totalCount: 0 };
const EMPTY_SUMMARY = { totalCount: 0, commonMistakes: [], requestedAnimals: [] };

const element = (id) => document.getElementById(id);
const press = (status) => document.querySelector(`[data-review-status="${status}"]`).click();
const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = adminPage;

  getFeedbackSummary.mockResolvedValue(EMPTY_SUMMARY);
  getFeedbackForReview.mockResolvedValue(NOTHING_TO_REVIEW);
  await initFeedbackReview();
});

afterEach(() => vi.resetAllMocks());

describe("the feedback review's filter", () => {
  let slow;

  // Accepted is asked for first and answered last.
  beforeEach(async () => {
    slow = Promise.withResolvers();
    getFeedbackForReview.mockReturnValueOnce(slow.promise).mockResolvedValueOnce({
      ...NOTHING_TO_REVIEW,
      items: [{ id: 3, reviewStatus: REVIEW_STATUS.REJECTED, recognizedAnimal: "otter", label: "otter" }],
      totalCount: 1,
    });

    press(REVIEW_STATUS.ACCEPTED);
    press(REVIEW_STATUS.REJECTED);
    await settle();
  });

  it("drops the answer to a filter left since", async () => {
    slow.resolve({
      ...NOTHING_TO_REVIEW,
      items: [{ id: 2, reviewStatus: REVIEW_STATUS.ACCEPTED, recognizedAnimal: "badger", label: "badger" }],
      totalCount: 1,
    });
    await settle();

    expect(element("reviewBody").textContent).toContain("otter");
    expect(element("reviewBody").textContent).not.toContain("badger");
  });

  it("says nothing of a filter left since that could not be loaded", async () => {
    slow.reject(new Error("down"));
    await settle();

    expect(element("reviewError").hidden).toBe(true);
  });
});

describe("the feedback review's errors", () => {
  const DOWN = new Error("down");
  const ONE_WAITING = {
    ...NOTHING_TO_REVIEW,
    items: [{ id: 1, reviewStatus: REVIEW_STATUS.PENDING, recognizedAnimal: "otter", label: "otter" }],
    totalCount: 1,
  };

  async function acceptOne() {
    getFeedbackForReview.mockResolvedValueOnce(ONE_WAITING);
    press(REVIEW_STATUS.PENDING);
    await settle();

    acceptFeedback.mockResolvedValue(null);
    [...element("reviewBody").querySelectorAll("button")].find((found) => found.textContent === "Accept").click();
  }

  it("drops a filter's error once another filter works", async () => {
    getFeedbackForReview.mockRejectedValueOnce(DOWN);
    press(REVIEW_STATUS.ACCEPTED);
    await settle();
    expect(element("reviewError").textContent).toBe("down");

    press(REVIEW_STATUS.REJECTED);
    await settle();

    expect(element("reviewError").hidden).toBe(true);
  });

  it("keeps saying what was decided once the feedback is reloaded", async () => {
    await acceptOne();
    await settle();

    expect(element("reviewBody").textContent).toContain("Nothing is waiting for review.");
    expect(element("reviewStatus").hidden).toBe(false);
    expect(element("reviewStatus").textContent).toBe("Accepted for training.");
  });

  it("keeps the figures' error until the figures themselves load", async () => {
    getFeedbackSummary.mockRejectedValueOnce(DOWN);
    await acceptOne();
    await settle();
    expect(element("summaryError").textContent).toBe("down");
    expect(element("reviewStatus").textContent).toBe("Accepted for training.");

    press(REVIEW_STATUS.REJECTED);
    await settle();
    expect(element("summaryError").hidden).toBe(false);

    await acceptOne();
    await settle();
    expect(element("summaryError").hidden).toBe(true);
  });
});
