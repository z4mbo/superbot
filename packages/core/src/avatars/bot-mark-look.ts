import { parseBotAvatarValue } from "@rakazo/contracts";
import { resolvePersonaColorDef } from "./bot-avatar-colors.js";
import type { BotMarkInk, BotMarkShape, BotMarkState } from "./bot-mark.js";
import { botMarkInkFor, botMarkShapeFor, botMarkStateFor } from "./bot-mark.js";

/** The colour a bot with no saved colour falls back to, as a stored shape without one does. */
const FALLBACK_COLOR = "#F97316";

/** What a bot's avatar draws: its photo, or its mark in a body and an ink. */
export type BotMarkLook =
  | { kind: "image"; imageUrl: string }
  | {
      kind: "mark";
      /** The id the mark is seeded with: the bot's, else its colour. */
      identity: string;
      shape: BotMarkShape;
      ink: BotMarkInk;
      /** A state the run status alone fixes (asleep or waking), or the one asked for. */
      fixed: BotMarkState | undefined;
    };

/**
 * Resolves a bot's avatar the same way on every surface: a `data:` photo stays a photo; anything
 * else is a mark whose body is the picked shape (or an Avatar Studio `::shape_N`, or one its
 * identity picks) and whose ink is the picked ink (or its colour's). A sleeping bot draws gray.
 */
export function botMarkLookFor({
  color,
  identity,
  lookShape,
  lookColor,
  status,
  state,
}: {
  color: string;
  identity?: string;
  lookShape?: string | null;
  lookColor?: string | null;
  status?: string;
  state?: BotMarkState;
}): BotMarkLook {
  // Only data: image URLs are drawn; other URLs must never load as pictures for other members.
  if (color.startsWith("data:image/")) return { kind: "image", imageUrl: color };
  const parsed = parseBotAvatarValue(color);
  const hex = !color
    ? FALLBACK_COLOR
    : parsed.kind === "color" || parsed.kind === "shape"
      ? parsed.color
      : color;
  const who = identity || hex || "agent";
  const shape = botMarkShapeFor(
    who,
    lookShape,
    parsed.kind === "shape" ? parsed.shapeIndex : undefined,
  );
  const statusState = botMarkStateFor(status);
  const fixed =
    state ?? (statusState === "asleep" || statusState === "waking" ? statusState : undefined);
  const ink =
    fixed === "asleep"
      ? "gray"
      : botMarkInkFor(lookColor, resolvePersonaColorDef(who, hex).hex, who);
  return { kind: "mark", identity: who, shape, ink, fixed };
}

/** Where each member of a group avatar sits in a `frame`-pixel box, and how big it is. */
export type GroupAvatarPlace = { x: number; y: number; size: number };

/** A group shows its first four members. */
export const GROUP_AVATAR_MAX_MEMBERS = 4;

/**
 * Two members sit at two thirds of the box, corner to corner; three or four at five ninths, three
 * as a triangle and four as a square.
 */
export function groupAvatarPlaces(count: number, frame: number): GroupAvatarPlace[] {
  if (count <= 1) return [{ x: 0, y: 0, size: frame }];
  if (count === 2) {
    const size = (frame * 2) / 3;
    return [
      { x: 0, y: 0, size },
      { x: frame - size, y: frame - size, size },
    ];
  }
  const size = (frame * 5) / 9;
  const far = frame - size;
  return count === 3
    ? [
        { x: far / 2, y: 0, size },
        { x: 0, y: far, size },
        { x: far, y: far, size },
      ]
    : [
        { x: 0, y: 0, size },
        { x: far, y: 0, size },
        { x: 0, y: far, size },
        { x: far, y: far, size },
      ];
}
