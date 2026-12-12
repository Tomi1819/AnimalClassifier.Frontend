// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import adminPage from "../../pages/admin.html?raw";
import { getFeedbackForReview, getFeedbackSummary } from "../api/admin.js";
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

    expect(element("reviewStatus").hidden).toBe(true);
  });
});
