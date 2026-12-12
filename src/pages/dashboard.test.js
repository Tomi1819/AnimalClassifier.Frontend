// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import dashboardPage from "../../pages/dashboard.html?raw";
import { clearHistory, getHistory } from "../api/recognitions.js";

vi.mock("../api/recognitions.js", () => ({
  clearHistory: vi.fn(),
  deleteRecognition: vi.fn(),
  getHistory: vi.fn(),
}));
vi.mock("../dashboard/result-card.js", () => ({
  initResultCard: () => ({ show: vi.fn(), hide: vi.fn(), isShowing: () => false }),
}));
vi.mock("../dashboard/upload-form.js", () => ({ initUploadForms: vi.fn() }));
vi.mock("../shared/confirm.js", () => ({ askToConfirm: () => Promise.resolve(true) }));
vi.mock("../shared/page.js", () => ({ initPage: () => true, PAGE_ACCESS: {} }));

const RECOGNITION = { id: 1, isVideo: false, mediaPath: "/badger", recognizedAnimal: "badger", feedback: null };
const OFFLINE = "Cannot reach the server.";

const element = (id) => document.getElementById(id);
const nextButton = () => element("historyPager").querySelector("button:last-child");

// A page of a history that is two pages long.
const historyPage = (page) => ({ items: [RECOGNITION], page, pageSize: 1, totalCount: 2 });

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = dashboardPage;
});

afterEach(() => vi.resetAllMocks());

describe("the dashboard's history", () => {
  it("says why it could not be loaded, rather than that it is empty", async () => {
    getHistory.mockRejectedValue(new Error(OFFLINE));

    await import("./dashboard.js");

    expect(element("historyStatus").textContent).toBe(OFFLINE);
    expect(element("historyStatus").hidden).toBe(false);
    expect(element("historyEmpty").hidden).toBe(true);
  });

  it("takes the error away once a page loads", async () => {
    getHistory.mockResolvedValueOnce(historyPage(1));
    await import("./dashboard.js");

    getHistory.mockRejectedValueOnce(new Error(OFFLINE));
    nextButton().click();
    await vi.waitFor(() => expect(element("historyStatus").hidden).toBe(false));

    getHistory.mockResolvedValueOnce(historyPage(2));
    await vi.waitFor(() => expect(nextButton().disabled).toBe(false));
    nextButton().click();
    await vi.waitFor(() => expect(element("historyStatus").hidden).toBe(true));
  });

  it("says it is empty once cleared, whatever failed before", async () => {
    getHistory.mockResolvedValueOnce(historyPage(1));
    await import("./dashboard.js");

    getHistory.mockRejectedValueOnce(new Error(OFFLINE));
    nextButton().click();
    await vi.waitFor(() => expect(element("historyStatus").hidden).toBe(false));

    clearHistory.mockResolvedValue(null);
    element("clearHistory").click();

    await vi.waitFor(() => expect(element("historyEmpty").hidden).toBe(false));
    expect(element("historyEmpty").textContent).toContain("Nothing recognised yet");
    expect(element("historyStatus").hidden).toBe(true);
  });
});
