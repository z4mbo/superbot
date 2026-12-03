import { useSyncExternalStore } from "react";
import type { InboxSpace } from "../inbox/inbox-spaces";
import { getSearchInbox, subscribeSearchInbox } from "../search/search-inbox";

/** The shape and ink a person picked for a bot (`Bot.lookShape`, `Bot.lookColor`). */
export type BotLook = { lookShape?: string | null; lookColor?: string | null };

const byInbox = new WeakMap<readonly InboxSpace[], ReadonlyMap<string, BotLook>>();

function looksOf(spaces: readonly InboxSpace[]): ReadonlyMap<string, BotLook> {
  let looks = byInbox.get(spaces);
  if (!looks) {
    looks = new Map(spaces.flatMap((space) => space.bots.map((bot) => [bot.id, bot] as const)));
    byInbox.set(spaces, looks);
  }
  return looks;
}

/** The looks picked for every bot the inbox last loaded, by bot id. */
export function useBotLooks(): ReadonlyMap<string, BotLook> {
  return looksOf(useSyncExternalStore(subscribeSearchInbox, getSearchInbox, getSearchInbox));
}

/**
 * The look picked for a bot, from the inbox the app last loaded, so every avatar of a bot draws
 * the same body and ink as on web even where the screen only has its colour.
 */
export function useBotLook(botId: string | undefined): BotLook | undefined {
  const looks = useBotLooks();
  return botId ? looks.get(botId) : undefined;
}
