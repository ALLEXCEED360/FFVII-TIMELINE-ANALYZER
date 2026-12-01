import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link } from "react-router";
import type { Reference, TitleCode } from "../../api/client";
import { useEntities, useReference, useSources } from "../../api/queries";
import { WAKING_TEXT, useWaking } from "../../api/waking";
import { TITLE_ART, artSrc, artwork } from "../../art/manifest";
import { useBackdrop } from "../../components/Backdrop";
import { SectionLink } from "../../components/Wipe";
import { coverageText } from "../archive/units";
import { ENTITY_KINDS, KIND_LABELS, archiveTitlePath } from "../../lib/paths";
import { TITLE_COLOR } from "../../lib/titles";
import { SECTIONS, useMenu } from "./menu";
import { Peek } from "./Peek";

/** Whole seconds since the page loaded: it runs on through other pages, and a refresh resets it. */
const secondsOpen = () => Math.floor(performance.now() / 1000);

/** Time since the guide was opened, counted as the original counts play time. */
function usePlayTime(): string {
  const [seconds, setSeconds] = useState(secondsOpen);
  useEffect(() => {
    const tick = window.setInterval(() => {
      setSeconds(secondsOpen());
    }, 1000);
    return () => {
      window.clearInterval(tick);
    };
  }, []);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h)}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Follows `value` once it stops changing, so holding a key doesn't flicker the backdrop. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const wait = window.setTimeout(() => {
      setSettled(value);
    }, ms);
    return () => {
      window.clearTimeout(wait);
    };
  }, [value, ms]);
  return settled;
}

/** Where a game's story runs, first part to last. */
function spanOf(reference: Reference, code: TitleCode): [string, string] | undefined {
  const segment = (id: string) => reference.segments.find((s) => s.id === id)?.name ?? id;
  const title = reference.titles.find((t) => t.code === code);
  if (!title) return undefined;
  if (code === "og") {
    const first = reference.segments[0];
    const last = reference.segments.at(-1);
    return first && last ? [first.name, last.name] : undefined;
  }
  if (title.coverage) return [segment(title.coverage.from), segment(title.coverage.to)];
  const first = title.units[0];
  const last = title.units.at(-1);
  return first && last ? [first.name, last.name] : undefined;
}

/** Which way a key moves the glove: the arrows, or W A S D as in most PC games. */
const DIRECTIONS: Record<string, "up" | "down" | "left" | "right" | "first" | "last"> = {
  ArrowUp: "up",
  w: "up",
  W: "up",
  ArrowDown: "down",
  s: "down",
  S: "down",
  ArrowLeft: "left",
  a: "left",
  A: "left",
  ArrowRight: "right",
  d: "right",
  D: "right",
  Home: "first",
  End: "last",
};

/** Where the glove can be: the commands, the games, or the bar above. */
type Zone = "commands" | "party" | "bar";

/** A touch screen has no pointing before tapping, so the menu opens with nothing chosen. */
const touchFirst = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches;

/** What a tap means before anything is chosen. */
const TAP_HELP = "Tap a command or a game to open it. Touch and hold to see what it holds first.";

/** On touch, a press held this long only shows what a command or a game holds, and opens nothing. */
const HOLD_MS = 400;

/** A press on the menu: whether by touch, and whether held long enough to be a look. */
type Press = { touch: boolean; held: boolean } | null;

/**
 * A touch press held long enough to be a look rather than a tap: its hold timer went off before the
 * finger lifted. Not timed against the clock at the click, which a slow phone can deliver well
 * after a quick tap.
 */
const isHold = (press: Press) => press?.held === true;

/** What the bar's items do, in its order (Search, Credits). */
const BAR_HELP = [
  "Search. Find anyone, any moment or any place by name.",
  "Credits. Who made the games, and the art, music and lettering this guide uses.",
];

/** Keys belong to whatever is being typed in, and to any open window (the title screen, search). */
function keysAreFree(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target as HTMLElement | null;
  if (target?.closest("input, textarea, select, [contenteditable='true']")) return false;
  return document.querySelector("[role='dialog']") === null;
}

/**
 * The home menu as the original's pause menu: the games are the party, the sections the commands.
 * One glove, moved by the mouse or by arrows / W A S D anywhere (docs/design.md).
 */
