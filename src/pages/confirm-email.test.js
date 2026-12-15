// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import confirmEmailPage from "../../pages/confirm-email.html?raw";
import { confirmEmail } from "../auth/authentication.js";

vi.mock("../auth/authentication.js", () => ({ confirmEmail: vi.fn() }));
vi.mock("../shared/page.js", () => ({ initPage: () => true }));

const element = (id) => document.getElementById(id);
const submitButton = () => element("confirmEmailForm").querySelector("button");

async function openWith(query) {
  window.history.replaceState(null, "", `/pages/confirm-email.html${query}`);
  await import("./confirm-email.js");
}

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = confirmEmailPage;
});

afterEach(() => vi.resetAllMocks());

describe("the confirm email page", () => {
  // A mail scanner opens the link too, and must not confirm it.
  it("confirms nothing until the button is pressed", async () => {
    await openWith("?email=jane%40example.com&token=abc");

    expect(element("linkEmail").textContent).toBe("jane@example.com");
    expect(confirmEmail).not.toHaveBeenCalled();
  });

  it("confirms the link's email and leads on to the dashboard", async () => {
    confirmEmail.mockResolvedValue({ message: "Your email is confirmed." });
    await openWith("?email=jane%40example.com&token=abc");

    submitButton().click();

    await vi.waitFor(() => expect(element("formMessage").textContent).toBe("Your email is confirmed."));
    expect(confirmEmail).toHaveBeenCalledWith("jane@example.com", "abc");
    expect(element("confirmEmailForm").hidden).toBe(true);
    expect(element("newLinkHint").hidden).toBe(true);
    expect(element("confirmedHint").hidden).toBe(false);
  });

  it("says why a link was refused, and where to ask for another", async () => {
    confirmEmail.mockRejectedValue(new Error("This link is no longer valid."));
    await openWith("?email=jane%40example.com&token=old");

    submitButton().click();

    await vi.waitFor(() => expect(element("formMessage").textContent).toBe("This link is no longer valid."));
    expect(submitButton().disabled).toBe(false);
    expect(element("newLinkHint").hidden).toBe(false);
  });

  it("offers no button for an incomplete link", async () => {
    await openWith("?email=jane%40example.com");

    expect(element("confirmEmailForm").hidden).toBe(true);
    expect(element("formMessage").textContent).toContain("incomplete");
  });
});
