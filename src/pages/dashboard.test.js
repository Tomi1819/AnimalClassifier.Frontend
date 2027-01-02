// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import dashboardPage from "../../pages/dashboard.html?raw";
import { clearHistory, deleteRecognition, getHistory } from "../api/recognitions.js";
import { initUploadForms } from "../dashboard/upload-form.js";
import { showRecognition } from "../recognition/recognition-dialog.js";

const { resultCard } = vi.hoisted(() => ({
  resultCard: { show: vi.fn(), hide: vi.fn(), isShowing: vi.fn() },
}));

vi.mock("../api/recognitions.js", () => ({
  clearHistory: vi.fn(),
  deleteRecognition: vi.fn(),
  getHistory: vi.fn(),
}));
vi.mock("../dashboard/result-card.js", () => ({ initResultCard: () => resultCard }));
vi.mock("../recognition/recognition-dialog.js", () => ({ showRecognition: vi.fn() }));
vi.mock("../dashboard/upload-form.js", () => ({ initUploadForms: vi.fn() }));
vi.mock("../shared/confirm.js", () => ({ askToConfirm: () => Promise.resolve(true) }));
vi.mock("../shared/page.js", () => ({ initPage: () => true, PAGE_ACCESS: {} }));

const RECOGNITION = { id: 1, isVideo: false, mediaPath: "/badger", recognizedAnimal: "badger", feedback: null };
const OFFLINE = "Cannot reach the server.";

const element = (id) => document.getElementById(id);
const entries = () => element("historyList").children;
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

  it("stays cleared when a page arrives late", async () => {
    const next = Promise.withResolvers();
    getHistory.mockResolvedValueOnce(historyPage(1)).mockReturnValueOnce(next.promise);
    await import("./dashboard.js");

    nextButton().click();
    clearHistory.mockResolvedValue(null);
    element("clearHistory").click();
    await vi.waitFor(() => expect(entries()).toHaveLength(0));
    next.resolve(historyPage(2));
    await new Promise((resolve) => setTimeout(resolve));

    expect(entries()).toHaveLength(0);
    expect(element("historyEmpty").hidden).toBe(false);
  });

  describe("once an entry is deleted", () => {
    const LONG_HISTORY = { items: [RECOGNITION], pageSize: 1, totalCount: 3 };
    const deleteEntry = () => entries()[0].querySelector('[aria-label^="Delete"]').click();

    it("keeps a page turned to in the meantime", async () => {
      const deletion = Promise.withResolvers();
      const next = Promise.withResolvers();
      getHistory.mockResolvedValueOnce({ ...LONG_HISTORY, page: 1 }).mockReturnValueOnce(next.promise);
      getHistory.mockImplementation((page) => Promise.resolve({ ...LONG_HISTORY, page }));
      deleteRecognition.mockReturnValueOnce(deletion.promise);
      await import("./dashboard.js");

      deleteEntry();
      await vi.waitFor(() => expect(deleteRecognition).toHaveBeenCalled());
      nextButton().click();
      deletion.resolve(null);
      await vi.waitFor(() => expect(getHistory).toHaveBeenCalledTimes(3));
      next.resolve({ ...LONG_HISTORY, page: 2 });

      await vi.waitFor(() => expect(element("historyPager").textContent).toContain("Page 2"));
      expect(getHistory).toHaveBeenLastCalledWith(2);
    });

    it("stays on the page shown when turning to another failed", async () => {
      getHistory
        .mockResolvedValueOnce({ ...LONG_HISTORY, page: 1 })
        .mockRejectedValueOnce(new Error(OFFLINE))
        .mockResolvedValueOnce({ ...LONG_HISTORY, page: 1 });
      deleteRecognition.mockResolvedValue(null);
      await import("./dashboard.js");

      nextButton().click();
      await vi.waitFor(() => expect(element("historyStatus").hidden).toBe(false));
      deleteEntry();

      await vi.waitFor(() => expect(getHistory).toHaveBeenCalledTimes(3));
      expect(getHistory).toHaveBeenLastCalledWith(1);
    });
  });
});

