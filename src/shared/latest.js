/**
 * Keeps answers that arrive out of order from overwriting one another, for a
 * part of a page that can be asked to show something else before it has been
 * told what it asked for last.
 *
 * @returns a function to call as each request is made. It answers with another,
 *   which tells whether that request is still the last one made. Calling it
 *   without making one drops the answer still on its way, if any.
 */
export function trackLatest() {
  let latest = 0;

  return () => {
    const request = ++latest;
    return () => request === latest;
  };
}
