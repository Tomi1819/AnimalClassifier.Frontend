import { deleteRecognition } from "../api/recognitions.js";
import { askToConfirm } from "../shared/confirm.js";

/**
 * Deletes one of the signed-in user's recognitions for good, once they have
 * agreed to it, as it cannot be taken back.
 *
 * @returns whether it was deleted, which it is not when the user says no.
 * @throws {ApiError} when the backend could not delete it.
 */
export async function deleteAfterAsking(recognition) {
  const agreed = await askToConfirm(
    `Delete this ${recognition.type}?`,
    "It goes for good, with anything you said of it, and your statistics and collection no longer count it. You may also lose a level or badges it counted towards.",
  );

  if (!agreed) {
    return false;
  }

  await deleteRecognition(recognition.id);
  return true;
}
