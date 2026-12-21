// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import accountPage from "../../pages/account.html?raw";
import { getProfile, resendConfirmationEmail } from "../auth/account.js";
import { EMAIL_STATUS_EVENT } from "../auth/email-status.js";
import { initEmailSection } from "./email-section.js";

vi.mock("../auth/account.js", () => ({ getProfile: vi.fn(), resendConfirmationEmail: vi.fn() }));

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
    getProfile.mockResolvedValue({ emailConfirmed: false });
    await initEmailSection(Promise.resolve({ emailConfirmed: false }));

    resendButton().click();

    await vi.waitFor(() => expect(getProfile).toHaveBeenCalled());
    await vi.waitFor(() => expect(resendButton().disabled).toBe(false));
    expect(element("emailMessage").textContent).toBe("Too many requests.");
    expect(element("emailMessage").hidden).toBe(false);
    expect(resendButton().hidden).toBe(false);
  });

  // Confirmed in another tab after this page loaded, which is why the backend
  // refused to send another link.
  it("shows the email as confirmed once the backend says it already is", async () => {
    resendConfirmationEmail.mockRejectedValue(new Error("Your email is already confirmed."));
    getProfile.mockResolvedValue({ emailConfirmed: true });
    await initEmailSection(Promise.resolve({ emailConfirmed: false }));

    resendButton().click();

    await vi.waitFor(() => expect(resendButton().hidden).toBe(true));
    expect(element("emailSummary").textContent).toMatch(/^Confirmed/);
    expect(element("emailMessage").hidden).toBe(true);
  });

  // The account menu does not ask on this page, so the row tells it.
  it("tells the page what it heard", async () => {
    const heard = vi.fn();
    window.addEventListener(EMAIL_STATUS_EVENT, (event) => heard(event.detail.confirmed), { once: true });

    await initEmailSection(Promise.resolve({ emailConfirmed: false }));

    expect(heard).toHaveBeenCalledWith(false);
  });

  it("claims nothing when the profile could not be loaded", async () => {
    const served = element("emailSummary").textContent;

    await initEmailSection(Promise.reject(new Error("down")));

    expect(element("emailSummary").textContent).toBe(served);
    expect(resendButton().hidden).toBe(true);
  });
});
