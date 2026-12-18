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
 * They are kept instead with the tab's own entry in its history, which shows
 * in neither, so that reloading the page still finds them.
 *
 * @returns `{ email, token }`, or null when the link arrived without them.
 */
export function readEmailedLink() {
  // A link in the address is the one just followed, even one cut short.
  const link = window.location.search ? linkInAddress() : linkKeptByTab();

  window.history.replaceState(link === null ? null : { emailedLink: link }, "", window.location.pathname);

  return link;
}

function linkInAddress() {
  const parameters = new URLSearchParams(window.location.search);
  const email = parameters.get("email");
  const token = parameters.get("token");

  return email && token ? { email, token } : null;
}

function linkKeptByTab() {
  const link = window.history.state?.emailedLink;

  return link?.email && link?.token ? { email: link.email, token: link.token } : null;
}