export function ClassicMenu() {
  const reference = useReference();
  const waking = useWaking(reference.isPending);
  const entities = useEntities();
  const sources = useSources();
  const [touch] = useState(touchFirst);
  const { active, choose, go, ref, current } = useMenu(touch ? -1 : 0);
  // On touch, let go of a command or game quickly and it opens; hold it and it sinks a little under
  // the finger, then lifts out over the page with what it holds (Peek). Only once held, so a drag
  // to scroll leaves everything where it is.
  const press = useRef<Press>(null);
  const holding = useRef<number | undefined>(undefined);
  const pressed = useRef<HTMLElement | null>(null);
  const letGo = () => {
    window.clearTimeout(holding.current);
    if (pressed.current) delete pressed.current.dataset.pressing;
    pressed.current = null;
  };
  const pressOn = (event: ReactPointerEvent<HTMLElement>, look: (held: HTMLElement) => void) => {
    const touch = event.pointerType === "touch";
    const current = { touch, held: false };
    press.current = current;
    letGo();
    if (!touch) return;
    const held = event.currentTarget;
    held.dataset.pressing = "";
    pressed.current = held;
    holding.current = window.setTimeout(() => {
      current.held = true;
      letGo();
      if ("vibrate" in navigator) navigator.vibrate(12);
      look(held);
    }, HOLD_MS);
  };
  useEffect(() => letGo, []);
  // What's lifted out, and from where.
  const [peek, setPeek] = useState<{
    kind: "command" | "game";
    index: number;
    from: DOMRect;
  } | null>(null);
  // One glove, moved by keys or pointing: its column, and the game it last pointed at.
  const [zone, setZone] = useState<Zone>("commands");
  const [memberIndex, setMemberIndex] = useState(0);
  const memberLinks = useRef<(HTMLAnchorElement | null)[]>([]);
  const time = usePlayTime();
  // Load every command's and every game's artwork up front, so moving the glove changes the
  // scene at once.
  useEffect(() => {
    for (const id of [...SECTIONS.map((s) => s.art), ...Object.values(TITLE_ART)]) {
      const art = artwork(id);
      if (art) new Image().src = artSrc(art);
    }
  }, []);

  const titles = reference.data?.titles ?? [];
  // Behind the menu: the chosen game's cover while the glove is among the games, otherwise the
  // highlighted command's scene — a different picture for each, crossfading as the glove moves.
  const chosenGame = zone === "party" ? titles[memberIndex] : undefined;
  const scene = useSettled(
    chosenGame ? TITLE_ART[chosenGame.code] : (current ?? SECTIONS[0])?.art,
    90,
  );
  useBackdrop(scene, { strength: 0.85, side: "full" });

  // Where the glove is, kept up to date the moment it moves, so keys pressed quickly (or held)
  // each start from where the last one left it; the state above mirrors it for drawing.
  const glove = useRef<{ zone: Zone; memberIndex: number; active: number }>({
    zone: "commands",
    memberIndex: 0,
    active: 0,
  });
  const moveTo = (to: Zone) => {
    glove.current.zone = to;
    setZone(to);
  };
  const pointAt = (i: number) => {
    const count = titles.length;
    if (count === 0) return;
    const to = (i + count) % count;
    glove.current.memberIndex = to;
    moveTo("party");
    setMemberIndex(to);
    memberLinks.current[to]?.focus({ preventScroll: true });
  };
  const goTo = (i: number) => {
    const count = SECTIONS.length;
    const to = (i + count) % count;
    glove.current.active = to;
    moveTo("commands");
    go(to);
  };

  // The arrow keys and W A S D, anywhere on the screen. Up from the top of either column reaches
  // the bar above (Search, Credits); down from the bar goes back to where the glove came from.
  const actions = useRef({ pointAt, goTo, moveTo });
  useEffect(() => {
    actions.current = { pointAt, goTo, moveTo };
  });
  const bar = useRef<{ index: number; from: "commands" | "party" }>({ index: 0, from: "commands" });
  const [barIndex, setBarIndex] = useState(0);
  const barItems = () => [
    ...document.querySelectorAll<HTMLElement>("[data-menu-bar] > a, [data-menu-bar] > button"),
  ];
  // The bar lives outside this menu, so its glove is marked on its items directly.
  useEffect(() => {
    barItems().forEach((item, i) => {
      if (zone === "bar" && i === bar.current.index) item.setAttribute("data-selected", "");
      else item.removeAttribute("data-selected");
    });
  });
  useEffect(
    () => () => {
      barItems().forEach((item) => {
        item.removeAttribute("data-selected");
      });
    },
    [],
  );

  useEffect(() => {
    const toBar = (index: number, focus: boolean) => {
      const g = glove.current;
      if (g.zone !== "bar") bar.current.from = g.zone;
      bar.current.index = index;
      setBarIndex(index);
      actions.current.moveTo("bar");
      if (focus) barItems()[index]?.focus({ preventScroll: true });
    };
    const back = () => {
      const g = glove.current;
      if (bar.current.from === "party") actions.current.pointAt(g.memberIndex);
      else actions.current.goTo(g.active);
    };

    const onKey = (event: KeyboardEvent) => {
      const direction = DIRECTIONS[event.key];
      if (!direction || !keysAreFree(event)) return;
      const g = glove.current;
      const { pointAt: point, goTo: goCommand } = actions.current;
      event.preventDefault();
      const items = barItems();

      if (g.zone === "bar") {
        if (direction === "down") back();
        else if (direction === "left" || direction === "right") {
          const step = direction === "left" ? -1 : 1;
          toBar((bar.current.index + step + items.length) % items.length, true);
        }
      } else if (direction === "left") {
        point(g.memberIndex);
      } else if (direction === "right") {
        goCommand(g.active);
      } else if (g.zone === "party") {
        if (direction === "up" && g.memberIndex === 0) toBar(bar.current.index, true);
        else {
          const to = { up: g.memberIndex - 1, down: g.memberIndex + 1, first: 0, last: -1 }[
            direction
          ];
          point(to);
        }
      } else if (direction === "up" && g.active === 0) {
        toBar(bar.current.index, true);
      } else {
        const to = { up: g.active - 1, down: g.active + 1, first: 0, last: -1 }[direction];
        goCommand(to);
      }
    };
    // Pointing at the bar, or reaching it with Tab, moves the glove there.
    const barItemOf = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      const item = target?.closest<HTMLElement>("[data-menu-bar] > a, [data-menu-bar] > button");
      return item ? barItems().indexOf(item) : -1;
    };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const i = barItemOf(event);
      if (i >= 0 && (glove.current.zone !== "bar" || i !== bar.current.index)) toBar(i, true);
    };
    const onFocus = (event: FocusEvent) => {
      const i = barItemOf(event);
      if (i >= 0) toBar(i, false);
    };
    // On touch, as with the commands: a tap on Search or Credits opens it, a hold only explains it.
    // Caught before the item's own click, so a hold neither searches nor leaves the menu.
    let barPress: (NonNullable<Press> & { index: number }) | null = null;
    let barHolding: number | undefined;
    const barLetGo = () => {
      window.clearTimeout(barHolding);
    };
    const onDown = (event: PointerEvent) => {
      const i = barItemOf(event);
      const touch = event.pointerType === "touch";
      const current = i < 0 ? null : { index: i, touch, held: false };
      barPress = current;
      barLetGo();
      if (current && touch) {
        barHolding = window.setTimeout(() => {
          current.held = true;
          toBar(i, false);
        }, HOLD_MS);
      }
    };
    const onClick = (event: MouseEvent) => {
      const p = barPress;
      barPress = null;
      if (!isHold(p) || barItemOf(event) !== p?.index) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // A hold on a link would otherwise open the phone's link menu (or start a drag) over the menu.
    const onMenu = (event: Event) => {
      const onMenuItem =
        event.target instanceof Element &&
        event.target.closest(".classic-command, .classic-member-link") !== null;
      if ((barPress?.touch && barItemOf(event) >= 0) || (press.current?.touch && onMenuItem)) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerover", onPointer);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", barLetGo);
    document.addEventListener("pointercancel", barLetGo);
    document.addEventListener("click", onClick, true);
    document.addEventListener("contextmenu", onMenu);
    document.addEventListener("dragstart", onMenu);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerover", onPointer);
      document.removeEventListener("focusin", onFocus);
      barLetGo();
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", barLetGo);
      document.removeEventListener("pointercancel", barLetGo);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("contextmenu", onMenu);
      document.removeEventListener("dragstart", onMenu);
    };
  }, []);
  const items = entities.data?.items ?? [];
  const pointed = chosenGame;
  // Until the API answers, the party is empty: the help line says why.
  const help = waking
    ? WAKING_TEXT
    : zone === "bar"
      ? BAR_HELP[barIndex]
      : pointed
        ? `${pointed.name}. ${coverageText(reference.data, pointed.code)}`
        : (current?.text ?? TAP_HELP);

  return (
    <section aria-labelledby="home-title" className="ff7 classic" data-zone={zone}>
      <h1 id="home-title" className="sr-only">
        One story. Four tellings. Final Fantasy VII Timeline Analyzer.
      </h1>
      <p aria-live="polite" className="ff7-window classic-help ff7-text">
        {help}
      </p>

      {/* The party: the four games. */}
      <div className="ff7-window classic-party" data-pointing={zone === "party" ? "" : undefined}>
        <ul aria-label="The four tellings" className="classic-members">
          {titles.map((title, i) => {
            const art = artwork(TITLE_ART[title.code]);
            const units = sources.data?.titles.find((t) => t.code === title.code)?.units ?? [];
            const total = units.length || title.units.length;
            const cited = units.filter((u) => u.citations > 0).length;
            const span = reference.data && spanOf(reference.data, title.code);
            return (
              <li
                key={title.code}
                style={{ "--i": i, "--c": TITLE_COLOR[title.code] } as CSSProperties}
                className="classic-member"
              >
                <Link
                  ref={(el) => {
                    memberLinks.current[i] = el;
                  }}
                  to={archiveTitlePath(title.code)}
                  className="classic-member-link"
                  data-selected={zone === "party" && memberIndex === i ? "" : undefined}
                  data-lifted={peek?.kind === "game" && peek.index === i ? "" : undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "touch") return;
                    if (zone !== "party" || memberIndex !== i) pointAt(i);
                  }}
                  onPointerDown={(event) => {
                    pressOn(event, (held) => {
                      pointAt(i);
                      setPeek({ kind: "game", index: i, from: held.getBoundingClientRect() });
                    });
                  }}
                  onPointerUp={letGo}
                  onPointerCancel={letGo}
                  onClick={(event) => {
                    if (isHold(press.current)) event.preventDefault();
                    press.current = null;
                  }}
                  onFocus={() => {
                    glove.current.memberIndex = i;
                    setMemberIndex(i);
                    moveTo("party");
                  }}
                >
                  <span aria-hidden="true" className="ff7-hand classic-member-hand">
                    ☞
                  </span>
                  <span className="classic-portrait">
                    {art && (
                      <img
                        src={artSrc(art)}
                        alt=""
                        className="size-full object-cover"
                        style={{ objectPosition: art.focus }}
                      />
                    )}
                  </span>
                  <span className="classic-member-name">
                    <span className="ff7-text classic-name">{title.shortName}</span>
                    <span className="ff7-text classic-stat">
                      <span className="ff7-label">LV</span>
                      <span>{title.released.slice(0, 4)}</span>
                    </span>
                    {span && (
                      <span className="ff7-text classic-span">
                        <span className="sr-only">Runs from </span>
                        <span>{span[0]}</span>
                        <span aria-hidden="true" className="classic-span-track" />
                        <span className="sr-only"> to </span>
                        <span>{span[1]}</span>
                      </span>
                    )}
                  </span>
                  <span className="classic-member-stats">
                    <span className="ff7-text classic-stat">
                      <span className="ff7-label">HP</span>
                      <span>
                        {total}/{total}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="classic-bar"
                      style={{ "--c": TITLE_COLOR[title.code], "--fill": 1 } as CSSProperties}
                    />
                    <span className="ff7-text classic-stat">
                      <span className="ff7-label">MP</span>
                      <span>
                        {cited}/{total}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="classic-bar classic-bar-mp"
                      style={{ "--fill": total > 0 ? cited / total : 0 } as CSSProperties}
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {/* The commands, the time and the place. */}
      <div className="classic-side">
        <nav aria-label="Sections" className="ff7-window classic-commands">
          <ul>
            {SECTIONS.map((section, i) => (
              <li key={section.to}>
                <SectionLink
                  ref={ref(i)}
                  to={section.to}
                  word={section.name}
                  aria-current={i === active ? "true" : undefined}
                  data-lifted={peek?.kind === "command" && peek.index === i ? "" : undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "touch") return;
                    if (zone !== "commands" || active !== i) goTo(i);
                  }}
                  onPointerDown={(event) => {
                    pressOn(event, (held) => {
                      goTo(i);
                      setPeek({ kind: "command", index: i, from: held.getBoundingClientRect() });
                    });
                  }}
                  onPointerUp={letGo}
                  onPointerCancel={letGo}
                  onClick={(event) => {
                    if (isHold(press.current)) event.preventDefault();
                    press.current = null;
                  }}
                  onFocus={() => {
                    glove.current.active = i;
                    choose(i);
                    moveTo("commands");
                  }}
                  className="ff7-text classic-command"
                >
                  <span aria-hidden="true" className="ff7-hand">
                    ☞
                  </span>
                  {section.name}
                  <span aria-hidden="true" className="classic-command-hint">
                    {section.hint}
                  </span>
                  <span aria-hidden="true" className="classic-command-go">
                    ▸
                  </span>
                </SectionLink>
              </li>
            ))}
          </ul>
        </nav>
        <dl className="ff7-window classic-time ff7-text">
          <div>
            <dt className="ff7-label">Time</dt>
            <dd>{time}</dd>
          </div>
          {ENTITY_KINDS.map((kind) => (
            <div key={kind}>
              <dt className="ff7-label">{KIND_LABELS[kind].many}</dt>
              <dd>{items.length > 0 ? items.filter((e) => e.kind === kind).length : "…"}</dd>
            </div>
          ))}
        </dl>
        <p className="ff7-window classic-location ff7-text">Midgar · Timeline Analyzer</p>
      </div>
      {peek && (
        <MenuPeek
          kind={peek.kind}
          index={peek.index}
          from={peek.from}
          reference={reference.data}
          onClose={() => {
            setPeek(null);
          }}
        />
      )}
    </section>
  );
}

