// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import statisticsPage from "../../pages/statistics.html?raw";
import { getActivity, getCollection, getMostCommonAnimals, getTotalRecognitions } from "../api/recognitions.js";

vi.mock("../api/recognitions.js", () => ({
  getActivity: vi.fn(),
  getCollection: vi.fn(),
  getMostCommonAnimals: vi.fn(),
  getTotalRecognitions: vi.fn(),
}));
vi.mock("../shared/page.js", () => ({ initPage: () => true, PAGE_ACCESS: {} }));

const element = (id) => document.getElementById(id);
const rows = () => [...element("ranking").children];

async function openPage(total, topAnimals) {
  getTotalRecognitions.mockResolvedValue(total);
  getMostCommonAnimals.mockResolvedValue(topAnimals);
  await import("./statistics.js");
}

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = statisticsPage;

  getActivity.mockResolvedValue([]);
  getCollection.mockResolvedValue({ foundCount: 0, knownCount: 90 });
});

afterEach(() => vi.resetAllMocks());

describe("the statistics page's ranking", () => {
  it("links only the animals with images to find", async () => {
    await openPage(3, [
      { animalName: "cat", count: 2, hasImages: true },
      { animalName: "dog", count: 1, hasImages: false },
    ]);

    const [cat, dog] = rows();
    expect(cat.querySelector("a").getAttribute("href")).toContain("?q=cat");
    expect(dog.querySelector("a")).toBeNull();
    expect(dog.textContent).toContain("dog");
  });

  it("counts what the top animals leave over in a row of its own", async () => {
    await openPage(5, [{ animalName: "cat", count: 2, hasImages: true }]);

    expect(rows()).toHaveLength(2);
    expect(rows()[1].textContent).toContain("Everything else3");
  });

  it("says that no animal was recognised when the uploads showed none", async () => {
    await openPage(2, []);

    expect(element("ranking").hidden).toBe(true);
    expect(element("rankingEmpty").hidden).toBe(false);
    expect(element("totalRecognitions").textContent).toBe("2");
  });
});
