import { useLingui } from "@lingui/react/macro";
import type { BotMarkInk, BotMarkShape, BotPickedLook } from "@rakazo/core";
import {
  BOT_MARK_PICKER_INKS,
  BOT_MARK_PICKER_SHAPES,
  botMarkShapeInk,
  withBotMarkShape,
} from "@rakazo/core";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useMobileTokens, useResolvedAppearance } from "../../lib/native/native";
import { BotMark, botMarkInkColor } from "./bot-mark";

/** The mark inside a shape cell, and the cell around it. */
const CELL_MARK = 36;
const CELL = 48;
const INK = 24;

/** The shapes to show: the picker's own, plus the current body when it is not one of them. */
function shownShapes(current: BotMarkShape): readonly BotMarkShape[] {
  return BOT_MARK_PICKER_SHAPES.includes(current)
    ? BOT_MARK_PICKER_SHAPES
    : [...BOT_MARK_PICKER_SHAPES, current];
}

/**
 * The body and colour pickers for a bot's look, as on web: resting marks drawn in the current
 * ink, then the inks. A body with an ink of its own hides the colours.
 */
export function BotLookPicker({
  look,
  disabled = false,
  onChange,
}: {
  look: BotPickedLook;
  /** While the look is being saved, so what is shown stays what is saved. */
  disabled?: boolean;
  onChange: (look: BotPickedLook) => void;
}) {
  const { t } = useLingui();
  const fixedInk = botMarkShapeInk(look.shape);
  return (
    <View style={{ gap: 16 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t`Character shape`} style={grid}>
        {shownShapes(look.shape).map((shape) => (
          <ShapeChoice
            key={shape}
            shape={shape}
            ink={botMarkShapeInk(shape) ?? look.ink}
            selected={shape === look.shape}
            disabled={disabled}
            onPress={() => onChange(withBotMarkShape(look, shape))}
          />
        ))}
      </View>
      {fixedInk ? null : (
        <View accessibilityRole="radiogroup" accessibilityLabel={t`Character color`} style={grid}>
          {BOT_MARK_PICKER_INKS.map((ink) => (
            <InkChoice
              key={ink}
              ink={ink}
              selected={ink === look.ink}
              disabled={disabled}
              onPress={() => onChange({ ...look, ink })}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const grid = {
  flexDirection: "row",
  flexWrap: "wrap",
  justifyContent: "center",
  gap: 8,
} as const;

function ShapeChoice({
  shape,
  ink,
  selected,
  disabled,
  onPress,
}: {
  shape: BotMarkShape;
  ink: BotMarkInk;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Choice
      label={useShapeName(shape)}
      selected={selected}
      disabled={disabled}
      size={CELL}
      onPress={onPress}
    >
      <BotMark identity={shape} shape={shape} ink={ink} size={CELL_MARK} />
    </Choice>
  );
}

function InkChoice({
  ink,
  selected,
  disabled,
  onPress,
}: {
  ink: BotMarkInk;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const color = botMarkInkColor(ink, useResolvedAppearance());
  return (
    <Choice
      label={useInkName(ink)}
      selected={selected}
      disabled={disabled}
      size={32}
      onPress={onPress}
    >
      <View style={{ width: INK, height: INK, borderRadius: INK / 2, backgroundColor: color }} />
    </Choice>
  );
}

function Choice({
  label,
  selected,
  disabled,
  size,
  onPress,
  children,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  size: number;
  onPress: () => void;
  children: ReactNode;
}) {
  const tokens = useMobileTokens();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1,
        borderColor: selected ? tokens.foreground : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </Pressable>
  );
}

function useShapeName(shape: BotMarkShape): string {
  const { t } = useLingui();
  switch (shape) {
    case "blob":
      return t`blob`;
    case "pebble":
      return t`pebble`;
    case "bean":
      return t`bean`;
    case "egg":
      return t`egg`;
    case "squircle":
      return t`squircle`;
    case "tablet":
      return t`tablet`;
    case "capsule":
      return t`capsule`;
    case "cylinder":
      return t`cylinder`;
    case "hex":
      return t`hex`;
    case "gem":
      return t`gem`;
    case "crystal":
      return t`crystal`;
    case "wedge":
      return t`wedge`;
    case "shield":
      return t`shield`;
    case "dome":
      return t`dome`;
    case "arch":
      return t`arch`;
    case "cloud":
      return t`cloud`;
    case "teardrop":
      return t`teardrop`;
    case "leaf":
      return t`leaf`;
    case "square":
      return t`square`;
    case "sparkle":
      return t`sparkle`;
    case "clover":
      return t`clover`;
    case "flower":
      return t`flower`;
    case "heart":
      return t`heart`;
    case "house":
      return t`house`;
    case "star":
      return t`star`;
    case "pumpkin":
      return t`pumpkin`;
  }
}

function useInkName(ink: BotMarkInk): string {
  const { t } = useLingui();
  switch (ink) {
    case "neutral":
      return t`Black`;
    case "brown":
      return t`Brown`;
    case "red":
      return t`Red`;
    case "orange":
      return t`Orange`;
    case "yellow":
      return t`Yellow`;
    case "green":
      return t`Green`;
    case "cyan":
      return t`Cyan`;
    case "blue":
      return t`Blue`;
    case "purple":
      return t`Violet`;
    case "magenta":
      return t`Magenta`;
    case "gray":
      return t`Gray`;
  }
}
