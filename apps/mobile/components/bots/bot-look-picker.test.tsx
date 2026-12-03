// @vitest-environment jsdom

import type { BotPickedLook } from "@rakazo/core";
import { BOT_MARK_PICKER_INKS, BOT_MARK_PICKER_SHAPES } from "@rakazo/core";
import type { ReactNode } from "react";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BotLookPicker } from "./bot-look-picker";

vi.mock("react-native", () => ({
  View: ({ children, accessibilityLabel }: { children?: ReactNode; accessibilityLabel?: string }) =>
    createElement("div", { "aria-label": accessibilityLabel }, children),
  Pressable: ({
    children,
    onPress,
    accessibilityLabel,
    accessibilityState,
  }: {
    children?: ReactNode;
    onPress?: () => void;
    accessibilityLabel?: string;
    accessibilityState?: { checked?: boolean };
  }) =>
    createElement(
      "button",
      {
        type: "button",
        onClick: onPress,
        "aria-label": accessibilityLabel,
        "aria-checked": String(accessibilityState?.checked ?? false),
      },
      children,
    ),
}));
vi.mock("./bot-mark", () => ({
  BotMark: ({ shape, ink }: { shape: string; ink: string }) =>
    createElement("i", { "data-mark": `${shape} ${ink}` }),
  botMarkInkColor: (ink: string) => ink,
}));
vi.mock("../../lib/native/native", () => ({
  useMobileTokens: () => ({ foreground: "#141414" }),
  useResolvedAppearance: () => "light",
}));

let container: HTMLDivElement;
let root: Root;
let picked: BotPickedLook[];
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  root = createRoot(container);
  picked = [];
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const render = (look: BotPickedLook) =>
  act(() => root.render(<BotLookPicker look={look} onChange={(next) => picked.push(next)} />));
const group = (label: string) => container.querySelector(`[aria-label="${label}"]`);

it("offers web's bodies drawn in the current ink, then web's inks", () => {
  render({ shape: "heart", ink: "green" });
  const marks = Array.from(
    group("Character shape")!.querySelectorAll<HTMLElement>("[data-mark]"),
    (mark) => mark.dataset.mark,
  );
  expect(marks).toEqual(BOT_MARK_PICKER_SHAPES.map((shape) => `${shape} green`));
  expect(group("Character color")!.querySelectorAll("button")).toHaveLength(
    BOT_MARK_PICKER_INKS.length,
  );
  expect(container.querySelector('[aria-label="heart"]')?.getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(container.querySelector('[aria-label="Green"]')?.getAttribute("aria-checked")).toBe(
    "true",
  );
});

it("picks a body keeping the ink, and an ink keeping the body", () => {
  render({ shape: "heart", ink: "green" });
  act(() => container.querySelector<HTMLButtonElement>('[aria-label="star"]')!.click());
  act(() => container.querySelector<HTMLButtonElement>('[aria-label="Red"]')!.click());
  expect(picked).toEqual([
    { shape: "star", ink: "green" },
    { shape: "heart", ink: "red" },
  ]);
});

it("keeps a body outside the picker's set visible, and hides the inks for one with its own", () => {
  render({ shape: "pumpkin", ink: "orange" });
  expect(container.querySelector('[aria-label="pumpkin"]')?.getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(group("Character color")).toBeNull();
});
