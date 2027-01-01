import type { TrackerState } from "./view-model";

// Sizes and positions of the tracker, apart from how they are drawn.

/** Far enough past the screen's edge that the moving crest is out of sight too. */
const OUT_OF_SIGHT = 40;

/**
 * Where the top of the lime stands, in px from the top of the screen. It starts at the bottom of the stage (the part
 * above the panel) when you join and reaches the words' top as the line moves. Your turn: the whole
 * screen, and nothing else gets that far. Not started: it stays low, since the line does not move. Over: drained.
 */
export function limeLevel(state: { phase: TrackerState["phase"]; progress?: number }, sizes: { stage: number; top: number; screen: number }): number {
  if (state.phase === "called") return -OUT_OF_SIGHT;
  if (state.phase === "finished") return sizes.screen + OUT_OF_SIGHT;
  if (state.phase === "queued") return sizes.stage;
  return sizes.stage - ((sizes.stage - sizes.top) * (state.progress ?? 0)) / 100;
}

/** Space between the big number's characters, as a share of its size. Tight, but "#" would run into the next digit. */
export function numeralTracking(text: string): number {
  return text.startsWith("#") ? -0.02 : -0.07;
}

/** Font size of the big number: 230 when there is room, less for more digits or a smaller phone. */
export function numeralSize(text: string, screenWidth: number, room: number): number {
  const byWidth = (screenWidth - 48) / (text.length * (0.65 + numeralTracking(text)));
  return Math.floor(Math.min(230, byWidth, room / 0.8));
}

/** Font size of "You're up": two lines in the room between the event's name and the pass. */
export function calledSize(screenWidth: number, room: number): number {
  return Math.floor(Math.max(40, Math.min(130, 116 * (screenWidth / 390), room / 1.88)));
}

export const DOT_STEP = 34;

/** How many people the lane shows before "+N": what fits next to the count and "You", seven at most. */
export function laneSlots(screenWidth: number): number {
  return Math.min(7, Math.max(1, Math.floor((screenWidth - 174) / DOT_STEP)));
}

export type LaneState = {
  ahead: number;
  /** How many have gone from the front since the screen opened: the first dot's own number, so each dot keeps its person. */
  front: number;
  /** How many of them are on their way out right now. */
  leaving: number;
};

export function startLane(ahead: number): LaneState {
  return { ahead, front: 0, leaving: 0 };
}

export function laneAfter(lane: LaneState, ahead: number): LaneState {
  if (ahead === lane.ahead) return lane;
  const left = Math.max(0, lane.ahead - ahead);
  return { ahead, front: lane.front + left, leaving: left };
}
