import { confirmEmail } from "../auth/authentication.js";
import { INCOMPLETE_LINK_MESSAGE, readEmailedLink } from "../auth/emailed-link.js";
import { reportEmailConfirmed } from "../auth/email-status.js";
import { getUserEmail } from "../auth/session.js";
import { showError, showProgress, showSuccess } from "../shared/feedback.js";
import { initPage } from "../shared/page.js";

initPage();

const form = document.getElementById("confirmEmailForm");
const formMessage = document.getElementById("formMessage");
const submitButton = form.querySelector('[type="submit"]');

const link = readEmailedLink();

if (link === null) {
  form.hidden = true;
  showError(formMessage, INCOMPLETE_LINK_MESSAGE);
} else {
  document.getElementById("linkEmail").textContent = link.email;
}

// Waits for the button rather than confirming as the page opens: mail scanners
// open the links in a message, and would confirm an address its owner never
// looked at.
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  submitButton.disabled = true;
  showProgress(formMessage, "Confirming your email...");

  try {
    const { message } = await confirmEmail(link.email, link.token);

    form.hidden = true;
    showSuccess(formMessage, message);
    document.getElementById("newLinkHint").hidden = true;
    document.getElementById("confirmedHint").hidden = false;

    if (isSignedInAs(link.email)) {
      reportEmailConfirmed(true);
    }
  } catch (error) {
    console.error("Confirming the email failed:", error);
    // The backend's message says when the link has expired. The button stays,
    // for a server that was only out of reach.
    showError(formMessage, error.message);
    submitButton.disabled = false;
  }
});

// The link can be opened in a browser signed in to another account, or to
// none, whose menu has nothing to do with this email.
function isSignedInAs(email) {
  return getUserEmail()?.toLowerCase() === email.toLowerCase();
}
