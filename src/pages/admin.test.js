// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import adminPage from "../../pages/admin.html?raw";
import { getAuditLog, getUserHistory, getUsers, lockUser } from "../api/admin.js";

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
  Element.prototype.scrollIntoView = vi.fn();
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

  it("shows the last search made, whichever is answered last", async () => {
    const slow = Promise.withResolvers();
    getUsers.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(users("carl"));

    searchFor("ann");
    searchFor("carl");
    await vi.waitFor(() => expect(element("usersBody").textContent).toContain("carl"));
    slow.resolve(users("ann"));
    await new Promise((resolve) => setTimeout(resolve));

    expect(element("usersBody").textContent).toContain("carl");
    expect(element("usersBody").textContent).not.toContain("ann");
  });

  it("keeps a search made while a user is being changed", async () => {
    const change = Promise.withResolvers();
    const carl = Promise.withResolvers();
    lockUser.mockReturnValueOnce(change.promise);
    button("usersBody", "Lock").click();
    await vi.waitFor(() => expect(lockUser).toHaveBeenCalled());

    getUsers.mockImplementation((search) => (search === "carl" ? carl.promise : Promise.resolve(users("ann"))));
    searchFor("carl");
    change.resolve(null);
    await vi.waitFor(() => expect(element("adminStatus").textContent).toBe("The account is locked."));
    carl.resolve(users("carl"));

    await vi.waitFor(() => expect(element("usersBody").textContent).toContain("carl"));
    expect(getUsers).toHaveBeenLastCalledWith("carl", 1);
  });

  it("keeps a page turned to while a user is being changed", async () => {
    const change = Promise.withResolvers();
    lockUser.mockReturnValueOnce(change.promise);
    button("usersBody", "Lock").click();
    await vi.waitFor(() => expect(lockUser).toHaveBeenCalled());

    const second = Promise.withResolvers();
    getUsers.mockImplementation((_, page) => (page === 2 ? second.promise : Promise.resolve(users("ann"))));
    button("usersPager", "Next").click();
    change.resolve(null);
    await vi.waitFor(() => expect(element("adminStatus").textContent).toBe("The account is locked."));
    second.resolve({ ...users("dora"), page: 2 });

    await vi.waitFor(() => expect(element("usersBody").textContent).toContain("dora"));
    expect(element("usersPager").textContent).toContain("Page 2");
  });

  it("reloads the page shown when turning to another failed", async () => {
    getUsers.mockRejectedValueOnce(new Error("down"));
    button("usersPager", "Next").click();
    await vi.waitFor(() => expect(element("usersError").textContent).toBe("down"));

    lockUser.mockResolvedValue(null);
    getUsers.mockClear();
    button("usersBody", "Lock").click();

    await vi.waitFor(() => expect(getUsers).toHaveBeenCalledExactlyOnceWith("", 1));
  });

  it("reloads the search shown when another failed", async () => {
    getUsers.mockResolvedValueOnce(users("anna"));
    searchFor("ann");
    await vi.waitFor(() => expect(element("usersBody").textContent).toContain("anna"));

    getUsers.mockRejectedValueOnce(new Error("down"));
    searchFor("carl");
    await vi.waitFor(() => expect(element("usersError").textContent).toBe("down"));

    lockUser.mockResolvedValue(null);
    getUsers.mockClear();
    button("usersBody", "Lock").click();

    await vi.waitFor(() => expect(getUsers).toHaveBeenCalledExactlyOnceWith("ann", 1));
  });

  it("shows the history asked for last, whichever is answered last", async () => {
    const slow = Promise.withResolvers();
    getUserHistory.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(NO_ENTRIES);
    const [annsHistory, bobsHistory] = [...element("usersBody").querySelectorAll("button")].filter(
      (found) => found.textContent === "History",
    );

    annsHistory.click();
    bobsHistory.click();
    await vi.waitFor(() => expect(element("historyTitle").textContent).toContain("bob"));
    slow.resolve(NO_ENTRIES);
    await new Promise((resolve) => setTimeout(resolve));

    expect(element("historyTitle").textContent).toContain("bob");
  });

  it("keeps a history closed while its next page was on its way", async () => {
    const entries = { ...NO_ENTRIES, totalCount: 60 };
    const next = Promise.withResolvers();
    getUserHistory.mockResolvedValueOnce(entries).mockReturnValueOnce(next.promise);
    button("usersBody", "History").click();
    await vi.waitFor(() => expect(element("historySection").hidden).toBe(false));

    button("historyPager", "Next").click();
    element("closeHistory").click();
    next.resolve({ ...entries, page: 2 });
    await new Promise((resolve) => setTimeout(resolve));

    expect(element("historySection").hidden).toBe(true);
  });
});

