import { createMemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useUi } from "../stores/ui";
import { goBack } from "./app";

const routerAt = (path: string) =>
  createMemoryRouter([{ path: "*", element: null }], { initialEntries: [path] });

afterEach(() => {
  document.body.replaceChildren();
  useUi.setState({ paletteOpen: false });
});

describe("going back in the apps", () => {
  it("closes what's open before anything else", () => {
    const sheet = document.createElement("div");
    sheet.dataset.sheet = "";
    document.body.append(sheet);
    const escape = vi.fn();
    window.addEventListener("keydown", escape, { once: true });
    expect(goBack(routerAt("/timeline"), true)).toBe(true);
    expect(escape).toHaveBeenCalledWith(expect.objectContaining({ key: "Escape" }));
  });

  it("closes search", () => {
    useUi.setState({ paletteOpen: true });
    expect(goBack(routerAt("/timeline"), true)).toBe(true);
    expect(useUi.getState().paletteOpen).toBe(false);
  });

  it("steps back a page, else goes home, else has nothing left to do", async () => {
    const history = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    expect(goBack(routerAt("/timeline"), true)).toBe(true);
    expect(history).toHaveBeenCalledTimes(1);

    const router = routerAt("/timeline");
    expect(goBack(router, false)).toBe(true);
    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });

    expect(goBack(routerAt("/"), false)).toBe(false);
    history.mockRestore();
  });
});
