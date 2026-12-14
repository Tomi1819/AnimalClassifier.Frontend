import { resendConfirmationEmail } from "../auth/account.js";
import { showError, showProgress, showSuccess } from "../shared/feedback.js";

const CONFIRMED_SUMMARY = "Confirmed. Password resets and security alerts are sent here.";
const UNCONFIRMED_SUMMARY = "Not confirmed yet. Open the link we emailed you, or ask for a new one.";

/**
 * Says whether the account's email is confirmed, and sends another link while
 * it is not.
 *
 * @param profile a promise of the account's profile, as `getProfile` gives it.
 */
export async function initEmailSection(profile) {
  const section = collectSectionElements();

  section.button.addEventListener("click", () => resend(section));

  await showWhetherConfirmed(section, profile);
}

function collectSectionElements() {
  return {
    summary: document.getElementById("emailSummary"),
    button: document.getElementById("resendConfirmation"),
    message: document.getElementById("emailMessage"),
  };
}

async function showWhetherConfirmed(section, profile) {
  try {
    const { emailConfirmed } = await profile;

    section.summary.textContent = emailConfirmed ? CONFIRMED_SUMMARY : UNCONFIRMED_SUMMARY;
    section.button.hidden = emailConfirmed;
  } catch {
    // The name's row, which waits on the same profile, reports the failure.
    // This one keeps the words it was served with.
  }
}

async function resend(section) {
  // Each request mails another link and spends one of the few the backend
  // allows in a while.
  section.button.disabled = true;
  showProgress(section.message, "Sending the link...");

  try {
    const { message } = await resendConfirmationEmail();
    showSuccess(section.message, message);
  } catch (error) {
    console.error("Sending another confirmation link failed:", error);
    showError(section.message, error.message);
  } finally {
    section.button.disabled = false;
  }
}
