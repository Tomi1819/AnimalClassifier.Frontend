/**
 * Shown in place of a page's form when the link that opened it lacks a part,
 * as one cut short by a mail program does.
 */
export const INCOMPLETE_LINK_MESSAGE = "This link is incomplete. Please ask for a new one.";

/**
 * Reads the address and the token out of the emailed link that opened the
 * page, then takes them back out of the address bar. The token is a credential
 * for as long as it lives, and leaving it there would put it in the browser's
 * history and in any URL the user copies out of it.
 *
 * @returns `{ email, token }`, or null when the link arrived without them.
 */
export function readEmailedLink() {
  const parameters = new URLSearchParams(window.location.search);
  const email = parameters.get("email");
  const token = parameters.get("token");

  window.history.replaceState(null, "", window.location.pathname);

  return email && token ? { email, token } : null;
}
