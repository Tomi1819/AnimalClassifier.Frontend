// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { createToken, createUserToken, EMAIL_CLAIM } from "../test-support/tokens.js";
import {
  clearSession,
  getEmailConfirmed,
  getToken,
  getUserEmail,
  isAdmin,
  setEmailConfirmed,
  setSession,
} from "./session.js";

const SECONDS_PER_HOUR = 3600;

afterEach(() => clearSession());

describe("getToken", () => {
  it("hands out a token that has not expired", () => {
    const token = createToken({ exp: nowInSeconds() + SECONDS_PER_HOUR });
    setSession(token, []);

    expect(getToken()).toBe(token);
  });

  // A token outlives the browser being closed, so its own expiry is what ends it.
  it("forgets a token that has expired", () => {
    setSession(createToken({ exp: nowInSeconds() - 1 }), ["Admin"]);

    expect(getToken()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("leaves a token without an expiry for the backend to judge", () => {
    const token = createToken({});
    setSession(token, []);

    expect(getToken()).toBe(token);
  });
});

describe("getUserEmail", () => {
  it("reads the email from the claim the backend writes", () => {
    setSession(createToken({ [EMAIL_CLAIM]: "user@example.test" }), []);

    expect(getUserEmail()).toBe("user@example.test");
  });

  // The payload is UTF-8, which atob alone would read as Latin-1.
  it("reads an email that is not ASCII", () => {
    setSession(createToken({ email: "zoë@example.test" }), []);

    expect(getUserEmail()).toBe("zoë@example.test");
  });

  it("is null when no one is signed in", () => {
    expect(getUserEmail()).toBeNull();
  });
});

describe("isAdmin", () => {
  it("is true for a session with the Admin role", () => {
    setSession(createToken({}), ["User", "Admin"]);

    expect(isAdmin()).toBe(true);
  });

  it("is false once the session has ended", () => {
    setSession(createToken({ exp: nowInSeconds() - 1 }), ["Admin"]);

    expect(isAdmin()).toBe(false);
  });
});

describe("getEmailConfirmed", () => {
  it("is null until the backend has said", () => {
    setSession(createUserToken("jane-id", "jane@example.test"), []);

    expect(getEmailConfirmed()).toBeNull();
  });

  it("gives back what the backend said, either way", () => {
    setSession(createUserToken("jane-id", "jane@example.test"), []);

    setEmailConfirmed(false);
    expect(getEmailConfirmed()).toBe(false);

    setEmailConfirmed(true);
    expect(getEmailConfirmed()).toBe(true);
  });

  // Signing in over another account's session, on a shared browser.
  it("tells another account nothing of the one before", () => {
    setSession(createUserToken("jane-id", "jane@example.test"), []);
    setEmailConfirmed(true);

    setSession(createUserToken("john-id", "john@example.test"), []);

    expect(getEmailConfirmed()).toBeNull();
  });

  it("is forgotten with the session", () => {
    setSession(createUserToken("jane-id", "jane@example.test"), []);
    setEmailConfirmed(true);

    clearSession();
    setSession(createUserToken("jane-id", "jane@example.test"), []);

    expect(getEmailConfirmed()).toBeNull();
  });

  it("is null when no one is signed in", () => {
    setEmailConfirmed(true);

    expect(getEmailConfirmed()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("treats a value it cannot read as none", () => {
    setSession(createUserToken("jane-id", "jane@example.test"), []);
    localStorage.setItem("emailConfirmed", "{not json");

    expect(getEmailConfirmed()).toBeNull();
  });
});

function nowInSeconds() {
  return Math.floor(Date.now() / 1000);
}
