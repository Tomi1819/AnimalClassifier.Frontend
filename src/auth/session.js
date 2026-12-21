import { DASHBOARD_PAGE, LOGIN_PAGE } from "../shared/pages.js";

const TOKEN_KEY = "token";
const ROLES_KEY = "roles";
const EMAIL_CONFIRMED_KEY = "emailConfirmed";
const ADMIN_ROLE = "Admin";
const MILLISECONDS_PER_SECOND = 1000;

// The backend writes .NET's claim types without mapping them to the short JWT
// names, so the long forms are the ones it sends; the short ones are the
// standard, and are read first in case that changes.
const EMAIL_CLAIMS = [
  "email",
  "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress",
];
const USER_ID_CLAIMS = [
  "nameid",
  "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier",
];

// Set once a guarded page has been let in. See isSessionRequired.
let sessionRequired = false;

/**
 * The token is kept in localStorage rather than sessionStorage so that every
 * tab and window shares one session.
 *
 * The trade is that it also outlives the browser being closed, so a token is
 * checked against its own expiry before being handed out, and a token the
 * backend rejects ends the session outright. See endSession.
 */
export function getToken() {
  const token = readToken();

  if (token !== null && hasExpired(token)) {
    clearSession();
    return null;
  }

  return token;
}

export function setSession(token, roles) {
  withStorage(() => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(ROLES_KEY, JSON.stringify(roles));
  });
}

export function clearSession() {
  withStorage(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLES_KEY);
    localStorage.removeItem(EMAIL_CONFIRMED_KEY);
  });
}

export function isAuthenticated() {
  return getToken() !== null;
}

/**
 * Only decides what the page offers; the backend checks the role on every
 * request regardless.
 */
export function isAdmin() {
  return isAuthenticated() && readRoles().includes(ADMIN_ROLE);
}

/**
 * The email the signed-in user is known by, for showing who is signed in.
 *
 * @returns the email, or null when no one is signed in or the token has none.
 */
export function getUserEmail() {
  return readSignedInClaim(EMAIL_CLAIMS);
}

/**
 * Whether the signed-in user's email is confirmed, as the backend last said.
 *
 * It is kept with the account it was said of, so that another account signed
 * in on the same browser starts without an answer rather than with this one's.
 *
 * @returns true or false, or null when nothing has been heard yet for the
 *   account signed in now.
 */
export function getEmailConfirmed() {
  const userId = readSignedInClaim(USER_ID_CLAIMS);
  const stored = readStoredJson(EMAIL_CONFIRMED_KEY);

  return userId !== null && stored?.userId === userId ? stored.confirmed === true : null;
}

/**
 * Keeps what the backend said about the signed-in user's email until the
 * session ends.
 */
export function setEmailConfirmed(confirmed) {
  const userId = readSignedInClaim(USER_ID_CLAIMS);
  if (userId === null) {
    return;
  }

  withStorage(() => localStorage.setItem(EMAIL_CONFIRMED_KEY, JSON.stringify({ userId, confirmed })));
}

/**
 * Guards a page that requires a signed-in user, redirecting to the login page
 * when there is none.
 *
 * @returns whether the page may continue initialising.
 */
export function requireAuthentication() {
  if (isAuthenticated()) {
    sessionRequired = true;
    return true;
  }

  redirectToLogin();
  return false;
}

/**
 * Whether this page was let in on the strength of a session. On such a page a
 * request refused for want of one means the session has gone since: the token
 * ran out, or the user signed out in another tab.
 */
export function isSessionRequired() {
  return sessionRequired;
}

/**
 * Guards a page that requires an administrator, sending anyone else who is
 * signed in to the dashboard.
 *
 * @returns whether the page may continue initialising.
 */
export function requireAdmin() {
  if (!requireAuthentication()) {
    return false;
  }

  if (isAdmin()) {
    return true;
  }

  window.location.href = DASHBOARD_PAGE;
  return false;
}

/**
 * Ends the session once the backend has rejected the token, and returns the
 * user to the login page.
 */
export function endSession() {
  clearSession();
  redirectToLogin();
}

function redirectToLogin() {
  // Guarded so that a rejected request made from the login page itself cannot
  // send the browser round in a loop.
  if (window.location.pathname !== LOGIN_PAGE) {
    window.location.href = LOGIN_PAGE;
  }
}

function readToken() {
  return withStorage(() => localStorage.getItem(TOKEN_KEY)) ?? null;
}

function readRoles() {
  return JSON.parse(withStorage(() => localStorage.getItem(ROLES_KEY)) ?? "[]");
}

// Edited by hand or left by an older version of the page, a value that does
// not parse counts as none at all.
function readStoredJson(key) {
  try {
    return JSON.parse(withStorage(() => localStorage.getItem(key)) ?? "null");
  } catch {
    return null;
  }
}

function readSignedInClaim(names) {
  const token = getToken();
  if (token === null) {
    return null;
  }

  const claims = readClaims(token);
  return names.map((name) => claims?.[name]).find(Boolean) ?? null;
}

// Storage throws rather than returning nothing when a browser blocks it, which
// must not stop the page from loading.
function withStorage(operation) {
  try {
    return operation();
  } catch (error) {
    console.error("The browser would not let the session be stored:", error);
    return null;
  }
}

/**
 * Reads the expiry the backend put in the token, so a session that has already
 * run out is not treated as a signed-in one.
 */
function hasExpired(token) {
  const claims = readClaims(token);

  // A token that carries no expiry is left for the backend to judge.
  if (typeof claims?.exp !== "number") {
    return false;
  }

  return claims.exp * MILLISECONDS_PER_SECOND <= Date.now();
}

function readClaims(token) {
  const [, payload] = token.split(".");
  if (!payload) {
    return null;
  }

  try {
    // JWT payloads are base64url, which differs from base64 in two characters
    // and carries no padding.
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padding = "=".repeat((4 - (base64.length % 4)) % 4);
    const bytes = Uint8Array.from(atob(base64 + padding), (character) =>
      character.charCodeAt(0),
    );

    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    console.error("Could not read the token's claims:", error);
    return null;
  }
}
