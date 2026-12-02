import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/game/engine/GameEngine';
import { loadLegacy, resetLegacy } from '../src/game/systems/legacy';
import type { CharacterAppearance, EnemyEntity, EnemyKind, NPCRuntimeState } from '../src/game/types';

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

function npc(engine: GameEngine, id: string): NPCRuntimeState {
  const found = engine.npcs.find((n) => n.id === id);
  assert.ok(found, `expected NPC ${id}`);
  return found;
}

let enemyId = 1;
function spawnEnemy(
  engine: GameEngine,
  x: number,
  y: number,
  opts: { kind?: EnemyKind; hp?: number; state?: EnemyEntity['state']; stateTimer?: number } = {}
): EnemyEntity {
  const kind = opts.kind ?? 'imp';
  const hp = opts.hp ?? 60;
  const enemy: EnemyEntity = {
    id: `test_enemy_${enemyId++}`,
    zone: 'plaza',
    kind,
    name: kind === 'demon_king' ? 'Malakor' : 'Test Raider',
    x,
    y,
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    damage: 10,
    speed: 2.2,
    color: '#f43f5e',
    state: opts.state ?? 'patrol',
    stateTimer: opts.stateTimer ?? 99,
    hitFlash: 0,
    attackAngle: 0,
  };
  engine.enemies.push(enemy);
  return enemy;
}

function putPlayerInPlaza(engine: GameEngine, x = 13, y = 13) {
  engine.player.zone = 'plaza';
  engine.player.x = x;
  engine.player.y = y;
}

function putNpcAt(engine: GameEngine, id: string, zone: NPCRuntimeState['zone'], x: number, y: number) {
  const target = npc(engine, id);
  target.zone = zone;
  target.targetZone = zone;
  target.x = x;
  target.y = y;
  target.targetX = x;
  target.targetY = y;
  target.asleep = false;
  return target;
}

function step(engine: GameEngine, seconds: number) {
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) engine.stepSimulation(0.05);
}

test('a guard moves to intercept, harries and slows a raider in front of the player', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('GuardWitness'));
  putPlayerInPlaza(engine);
  const kael = putNpcAt(engine, 'kael', 'plaza', 20, 13);
  const raider = spawnEnemy(engine, 24, 13, { hp: 200 });

  step(engine, 3);

  assert.equal(kael.reaction, 'guard', 'Kael should answer the threat');
  assert.ok(kael.x > 20, 'Kael should close the distance, not stand still');
  assert.ok((raider.slowTimer ?? 0) > 0, 'the guard should pin the raider, not pose');
  assert.equal(raider.hp, 200, 'kill credit and enemy health stay with the player');
  assert.ok(kael.speechTimer > 0, 'the response should be audible, not silent');
  resetLegacy();
});

test('a guard’s shout pulls nearby guards into the same fight', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('AlertChain'));
  putPlayerInPlaza(engine);
  putNpcAt(engine, 'kael', 'plaza', 19, 13);
  const dorn = putNpcAt(engine, 'dorn', 'plaza', 17, 16);
  spawnEnemy(engine, 21, 13, { hp: 200 });

  step(engine, 1.5);

  assert.equal(npc(engine, 'kael').reaction, 'guard');
  assert.equal(dorn.reaction, 'guard', 'a nearby guard joins the alert chain');
  resetLegacy();
});

test('civilians clear the street while merchants shutter up', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('FleeWitness'));
  putPlayerInPlaza(engine);
  const maria = putNpcAt(engine, 'maria', 'plaza', 18, 13);
  const cedric = putNpcAt(engine, 'cedric', 'plaza', 20, 15);
  const raider = spawnEnemy(engine, 19, 14, { hp: 500 });

  const mariaStart = Math.hypot(maria.x - raider.x, maria.y - raider.y);
  step(engine, 2);

  assert.equal(maria.reaction, 'flee');
  assert.ok(
    Math.hypot(maria.x - raider.x, maria.y - raider.y) > mariaStart,
    'Maria should be running away, not toward the demon'
  );
  assert.equal(cedric.reaction, 'hide', 'the merchant takes cover instead of brawling');
  assert.ok(maria.speechTimer > 0 || maria.currentActivity.length > 0);
  resetLegacy();
});

test('a healer moves to a wounded player and restores health', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('Wounded'));
  putPlayerInPlaza(engine, 15, 15);
  engine.player.hp = 20;
  const finn = putNpcAt(engine, 'finn', 'plaza', 20, 14);
  // Threat is in Finn's sight but far enough from the patient to be safe.
  spawnEnemy(engine, 25, 16, { hp: 500 });

  step(engine, 5);

  assert.equal(finn.reaction, 'heal');
  assert.ok(engine.player.hp > 20, 'the healer should actually restore health');
  assert.ok(Math.hypot(finn.x - engine.player.x, finn.y - engine.player.y) < 2.5);
  resetLegacy();
});

test('an enemy blow can kill a defending guard and the death is canon', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('FallenGuard'));
  putPlayerInPlaza(engine);
  const dorn = putNpcAt(engine, 'dorn', 'plaza', 20, 13);
  dorn.hp = 5;
  spawnEnemy(engine, 21, 13, { hp: 500, state: 'windup', stateTimer: 0.05 });

  step(engine, 0.2);

  assert.equal(dorn.status, 'dead', 'guards are not invulnerable');
  assert.ok(dorn.currentActivity.includes('Fell defending'));

  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'A guard fell holding the plaza.');
  assert.equal(loadLegacy().npcChronicle.dorn.status, 'dead');

  const next = makeEngine();
  next.startNewRun('farmer', appearance('AfterGuardDeath'));
  assert.equal(npc(next, 'dorn').status, 'dead', 'the Chronicle remembers the death');
  resetLegacy();
});

test('wounds persist into the next life and can be inherited', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('WoundSeed'));
  const kael = npc(engine, 'kael');
  kael.hp = 55;
  kael.injury = 20;

  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Kael carried a bad wound out of this life.');
  assert.equal(loadLegacy().npcChronicle.kael.injury, 45);

  const next = makeEngine();
  next.startNewRun('farmer', appearance('WoundHeir'));
  const heirKael = npc(next, 'kael');
  assert.equal(heirKael.injury, 45);
  assert.equal(heirKael.hp, 55, 'a wounded guard starts the next life hurt, not healed');
  resetLegacy();
});

test('guards do not solo the Demon King and do not chase from across the zone', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('hero', appearance('NoTrivialize'));
  putPlayerInPlaza(engine);
  const kael = putNpcAt(engine, 'kael', 'plaza', 20, 13);
  const boss = spawnEnemy(engine, 21, 13, { kind: 'demon_king', hp: 900 });

  step(engine, 2);
  assert.equal(kael.reaction, 'guard');
  assert.equal(boss.hp, 900, 'the watch holds the line but cannot solo Malakor');

  const far = putNpcAt(engine, 'corvus', 'plaza', 3, 3);
  step(engine, 1);
  assert.notEqual(far.reaction, 'guard', 'guards only answer threats in sight');
  resetLegacy();
});