/** A held command or game, lifted out: its name, then what it holds and the way in. */
function MenuPeek({
  kind,
  index,
  from,
  reference,
  onClose,
}: {
  kind: "command" | "game";
  index: number;
  from: DOMRect;
  reference: Reference | undefined;
  onClose: () => void;
}) {
  if (kind === "command") {
    const section = SECTIONS[index];
    if (!section) return null;
    const art = artwork(section.art);
    return (
      <Peek
        from={from}
        label={section.name}
        onClose={onClose}
        item={
          <div className="ff7-window peek-window peek-command">
            <span className="ff7-text peek-name">{section.name}</span>
            <span className="ff7-text peek-hint">{section.hint}</span>
          </div>
        }
        details={
          <div className="ff7-window peek-window peek-details">
            {art && (
              <img
                src={artSrc(art)}
                alt=""
                className="peek-art"
                style={{ objectPosition: art.focus }}
              />
            )}
            <p className="ff7-text peek-text">{section.text}</p>
            <SectionLink to={section.to} word={section.name} className="ff7-text peek-open">
              Open {section.name}
              <span aria-hidden="true">▸</span>
            </SectionLink>
          </div>
        }
      />
    );
  }
  const title = reference?.titles[index];
  if (!title) return null;
  const art = artwork(TITLE_ART[title.code]);
  return (
    <Peek
      from={from}
      label={title.name}
      onClose={onClose}
      item={
        <div
          className="ff7-window peek-window peek-game"
          style={{ "--c": TITLE_COLOR[title.code] } as CSSProperties}
        >
          {art && (
            <img
              src={artSrc(art)}
              alt=""
              className="peek-cover"
              style={{ objectPosition: art.focus }}
            />
          )}
          <span className="ff7-text peek-name">{title.shortName}</span>
          <span className="ff7-text peek-hint">
            <span className="ff7-label">LV</span> {title.released.slice(0, 4)}
          </span>
        </div>
      }
      details={
        <div className="ff7-window peek-window peek-details">
          <p className="ff7-text peek-text">{coverageText(reference, title.code)}</p>
          <Link to={archiveTitlePath(title.code)} className="ff7-text peek-open">
            Open {title.shortName}
            <span aria-hidden="true">▸</span>
          </Link>
        </div>
      }
    />
  );
}