describe("choosing an entry of the dashboard's history", () => {
  const chooseEntry = () => entries()[0].querySelector('[aria-label^="Show"]').click();
  const dialogOptions = () => showRecognition.mock.calls[0][1];

  it("shows it in full over the page", async () => {
    getHistory.mockResolvedValue(historyPage(1));
    await import("./dashboard.js");

    chooseEntry();

    expect(showRecognition).toHaveBeenCalledWith(
      expect.objectContaining({ id: RECOGNITION.id, animal: "badger" }),
      expect.any(Object),
    );
  });

  it("leads on to the next page of the history, which the list turns to as well", async () => {
    getHistory.mockResolvedValueOnce(historyPage(1));
    await import("./dashboard.js");
    chooseEntry();
    const { list } = dialogOptions();
    expect(list).toMatchObject({ recognitions: [{ id: RECOGNITION.id }], page: 1, pageSize: 1, totalCount: 2 });

    getHistory.mockResolvedValueOnce({ ...historyPage(2), items: [{ ...RECOGNITION, id: 2 }] });
    const next = await list.turnTo(2);

    expect(next).toMatchObject({ recognitions: [{ id: 2 }], page: 2 });
    expect(element("historyPager").textContent).toContain("Page 2");
  });

  it("leads nowhere when the next page cannot be loaded", async () => {
    getHistory.mockResolvedValueOnce(historyPage(1)).mockRejectedValueOnce(new Error(OFFLINE));
    await import("./dashboard.js");
    chooseEntry();

    expect(await dialogOptions().list.turnTo(2)).toBeNull();
    expect(entries()).toHaveLength(1);
  });

  it("leads on from an upload to the ones before it", async () => {
    getHistory.mockResolvedValueOnce({ ...historyPage(1), pageSize: 20, totalCount: 1 });
    await import("./dashboard.js");

    initUploadForms.mock.lastCall[0].onRecognised({ id: 9, type: "image", url: "/otter", animal: "otter" });
    chooseEntry();

    const { list } = dialogOptions();
    expect(list.recognitions.map(({ id }) => id)).toEqual([9, RECOGNITION.id]);
    expect(list.totalCount).toBe(2);
  });

  it("takes it out of the history once it is deleted there", async () => {
    getHistory.mockResolvedValue(historyPage(1));
    await import("./dashboard.js");
    chooseEntry();

    await dialogOptions().onDeleted({ id: RECOGNITION.id });

    expect(getHistory).toHaveBeenCalledTimes(2);
  });

  it("shows what the user says of it there in the result card too, when it shows it", async () => {
    getHistory.mockResolvedValue(historyPage(1));
    await import("./dashboard.js");
    chooseEntry();
    resultCard.isShowing.mockReturnValue(true);
    resultCard.show.mockClear();

    const [recognition] = showRecognition.mock.calls[0];
    recognition.feedback = { verdict: "Correct" };
    dialogOptions().onFeedbackChange(recognition);

    expect(resultCard.show).toHaveBeenCalledWith(recognition, { animate: false });
    expect(entries()[0].textContent).toContain("Correct");
  });

  // Turning the page reads the history again, so the two are then not the
  // same object.
  it.each([
    ["where they found it", "place", { latitude: 42.6977, longitude: 23.3219 }, "onPlaceChange"],
    ["what they noted", "note", "Behind the shed.", "onNoteChange"],
  ])("shows %s there in the result card too, when it shows it", async (_, name, value, callback) => {
    getHistory.mockResolvedValue(historyPage(1));
    await import("./dashboard.js");
    chooseEntry();
    resultCard.isShowing.mockReturnValue(true);
    resultCard.show.mockClear();

    const [recognition] = showRecognition.mock.calls[0];
    recognition[name] = value;
    dialogOptions()[callback](recognition);

    expect(resultCard.show).toHaveBeenCalledWith(recognition, { animate: false });
  });
});
