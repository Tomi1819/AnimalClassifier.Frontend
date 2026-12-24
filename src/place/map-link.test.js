import { describe, expect, it } from "vitest";
import { googleMapsLink } from "./map-link.js";

describe("googleMapsLink", () => {
  // Google asks for the comma to be encoded.
  it("opens Google Maps with a pin at the place", () => {
    expect(googleMapsLink({ latitude: 42.6977, longitude: 23.3219 })).toBe(
      "https://www.google.com/maps/search/?api=1&query=42.6977%2C23.3219",
    );
  });

  it("keeps the sign of a place in the south and the west", () => {
    const link = new URL(googleMapsLink({ latitude: -34.6037, longitude: -58.3816 }));

    expect(link.searchParams.get("query")).toBe("-34.6037,-58.3816");
  });
});
