// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { onSwipe } from "./swipe.js";

let element;
let onMove;

// jsdom has no touches, so the events carry only what the module reads.
function touch(type, points) {
  const touches = points.map(([clientX, clientY]) => ({ clientX, clientY }));
  element.dispatchEvent(Object.assign(new Event(type), { touches, changedTouches: touches }));
}

function swipe(from, to) {
  touch("touchstart", [from]);
  touch("touchend", [to]);
}

beforeEach(() => {
  window.innerWidth = 400;
  element = document.createElement("div");
  onMove = vi.fn();
  onSwipe(element, onMove);
});

describe("onSwipe", () => {
  it("moves on for a swipe to the left and back for one to the right", () => {
    swipe([300, 200], [200, 210]);
    expect(onMove).toHaveBeenLastCalledWith(1);

    swipe([100, 200], [200, 190]);
    expect(onMove).toHaveBeenLastCalledWith(-1);
  });

  it.each([
    ["a tap", [200, 200], [205, 202]],
    ["a scroll that drifts sideways", [200, 400], [140, 200]],
    ["the phone's own gesture from the left edge", [5, 200], [200, 200]],
    ["the phone's own gesture from the right edge", [395, 200], [200, 200]],
  ])("leaves out %s", (_, from, to) => {
    swipe(from, to);

    expect(onMove).not.toHaveBeenCalled();
  });

  it("leaves out a pinch", () => {
    touch("touchstart", [[300, 200]]);
    touch("touchstart", [[300, 200], [100, 200]]);
    touch("touchend", [[200, 200]]);

    expect(onMove).not.toHaveBeenCalled();
  });
});
