import { apiFetch } from "./client.js";

const RECOGNITIONS_PATH = "/api/recognitions";
const IMAGES_PATH = "/api/recognitions/images";
const VIDEOS_PATH = "/api/recognitions/videos";
const HISTORY_PATH = "/api/history";
const SEARCH_PATH = "/api/history/search";
const STATISTICS_PATH = "/api/statistics";
const COLLECTION_PATH = "/api/collection";

// The form field the backend reads an upload from.
const FILE_FIELD = "file";

const BYTES_PER_MEGABYTE = 1024 * 1024;

/**
 * The largest file the backend accepts, image or video. It is the backend's
 * UploadValidator.MaxFileSize, and the two have to match, as do the hints the
 * dashboard's dropzones give.
 */
export const MAX_UPLOAD_MEGABYTES = 5;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MEGABYTES * BYTES_PER_MEGABYTE;

/**
 * Recognises the animal in an image, and adds it to the signed-in user's
 * history.
 *
 * @returns the recognition it made, in the shape every answer gives one:
 *   `{ id, mediaPath, isVideo, recognizedAnimal, predictionScore,
 *   framesProcessed, dateRecognized, feedback, place }`, where the score is a
 *   number from 0 to 1, `place` is where the user found the animal, and
 *   `framesProcessed`, `feedback` and `place` are null for a new image.
 */
export function uploadImage(file) {
  return upload(IMAGES_PATH, file);
}

/**
 * Recognises the animals in a video, a frame at a time, and adds it to the
 * signed-in user's history.
 *
 * @returns the recognition as `uploadImage` gives one, with `topAnimals`
 *   added, each `{ animalName, averageScore }`, strongest first. Only the
 *   upload tells them, as the backend does not keep them.
 */
export function uploadVideo(file) {
  return upload(VIDEOS_PATH, file);
}

/**
 * Where one of the signed-in user's recognitions is, which what is said of
 * it, what it found and what it earned are under.
 */
export function recognitionPath(recognitionId) {
  return `${RECOGNITIONS_PATH}/${encodeURIComponent(recognitionId)}`;
}

/**
 * One page of the signed-in user's recognitions, most recent first.
 *
 * @param page counted from 1.
 * @returns `{ items, page, pageSize, totalCount }`, where each of the items is
 *   a recognition as `uploadImage` gives one.
 */
export function getHistory(page) {
  return apiFetch(`${HISTORY_PATH}?${new URLSearchParams({ page })}`);
}

/**
 * Clears the signed-in user's history, which takes its images out of the
 * search as well, and forgets their places and notes. The recognitions are
 * kept, so the statistics page still counts them.
 */
export function clearHistory() {
  return apiFetch(HISTORY_PATH, { method: "DELETE" });
}

/**
 * Deletes one of the signed-in user's recognitions for good, image or video.
 * Unlike clearing the history, its file and any feedback on it go too, and
 * the statistics, the collection and the achievements no longer count it.
 */
export function deleteRecognition(recognitionId) {
  return apiFetch(recognitionPath(recognitionId), { method: "DELETE" });
}

/**
 * Finds the animals whose name contains the term, among the signed-in user's
 * own images. No other user's images are ever found.
 *
 * @param signal calls the search off, such as one a newer search replaces.
 * @returns a list of `{ animalName, count, images }`, where `count` is how
 *   many of the user's images the animal was recognised in, and `images` are
 *   the recognitions of only the most recent of them, at most 12, each as
 *   `uploadImage` gives one.
 * @throws {ApiError} with status 404 when no animal matches.
 */
export function searchAnimals(term, signal) {
  return apiFetch(`${SEARCH_PATH}?${new URLSearchParams({ term })}`, { signal });
}

/**
 * @returns how many recognitions the signed-in user has made, as a number.
 */
export function getTotalRecognitions() {
  return apiFetch(`${STATISTICS_PATH}/total`);
}

/**
 * @returns the animals the signed-in user recognised most, as a list of
 *   `{ animalName, count, hasImages }`, most first, where `hasImages` is
 *   whether a search finds any image of it. Only the leaders are listed.
 */
export function getMostCommonAnimals() {
  return apiFetch(`${STATISTICS_PATH}/top-animals`);
}

/**
 * How many recognitions the signed-in user made on each of the last days.
 *
 * @param timeZone the IANA time zone the days start and end in.
 * @returns a list of `{ date, count }`, oldest first and ending today, where
 *   `date` is a day such as "2026-10-03".
 */
export function getActivity(days, timeZone) {
  return apiFetch(`${STATISTICS_PATH}/activity?${new URLSearchParams({ days, timeZone })}`);
}

/**
 * What one recognition did for the signed-in user's collection, as the
 * backend names it.
 */
export const FIND_STATUS = Object.freeze({
  // The first of their recognitions to find its animal.
  FIRST_FIND: "FirstFind",
  // Another of their recognitions found the animal already.
  ALREADY_FOUND: "AlreadyFound",
  // The model was not sure enough of the animal, which saying it was right
  // finds.
  UNCONFIRMED: "Unconfirmed",
  // It finds no animal the model knows.
  NONE: "None",
});

/**
 * Every animal the model knows, and which of them the signed-in user has
 * found. A recognition, of an image or a video, finds an animal when the
 * model was sure enough of it or the user says it shows that animal, and an
 * animal stays found when the history is cleared.
 *
 * @returns `{ knownCount, foundCount, animals }`, where each of the animals,
 *   in alphabetical order, is `{ animalName, count, dateFirstRecognized,
 *   bestImage }`. One not found yet has a `count` of 0 and no date, and
 *   `bestImage` is the recognition of the image that shows it best, as an
 *   upload's answer gives one, or null when the history holds none, as for one
 *   found only in videos.
 */
export function getCollection() {
  return apiFetch(COLLECTION_PATH);
}

/**
 * What one of the signed-in user's recognitions did for their collection, as
 * it stands now: saying whether the model was right changes it.
 *
 * @returns `{ status, animalName, foundCount, knownCount }`, where `status` is
 *   one of FIND_STATUS, and `animalName` the animal it finds, or would once
 *   confirmed, which is null for FIND_STATUS.NONE.
 */
export function getCollectionFind(recognitionId) {
  return apiFetch(`${recognitionPath(recognitionId)}/find`);
}

function upload(path, file) {
  const body = new FormData();
  body.append(FILE_FIELD, file);

  return apiFetch(path, { method: "POST", body });
}
