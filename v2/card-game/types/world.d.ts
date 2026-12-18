export type ActorId = string;
export type PlaceId = string;
export type ItemId = string;
export type PackId = string;

export interface ActorDoomState {
  by: string;
  turn: number;
  tier: number;
  remaining?: number;
}

export interface ActorState {
  place: PlaceId;
  xp?: number;
  level?: number;
  carried?: number;
  upgrades?: string[];
  visited?: PlaceId[];
  known?: PlaceId[];
  want?: unknown;
  completedQuest?: { want?: unknown };
  doom?: ActorDoomState;
  majorCounts?: Record<string, number>;
  arcana?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ItemState {
  holder: ActorId | PlaceId;
  lit?: boolean;
  oil?: number;
  radioOn?: boolean;
  history?: unknown[];
  [key: string]: unknown;
}

export interface LogEntry {
  seq: number;
  turn: number;
  speaker: string;
  text: string;
  kind: string;
  actorId: ActorId | null;
  locationId: PlaceId;
  cast?: ActorId[];
  items?: Array<{ id: ItemId } & Partial<ItemState>>;
  light?: boolean;
  generated?: boolean;
  verb?: string;
  fromLocationId?: PlaceId;
  accepted?: boolean;
  [key: string]: unknown;
}

export interface PackRuntimeState {
  active?: boolean;
  scope?: "opening" | "full";
  revision?: number;
  met?: Record<ActorId, number>;
  receipts?: Record<string, unknown>;
  flags?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface OpeningState {
  crossed?: boolean;
  met?: Record<ActorId, number>;
  [key: string]: unknown;
}

export interface WorldState {
  schema: number;
  turn: number;
  revision: number;
  eventSeq?: number;
  sharedVersion?: number;
  playerActorId?: ActorId;
  controlledActors?: ActorId[];
  presentActors?: ActorId[];
  heldActors?: ActorId[];
  actors: Record<ActorId, ActorState>;
  items: Record<ItemId, ItemState>;
  log: LogEntry[];
  packs: Record<PackId, PackRuntimeState>;
  opening?: OpeningState;
  memories?: Record<string, unknown>;
  placeMemory?: Record<PlaceId, unknown>;
  placeDialogue?: Record<PlaceId, unknown>;
  conversations?: unknown[];
  run?: { seed?: number | string; id?: string };
  [key: string]: unknown;
}
