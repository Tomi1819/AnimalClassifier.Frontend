// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import adminPage from "../../pages/admin.html?raw";
import { getAuditLog, getUsers, lockUser } from "../api/admin.js";

vi.mock("../api/admin.js", () => ({
  getAuditLog: vi.fn(),
  getUserHistory: vi.fn(),
  getUsers: vi.fn(),
  grantAdmin: vi.fn(),
  lockUser: vi.fn(),
  revokeAdmin: vi.fn(),
  unlockUser: vi.fn(),
}));
vi.mock("../admin/feedback-review.js", () => ({ initFeedbackReview: vi.fn() }));
vi.mock("../shared/confirm.js", () => ({ askToConfirm: () => Promise.resolve(true) }));
vi.mock("../shared/page.js", () => ({ initPage: () => true, PAGE_ACCESS: {} }));

const element = (id) => document.getElementById(id);
const button = (container, label) =>
  [...element(container).querySelectorAll("button")].find((found) => found.textContent === label);

// A page of users, of a list three pages long.
const users = (...names) => ({
  items: names.map((name) => ({ id: name, fullName: name, email: `${name}@example.com` })),
  page: 1,
  pageSize: 20,
  totalCount: 60,
});
const NO_ENTRIES = { items: [], page: 1, pageSize: 20, totalCount: 0 };

function searchFor(term) {
  element("userSearch").value = term;
  element("userSearchForm").dispatchEvent(new Event("submit", { cancelable: true }));
}

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = adminPage;

  getAuditLog.mockResolvedValue(NO_ENTRIES);
  getUsers.mockResolvedValue(users("ann", "bob"));
  await import("./admin.js");
});

afterEach(() => vi.resetAllMocks());

describe("the admin page's users", () => {
  it("turns the pages of the search made, not of what has been typed since", async () => {
    searchFor("ann");
    await vi.waitFor(() => expect(getUsers).toHaveBeenLastCalledWith("ann", 1));
    await vi.waitFor(() => expect(button("usersPager", "Next").disabled).toBe(false));

    element("userSearch").value = "half-typed";
    button("usersPager", "Next").click();

    expect(getUsers).toHaveBeenLastCalledWith("ann", 2);
  });

  it("reloads the search made once a user is changed", async () => {
    lockUser.mockResolvedValue(null);
    element("userSearch").value = "half-typed";
    getUsers.mockClear();

    button("usersBody", "Lock").click();

    await vi.waitFor(() => expect(getUsers).toHaveBeenCalledExactlyOnceWith("", 1));
  });
});
