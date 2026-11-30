import { ChevronLeft, ChevronRight } from "lucide-react";
import { type RefObject, useEffect, useState } from "react";
import { useReducedMotion } from "../lib/motion";
import "./row-arrows.css";

/**
 * Arrows on the ends of a row that scrolls sideways, each shown only while there's more that way,
 * over a fade, so it's plain there is more without a word said. A tap moves the row on by most of
 * a screen. Put it, and the row, in an element with the class `row-arrows`.
 */
export function RowArrows({
  row,
  label,
  watch,
}: {
  row: RefObject<HTMLElement | null>;
  /** What the row holds, for the buttons' names: "Show more people". */
  label: string;
  /** Changes when the row's contents do. */
  watch: unknown;
}) {
  const reduced = useReducedMotion();
  const [ends, setEnds] = useState({ back: false, more: false });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () => {
      setEnds({
        back: el.scrollLeft > 4,
        more: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
      });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const resized = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    resized?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      resized?.disconnect();
    };
  }, [row, watch]);

  const move = (way: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    el.scrollBy({ left: way * el.clientWidth * 0.85, behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <>
      {ends.back && (
        <button
          type="button"
          aria-label={`Back to the first ${label}`}
          className="row-arrow"
          data-side="back"
          onClick={() => {
            move(-1);
          }}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
      )}
      {ends.more && (
        <button
          type="button"
          aria-label={`Show more ${label}`}
          className="row-arrow"
          data-side="more"
          onClick={() => {
            move(1);
          }}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      )}
    </>
  );
}
