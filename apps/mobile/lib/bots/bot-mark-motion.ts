import { useNow } from "@rakazo/chat-ui/hooks";
import type {
  BotMarkDrawing,
  BotMarkFrame,
  BotMarkPokeKind,
  BotMarkShape,
  BotMarkState,
} from "@rakazo/core";
import { botMarkRestDrawing, botMarkRestFrame } from "@rakazo/core";
import {
  botMarkBlend,
  botMarkDrawing,
  botMarkFrame,
  botMarkRestsAfter,
  botMarkZoom,
} from "@rakazo/core/bot-mark-animation";
import { useCallback, useMemo, useReducer, useRef } from "react";

/** How long a new state blends in from the frame before it, as on web. */
const BLEND_MS = 350;
/** A poke still plays for at most this long. */
const POKE_MS = 2000;
/** About 30 frames a second: smooth enough at avatar sizes, light on a list of them. */
const FRAME_MS = 33;
/** What successive taps play. */
const POKES: readonly BotMarkPokeKind[] = ["spin", "bounce", "nod"];

type Life = {
  state: BotMarkState;
  since: number;
  /** The state changed while on screen, so its first clip plays from the start. */
  entered: boolean;
  previous: BotMarkFrame | null;
  frame: BotMarkFrame;
  pokes: { kind: BotMarkPokeKind; at: number }[];
  clicks: number;
};

/** Whether the mark still has something to play at `now`. */
function moving(life: Life, now: number): boolean {
  const rests = botMarkRestsAfter(life.state, life.entered);
  if (rests === null) return true;
  if (now - life.since < rests * 1000) return true;
  if (life.previous && now - life.since < BLEND_MS) return true;
  return life.pokes.some((poke) => now - poke.at < POKE_MS);
}

/**
 * The drawing a bot's mark shows: resting or in its state's first frame while it cannot move,
 * otherwise its state's clips, blended in from the frame before and with taps played on top, the
 * same frames the web engine draws from the shared core motion.
 */
export function useBotMarkDrawing({
  shape,
  state,
  seed,
  size,
  animate,
}: {
  shape: BotMarkShape;
  state: BotMarkState;
  seed: number;
  size: number;
  animate: boolean;
}): { drawing: BotMarkDrawing; zoom: number; poke: (() => void) | undefined } {
  const life = useRef<Life | null>(null);
  life.current ??= {
    state,
    since: Date.now(),
    entered: false,
    previous: null,
    frame: botMarkRestFrame(),
    pokes: [],
    clicks: 0,
  };
  const current = life.current;
  if (current.state !== state) {
    current.previous = animate ? current.frame : null;
    current.state = state;
    current.since = Date.now();
    current.entered = animate;
  }
  const [, replay] = useReducer((count: number) => count + 1, 0);
  const running = animate && moving(current, Date.now());
  const now = useNow(running ? FRAME_MS : null);

  // A clip that ran to completion settles in the shared rest pose. A static mark
  // still shows its state even when motion is disabled.
  const resting = state === "idle" || (animate && !running);
  const still = useMemo(() => {
    if (resting) return { frame: botMarkRestFrame(), drawing: botMarkRestDrawing(shape) };
    const frame = botMarkFrame({ state, time: 0, seed, shape });
    return { frame, drawing: botMarkDrawing(shape, frame) };
  }, [resting, shape, state, seed]);

  const poke = useCallback(() => {
    const target = life.current;
    if (!target) return;
    target.pokes.push({ kind: POKES[target.clicks % POKES.length]!, at: Date.now() });
    target.clicks += 1;
    replay();
  }, []);

  if (!running) {
    current.previous = null;
    current.pokes = [];
    current.frame = still.frame;
    return {
      drawing: still.drawing,
      zoom: botMarkZoom(still.frame, size),
      poke: animate ? poke : undefined,
    };
  }
  const at = Math.max(now, Date.now());
  current.pokes = current.pokes.filter((item) => at - item.at < POKE_MS);
  let frame = botMarkFrame({
    state,
    time: at - current.since,
    seed,
    shape,
    entered: current.entered,
    pokes: current.pokes.map((item) => ({ kind: item.kind, since: (at - item.at) / 1000 })),
  });
  if (current.previous) {
    const progress = (at - current.since) / BLEND_MS;
    if (progress >= 1) current.previous = null;
    else frame = botMarkBlend(current.previous, frame, progress);
  }
  current.frame = frame;
  return { drawing: botMarkDrawing(shape, frame), zoom: botMarkZoom(frame, size), poke };
}
