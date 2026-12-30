// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { changePassword, resendConfirmationEmail } from "../auth/account.js";
import { confirmEmail } from "../auth/authentication.js";
import { listPasskeys, removePasskey } from "../auth/passkeys.js";
import { getRecognitionAchievements } from "./achievements.js";
import { getKnownAnimals, giveFeedback, withdrawFeedback } from "./feedback.js";
import { removeNote, setNote } from "./notes.js";
import { removePlace, setPlace } from "./places.js";
import {
  deleteRecognition,
  getCollectionFind,
  getHistory,
  getMostCommonAnimals,
  searchAnimals,
  uploadImage,
  uploadVideo,
} from "./recognitions.js";

// Where each call goes, as the backend's routes have them. Nothing else checks
// them short of a running backend, so a wrong one would show only in use.
let fetchMock;

beforeEach(() => {
  fetchMock = vi.fn().mockImplementation(() =>
    Promise.resolve(new Response(JSON.stringify({ token: "token", roles: [] }), { status: 200 })),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("the API's routes", () => {
  it.each([
    ["the history", () => getHistory(2), "GET", "/api/history?page=2"],
    ["the search", () => searchAnimals("red fox"), "GET", "/api/history/search?term=red+fox"],
    ["a recognition's deletion", () => deleteRecognition(42), "DELETE", "/api/recognitions/42"],
    ["a recognition's find", () => getCollectionFind(42), "GET", "/api/recognitions/42/find"],
    [
      "a recognition's achievements",
      () => getRecognitionAchievements(42, "Europe/Sofia"),
      "GET",
      "/api/recognitions/42/achievements?timeZone=Europe%2FSofia",
    ],
    ["feedback on a recognition", () => giveFeedback(42, {}), "PUT", "/api/recognitions/42/feedback"],
    ["withdrawing it", () => withdrawFeedback(42), "DELETE", "/api/recognitions/42/feedback"],
    ["where an animal was found", () => setPlace(42, {}), "PUT", "/api/recognitions/42/place"],
    ["removing it", () => removePlace(42), "DELETE", "/api/recognitions/42/place"],
    ["a note on a recognition", () => setNote(42, "At the zoo"), "PUT", "/api/recognitions/42/note"],
    ["removing that", () => removeNote(42), "DELETE", "/api/recognitions/42/note"],
    ["the animals the model knows", () => getKnownAnimals(), "GET", "/api/animals"],
    ["the animals recognised most", () => getMostCommonAnimals(), "GET", "/api/statistics/top-animals"],
    ["a new password", () => changePassword("old", "new"), "PUT", "/api/account/password"],
    ["confirming an email", () => confirmEmail("a@b.c", "t"), "POST", "/api/auth/confirm-email"],
    [
      "asking for another confirmation link",
      () => resendConfirmationEmail(),
      "POST",
      "/api/account/resend-confirmation-email",
    ],
    ["the passkeys", () => listPasskeys(), "GET", "/api/passkeys"],
    ["a passkey's removal", () => removePasskey("abc"), "DELETE", "/api/passkeys/abc"],
  ])("sends %s to its route", async (_, call, method, path) => {
    await call();

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(path);
    expect(options.method ?? "GET").toBe(method);
  });

  it.each([
    ["an image", uploadImage, "/api/recognitions/images"],
    ["a video", uploadVideo, "/api/recognitions/videos"],
  ])("uploads %s in the file field", async (_, upload, path) => {
    const file = new File(["bytes"], "upload.bin");

    await upload(file);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(path);
    expect(options.method).toBe("POST");
    expect(options.body.get("file")).toBe(file);
  });
});
