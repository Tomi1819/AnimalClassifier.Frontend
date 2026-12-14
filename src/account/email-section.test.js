// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import accountPage from "../../pages/account.html?raw";
import { resendConfirmationEmail } from "../auth/account.js";
import { initEmailSection } from "./email-section.js";

vi.mock("../auth/account.js", () => ({ resendConfirmationEmail: vi.fn() }));

const element = (id) => document.getElementById(id);
const resendButton = () => element("resendConfirmation");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = accountPage;
});

afterEach(() => vi.resetAllMocks());

describe("the account page's email", () => {
  it("asks for nothing once it is confirmed", async () => {
    await initEmailSection(Promise.resolve({ emailConfirmed: true }));

    expect(element("emailSummary").textContent).toMatch(/^Confirmed/);
    expect(resendButton().hidden).toBe(true);
  });

  it("offers another link until it is confirmed", async () => {
    resendConfirmationEmail.mockResolvedValue({ message: "On its way." });
    await initEmailSection(Promise.resolve({ emailConfirmed: false }));

    expect(element("emailSummary").textContent).toMatch(/^Not confirmed/);
    expect(resendButton().hidden).toBe(false);

    resendButton().click();

    await vi.waitFor(() => expect(element("emailMessage").textContent).toBe("On its way."));
    expect(resendButton().disabled).toBe(false);
  });

  it("says why a link could not be sent", async () => {
    resendConfirmationEmail.mockRejectedValue(new Error("Too many requests."));
    await initEmailSection(Promise.resolve({ emailConfirmed: false }));

    resendButton().click();

    await vi.waitFor(() => expect(element("emailMessage").textContent).toBe("Too many requests."));
    expect(resendButton().disabled).toBe(false);
  });

  it("claims nothing when the profile could not be loaded", async () => {
    const served = element("emailSummary").textContent;

    await initEmailSection(Promise.reject(new Error("down")));

    expect(element("emailSummary").textContent).toBe(served);
    expect(resendButton().hidden).toBe(true);
  });
});
