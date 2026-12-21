// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getProfile } from "../auth/account.js";
import { reportEmailConfirmed } from "../auth/email-status.js";
import { clearSession, getEmailConfirmed, isSessionRequired, setEmailConfirmed, setSession } from "../auth/session.js";
import { createUserToken } from "../test-support/tokens.js";
import { createAccountMenu } from "./account-menu.js";
import { ACCOUNT_PAGE, DASHBOARD_PAGE, HOME_PAGE } from "./pages.js";

vi.mock("../auth/account.js", () => ({ getProfile: vi.fn() }));
vi.mock("../auth/session.js", async (importOriginal) => ({
  ...(await importOriginal()),
  isSessionRequired: vi.fn(),
}));

const toggle = (menu) => menu.querySelector(".account-menu__toggle");
const accountHint = (menu) => menu.querySelector(`a[href="${ACCOUNT_PAGE}"] .account-menu__hint`);
const reminds = (menu) => menu.classList.contains("account-menu--remind");

// A page that needs a session, or one that does not.
function openPage(path, { guarded }) {
  window.history.replaceState(null, "", path);
  isSessionRequired.mockReturnValue(guarded);
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  setSession(createUserToken("jane-id", "jane@example.test"), ["User"]);
});

afterEach(() => {
  clearSession();
  vi.resetAllMocks();
});

describe("the account menu's email reminder", () => {
  it("marks the button and the Account row while the email is not confirmed", async () => {
    getProfile.mockResolvedValue({ emailConfirmed: false });
    openPage(DASHBOARD_PAGE, { guarded: true });

    const menu = createAccountMenu();

    await vi.waitFor(() => expect(reminds(menu)).toBe(true));
    expect(toggle(menu).getAttribute("aria-label")).toBe("Account and settings, email not confirmed");
    expect(accountHint(menu).textContent).toBe("Confirm your email");
    expect(menu.querySelectorAll(".account-menu__dot")).toHaveLength(2);
  });

  it("marks nothing for a confirmed email, and remembers it", async () => {
    getProfile.mockResolvedValue({ emailConfirmed: true });
    openPage(DASHBOARD_PAGE, { guarded: true });

    const menu = createAccountMenu();

    await vi.waitFor(() => expect(getEmailConfirmed()).toBe(true));
    expect(reminds(menu)).toBe(false);
    expect(toggle(menu).getAttribute("aria-label")).toBe("Account and settings");
    expect(accountHint(menu).textContent).toBe("Settings and security");
  });

  // An email cannot be changed, so a confirmed one stays confirmed.
  it("asks nothing once the email is known to be confirmed", () => {
    setEmailConfirmed(true);
    openPage(DASHBOARD_PAGE, { guarded: true });

    const menu = createAccountMenu();

    expect(getProfile).not.toHaveBeenCalled();
    expect(reminds(menu)).toBe(false);
  });

  it("asks again while the email is still not confirmed", async () => {
    setEmailConfirmed(false);
    getProfile.mockResolvedValue({ emailConfirmed: true });
    openPage(DASHBOARD_PAGE, { guarded: true });

    const menu = createAccountMenu();

    // The last answer shows at once, and the new one replaces it.
    expect(reminds(menu)).toBe(true);
    await vi.waitFor(() => expect(reminds(menu)).toBe(false));
  });

  // There a refused token would end the session and send the user away from
  // a page they could have stayed on, such as the one confirming the email.
  it("asks nothing on a page that needs no session, and shows the last answer", () => {
    setEmailConfirmed(false);
    openPage(HOME_PAGE, { guarded: false });

    const menu = createAccountMenu();

    expect(getProfile).not.toHaveBeenCalled();
    expect(reminds(menu)).toBe(true);
  });

  it("leaves the asking to the account page, which loads the profile anyway", () => {
    openPage(ACCOUNT_PAGE, { guarded: true });

    const menu = createAccountMenu();

    expect(getProfile).not.toHaveBeenCalled();
    expect(reminds(menu)).toBe(false);
  });

  it("goes as soon as the page learns the email is confirmed", () => {
    setEmailConfirmed(false);
    openPage(HOME_PAGE, { guarded: false });
    const menu = createAccountMenu();

    reportEmailConfirmed(true);

    expect(reminds(menu)).toBe(false);
    expect(accountHint(menu).textContent).toBe("Settings and security");
  });

  it("claims nothing when the backend cannot be asked", async () => {
    getProfile.mockRejectedValue(new Error("down"));
    openPage(DASHBOARD_PAGE, { guarded: true });

    const menu = createAccountMenu();

    await vi.waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(reminds(menu)).toBe(false);
    expect(getEmailConfirmed()).toBeNull();
  });
});
