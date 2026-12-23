import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteRecognition } from "../api/recognitions.js";
import { askToConfirm } from "../shared/confirm.js";
import { deleteAfterAsking } from "./deletion.js";

vi.mock("../api/recognitions.js", () => ({ deleteRecognition: vi.fn() }));
vi.mock("../shared/confirm.js", () => ({ askToConfirm: vi.fn() }));

const VIDEO = { id: 3, type: "video" };

afterEach(() => vi.resetAllMocks());

describe("deleteAfterAsking", () => {
  it("asks about the kind of recognition it is", async () => {
    askToConfirm.mockResolvedValue(false);

    await deleteAfterAsking(VIDEO);

    expect(askToConfirm).toHaveBeenCalledWith("Delete this video?", expect.any(String));
  });

  it("deletes nothing when the user says no", async () => {
    askToConfirm.mockResolvedValue(false);

    expect(await deleteAfterAsking(VIDEO)).toBe(false);
    expect(deleteRecognition).not.toHaveBeenCalled();
  });

  it("deletes the recognition once the user agrees", async () => {
    askToConfirm.mockResolvedValue(true);
    deleteRecognition.mockResolvedValue(null);

    expect(await deleteAfterAsking(VIDEO)).toBe(true);
    expect(deleteRecognition).toHaveBeenCalledWith(VIDEO.id);
  });

  it("lets the caller say why the backend could not delete it", async () => {
    askToConfirm.mockResolvedValue(true);
    deleteRecognition.mockRejectedValue(new Error("Cannot reach the server."));

    await expect(deleteAfterAsking(VIDEO)).rejects.toThrow("Cannot reach the server.");
  });
});
