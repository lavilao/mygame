import type { ZoneId } from '../types';

/**
 * Reusable dungeon definition data.
 *
 * The Abyssal Mine is the first dungeon built on this shape. A floor is a real
 * zone (its own walkable layout, ore, hazards and encounter table), not a text
 * label on the same room, and depth is the single number that scales danger,
 * loot and narrative.
 */

export type DungeonHazardKind = 'none' | 'rockfall' | 'gas' | 'chill';

export interface DungeonFloorDef {
  depth: number;
  zone: ZoneId;
  name: string;
  band: string;
  /** Flavour line shown on first arrival. */
  arrivalLine: string;
  /** Walkable landing point when arriving on this floor. */
  arrival: { x: number; y: number };
  hazard: {
    kind: DungeonHazardKind;
    label: string;
    /** Seconds between hazard ticks while the player stands on this floor. */
    intervalSec: number;
    /** HP lost per tick (dungeons never instantly kill). */
    damage: number;
    /** Extra stamina drain per tick, for gas/chill floors. */
    staminaDrain: number;
  };
  /** Ore/creature identity of this floor. */
  oreKinds: Array<'ore_iron' | 'ore_coal' | 'ore_abyssal'>;
  /** Regular creatures that populate this floor. */
  encounterIds: string[];
  /** Guaranteed single-spawn fight on first arrival, if any. */
  firstArrivalEliteId?: string;
  /** The bottom-of-the-dungeon landmark fight. */
  bossId?: string;
  /** One-time environmental discovery recorded in world.secretsFound. */
  discovery?: { id: string; text: string };
  restCamp: boolean;
  landmark: string;
}

export interface DungeonDef {
  id: 'abyssal_mine';
  name: string;
  entranceZone: ZoneId;
  floors: DungeonFloorDef[];
}

const HAZARD_NONE = {
  kind: 'none' as const,
  label: 'Stable timbering',
  intervalSec: 0,
  damage: 0,
  staminaDrain: 0,
};

export const ABYSSAL_MINE: DungeonDef = {
  id: 'abyssal_mine',
  name: 'Abyssal Mine',
  entranceZone: 'mine',
  floors: [
    {
      depth: 1,
      zone: 'mine',
      name: 'Abyssal Mine — Upper Drift',
      band: 'Staging level',
      arrivalLine: 'Timbered upper drifts. The miners’ lamps still burn here.',
      arrival: { x: 15, y: 3 },
      hazard: HAZARD_NONE,
      oreKinds: ['ore_iron', 'ore_coal'],
      encounterIds: ['imp', 'coal_imp'],
      restCamp: false,
      landmark: 'Shaft mouth and ore lift',
    },
    {
      depth: 2,
      zone: 'mine_2',
      name: 'Collapsed Galleries',
      band: 'Depth band I',
      arrivalLine: 'Old galleries sag overhead; every footstep knocks loose grit.',
      arrival: { x: 13, y: 20 },
      hazard: {
        kind: 'rockfall',
        label: 'Falling rock',
        intervalSec: 12,
        damage: 5,
        staminaDrain: 0,
      },
      oreKinds: ['ore_iron', 'ore_coal'],
      encounterIds: ['coal_imp', 'cave_bat_fiend', 'rust_mite_swarm'],
      discovery: {
        id: 'mine_crushed_winch',
        text: 'A crushed winch still holds a frayed rope — the last shift never came back up.',
      },
      restCamp: false,
      landmark: 'The crushed winch',
    },
    {
      depth: 3,
      zone: 'mine_3',
      name: 'Flooded Drift',
      band: 'Depth band I',
      arrivalLine: 'Black water swallows the old rails. The crossings are the only way on.',
      arrival: { x: 14, y: 24 },
      hazard: {
        kind: 'chill',
        label: 'Freezing water',
        intervalSec: 14,
        damage: 4,
        staminaDrain: 4,
      },
      oreKinds: ['ore_iron', 'ore_abyssal'],
      encounterIds: ['quartz_crab', 'cave_bat_fiend', 'deep_crawler'],
      firstArrivalEliteId: 'obsidian_colossus',
      restCamp: true,
      landmark: 'The flooded pump station',
    },
    {
      depth: 4,
      zone: 'mine_4',
      name: 'Gas-Lit Crossroads',
      band: 'Depth band II',
      arrivalLine: 'Four galleries meet in a haze that tastes of sulphur and old fire.',
      arrival: { x: 13, y: 22 },
      hazard: {
        kind: 'gas',
        label: 'Sulphur vent',
        intervalSec: 10,
        damage: 6,
        staminaDrain: 6,
      },
      oreKinds: ['ore_coal', 'ore_iron'],
      encounterIds: ['lantern_wraith', 'magma_slime', 'abyssal_borer'],
      discovery: {
        id: 'mine_vent_shrine',
        text: 'Four faces are carved around the vent, each worn smooth by hands that left offerings.',
      },
      restCamp: false,
      landmark: 'The four-faced vent shrine',
    },
    {
      depth: 5,
      zone: 'mine_5',
      name: 'The Long Stair',
      band: 'Depth band II',
      arrivalLine: 'A stair cut for something much larger than a miner descends into the dark.',
      arrival: { x: 2, y: 4 },
      hazard: {
        kind: 'chill',
        label: 'Abyssal cold',
        intervalSec: 15,
        damage: 5,
        staminaDrain: 3,
      },
      oreKinds: ['ore_iron', 'ore_abyssal'],
      encounterIds: ['abyss_hound', 'rift_sentinel', 'abyssal_borer'],
      restCamp: true,
      landmark: 'The stairhead camp',
    },
    {
      depth: 6,
      zone: 'deep_mine',
      name: 'Abyssal Lower Depths',
      band: 'The Rift',
      arrivalLine: 'The air hums. The rift seal is close, and something enormous is digging.',
      arrival: { x: 17, y: 23 },
      hazard: {
        kind: 'chill',
        label: 'Rift static',
        intervalSec: 15,
        damage: 7,
        staminaDrain: 4,
      },
      oreKinds: ['ore_abyssal'],
      encounterIds: ['abyss_hound', 'core_fiend', 'abyssal_borer'],
      bossId: 'void_driller',
      discovery: {
        id: 'mine_warden_chain',
        text: 'The warden’s drill was chained here to keep the rift shut — not to open it.',
      },
      restCamp: false,
      landmark: 'The Primordial Rift Seal',
    },
  ],
};

