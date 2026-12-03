import type { BotMarkInk, BotMarkShape, BotMarkState } from "@rakazo/core";
import { BOT_MARK_BOX, BOT_MARK_VIEWBOX, botMarkSeed } from "@rakazo/core";
import { BOT_MARK_ZOOM_ORIGIN } from "@rakazo/core/bot-mark-animation";
import type { ResolvedAppearance } from "@rakazo/ui-tokens";
import { botInks, botInksDark, botStemColors } from "@rakazo/ui-tokens";
import { memo, useId } from "react";
import { Pressable } from "react-native";
import Svg, { Circle, Defs, G, Mask, Path, Rect } from "react-native-svg";
import { useBotMarkDrawing } from "../../lib/bots/bot-mark-motion";
import { useResolvedAppearance } from "../../lib/native/native";

/** The ink a mark draws in on a theme: `neutral` is black on light and white on dark. */
export function botMarkInkColor(ink: BotMarkInk, appearance: ResolvedAppearance): string {
  return (appearance === "dark" ? botInksDark : botInks)[ink];
}

const LOW = -BOT_MARK_BOX / 2;
const SPAN = BOT_MARK_BOX * 2;

/**
 * A bot's mark, as web draws it: one flat body in its ink with the eyes cut out, the pumpkin's
 * stem over it, and the dots of a morph behind. Depth shows only through the outline and the
 * eyes; nothing is shaded.
 */
export const BotMark = memo(function BotMark({
  identity,
  shape,
  ink,
  state = "idle",
  size,
  animate = false,
  pokeable = false,
}: {
  identity: string;
  shape: BotMarkShape;
  ink: BotMarkInk;
  state?: BotMarkState;
  size: number;
  /** Plays the state's clips; off, the mark holds its first frame. */
  animate?: boolean;
  /** A tap plays a spin, then a bounce, then a nod. */
  pokeable?: boolean;
}) {
  const holes = `${useId().replace(/[^a-zA-Z0-9_-]/g, "")}-holes`;
  const color = botMarkInkColor(ink, useResolvedAppearance());
  const { drawing, zoom, poke } = useBotMarkDrawing({
    shape,
    state,
    seed: botMarkSeed(identity),
    size,
    animate,
  });
  const origin = BOT_MARK_ZOOM_ORIGIN;
  const art = (
    <Svg
      width={size}
      height={size}
      viewBox={BOT_MARK_VIEWBOX}
      accessible={false}
      style={{ overflow: "visible" }}
    >
      <Defs>
        <Mask id={holes} maskUnits="userSpaceOnUse" x={LOW} y={LOW} width={SPAN} height={SPAN}>
          <Rect x={LOW} y={LOW} width={SPAN} height={SPAN} fill="white" />
          <Path d={drawing.eyes} fill="black" />
        </Mask>
      </Defs>
      <G
        transform={
          zoom === 1
            ? undefined
            : `translate(${origin} ${origin}) scale(${zoom}) translate(${-origin} ${-origin})`
        }
      >
        <G fill={color}>
          {drawing.dots.map((dot, index) => (
            <Circle key={index} cx={dot.cx} cy={dot.cy} r={dot.r} opacity={dot.opacity} />
          ))}
        </G>
        <G opacity={drawing.opacity}>
          <Path d={drawing.body} fill={color} mask={`url(#${holes})`} />
          <G opacity={drawing.stemOpacity}>
            {drawing.stem.map(({ d, tone }, index) => (
              <Path key={index} d={d} fill={botStemColors[tone]} />
            ))}
          </G>
        </G>
      </G>
    </Svg>
  );
  // A tap is a little toy, not an action, so it stays out of the accessibility tree.
  return pokeable && poke ? (
    <Pressable accessible={false} onPress={poke}>
      {art}
    </Pressable>
  ) : (
    art
  );
});
