// @vitest-environment jsdom
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// What the Content-Security-Policy in the Caddyfile refuses. It is sent only
// where the site is deployed, so without this a page that breaks it would work
// everywhere until then.
const PAGES = import.meta.glob(["/index.html", "/pages/*.html"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const MODULES = import.meta.glob(["/src/**/*.js", "!/src/**/*.test.js"], {
  query: "?raw",
  import: "default",
  eager: true,
});

const LOADED = "script[src], link[href], img[src], video[src], source[src], iframe[src]";

describe.each(Object.entries(PAGES))("%s", (_, html) => {
  const page = new DOMParser().parseFromString(html, "text/html");
  const elements = [...page.querySelectorAll("*")];

  it("loads nothing from another site", () => {
    const addresses = [...page.querySelectorAll(LOADED)].map(
      (element) => element.getAttribute("src") ?? element.getAttribute("href"),
    );

    expect(addresses.filter((address) => /^(https?:)?\/\//.test(address))).toEqual([]);
  });

  it("keeps its scripts and styles in files", () => {
    const inline = elements.filter(
      (element) =>
        element.matches("style, [style], script:not([src])") ||
        element.getAttributeNames().some((name) => name.startsWith("on")),
    );

    expect(inline.map((element) => element.outerHTML)).toEqual([]);
  });
});

// Markup a module builds is held to the same. Setting `element.style` from a
// script is allowed, as the script itself is.
describe("the modules", () => {
  it("write no inline style or handler into their markup", () => {
    const offenders = Object.entries(MODULES)
      .filter(([, source]) => /<[a-z][^>]*\s(style|on[a-z]+)=["']/.test(source))
      .map(([path]) => path);

    expect(offenders).toEqual([]);
  });
});

// The one thing on any page that comes from another site.
describe("the map's tiles", () => {
  it("come from the address the policy lets images load from", () => {
    const caddyfile = readFileSync(join(import.meta.dirname, "../Caddyfile"), "utf8");
    const [, imageSources] = caddyfile.match(/img-src ([^;]+);/);
    const [, tilesUrl] = MODULES["/src/place/place-map.js"].match(/TILES_URL = "([^"]+)"/);

    expect(imageSources.split(" ")).toContain(new URL(tilesUrl).origin);
  });
});

// Read from disk, as Vitest gives every stylesheet it imports as empty.
describe("the stylesheets", () => {
  it("load nothing from another site", () => {
    const stylesheets = globSync("**/*.css", { cwd: import.meta.dirname });
    const offenders = stylesheets.filter((path) =>
      /(url\(|@import)\s*["']?(https?:)?\/\//i.test(
        readFileSync(join(import.meta.dirname, path), "utf8"),
      ),
    );

    expect(stylesheets).not.toEqual([]);
    expect(offenders).toEqual([]);
  });
});
