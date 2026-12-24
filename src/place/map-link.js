const MAPS_SEARCH_URL = "https://www.google.com/maps/search/";

// Which version of its links Google is to read this one by.
const LINK_VERSION = "1";

/**
 * A link that opens Google Maps with a pin at a place. It needs no key, and
 * Google is told of the place only once the user follows it.
 *
 * @param place `{ latitude, longitude }`, in degrees.
 */
export function googleMapsLink({ latitude, longitude }) {
  const query = `${latitude},${longitude}`;
  return `${MAPS_SEARCH_URL}?${new URLSearchParams({ api: LINK_VERSION, query })}`;
}