export const DUNGEONS: DungeonDef[] = [ABYSSAL_MINE];

const FLOOR_BY_ZONE = new Map<ZoneId, DungeonFloorDef>();
for (const dungeon of DUNGEONS) {
  for (const floor of dungeon.floors) FLOOR_BY_ZONE.set(floor.zone, floor);
}

export function isMineDungeonZone(zone: ZoneId): boolean {
  return FLOOR_BY_ZONE.has(zone);
}

/** Depth of a dungeon zone (1 = surface staging floor), or 0 outside the dungeon. */
export function getMineDepth(zone: ZoneId): number {
  return FLOOR_BY_ZONE.get(zone)?.depth ?? 0;
}

export function getMineFloor(zone: ZoneId): DungeonFloorDef | null {
  return FLOOR_BY_ZONE.get(zone) ?? null;
}

export function getMineFloorByDepth(depth: number): DungeonFloorDef | null {
  return ABYSSAL_MINE.floors.find((f) => f.depth === depth) ?? null;
}

export function getNextFloor(zone: ZoneId): DungeonFloorDef | null {
  const floor = getMineFloor(zone);
  if (!floor) return null;
  return getMineFloorByDepth(floor.depth + 1);
}

export function getPreviousFloor(zone: ZoneId): DungeonFloorDef | null {
  const floor = getMineFloor(zone);
  if (!floor || floor.depth <= 1) return null;
  return getMineFloorByDepth(floor.depth - 1);
}

/** Depth-scaled danger: enemies on deeper floors hit harder and last longer. */
export function getMineDangerScale(depth: number): { hp: number; damage: number } {
  if (depth <= 0) return { hp: 1, damage: 1 };
  return {
    hp: 1 + (depth - 1) * 0.1,
    damage: 1 + (depth - 1) * 0.09,
  };
}

export function getInitialMineDungeonState() {
  return {
    depth: 1,
    maxDepthReached: 1,
    visitedFloors: [] as number[],
    bossDefeated: false,
    shortcutUnlocked: false,
    campsRested: 0,
    hazardTimer: 0,
  };
}
