// @vitest-environment jsdom

import { botMarkLookFor, botMarkRestDrawing } from "@rakazo/core";
import type { ColorTokens } from "@rakazo/ui-tokens";
import { botInks, botInksDark, tokensForAppearance } from "@rakazo/ui-tokens";
import type { ReactNode } from "react";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BotAvatarProps } from "./bot-avatar";
import { BotAvatar } from "./bot-avatar";

const theme = vi.hoisted(() => ({
  tokens: undefined as ColorTokens | undefined,
  appearance: "light" as "light" | "dark",
  inbox: [] as Array<{ bots: Array<{ id: string; lookShape?: string; lookColor?: string }> }>,
}));

vi.mock("react-native", () => ({
  View: ({
    children,
    accessibilityLabel,
    style,
  }: {
    children?: ReactNode;
    accessibilityLabel?: string;
    style?: { borderColor?: string; backgroundColor?: string };
  }) =>
    createElement(
      "div",
      {
        "aria-label": accessibilityLabel,
        "data-border": style?.borderColor,
        "data-background": style?.backgroundColor,
      },
      children,
    ),
  AppState: { currentState: "active", addEventListener: () => ({ remove: () => undefined }) },
  Pressable: ({ children, onPress }: { children?: ReactNode; onPress?: () => void }) =>
    createElement("button", { type: "button", onClick: onPress }, children),
  Image: ({ source }: { source: { uri: string } }) => createElement("img", { src: source.uri }),
}));
vi.mock("react-native-reanimated", () => ({ useReducedMotion: () => false }));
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
vi.mock("../native/native-symbol", () => ({
  NativeSymbol: ({ color }: { color: string }) => createElement("i", { "data-color": color }),
}));
vi.mock("../../lib/native/native", () => ({
  useMobileTokens: () => theme.tokens ?? tokensForAppearance(theme.appearance),
  useResolvedAppearance: () => theme.appearance,
}));
vi.mock("../../lib/search/search-inbox", () => ({
  getSearchInbox: () => theme.inbox,
  subscribeSearchInbox: () => () => undefined,
}));

describe("BotAvatar", () => {
  let root: Root | undefined;
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = undefined;
    container = undefined;
    vi.unstubAllGlobals();
    theme.tokens = undefined;
    theme.appearance = "light";
    theme.inbox = [];
  });

  function render(color: string, props: Partial<BotAvatarProps> = {}) {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root?.render(<BotAvatar color={color} identity="bot-1" size={42} {...props} />));
    return container;
  }

  /** The body: the one path cut by the eye mask. */
  const body = (view: HTMLElement) =>
    Array.from(view.querySelectorAll<HTMLElement>("path")).find(
      (path) => path.dataset.fill !== "black",
    );
  const eyes = (view: HTMLElement) =>
    view.querySelector<HTMLElement>('mask path[data-fill="black"]');

  function lookOf(color: string, extra: { lookShape?: string; lookColor?: string } = {}) {
    const look = botMarkLookFor({ color, identity: "bot-1", ...extra });
    if (look.kind !== "mark") throw new Error("expected a mark");
    return look;
  }

  it("draws a plain-colour bot as web's flat mark: one body in its ink with the eyes cut out", () => {
    const view = render("#2A92FE");
    const look = lookOf("#2A92FE");
    const drawing = botMarkRestDrawing(look.shape);
    expect(body(view)?.dataset.d).toBe(drawing.body);
    expect(body(view)?.dataset.fill).toBe(botInks[look.ink]);
    expect(eyes(view)?.dataset.d).toBe(drawing.eyes);
    // No gradients, shading or raster: depth only shows through the outline and the eyes.
    expect(view.querySelector("img, radialGradient, linearGradient")).toBeNull();
  });

  it("follows the theme's ink, as web's --bot-ink tokens do", () => {
    theme.appearance = "dark";
    const view = render("#2A92FE");
    expect(body(view)?.dataset.fill).toBe(botInksDark[lookOf("#2A92FE").ink]);
  });

  it("keeps an Avatar Studio shape as the matching mark body", () => {
    const view = render("#8B5CF6::shape_3");
    expect(body(view)?.dataset.d).toBe(botMarkRestDrawing(lookOf("#8B5CF6::shape_3").shape).body);
  });

  it("draws the shape and ink a person picked, from the loaded inbox", () => {
    theme.inbox = [{ bots: [{ id: "bot-1", lookShape: "heart", lookColor: "green" }] }];
    const view = render("#2A92FE");
    expect(body(view)?.dataset.d).toBe(botMarkRestDrawing("heart").body);
    expect(body(view)?.dataset.fill).toBe(botInks.green);
  });

  it("prefers a look passed in over the inbox's", () => {
    theme.inbox = [{ bots: [{ id: "bot-1", lookShape: "heart" }] }];
    const view = render("#2A92FE", { lookShape: "star", lookColor: "red" });
    expect(body(view)?.dataset.d).toBe(botMarkRestDrawing("star").body);
    expect(body(view)?.dataset.fill).toBe(botInks.red);
  });

  it("grays a sleeping bot", () => {
    const view = render("#2A92FE", { status: "asleep" });
    expect(body(view)?.dataset.fill).toBe(botInks.gray);
  });

  it("keeps a picture in a bordered circle, without a mark", () => {
    theme.tokens = tokensForAppearance("light");
    const view = render("data:image/png;base64,abc");
    expect(view.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,abc");
    expect(body(view)).toBeUndefined();
    expect(view.querySelector(`[data-border="${theme.tokens.border}"]`)).not.toBeNull();
  });

  it("marks a still working mark with the working dot, and leaves it off a moving one", () => {
    expect(
      render("#2A92FE", { status: "running" }).querySelector('[aria-label="Working"]'),
    ).not.toBeNull();
    act(() => root?.unmount());
    expect(
      render("#2A92FE", { status: "running", motion: "lazy" }).querySelector(
        '[aria-label="Working"]',
      ),
    ).toBeNull();
  });

  it.each([
    ["light", "data:image/png;base64,abc"],
    ["dark", "data:image/png;base64,abc"],
    ["light", "#3EC5A8"],
    ["dark", "#3EC5A8"],
  ] as const)("draws the muted badge with the %s theme tokens for %s", (appearance, color) => {
    const tokens = tokensForAppearance(appearance);
    theme.tokens = tokens;
    theme.appearance = appearance;
    const badge = render(color, { muted: true }).querySelector<HTMLElement>(
      '[aria-label="Notifications silenced"]',
    );
    // An opaque backing keeps the picture from showing through the translucent fill.
    expect(badge?.dataset).toMatchObject({
      border: tokens.background,
      background: tokens.background,
    });
    expect(badge?.querySelector<HTMLElement>("div")?.dataset.background).toBe(tokens.secondary);
    expect(badge?.querySelector("i")?.dataset.color).toBe(tokens.foreground);
  });
});
