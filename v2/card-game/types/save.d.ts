import type { ActorId, PlaceId, WorldState } from "./world.js";
import type { LegalAction, WorldAction } from "./action.js";

export type SaveFaultKind =
  | "transition"
  | "incompatible"
  | "invariant"
  | "storage"
  | "conflict";

export interface SaveFault extends Error {
  kind: SaveFaultKind;
  phase: string;
  code: string;
}

export interface SerializedSave {
  schema: number;
  turn: number;
  revision: number;
  actors: WorldState["actors"];
  items: WorldState["items"];
  log: WorldState["log"];
  packs: WorldState["packs"];
  [key: string]: unknown;
}

export interface AvatarProgress {
  level?: number;
  xp?: number;
  upgrades?: string[];
  doom?: number;
}

export interface SharedWorldRequestBase {
  world?: WorldState;
  actor?: ActorId;
  claimed?: ActorId[];
  present?: ActorId[];
  [key: string]: unknown;
}

export type SharedWorldRequest =
  | (SharedWorldRequestBase & {
      op: "create";
      save?: SerializedSave | string | null;
      seed?: number | string;
      history?: boolean;
    })
  | (SharedWorldRequestBase & {
      op: "load" | "view" | "upgrade";
      world: WorldState;
    })
  | (SharedWorldRequestBase & {
      op: "play";
      world: WorldState;
      action: WorldAction;
      elysiumPortraits?: Record<string, unknown>;
    })
  | (SharedWorldRequestBase & {
      op: "speech";
      world: WorldState;
      line: Record<string, unknown>;
    })
  | (SharedWorldRequestBase & {
      op: string;
    });

export interface SharedWorldResponse {
  ok: boolean;
  world?: WorldState;
  actor?: ActorId;
  room?: PlaceId;
  actions?: LegalAction[];
  exits?: PlaceId[];
  error?: string;
  [key: string]: unknown;
}
