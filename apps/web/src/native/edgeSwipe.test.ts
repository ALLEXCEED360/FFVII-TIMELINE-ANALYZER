import { afterEach, describe, expect, it, vi } from "vitest";
import { EDGE, TRIGGER, onEdgeSwipe } from "./edgeSwipe";

// jsdom has no Touch: a touch event here is a plain event carrying the finger's place.
function touch(type: string, x: number, y: number, fingers = 1): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const finger = { identifier: 1, clientX: x, clientY: y };
  const down = type === "touchend" || type === "touchcancel" ? [] : [finger];
  Object.defineProperty(event, "touches", {
    value: fingers > 1 ? [finger, { ...finger, identifier: 2 }] : down,
  });
  Object.defineProperty(event, "changedTouches", { value: [finger] });
  return event;
}

function swipe(points: [number, number][], end = "touchend"): Event[] {
  const [first, ...rest] = points;
  const events = [touch("touchstart", ...first!), ...rest.map((p) => touch("touchmove", ...p))];
  const last = rest.at(-1) ?? first!;
  events.push(touch(end, ...last));
  for (const event of events) window.dispatchEvent(event);
  return events;
}

let stop: (() => void) | undefined;
afterEach(() => {
  stop?.();
  stop = undefined;
});

describe("the iOS app's back swipe", () => {
  it("goes back when a finger set down at the left edge is drawn far enough across", () => {
    const back = vi.fn();
    stop = onEdgeSwipe(back);
    const events = swipe([
      [4, 300],
      [30, 302],
      [4 + TRIGGER + 10, 305],
    ]);
    expect(back).toHaveBeenCalledTimes(1);
    // The page doesn't scroll under it.
    expect(events[2]!.defaultPrevented).toBe(true);
  });

  it("doesn't go back for a short swipe, or one that starts away from the edge", () => {
    const back = vi.fn();
    stop = onEdgeSwipe(back);
    swipe([
      [4, 300],
      [40, 300],
    ]);
    swipe([
      [EDGE + 20, 300],
      [EDGE + 20 + TRIGGER * 2, 300],
    ]);
    expect(back).not.toHaveBeenCalled();
  });

  it("leaves a finger that heads up or down to scroll the page", () => {
    const back = vi.fn();
    stop = onEdgeSwipe(back);
    const events = swipe([
      [4, 300],
      [8, 340],
      [4 + TRIGGER * 2, 340],
    ]);
    expect(back).not.toHaveBeenCalled();
    expect(events[1]!.defaultPrevented).toBe(false);
    expect(events[2]!.defaultPrevented).toBe(false);
  });

  it("doesn't go back when the touch is cancelled", () => {
    const back = vi.fn();
    stop = onEdgeSwipe(back);
    swipe(
      [
        [4, 300],
        [30, 300],
        [4 + TRIGGER * 2, 300],
      ],
      "touchcancel",
    );
    expect(back).not.toHaveBeenCalled();
  });

  it("shows an arrow that follows the finger and lights up once letting go would go back", () => {
    stop = onEdgeSwipe(() => undefined);
    const arrow = document.querySelector<HTMLElement>(".edge-back");
    expect(arrow).not.toBeNull();
    window.dispatchEvent(touch("touchstart", 4, 300));
    window.dispatchEvent(touch("touchmove", 4 + TRIGGER / 2, 300));
    expect(arrow!.style.getPropertyValue("--pull")).toBe("0.5");
    expect(arrow!.hasAttribute("data-ready")).toBe(false);
    window.dispatchEvent(touch("touchmove", 4 + TRIGGER, 300));
    expect(arrow!.hasAttribute("data-ready")).toBe(true);
    window.dispatchEvent(touch("touchend", 4 + TRIGGER, 300));
    expect(arrow!.style.getPropertyValue("--pull")).toBe("0");
    stop();
    stop = undefined;
    expect(document.querySelector(".edge-back")).toBeNull();
  });
});
