/*
 * The motion of the in-game interface (GAME_UI.md "Motion"). Entrances and
 * exits are class names (`gameMotionClassNames.ts`, usable from server
 * components); `GamePresence` keeps a piece mounted while it leaves,
 * `useGameMotionReplay` and `GameBump` replay a one-shot detail when a
 * value changes, and `GameCount` rolls a number to its new value.
 * CSS and Web Animations need no frame loop and respect reduced motion.
 */
export { GameArrivalSlot } from './GameArrivalSlot';
export { GameBump } from './GameBump';
export { GameCount } from './GameCount';
export { GamePresence, type GamePresenceMotion } from './GamePresence';
export * from './gameMotionClassNames';
export {
    type GameMotionDetail,
    type GameMotionReplayTrigger,
    useGameMotionReplay,
} from './useGameMotionReplay';
export { useGamePresence } from './useGamePresence';
export { useListReorderMotion } from './useListReorderMotion';
export { useStepFrameHeight } from './useStepFrameHeight';
