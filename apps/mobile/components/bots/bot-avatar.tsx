import { useLingui } from "@lingui/react/macro";
import type { BotAvatarSet } from "@rakazo/contracts";
import type { AvatarMotionMode, BotMarkState, LogoAvatarActivity } from "@rakazo/core";
import {
  avatarWorkingDot,
  botMarkLookFor,
  botMarkStateForActivity,
  isRunWorking,
} from "@rakazo/core";
import { memo, useMemo, useSyncExternalStore } from "react";
import { Image, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useAvatarOnScreen } from "../../lib/bots/avatar-life";
import { useBotLook } from "../../lib/bots/bot-look";
import { mobileLogoAvatarActivity } from "../../lib/bots/logo-avatar-activity";
import { useMobileTokens } from "../../lib/native/native";
import { NativeSymbol } from "../native/native-symbol";
import { BotMark } from "./bot-mark";

export interface BotAvatarProps {
  color: string;
  size?: number;
  status?: string;
  identity?: string;
  /** Kept for callers that pass a bot whole; every set now draws the same mark, as on web. */
  avatarSet?: BotAvatarSet;
  activity?: LogoAvatarActivity;
  /** The shape and ink a person picked (`Bot.lookShape`, `Bot.lookColor`), when known. */
  lookShape?: string | null;
  lookColor?: string | null;
  /** A state the run status cannot say, such as a sleeping computer (`asleep`). */
  state?: BotMarkState;
  muted?: boolean;
  /**
   * How the avatar may move: still (the default), lazy (inbox rows and pinned chats: moving
   * while the bot is busy), live (the call card) or running (the activity mark in a chat).
   */
  motion?: AvatarMotionMode;
  /** The bot is writing its reply, shown as writing. */
  composing?: boolean;
  /** A tap plays a spin, then a bounce, then a nod. */
  pokeable?: boolean;
}

/** A bot's avatar: its photo, or its mark in the body and ink web draws for it. */
export const BotAvatar = memo(function BotAvatar({
  color,
  size = 54,
  status,
  identity,
  activity,
  lookShape,
  lookColor,
  state,
  muted = false,
  motion = "static",
  composing = false,
  pokeable = false,
}: BotAvatarProps) {
  const tokens = useMobileTokens();
  const picked = useBotLook(identity);
  const shapeName = lookShape ?? picked?.lookShape;
  const inkName = lookColor ?? picked?.lookColor;
  const look = useMemo(
    () =>
      botMarkLookFor({ color, identity, lookShape: shapeName, lookColor: inkName, status, state }),
    [color, identity, shapeName, inkName, status, state],
  );
  const liveActivity = useSyncExternalStore(
    mobileLogoAvatarActivity.subscribe,
    () => mobileLogoAvatarActivity.getActivity(identity ?? "", status),
    (): LogoAvatarActivity => "idle",
  );
  const onScreen = useAvatarOnScreen();
  const reducedMotion = useReducedMotion();
  const working = isRunWorking(status);

  if (look.kind === "image") {
    return (
      <View style={{ width: size, height: size }}>
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: tokens.border,
            // A plain circle holds the photo's place while it loads, or if it fails to.
            backgroundColor: tokens.secondary,
          }}
        >
          <Image source={{ uri: look.imageUrl }} style={{ width: size, height: size }} />
        </View>
        {working && !composing ? <WorkingDot size={size} muted={muted} /> : null}
        {muted ? <MutedBadge size={size} /> : null}
      </View>
    );
  }

  const shown =
    look.fixed ??
    botMarkStateForActivity(
      activity ??
        (composing && (liveActivity === "working" || liveActivity === "idle")
          ? "writing"
          : liveActivity),
      status,
    );
  const animate = motion !== "static" && onScreen && !reducedMotion;
  return (
    <View style={{ width: size, height: size }}>
      <BotMark
        identity={look.identity}
        shape={look.shape}
        ink={look.ink}
        state={shown}
        size={size}
        animate={animate}
        pokeable={pokeable}
      />
      {/* A mark that moves shows its work itself; a still one carries the working dot. */}
      {working && !animate && !composing ? <WorkingDot size={size} muted={muted} /> : null}
      {muted ? <MutedBadge size={size} /> : null}
    </View>
  );
});

function WorkingDot({ size, muted }: { size: number; muted: boolean }) {
  const tokens = useMobileTokens();
  const { t } = useLingui();
  const dot = avatarWorkingDot(size);
  return (
    <View
      accessibilityLabel={t`Working`}
      style={{
        position: "absolute",
        right: muted ? undefined : dot.inset - dot.ring,
        left: muted ? dot.inset - dot.ring : undefined,
        bottom: dot.inset - dot.ring,
        width: dot.diameter + dot.ring * 2,
        height: dot.diameter + dot.ring * 2,
        borderRadius: size,
        borderWidth: dot.ring,
        borderColor: tokens.background,
        backgroundColor: tokens.workingDot,
      }}
    />
  );
}

function MutedBadge({ size }: { size: number }) {
  const tokens = useMobileTokens();
  const { t } = useLingui();
  return (
    <View
      accessible
      accessibilityLabel={t`Notifications silenced`}
      style={{
        position: "absolute",
        right: -2,
        bottom: -2,
        width: Math.max(14, Math.round(size * 0.34)),
        height: Math.max(14, Math.round(size * 0.34)),
        borderRadius: size,
        borderWidth: 2,
        borderColor: tokens.background,
        // Opaque under the translucent fill, so the avatar does not show through the bell.
        backgroundColor: tokens.background,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          borderRadius: size,
          backgroundColor: tokens.secondary,
        }}
      />
      <NativeSymbol
        ios="bell.slash.fill"
        android="notifications-off"
        size={Math.max(8, Math.round(size * 0.17))}
        color={tokens.foreground}
      />
    </View>
  );
}
