// @vitest-environment jsdom

import type { ReactNode } from "react";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GroupAvatar } from "./group-avatar";

vi.mock("react-native-svg", () => {
  const part =
    (tag: string) =>
    ({ children, ...props }: { children?: ReactNode; mask?: string; strokeWidth?: number }) =>
      createElement(tag, { "data-mask": props.mask, "data-stroke": props.strokeWidth }, children);
  return {
    default: part("svg"),
    G: part("g"),
    Mask: part("mask"),
    Rect: part("rect"),
    Path: part("path"),
    Defs: part("defs"),
    Circle: part("circle"),
    ClipPath: part("clipPath"),
    Image: part("image"),
  };
});
vi.mock("../../lib/bots/bot-look", () => ({ useBotLooks: () => new Map() }));
vi.mock("./bot-mark", () => ({
  BotMark: ({ identity }: { identity: string }) => createElement("g", { "data-member": identity }),
}));
vi.mock("react-native", () => ({
  StyleSheet: { create: <T,>(styles: T) => styles },
  View: ({ children }: { children?: ReactNode }) => createElement("div", null, children),
  Text: ({ children }: { children?: ReactNode }) => createElement("span", null, children),
}));
vi.mock("../../lib/native/native", () => ({
  useMobileTokens: () => ({}),
  native: { fillPressed: "fill-pressed", secondaryLabel: "secondary-label", label: "label" },
  useThemedStyles: <T,>(factory: () => T) => factory(),
}));
vi.mock("./bot-avatar", () => ({
  BotAvatar: ({ identity }: { identity: string }) =>
    createElement("i", { "data-member": identity }),
}));
vi.mock("../native/native-symbol", () => ({
  NativeSymbol: ({ android }: { android: string }) => createElement("i", { "data-icon": android }),
}));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
const member = (index: number) => ({ botId: `bot-${index}`, color: "#2A92FE" });
const render = (members: ReturnType<typeof member>[]) =>
  act(() => root.render(<GroupAvatar members={members} size={54} />));

describe("mobile group avatar", () => {
  it("uses a native group icon rather than an emoji when members are unavailable", () => {
    render([]);
    expect(container.querySelector('[data-icon="people"]')).not.toBeNull();
    expect(container.textContent).not.toContain("👥");
  });
  it("shows the lone member as their existing bot avatar", () => {
    render([member(0)]);
    expect(container.querySelector('[data-member="bot-0"]')).not.toBeNull();
  });
  it("shows the first four members of a larger roster, as web does, with no overflow count", () => {
    render(Array.from({ length: 6 }, (_, index) => member(index)));
    expect(
      Array.from(
        container.querySelectorAll<HTMLElement>("[data-member]"),
        (node) => node.dataset.member,
      ),
    ).toEqual(["bot-0", "bot-1", "bot-2", "bot-3"]);
    expect(container.querySelectorAll("mask")).toHaveLength(3);
    expect(container.querySelectorAll("mask path[data-stroke]")).toHaveLength(6);
    expect(container.textContent).not.toContain("+");
  });
});
