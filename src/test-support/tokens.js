// Only tests import this module.

// The long forms are the ones the backend writes; see session.js.
export const EMAIL_CLAIM = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress";
export const USER_ID_CLAIM = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier";

/**
 * A token with the given claims. Unsigned, which the frontend never checks;
 * only the backend can.
 */
export function createToken(claims) {
  const encode = (value) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

  return `${encode({ alg: "none" })}.${encode(claims)}.`;
}

/**
 * A token for the given account, as the backend issues one at sign-in.
 */
export function createUserToken(userId, email) {
  return createToken({ [USER_ID_CLAIM]: userId, [EMAIL_CLAIM]: email });
}
