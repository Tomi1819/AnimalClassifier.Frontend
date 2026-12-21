import { getProfile } from "./account.js";
import { getEmailConfirmed, setEmailConfirmed } from "./session.js";

/**
 * Sent on `window` whenever the page learns whether the signed-in user's email
 * is confirmed, with `{ confirmed }` as its detail. The account menu listens,
 * so that its reminder goes the moment the email is confirmed on the page.
 */
export const EMAIL_STATUS_EVENT = "emailstatus";

/**
 * Keeps what the backend said about the signed-in user's email, and tells the
 * page.
 */
export function reportEmailConfirmed(confirmed) {
  setEmailConfirmed(confirmed);
  window.dispatchEvent(new CustomEvent(EMAIL_STATUS_EVENT, { detail: { confirmed } }));
}

/**
 * Asks the backend whether the signed-in user's email is confirmed, and
 * reports the answer.
 *
 * Nothing is asked once it has said yes. An account's email cannot be changed,
 * so a confirmed one stays confirmed, and only an account that still has to
 * confirm pays for the request.
 *
 * Only for a page that needs a session: a token the backend refuses ends the
 * session, and on any other page that would send the user away from it.
 */
export async function checkEmailConfirmed() {
  if (getEmailConfirmed() === true) {
    return;
  }

  try {
    const { emailConfirmed } = await getProfile();
    reportEmailConfirmed(emailConfirmed);
  } catch (error) {
    // A reminder that cannot be checked is left as it was. The page's own
    // requests are the ones that report a server out of reach.
    console.error("Checking whether the email is confirmed failed:", error);
  }
}
