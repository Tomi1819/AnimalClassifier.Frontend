import { apiFetch } from "./client.js";
import { recognitionPath } from "./recognitions.js";

/**
 * Says where the animal of one of the signed-in user's recognitions was
 * found, in place of wherever was said before. Only they are ever told it.
 *
 * @param place `{ latitude, longitude }`, in degrees.
 * @returns the place as the backend kept it, in the same shape.
 */
export function setPlace(recognitionId, place) {
  return apiFetch(placePath(recognitionId), {
    method: "PUT",
    body: JSON.stringify(place),
  });
}

export function removePlace(recognitionId) {
  return apiFetch(placePath(recognitionId), { method: "DELETE" });
}

function placePath(recognitionId) {
  return `${recognitionPath(recognitionId)}/place`;
}
