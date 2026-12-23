// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { findRecognition, focusRecognition, markRecognition } from "./recognition-mark.js";

function addMarked(tagName, recognitionId) {
  const element = document.createElement(tagName);
  markRecognition(element, recognitionId);
  document.body.append(element);
  return element;
}

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("findRecognition", () => {
  it("finds the element marked for the recognition", () => {
    addMarked("li", 1);
    const marked = addMarked("li", 12);

    expect(findRecognition(12)).toBe(marked);
  });

  it("looks only inside what it is given", () => {
    addMarked("li", 12);
    const list = document.createElement("ul");
    document.body.append(list);

    expect(findRecognition(12, list)).toBeUndefined();
  });
});

describe("focusRecognition", () => {
  it("focuses the marked element when it can take the focus", () => {
    const button = addMarked("button", 3);

    focusRecognition(3);

    expect(document.activeElement).toBe(button);
  });

  it("focuses the first control inside the marked element otherwise", () => {
    const entry = addMarked("li", 3);
    const select = document.createElement("button");
    entry.append(select, document.createElement("button"));

    focusRecognition(3);

    expect(document.activeElement).toBe(select);
  });

  it("leaves the focus alone when the page shows no such element", () => {
    const other = addMarked("button", 4);
    other.focus();

    focusRecognition(3);

    expect(document.activeElement).toBe(other);
  });
});
