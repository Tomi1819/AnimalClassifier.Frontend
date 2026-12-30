import { apiFetch } from "./client.js";
import { recognitionPath } from "./recognitions.js";

/**
 * A note is at most so long; the backend refuses longer.
 */
export const MAX_NOTE_LENGTH = 500;

/**
 * Keeps a note on one of the signed-in user's recognitions, in place of any it
 * had before. Only they are ever told it.
 *
 * @returns the note as the backend kept it.
 */
export async function setNote(recognitionId, note) {
  const kept = await apiFetch(notePath(recognitionId), {
    method: "PUT",
    body: JSON.stringify({ note }),
  });

  return kept.note;
}

export function removeNote(recognitionId) {
  return apiFetch(notePath(recognitionId), { method: "DELETE" });
}

function notePath(recognitionId) {
  return `${recognitionPath(recognitionId)}/note`;
}
