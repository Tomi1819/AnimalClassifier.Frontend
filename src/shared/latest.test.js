import { describe, expect, it } from "vitest";
import { trackLatest } from "./latest.js";

describe("trackLatest", () => {
  it("holds a request to be the latest until another is made", () => {
    const start = trackLatest();

    const isFirstLatest = start();
    expect(isFirstLatest()).toBe(true);

    const isSecondLatest = start();
    expect(isFirstLatest()).toBe(false);
    expect(isSecondLatest()).toBe(true);
  });

  it("keeps each place's requests apart", () => {
    const isLatest = trackLatest()();

    trackLatest()();

    expect(isLatest()).toBe(true);
  });
});
