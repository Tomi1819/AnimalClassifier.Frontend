import { getProfile, resendConfirmationEmail } from "../auth/account.js";
import { reportEmailConfirmed } from "../auth/email-status.js";
import { hideMessage, showError, showProgress, showSuccess } from "../shared/feedback.js";

const CONFIRMED_SUMMARY = "Confirmed. Password resets and security alerts are sent here.";
// True as well of an account made before links were sent, which never had one.
const UNCONFIRMED_SUMMARY = "Not confirmed yet. We can email you a link to confirm it.";

/**
 * Says whether the account's email is confirmed, and sends a link to confirm
 * it while it is not.
 *
 * @param profile a promise of the account's profile, as `getProfile` gives it.
 */
export async function initEmailSection(profile) {
  const section = collectSectionElements();

  section.button.addEventListener("click", () => sendLink(section));

  await showWhetherConfirmed(section, profile);
}

function collectSectionElements() {
  return {
    summary: document.getElementById("emailSummary"),
    button: document.getElementById("resendConfirmation"),
    message: document.getElementById("emailMessage"),
  };
}

/**
 * @returns whether the email is confirmed, or false when the profile could
 *   not be loaded.
 */
async function showWhetherConfirmed(section, profile) {
  try {
    const { emailConfirmed } = await profile;

    // The account menu does not ask on this page, and follows what it hears.
    reportEmailConfirmed(emailConfirmed);

    section.summary.textContent = emailConfirmed ? CONFIRMED_SUMMARY : UNCONFIRMED_SUMMARY;
    section.button.hidden = emailConfirmed;
    return emailConfirmed;
  } catch {
    // The name's row, which waits on the same profile, reports the failure.
    // This one keeps the words it was served with.
    return false;
  }
}

async function sendLink(section) {
  // Each request mails another link and spends one of the few the backend
  // allows in a while.
  section.button.disabled = true;
  showProgress(section.message, "Sending the link...");

  try {
    const { message } = await resendConfirmationEmail();
    showSuccess(section.message, message);
  } catch (error) {
    console.error("Sending a confirmation link failed:", error);
    showError(section.message, error.message);

    // The email may have been confirmed since the page loaded, in another tab
    // or on another device, which the backend refuses the request for. The
    // row then says so, and needs no error under it.
    if (await showWhetherConfirmed(section, getProfile())) {
      hideMessage(section.message);
    }
  } finally {
    section.button.disabled = false;
  }
}
