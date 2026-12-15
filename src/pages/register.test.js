// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import registerPage from "../../pages/register.html?raw";
import { register } from "../auth/authentication.js";

vi.mock("../auth/authentication.js", () => ({ register: vi.fn() }));
vi.mock("../shared/page.js", () => ({ initPage: () => true }));

const element = (id) => document.getElementById(id);

function submit() {
  element("fullName").value = "Jane Goodall";
  element("email").value = "jane@example.com";
  element("password").value = "secret-one";
  element("registerForm").querySelector('[type="submit"]').click();
}

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = registerPage;
  await import("./register.js");
});

afterEach(() => vi.resetAllMocks());

describe("the register page", () => {
  it("says where the confirmation link went once the account is created", async () => {
    register.mockResolvedValue({});

    submit();

    await vi.waitFor(() => expect(element("registeredCard").hidden).toBe(false));
    expect(element("registerCard").hidden).toBe(true);
    expect(element("registeredEmail").textContent).toBe("jane@example.com");
    expect(document.activeElement).toBe(element("registeredTitle"));
  });

  it("keeps the form, with the reason, when the account is refused", async () => {
    register.mockRejectedValue(new Error("This email is already registered."));

    submit();

    await vi.waitFor(() =>
      expect(element("formMessage").textContent).toBe("This email is already registered."),
    );
    expect(element("registerCard").hidden).toBe(false);
    expect(element("registeredCard").hidden).toBe(true);
  });
});
