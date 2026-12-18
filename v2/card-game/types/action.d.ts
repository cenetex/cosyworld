import type { ActorId, ItemId, PlaceId, WorldState } from "./world.js";

export type ActionKind =
  | "move"
  | "take"
  | "give"
  | "talk"
  | "wait"
  | "sleep"
  | "attack"
  | "use"
  | "accept"
  | "accompany"
  | "retreat"
  | "expedition"
  | (string & {});

export interface WorldAction {
  kind: ActionKind;
  actor?: ActorId;
  target?: string;
  to?: PlaceId;
  item?: ItemId;
  person?: ActorId;
  label?: string;
  tarot?: number;
  [key: string]: unknown;
}

export interface LegalAction extends WorldAction {
  label?: string;
  cost?: number;
  disabled?: boolean;
}

export interface PlayResult {
  world: WorldState;
  entry?: Record<string, unknown>;
  [key: string]: unknown;
}
