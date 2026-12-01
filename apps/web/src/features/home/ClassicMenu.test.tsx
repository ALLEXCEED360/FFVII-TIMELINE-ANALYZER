import { act, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderAt, stubApi } from "../../test/render";

/** A finger's press or lift, now: jsdom's pointer events carry neither the kind nor the time. */
function touch(kind: "pointerDown" | "pointerUp", target: Element) {
  const event = createEvent[kind](target);
  Object.defineProperty(event, "pointerType", { value: "touch" });
  Object.defineProperty(event, "timeStamp", { value: performance.now() });
  fireEvent(target, event);
}

async function timelineCommand() {
  const sections = await screen.findByRole("navigation", { name: "Sections" });
  return within(sections).getByRole("link", { name: /Timeline/ });
}

describe("the home menu on touch", () => {
  // The held one first: a tap's page change stays in the wipe, which outlasts its test.
  it("opens nothing when the command is held", async () => {
    stubApi();
    const { router } = renderAt("/");
    const command = await timelineCommand();
    touch("pointerDown", command);
    await act(() => new Promise((done) => setTimeout(done, 500)));
    touch("pointerUp", command);
    fireEvent.click(command);
    await act(() => new Promise((done) => setTimeout(done, 800)));
    expect(router.state.location.pathname).toBe("/");
  });

  it("opens a command on a quick tap, even when the click arrives late", async () => {
    stubApi();
    const { router } = renderAt("/");
    const command = await timelineCommand();
    touch("pointerDown", command);
    touch("pointerUp", command);
    // A slow phone (or the iOS Simulator) can deliver the click most of a second after the tap.
    const now = performance.now();
    const later = vi.spyOn(performance, "now").mockReturnValue(now + 900);
    fireEvent.click(command);
    later.mockRestore();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/timeline");
    });
  });
});
