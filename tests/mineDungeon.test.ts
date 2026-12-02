import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/game/engine/GameEngine';
import { getBestiaryDef } from '../src/game/data/bestiary';
import {
  ABYSSAL_MINE,
  getMineDepth,
  getMineFloor,
  getMineFloorByDepth,
  isMineDungeonZone,
} from '../src/game/data/dungeons';
import { WORLD_MAPS } from '../src/game/data/maps';
import { resetLegacy } from '../src/game/systems/legacy';
import type { CharacterAppearance, PortalDef, ZoneId } from '../src/game/types';

function installMemoryStorageIfMissing() {
  if (typeof globalThis.localStorage !== 'undefined') return;
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeEngine(): GameEngine {
  installMemoryStorageIfMissing();
  return new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
}

function appearance(name: string): CharacterAppearance {
  return {
    name,
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#0ea5e9',
  };
}

function freshMiner(): GameEngine {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('miner', appearance('DepthTester'));
  engine.enemies.length = 0;
  return engine;
}

function enterFloor(engine: GameEngine, depth: number, keepEnemies = false) {
  const floor = getMineFloorByDepth(depth);
  assert.ok(floor, `expected floor ${depth}`);
  engine.teleportToZone(floor.zone, floor.arrival.x, floor.arrival.y);
  // Keep hazard/death tests free of wandering monsters spawned by floor entry.
  if (!keepEnemies) engine.enemies.length = 0;
  return floor;
}

/** stepSimulation clamps dt, so advance in real slices. */
function stepSeconds(engine: GameEngine, seconds: number) {
  const dt = 0.05;
  for (let t = 0; t < seconds; t += dt) engine.stepSimulation(dt);
}

/** Put the player on a portal and take one real step so portal travel fires. */
function walkThroughPortal(engine: GameEngine, zone: ZoneId, portal: PortalDef) {
  engine.teleportToZone(zone, portal.x, portal.y);
  engine.handleKeyDown('d');
  engine.stepSimulation(0.05);
  engine.clearHeldKeys();
}

test('the mine has six distinct, authored floors with escalating depth', () => {
  assert.equal(ABYSSAL_MINE.floors.length, 6);
  const zones = ABYSSAL_MINE.floors.map((f) => f.zone);
  assert.equal(new Set(zones).size, zones.length, 'each floor is its own zone');

  const layouts = new Set<string>();
  for (const floor of ABYSSAL_MINE.floors) {
    const map = WORLD_MAPS[floor.zone];
    assert.ok(map, `missing map for ${floor.zone}`);
    assert.ok(map.width > 10 && map.height > 10);
    layouts.add(`${map.width}x${map.height}:${map.tiles.map((row) => row.join('')).join('|')}`);
    assert.equal(getMineDepth(floor.zone), floor.depth);
    const portals = map.portals;
    if (floor.depth < 6) {
      const down = portals.find((p) => getMineDepth(p.targetZone) === floor.depth + 1);
      assert.ok(down, `${floor.name} needs a descent portal`);
      const target = WORLD_MAPS[down.targetZone];
      const tile = target.tiles[down.targetY]?.[down.targetX];
      assert.ok(tile, `${floor.name} descent target is off-map`);
      assert.notEqual(tile, 'mountain', `${floor.name} descent lands in rock`);
      assert.notEqual(tile, 'water', `${floor.name} descent lands in water`);
    }
    if (floor.depth > 1) {
      const up = portals.find((p) => getMineDepth(p.targetZone) === floor.depth - 1);
      assert.ok(up, `${floor.name} needs a return portal`);
      const target = WORLD_MAPS[up.targetZone];
      const tile = target.tiles[up.targetY]?.[up.targetX];
      assert.ok(tile, `${floor.name} return target is off-map`);
      assert.notEqual(tile, 'mountain');
      assert.notEqual(tile, 'water');
    }
  }
  assert.equal(layouts.size, 6, 'no two floors share a layout');
});

test('descent through real portals reaches the rift and return climbs all the way out', () => {
  const engine = freshMiner();
  // Walk the portal graph rather than teleporting, proving the dungeon is
  // actually connected: every hop must land on the next/previous floor.
  let zone: ZoneId = 'mine';
  for (let depth = 1; depth < 6; depth++) {
    const portal: PortalDef | undefined = WORLD_MAPS[zone].portals.find(
      (p) => getMineDepth(p.targetZone) === depth + 1
    );
    assert.ok(portal, `floor ${depth} must descend`);
    walkThroughPortal(engine, zone, portal);
    zone = engine.player.zone;
    assert.equal(zone, portal.targetZone);
    assert.equal(engine.getMineDungeonSummary().depth, depth + 1);
    engine.enemies.length = 0;
  }
  assert.equal(zone, 'deep_mine');
  assert.equal(engine.getMineDungeonSummary().maxDepthReached, 6);
  // Descending should surface the expedition's three authored discoveries.
  for (const id of ['mine_crushed_winch', 'mine_vent_shrine', 'mine_warden_chain']) {
    assert.ok(engine.world.secretsFound.includes(id), `missing dungeon discovery ${id}`);
  }
  assert.equal(
    engine.world.secretsFound.filter((id) => id.startsWith('mine_')).length,
    3,
    'a discovery is recorded once'
  );

  for (let depth = 6; depth > 1; depth--) {
    const portal: PortalDef | undefined = WORLD_MAPS[zone].portals.find(
      (p) => getMineDepth(p.targetZone) === depth - 1
    );
    assert.ok(portal, `floor ${depth} must have a way back up`);
    walkThroughPortal(engine, zone, portal);
    zone = engine.player.zone;
    assert.equal(zone, portal.targetZone);
    engine.enemies.length = 0;
  }
  assert.equal(zone, 'mine');
  resetLegacy();
});

test('depth scales enemy danger without touching hostile world threat', () => {
  const engine = freshMiner();
  const imp = getBestiaryDef('imp');
  const beforeThreat = engine.world.demonThreat;

  engine.teleportToZone('mine', getMineFloor('mine')!.arrival.x, getMineFloor('mine')!.arrival.y);
  engine.enemies.length = 0;
  engine.spawnMonsterFromDef(imp, 'mine', 16, 12, 'shallow');
  const shallow = engine.enemies.find((e) => e.id.startsWith('shallow'))!;

  engine.teleportToZone('mine_5', getMineFloor('mine_5')!.arrival.x, getMineFloor('mine_5')!.arrival.y);
  engine.enemies.length = 0;
  engine.spawnMonsterFromDef(imp, 'mine_5', 20, 8, 'deep');
  const deep = engine.enemies.find((e) => e.id.startsWith('deep'))!;

  assert.ok(deep.maxHp > shallow.maxHp, 'deeper floors spawn tougher enemies');
  assert.ok(deep.damage > shallow.damage, 'deeper floors hit harder');
  assert.equal(engine.world.demonThreat, beforeThreat, 'descending does not inflate world threat');
  resetLegacy();
});

test('depth bands end on named fights: a gallery elite and the rift warden', () => {
  const engine = freshMiner();
  enterFloor(engine, 3, true);
  const elite = engine.enemies.find(
    (e) => e.zone === 'mine_3' && e.bestiaryId === 'obsidian_colossus'
  );
  assert.ok(elite, 'the flooded drift should be blocked by the Obsidian Colossus');

  // Re-entering the floor must not duplicate the elite.
  enterFloor(engine, 3, true);
  assert.equal(
    engine.enemies.filter((e) => e.zone === 'mine_3' && e.bestiaryId === 'obsidian_colossus')
      .length,
    1,
    'first-arrival elites spawn once'
  );

  enterFloor(engine, 6, true);
  const boss = engine.enemies.find(
    (e) => e.zone === 'deep_mine' && e.bestiaryId === 'void_driller'
  );
  assert.ok(boss, 'the rift floor should hold the Void Driller');
  assert.equal(engine.getMineDungeonSummary().bossDefeated, false);

  engine.world.dungeonMine!.bossDefeated = true;
  engine.enemies.length = 0;
  enterFloor(engine, 6, true);
  assert.equal(
    engine.enemies.filter((e) => e.zone === 'deep_mine' && e.bestiaryId === 'void_driller').length,
    0,
    'a defeated warden is not respawned'
  );
  resetLegacy();
});

test('floor hazards are depth-gated chip damage and never touch threat', () => {
  const engine = freshMiner();
  enterFloor(engine, 1);
  engine.player.hp = engine.player.maxHp;
  const threat = engine.world.demonThreat;
  stepSeconds(engine, 16);
  assert.equal(engine.player.hp, engine.player.maxHp, 'the staging floor is stable');

  enterFloor(engine, 2);
  engine.enemies.length = 0;
  engine.player.hp = engine.player.maxHp;
  stepSeconds(engine, 16);
  assert.ok(engine.player.hp < engine.player.maxHp, 'collapsed galleries drop rock on you');
  assert.equal(engine.world.demonThreat, threat, 'dungeon hazards do not inflate threat');
  resetLegacy();
});

test('camp rest works only on camp floors and records the expedition', () => {
  const engine = freshMiner();
  enterFloor(engine, 2);
  engine.player.hp = 40;
  engine.restAtMineCamp();
  assert.equal(engine.player.hp, 40, 'no camp on depth 2');

  enterFloor(engine, 3);
  engine.enemies.length = 0;
  engine.player.hp = 40;
  const summaryBefore = engine.getMineDungeonSummary();
  engine.restAtMineCamp();
  assert.ok(engine.player.hp > 40, 'the pump-station camp heals');
  assert.equal(engine.getMineDungeonSummary().campsRested, summaryBefore.campsRested + 1);
  resetLegacy();
});

test('the expedition lift unlocks at depth 3 and returns to the deepest floor', () => {
  const engine = freshMiner();
  enterFloor(engine, 2);
  engine.teleportToZone('mine', 15, 3);
  engine.useMineLift();
  assert.equal(engine.player.zone, 'mine', 'lift is locked before depth 3');

  enterFloor(engine, 4);
  engine.teleportToZone('mine', 15, 3);
  assert.equal(engine.getMineDungeonSummary().shortcutUnlocked, true);
  engine.useMineLift();
  assert.equal(engine.player.zone, 'mine_4', 'lift skips to the deepest reached floor');
  resetLegacy();
});

test('depth-gated rewards: abyssal veins only open below the first band', () => {
  const engine = freshMiner();
  const oreOn = (zone: ZoneId, kind: string) =>
    engine.destructibles.filter((n) => n.zone === zone && n.kind === kind).length;
  assert.equal(oreOn('mine_2', 'ore_abyssal'), 0, 'no abyssal ore in the collapsed galleries');
  assert.ok(oreOn('mine_2', 'ore_iron') > 0);
  assert.ok(oreOn('mine_3', 'ore_abyssal') > 0, 'the flooded drift opens abyssal veins');
  assert.ok(oreOn('mine_5', 'ore_abyssal') > 0);
  assert.ok(oreOn('deep_mine', 'ore_abyssal') > 0, 'the rift floor is the richest');
  resetLegacy();
});

test('expedition state survives a save/load round trip', () => {
  const engine = freshMiner();
  enterFloor(engine, 4);
  engine.world.dungeonMine!.campsRested = 2;
  engine.player.hp = 67;
  engine.saveActiveRun();

  const loaded = makeEngine();
  assert.equal(loaded.loadSavedRun(), true);
  const summary = loaded.getMineDungeonSummary();
  assert.equal(summary.depth, 4);
  assert.equal(summary.maxDepthReached, 4);
  assert.equal(summary.floorName, 'Gas-Lit Crossroads');
  assert.equal(summary.campsRested, 2);
  assert.equal(summary.shortcutUnlocked, true);
  assert.equal(loaded.player.zone, 'mine_4');
  assert.ok(isMineDungeonZone(loaded.player.zone));
  assert.ok(
    loaded.world.secretsFound.includes('mine_vent_shrine'),
    'floor discoveries persist with the save'
  );
  resetLegacy();
});
