import type { BotMarkShape } from "@rakazo/core";
import {
  avatarWorkingDot,
  BOT_MARK_VIEWBOX,
  botMarkLookFor,
  botMarkRestDrawing,
  GROUP_AVATAR_MAX_MEMBERS,
  groupAvatarPlaces,
  isRunWorking,
} from "@rakazo/core";
import { Fragment, useId } from "react";
import Svg, { Circle, ClipPath, Defs, G, Image, Mask, Path, Rect } from "react-native-svg";
import { useBotLooks } from "../../lib/bots/bot-look";
import { useMobileTokens } from "../../lib/native/native";
import { BotMark } from "./bot-mark";
import type { GroupAvatarMember } from "./group-avatar";

const [min, , units] = BOT_MARK_VIEWBOX.split(" ").map(Number) as [number, number, number];

function outline(shape: BotMarkShape | undefined, size: number, gap: number) {
  if (!shape) return <Circle cx={size / 2} cy={size / 2} r={size / 2 + gap} fill="black" />;
  const scale = size / units;
  return (
    <Path
      d={botMarkRestDrawing(shape).body}
      transform={`scale(${scale}) translate(${-min} ${-min})`}
      fill="black"
      stroke="black"
      strokeLinejoin="round"
      strokeWidth={(2 * gap) / scale}
    />
  );
}

/** Draw the same group in a selected inbox row or a translucent header capsule. */
export function GroupMarkGrid({
  members,
  size,
}: {
  members: readonly GroupAvatarMember[];
  size: number;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const tokens = useMobileTokens();
  const picked = useBotLooks();
  const shown = members.slice(0, GROUP_AVATAR_MAX_MEMBERS);
  const places = groupAvatarPlaces(shown.length, size);
  const looks = shown.map((member) => {
    const identity = member.botId ?? member.name;
    const saved = picked.get(identity ?? "");
    return botMarkLookFor({
      color: member.color,
      status: member.status,
      identity,
      lookShape: saved?.lookShape,
      lookColor: saved?.lookColor,
    });
  });
  const gap = (2 * size) / 36;
  return (
    <Svg width={size} height={size} accessible={false}>
      <Defs>
        {looks.map((look, i) => {
          const place = places[i]!;
          return (
            <Fragment key={i}>
              {look.kind === "image" && (
                <ClipPath id={`${id}-photo-${i}`}>
                  <Circle cx={place.size / 2} cy={place.size / 2} r={place.size / 2} />
                </ClipPath>
              )}
              {i < looks.length - 1 && (
                <Mask
                  id={`${id}-gap-${i}`}
                  maskUnits="userSpaceOnUse"
                  x={0}
                  y={0}
                  width={size}
                  height={size}
                >
                  <Rect width={size} height={size} fill="white" />
                  {places.slice(i + 1).map((other, offset) => {
                    const later = looks[i + 1 + offset]!;
                    return (
                      <G key={offset} transform={`translate(${other.x} ${other.y})`}>
                        {outline(later.kind === "mark" ? later.shape : undefined, other.size, gap)}
                      </G>
                    );
                  })}
                </Mask>
              )}
            </Fragment>
          );
        })}
      </Defs>
      {looks.map((look, i) => {
        const place = places[i]!;
        const r = place.size / 2;
        const dot = avatarWorkingDot(place.size);
        const dotRadius = dot.diameter / 2;
        const dotCenter = place.size - dot.inset - dotRadius;
        return (
          <G
            key={shown[i]!.botId ?? i}
            mask={i < looks.length - 1 ? `url(#${id}-gap-${i})` : undefined}
          >
            <G transform={`translate(${place.x} ${place.y})`}>
              {look.kind === "mark" ? (
                <BotMark
                  identity={look.identity}
                  shape={look.shape}
                  ink={look.ink}
                  state={look.fixed}
                  size={place.size}
                />
              ) : (
                <G clipPath={`url(#${id}-photo-${i})`}>
                  <Circle cx={r} cy={r} r={r} fill={tokens.secondary} />
                  <Image
                    href={{ uri: look.imageUrl }}
                    width={place.size}
                    height={place.size}
                    preserveAspectRatio="xMidYMid slice"
                  />
                  <Circle cx={r} cy={r} r={r - 0.5} fill="none" stroke={tokens.border} />
                </G>
              )}
              {isRunWorking(shown[i]!.status) && (
                <Circle
                  cx={dotCenter}
                  cy={dotCenter}
                  r={dotRadius + dot.ring / 2}
                  fill={tokens.workingDot}
                  stroke={tokens.background}
                  strokeWidth={dot.ring}
                />
              )}
            </G>
          </G>
        );
      })}
    </Svg>
  );
}
