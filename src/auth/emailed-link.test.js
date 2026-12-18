// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { readEmailedLink } from "./emailed-link.js";

const PAGE = "/pages/confirm-email.html";

const openAt = (query) => window.history.replaceState(null, "", `${PAGE}${query}`);

afterEach(() => window.history.replaceState(null, "", "/"));

describe("an emailed link", () => {
  it("gives the address and the token as they were encoded", () => {
    openAt("?email=jane%2Bzoo%40example.com&token=abc-_1");

    expect(readEmailedLink()).toEqual({ email: "jane+zoo@example.com", token: "abc-_1" });
  });

  it("leaves neither of them in the address bar", () => {
    openAt("?email=jane%40example.com&token=abc");

    readEmailedLink();

    expect(window.location.pathname + window.location.search).toBe(PAGE);
  });

  it.each(["", "?email=jane%40example.com", "?token=abc"])("is null when cut short to '%s'", (query) => {
    openAt(query);

    expect(readEmailedLink()).toBeNull();
  });

  // The address no longer carries the link by then.
  it("is read again when the page is reloaded", () => {
    openAt("?email=jane%40example.com&token=abc");
    readEmailedLink();

    expect(readEmailedLink()).toEqual({ email: "jane@example.com", token: "abc" });
  });

  it("gives way to a link cut short that the tab opens next", () => {
    openAt("?email=jane%40example.com&token=abc");
    readEmailedLink();

    window.history.replaceState(window.history.state, "", `${PAGE}?email=john%40example.com`);

    expect(readEmailedLink()).toBeNull();
  });
});