describe("the admin page's errors", () => {
  const DOWN = new Error("down");
  const LONG_LOG = { ...NO_ENTRIES, totalCount: 60 };

  async function failToSearch() {
    getUsers.mockRejectedValueOnce(DOWN);
    searchFor("carl");
    await vi.waitFor(() => expect(element("usersError").textContent).toBe("down"));
  }

  async function failToOpenHistory() {
    getUserHistory.mockRejectedValueOnce(DOWN);
    button("usersBody", "History").click();
    await vi.waitFor(() => expect(element("historyError").textContent).toBe("down"));
  }

  // Locking a user shows the audit log afresh, this time with pages to turn.
  async function lockSomeone() {
    lockUser.mockResolvedValue(null);
    button("usersBody", "Lock").click();
    await vi.waitFor(() => expect(element("adminStatus").textContent).toBe("The account is locked."));
  }

  it("drops a search's error once another search works", async () => {
    await failToSearch();

    searchFor("ann");

    await vi.waitFor(() => expect(element("usersError").hidden).toBe(true));
  });

  it("keeps saying that a user was changed once the users are reloaded", async () => {
    getUsers.mockResolvedValueOnce(users("carl"));

    await lockSomeone();
    await vi.waitFor(() => expect(element("usersBody").textContent).toContain("carl"));

    expect(element("adminStatus").hidden).toBe(false);
    expect(element("adminStatus").textContent).toBe("The account is locked.");
  });

  it("says that a user was changed though the users could not be reloaded", async () => {
    getUsers.mockRejectedValueOnce(DOWN);

    await lockSomeone();
    await vi.waitFor(() => expect(element("usersError").textContent).toBe("down"));

    expect(element("adminStatus").textContent).toBe("The account is locked.");
  });

  it("keeps the reason a change was refused through a later search", async () => {
    lockUser.mockRejectedValueOnce(new Error("You cannot lock yourself."));
    button("usersBody", "Lock").click();
    await vi.waitFor(() => expect(element("adminStatus").textContent).toBe("You cannot lock yourself."));

    getUsers.mockResolvedValueOnce(users("carl"));
    searchFor("carl");
    await vi.waitFor(() => expect(element("usersBody").textContent).toContain("carl"));

    expect(element("adminStatus").hidden).toBe(false);
  });

  it("drops a history's error once another history opens", async () => {
    await failToOpenHistory();

    getUserHistory.mockResolvedValueOnce(NO_ENTRIES);
    button("usersBody", "History").click();

    await vi.waitFor(() => expect(element("historySection").hidden).toBe(false));
    expect(element("historyError").hidden).toBe(true);
  });

  it("drops a history's error once other users are shown", async () => {
    await failToOpenHistory();

    searchFor("ann");

    await vi.waitFor(() => expect(element("historyError").hidden).toBe(true));
  });

  it("drops a history's error once the history is closed", async () => {
    getUserHistory.mockResolvedValueOnce({ ...NO_ENTRIES, totalCount: 60 }).mockRejectedValueOnce(DOWN);
    button("usersBody", "History").click();
    await vi.waitFor(() => expect(element("historySection").hidden).toBe(false));
    button("historyPager", "Next").click();
    await vi.waitFor(() => expect(element("historyError").textContent).toBe("down"));

    element("closeHistory").click();

    expect(element("historyError").hidden).toBe(true);
  });

  it("keeps the audit log's error until the log itself loads", async () => {
    getAuditLog.mockResolvedValue(LONG_LOG);
    await lockSomeone();
    await vi.waitFor(() => expect(button("auditPager", "Next").disabled).toBe(false));

    getAuditLog.mockRejectedValueOnce(DOWN);
    button("auditPager", "Next").click();
    await vi.waitFor(() => expect(element("auditError").textContent).toBe("down"));

    getUsers.mockResolvedValueOnce(users("carl"));
    searchFor("carl");
    await vi.waitFor(() => expect(element("usersBody").textContent).toContain("carl"));
    expect(element("auditError").hidden).toBe(false);

    await vi.waitFor(() => expect(button("auditPager", "Next").disabled).toBe(false));
    button("auditPager", "Next").click();
    await vi.waitFor(() => expect(element("auditError").hidden).toBe(true));
  });
});
