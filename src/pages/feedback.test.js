// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import feedbackPage from "../../pages/feedback.html?raw";
import { getFeedback } from "../api/feedback.js";

vi.mock("../api/feedback.js", async (importOriginal) => ({ ...(await importOriginal()), getFeedback: vi.fn() }));
vi.mock("../shared/page.js", () => ({ initPage: () => true, PAGE_ACCESS: {} }));

const element = (id) => document.getElementById(id);
const nextButton = () => [...element("feedbackPager").querySelectorAll("button")].at(-1);

// One page of a list three pages long.
const feedbackOn = (page, recognizedAnimal) => ({
  items: [
    {
      id: page,
      mediaPath: "/api/media/image",
      recognizedAnimal,
      predictionScore: 0.9,
      dateRecognized: "2026-12-01T10:00:00Z",
      feedback: { verdict: "Correct", allowsTraining: false, reviewStatus: "Pending" },
    },
  ],
  page,
  pageSize: 20,
  totalCount: 60,
});

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = feedbackPage;

  getFeedback.mockResolvedValueOnce(feedbackOn(1, "otter"));
  await import("./feedback.js");
});

afterEach(() => vi.resetAllMocks());

describe("the feedback page", () => {
  it("drops the error of a page that could not be loaded once one loads", async () => {
    getFeedback.mockRejectedValueOnce(new Error("down"));
    nextButton().click();
    await vi.waitFor(() => expect(element("feedbackStatus").textContent).toBe("down"));
    expect(element("feedbackList").textContent).toContain("otter");
    await vi.waitFor(() => expect(nextButton().disabled).toBe(false));

    getFeedback.mockResolvedValueOnce(feedbackOn(2, "badger"));
    nextButton().click();

    await vi.waitFor(() => expect(element("feedbackList").textContent).toContain("badger"));
    expect(element("feedbackStatus").hidden).toBe(true);
  });
});
