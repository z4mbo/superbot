// @vitest-environment jsdom

import { botMarkLookFor, botMarkRestDrawing } from "@rakazo/core";
import { botInks } from "@rakazo/ui-tokens";
import type { ReactNode } from "react";
import { act, createElement, useRef } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityMark, MARK_SPRING, ROW_HEIGHT, ROW_MS } from "../../components/bots/activity-mark";
import { BotAvatar } from "../../components/bots/bot-avatar";
import {
  AvatarRow,
  AvatarScreenFocus,
  AvatarViewportScope,
  createAvatarViewport,
} from "./avatar-life";

const CLOCK_MS = 24 * 60 * 60 * 1000;
const NO_SPACES = vi.hoisted(() => [] as never[]);
const motion = vi.hoisted(() => ({
  reducedMotion: false,
  /** Every timing started: [target, duration]. */
  timings: [] as Array<[unknown, number]>,
  /** Every spring started: [target, config]. */
  springs: [] as Array<[unknown, Record<string, number> | undefined]>,
}));

vi.mock("react-native-reanimated", () => {
  const passthrough = ({ children, style }: { children?: ReactNode; style?: unknown }) =>
    createElement(
      "div",
      { "data-opacity": Object.assign({}, ...[style].flat()).opacity },
      children,
    );
  const easing = (value: unknown) => value;
  const fade = { duration: () => ({}) };
  return {
    default: { View: passthrough, createAnimatedComponent: () => passthrough },
    cancelAnimation: () => undefined,
    Easing: { in: easing, out: easing, inOut: easing, quad: 0, cubic: 0, linear: 0 },
    FadeIn: fade,
    FadeOut: fade,
    useAnimatedStyle: (worklet: () => unknown) => worklet(),
    useReducedMotion: () => motion.reducedMotion,
    useSharedValue: <T,>(value: T) => useRef({ value }).current,
    withSpring: (value: unknown, config?: Record<string, number>) => {
      motion.springs.push([value, config]);
      return value;
    },
    withTiming: (value: unknown, config?: { duration?: number }) => {
      motion.timings.push([value, config?.duration ?? 0]);
      return value;
    },
  };
});
vi.mock("react-native-svg", () => {
  const element =
    (tag: string) =>
    ({ children, d, fill }: { children?: ReactNode; d?: string; fill?: string }) =>
      createElement(tag, { "data-d": d, "data-fill": fill }, children);
  return {
    default: element("svg"),
    Circle: element("circle"),
    Defs: element("defs"),
    G: element("g"),
    Mask: element("mask"),
    Path: element("path"),
    Rect: element("rect"),
  };
});
vi.mock("react-native", () => ({
  View: ({ children, accessibilityLabel }: { children?: ReactNode; accessibilityLabel?: string }) =>
    createElement("div", { "aria-label": accessibilityLabel }, children),
  Text: ({ children }: { children?: ReactNode }) => createElement("span", null, children),
  Pressable: ({ children, onPress }: { children?: ReactNode; onPress?: () => void }) =>
    createElement("button", { type: "button", onClick: onPress }, children),
  Image: () => null,
  AppState: { currentState: "active", addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock("../../components/native/native-symbol", () => ({ NativeSymbol: () => null }));
vi.mock("../native/native", () => ({
  useMobileTokens: () => ({
    mutedForeground: "#888",
    background: "#FFF",
    workingDot: "#3FA266",
    secondary: "#EEE",
    border: "#CCC",
  }),
  useResolvedAppearance: () => "light",
}));
vi.mock("../search/search-inbox", () => ({
  getSearchInbox: () => NO_SPACES,
  subscribeSearchInbox: () => () => undefined,
}));

const SHAPE = "#2A92FE::shape_2";

/** The mark's body path, the one the eye mask cuts. */
const bodyOf = (view: HTMLElement) =>
  Array.from(view.querySelectorAll<HTMLElement>("path")).find(
    (path) => path.dataset.fill !== "black",
  );

describe("mark motion on mobile", () => {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    motion.reducedMotion = false;
    container = document.createElement("div");
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const render = (node: ReactNode) => act(() => root.render(node));
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const moving = () => vi.getTimerCount() > 0;
  const body = () => bodyOf(container)?.dataset.d;
  const working = (props: { motion?: "lazy" | "running" } = { motion: "lazy" }) => (
    <BotAvatar color={SHAPE} identity="bot-1" size={62} status="running" {...props} />
  );

  it("keeps a resting inbox mark a still picture", () => {
    render(<BotAvatar color={SHAPE} identity="bot-1" size={62} motion="lazy" />);
    wait(5000);
    expect(moving()).toBe(false);
    const look = botMarkLookFor({ color: SHAPE, identity: "bot-1" });
    expect(look.kind === "mark" && body() === botMarkRestDrawing(look.shape).body).toBe(true);
  });

  it("plays its working clips in the inbox while its bot works", () => {
    render(working());
    expect(moving()).toBe(true);
    const shapes = new Set<string | undefined>();
    for (let step = 0; step < 30; step += 1) {
      wait(100);
      shapes.add(body());
    }
    expect(shapes.size).toBeGreaterThan(3);
  });

  it("keeps every other mark still, even while its bot works", () => {
    render(<BotAvatar color={SHAPE} identity="bot-1" size={28} status="running" />);
    wait(5000);
    expect(moving()).toBe(false);
  });

  it("holds still under Reduce Motion", () => {
    motion.reducedMotion = true;
    render(working());
    expect(moving()).toBe(false);
  });

  it("settles once the bot finishes, then goes still", () => {
    render(working());
    render(<BotAvatar color={SHAPE} identity="bot-1" size={62} status="completed" motion="lazy" />);
    expect(moving()).toBe(true);
    wait(15_000);
    expect(moving()).toBe(false);
  });

  it("rests in the idle pose after waking instead of returning to the first waking frame", () => {
    render(<BotAvatar color={SHAPE} identity="bot-1" state="waking" motion="lazy" />);
    wait(3000);
    expect(moving()).toBe(false);
    const look = botMarkLookFor({ color: SHAPE, identity: "bot-1" });
    if (look.kind !== "mark") throw new Error("expected mark");
    expect(body()).toBe(botMarkRestDrawing(look.shape).body);
  });

  it("freezes a list row's mark while it is scrolled out of view", () => {
    const viewport = createAvatarViewport();
    render(
      <AvatarViewportScope viewport={viewport}>
        <AvatarRow id="bot-1">{working()}</AvatarRow>
      </AvatarViewportScope>,
    );
    expect(moving()).toBe(false);
    act(() => viewport.update(["bot-1"]));
    expect(moving()).toBe(true);
  });

  it("stops on a screen behind the visible one and resumes on return", () => {
    let focused = false;
    const listeners = new Set<() => void>();
    const navigation = {
      isFocused: () => focused,
      addListener: (_event: "focus" | "blur", listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    render(<AvatarScreenFocus navigation={navigation}>{working()}</AvatarScreenFocus>);
    expect(moving()).toBe(false);
    focused = true;
    act(() => {
      for (const listener of listeners) listener();
    });
    expect(moving()).toBe(true);
  });

  it("plays a tap reaction on a resting mark, then rests again", () => {
    render(<BotAvatar color={SHAPE} identity="bot-1" size={28} motion="running" pokeable />);
    const rest = body();
    expect(moving()).toBe(false);
    act(() => container.querySelector("button")?.click());
    expect(moving()).toBe(true);
    wait(300);
    expect(body()).not.toBe(rest);
    wait(3000);
    expect(moving()).toBe(false);
    expect(body()).toBe(rest);
  });
});

describe("activity mark", () => {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    motion.reducedMotion = false;
    motion.timings = [];
    motion.springs = [];
    container = document.createElement("div");
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const render = (node: ReactNode) => act(() => root.render(node));
  const bots = [
    { id: "bot-a", color: SHAPE, status: "running" },
    { id: "bot-b", color: "#FF781C", status: "running" },
  ];
  const grewIn = () => motion.springs.some(([, config]) => config === MARK_SPRING);
  const inkOf = (bot: { id: string; color: string }) => {
    const look = botMarkLookFor({ color: bot.color, identity: bot.id });
    return look.kind === "mark" ? botInks[look.ink] : undefined;
  };

  it("opens its row and grows in only once the chat is at the newest message", () => {
    render(<ActivityMark bots={bots.slice(0, 1)} atBottom={false} />);
    expect(motion.timings).toContainEqual([ROW_HEIGHT, ROW_MS]);
    expect(grewIn()).toBe(false);
    render(<ActivityMark bots={bots.slice(0, 1)} atBottom />);
    expect(grewIn()).toBe(true);
  });

  it("shows each working member of a group in turn, every 2 s", () => {
    render(<ActivityMark bots={bots} atBottom />);
    const shown = () => bodyOf(container)?.dataset.fill;
    expect(shown()).toBe(inkOf(bots[0]!));
    act(() => vi.advanceTimersByTime(2000));
    expect(shown()).toBe(inkOf(bots[1]!));
  });

  it("stops cycling members and pulsing photo dots on a covered screen, and resumes on return", () => {
    let focused = false;
    const listeners = new Set<() => void>();
    const navigation = {
      isFocused: () => focused,
      addListener: (_event: "focus" | "blur", listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const photo = { id: "bot-p", color: "data:image/png;base64,AAAA", status: "running" };
    const pulsing = () => motion.timings.some(([, duration]) => duration === CLOCK_MS);
    render(
      <AvatarScreenFocus navigation={navigation}>
        <ActivityMark bots={[photo, bots[0]!]} atBottom />
      </AvatarScreenFocus>,
    );
    const drawnShown = () => bodyOf(container) !== undefined;
    act(() => vi.advanceTimersByTime(6000));
    expect(drawnShown()).toBe(false);
    expect(pulsing()).toBe(false);
    focused = true;
    act(() => {
      for (const listener of listeners) listener();
    });
    expect(pulsing()).toBe(true);
    act(() => vi.advanceTimersByTime(2000));
    expect(drawnShown()).toBe(true);
  });

  it("holds still on the first member under Reduce Motion and appears at once", () => {
    motion.reducedMotion = true;
    render(<ActivityMark bots={bots} atBottom />);
    const first = container.innerHTML;
    act(() => vi.advanceTimersByTime(6000));
    expect(container.innerHTML).toBe(first);
    expect(grewIn()).toBe(false);
  });

  it("stays tappable for its reaction", () => {
    render(<ActivityMark bots={bots.slice(0, 1)} atBottom />);
    const tap = () => act(() => container.querySelector("button")?.click());
    tap();
    tap();
    tap();
    expect(container.querySelector("button")).not.toBeNull();
  });

  it("shows plain typing dots instead of a photo, including a photo member's turn in a group", () => {
    const photo = { id: "bot-p", color: "data:image/png;base64,AAAA", status: "running" };
    const dots = () => container.querySelectorAll("[data-opacity]").length;
    render(<ActivityMark bots={[photo, bots[0]!]} atBottom />);
    expect(dots()).toBe(3);
    expect(container.querySelector("button")).toBeNull();
    act(() => vi.advanceTimersByTime(2000));
    expect(bodyOf(container)).not.toBeUndefined();
    act(() => vi.advanceTimersByTime(2000));
    expect(dots()).toBe(3);
  });
});
