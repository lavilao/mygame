import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/game/engine/GameEngine';
import { getNPCHome, NPC_HOMES, NPCS, resolveNPCScheduleEntry } from '../src/game/data/npcs';
import { resetLegacy } from '../src/game/systems/legacy';
import type { CharacterAppearance } from '../src/game/types';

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

function scheduleAt(npcId: string, hour: number) {
  return resolveNPCScheduleEntry(npcId, hour, 1, 'clear', 'none', false).entry;
}

test('every named villager has a real, walkable home anchor', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('HomeAudit'));

  assert.equal(Object.keys(NPC_HOMES).length, NPCS.length, 'every NPC needs a home entry');
  for (const npc of NPCS) {
    const home = getNPCHome(npc.id);
    assert.ok(home, `${npc.id} has no home`);
    assert.ok(
      engine.isPositionWalkable(home.zone, home.x, home.y),
      `${npc.id}'s bed at ${home.zone} (${home.x},${home.y}) must be walkable`
    );
    assert.ok(home.wakeLine.length > 10, `${npc.id} needs a characterful wake line`);
  }
  resetLegacy();
});

test('at night most villagers are asleep in their own beds while night roles stay awake', () => {
  const asleep = NPCS.filter((npc) => scheduleAt(npc.id, 23).asleep);
  assert.ok(
    asleep.length >= Math.ceil(NPCS.length * 0.6),
    `expected most of ${NPCS.length} villagers asleep at 23:00, got ${asleep.length}`
  );

  for (const id of ['bob', 'maria', 'cedric', 'vance', 'garrick']) {
    const entry = scheduleAt(id, 23);
    const home = getNPCHome(id);
    assert.equal(entry.asleep, true, `${id} should be asleep at 23:00`);
    assert.equal(entry.zone, home.zone, `${id} should sleep in ${home.label}`);
    assert.equal(entry.x, home.x);
    assert.equal(entry.y, home.y);
  }

  for (const id of ['kael', 'corvus', 'lyra']) {
    assert.notEqual(scheduleAt(id, 23).asleep, true, `${id} keeps a night role and must be awake`);
  }
  assert.notEqual(scheduleAt('nora', 3).asleep, true, 'the baker starts before dawn');
});

test('sleep boundaries are deterministic and do not drift', () => {
  assert.notEqual(scheduleAt('bob', 21).asleep, true, 'Bob is still at the tavern at 21:00');
  assert.equal(scheduleAt('bob', 22).asleep, true, 'Bob turns in at 22:00');
  assert.equal(scheduleAt('bob', 4).asleep, true);
  assert.notEqual(scheduleAt('bob', 5).asleep, true, 'Bob is up by 05:00');

  const first = scheduleAt('maria', 23);
  const second = scheduleAt('maria', 23);
  assert.deepEqual(first, second, 'same hour and context must resolve identically');
});

test('festivals, market dawn and active breaches bend the sleep routine', () => {
  const festival = resolveNPCScheduleEntry('bob', 22, 1, 'clear', 'festival', false);
  assert.notEqual(festival.entry.asleep, true, 'festivals keep the village up past midnight');

  const marketDawn = resolveNPCScheduleEntry('bob', 5, 1, 'clear', 'market_day', false);
  assert.notEqual(marketDawn.entry.asleep, true, 'market day starts before sunrise');

  const breach = resolveNPCScheduleEntry('kael', 23, 2, 'clear', 'demon_incursion', true);
  assert.notEqual(breach.entry.asleep, true, 'guards stay on the wall during a breach');

  const sheltered = resolveNPCScheduleEntry('bob', 23, 2, 'clear', 'demon_incursion', true);
  assert.equal(sheltered.entry.asleep, true, 'civilians still shelter at home during a breach');
});

test('bad weather sends an outdoor villager to a real indoor home', () => {
  const rainyMarket = resolveNPCScheduleEntry('elara', 10, 1, 'rain', 'none', false);
  assert.equal(rainyMarket.sourceLabel, 'Weather Shelter');
  assert.equal(rainyMarket.entry.zone, 'tavern', 'Elara leaves the open market for her room');
  assert.doesNotMatch(rainyMarket.entry.activity, /workstation|Weaving/);
});

test('knocking on a sleeping villager is a real interaction with a once-a-night cost', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('NightKnocker'));
  engine.world.hour = 22;
  engine.advanceHours(1, false);

  const bob = engine.npcs.find((n) => n.id === 'bob')!;
  assert.equal(bob.asleep, true);
  assert.equal(engine.getNPCOpportunity('bob').opportunity, null, 'a sleeping villager has no opportunity');
  assert.equal(engine.getNPCSleepInfo('bob').asleep, true);

  const trustBefore = bob.trust;
  const first = engine.knockOnSleepingNpc('bob');
  assert.equal(first.ok, true);
  assert.equal(first.trustDelta, -2, 'knocking just after bedtime is annoying');
  assert.equal(bob.trust, trustBefore - 2);
  assert.match(first.message, /Five more minutes/);
  assert.equal(bob.asleep, true, 'they answer through the door, they do not get up');
  assert.ok(bob.speechTimer > 0);

  const second = engine.knockOnSleepingNpc('bob');
  assert.equal(second.ok, true);
  assert.equal(second.trustDelta, 0, 'only one knock per night counts');
  assert.equal(bob.trust, trustBefore - 2);
  resetLegacy();
});

test('time advancement gets villagers out of bed and back to work', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('DawnAudit'));
  engine.world.hour = 22;
  engine.advanceHours(1, false);
  const bob = engine.npcs.find((n) => n.id === 'bob')!;
  assert.equal(bob.asleep, true);
  assert.equal(bob.targetZone, 'smithy');

  engine.advanceHours(7, false); // 23:00 -> 06:00
  assert.equal(engine.world.hour, 6);
  assert.notEqual(bob.asleep, true, 'Bob is awake at dawn');
  assert.equal(bob.zone, 'smithy', 'he is already at the forge, not teleporting from bed');
  assert.notEqual(bob.x, NPC_HOMES.bob.x, 'he has left his bed');
  resetLegacy();
});
