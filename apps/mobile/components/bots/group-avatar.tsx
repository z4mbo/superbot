import type { BotAvatarSet } from "@rakazo/contracts";
import { GROUP_AVATAR_MAX_MEMBERS, groupAvatarPlaces } from "@rakazo/core";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { native, useThemedStyles } from "../../lib/native/native";
import { NativeSymbol } from "../native/native-symbol";
import { BotAvatar } from "./bot-avatar";

export interface GroupAvatarMember {
  botId?: string;
  name?: string;
  color: string;
  avatarSet?: BotAvatarSet;
  status?: string;
}

export const GroupAvatar = memo(function GroupAvatar({
  members,
  size = 54,
}: {
  members: GroupAvatarMember[];
  size?: number;
}) {
  const styles = useThemedStyles(createGroupAvatarStyles);
  const firstMember = members[0];
  if (!firstMember) {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.fallback,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
      >
        <NativeSymbol
          ios="person.2.fill"
          android="people"
          size={Math.round(size * 0.45)}
          color={native.secondaryLabel}
        />
      </View>
    );
  }

  if (members.length === 1) {
    return (
      <BotAvatar
        color={firstMember.color}
        avatarSet={firstMember.avatarSet}
        identity={firstMember.botId ?? firstMember.name}
        size={size}
        status={firstMember.status}
      />
    );
  }

  // Web's layout: two members at two thirds of the box, corner to corner; three or four at
  // five ninths. Later members sit over earlier ones; nothing is shaded.
  const shown = members.slice(0, GROUP_AVATAR_MAX_MEMBERS);
  const places = groupAvatarPlaces(shown.length, size);
  return (
    <View style={{ width: size, height: size, position: "relative" }}>
      {shown.map((member, index) => {
        const place = places[index]!;
        return (
          <View
            key={member.botId ?? index}
            style={{ position: "absolute", left: place.x, top: place.y, zIndex: index + 1 }}
          >
            <BotAvatar
              color={member.color}
              avatarSet={member.avatarSet}
              identity={member.botId ?? member.name}
              size={place.size}
              status={member.status}
            />
          </View>
        );
      })}
    </View>
  );
});

function createGroupAvatarStyles() {
  return StyleSheet.create({
    fallback: {
      backgroundColor: native.fillPressed,
      alignItems: "center",
      justifyContent: "center",
    },
  });
}
