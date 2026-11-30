import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/game/engine/GameEngine';
import { getDefaultLegacy, loadLegacy, resetLegacy, saveLegacy } from '../src/game/systems/legacy';
import type { CharacterAppearance, NPCChronicleEntry, NPCRuntimeState } from '../src/game/types';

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
  assert.ok(found, `expected NPC ${id} to exist`);
  return found;
}

test('in-progress NPC quest step survives a profession change', () => {
  resetLegacy();
  const hero = makeEngine();
  hero.startNewRun('hero', appearance('QuestSeed'));
  hero.addItem('coal', 1);
  hero.addItem('herbal_tonic', 1);

  assert.equal(hero.completeNpcQuest('bob'), true, 'first arc step should complete');
  const seededBob = npc(hero, 'bob');
  assert.equal(seededBob.questStep, 1);
  assert.equal(seededBob.questCompleted, false);
  assert.equal(seededBob.questArcId, 'bob');

  hero.commitVictoryLegacy('VICTORY_SURVIVOR', 'Ended the first life with Bob mid-arc.');

  const savedBob = loadLegacy().npcChronicle.bob;
  assert.equal(savedBob.questStep, 1, 'chronicle should store the interrupted step');
  assert.equal(savedBob.questCompleted, false);

  const farmer = makeEngine();
  farmer.startNewRun('farmer', appearance('QuestHeir'));
  const restoredBob = npc(farmer, 'bob');
  assert.equal(restoredBob.questStep, 1, 'next life should resume at step 2');
  assert.equal(restoredBob.questCompleted, false);
  assert.equal(restoredBob.questArcId, 'bob');

  // Only the current step's item is needed. A reset to step 0 would demand coal again.
  farmer.addItem('herbal_tonic', 1);
  assert.equal(farmer.completeNpcQuest('bob'), true, 'restored quest should accept step 2');
  const finishedBob = npc(farmer, 'bob');
  assert.equal(finishedBob.questStep, 2);
  assert.equal(finishedBob.questCompleted, true);
  resetLegacy();
});

test('completed NPC quests are restored without replaying or paying twice', () => {
  resetLegacy();
  const first = makeEngine();
  first.startNewRun('hero', appearance('QuestFinisher'));
  first.addItem('coal', 1);
  first.addItem('herbal_tonic', 1);
  assert.equal(first.completeNpcQuest('bob'), true);
  assert.equal(first.completeNpcQuest('bob'), true);
  first.commitVictoryLegacy('VICTORY_SURVIVOR', 'Finished Bob arc in one life.');

  const savedBob = loadLegacy().npcChronicle.bob;
  assert.equal(savedBob.questCompleted, true);
  assert.equal(savedBob.questStep, 2);

  const next = makeEngine();
  next.startNewRun('farmer', appearance('NoDoubleReward'));
  const bob = npc(next, 'bob');
  assert.equal(bob.questCompleted, true);
  assert.equal(bob.questStep, 2);

  const goldBefore = next.player.gold;
  next.addItem('herbal_tonic', 1);
  assert.equal(next.completeNpcQuest('bob'), false, 'completed quest must not be claimable');
  assert.equal(next.player.gold, goldBefore, 'completed quest must not pay again');
  assert.equal(npc(next, 'bob').questStep, 2);
  resetLegacy();
});

test('legacy saves without questStep restore consistent completed quest state', () => {
  resetLegacy();
  const legacy = getDefaultLegacy();
  legacy.npcChronicle.bob = {
    status: 'alive',
    trust: 55,
    respect: 44,
    questCompleted: true,
    secretDiscovered: true,
    testimonyCollected: true,
    lastFate: 'Survived the old save.',
    lastSeenDay: 12,
    professionId: 'bard',
  } as NPCChronicleEntry;
  saveLegacy(legacy);

  const engine = makeEngine();
  engine.startNewRun('cook', appearance('OldSave'));
  const bob = npc(engine, 'bob');
  assert.equal(bob.questCompleted, true);
  assert.equal(bob.questStep, 2, 'old completed save should imply the full arc length');
  assert.equal(bob.questArcId, 'bob');
  assert.equal(bob.trust, 55);
  assert.equal(bob.respect, 44);
  assert.equal(bob.secretDiscovered, true);
  assert.equal(bob.testimonyCollected, true);
  resetLegacy();
});

test('canon NPC status survives a profession change while temporary runtime resets', () => {
  resetLegacy();
  const first = makeEngine();
  first.startNewRun('hero', appearance('StatusSeed'));

  const bob = npc(first, 'bob');
  bob.status = 'enlisted';
  bob.trust = 88;
  bob.respect = 70;
  bob.secretDiscovered = true;
  bob.testimonyCollected = true;
  bob.talkCount = 9;
  bob.speechBubble = 'Stay sharp!';
  bob.speechTimer = 3;
  npc(first, 'mira').status = 'sick';
  npc(first, 'dorn').status = 'dead';
  first.commitVictoryLegacy('VICTORY_SURVIVOR', 'Recorded canon NPC states.');

  const next = makeEngine();
  next.startNewRun('farmer', appearance('StatusHeir'));

  const restoredBob = npc(next, 'bob');
  assert.equal(restoredBob.status, 'enlisted');
  assert.equal(restoredBob.trust, 88);
  assert.equal(restoredBob.respect, 70);
  assert.equal(restoredBob.secretDiscovered, true);
  assert.equal(restoredBob.testimonyCollected, true);
  assert.equal(restoredBob.talkCount, 0, 'conversation counters are run-local');
  assert.equal(restoredBob.speechBubble, '', 'speech bubbles are run-local');

  assert.equal(npc(next, 'mira').status, 'sick');
  assert.equal(npc(next, 'dorn').status, 'dead', 'dead NPCs must stay dead');
  assert.equal(next.completeNpcQuest('dorn'), false, 'dead NPCs cannot run quests');
  resetLegacy();
});

test('a cured NPC stays cured after the run ends', () => {
  resetLegacy();
  const first = makeEngine();
  first.startNewRun('alchemist', appearance('Healer'));
  npc(first, 'bob').status = 'sick';
  first.addItem('herbal_tonic', 1);

  const result = first.cureOrTreatNpc('bob');
  assert.equal(result.ok, true);
  assert.equal(npc(first, 'bob').status, 'alive');
  first.commitVictoryLegacy('VICTORY_SURVIVOR', 'Cured Bob before the life ended.');

  const next = makeEngine();
  next.startNewRun('farmer', appearance('AfterCure'));
  assert.equal(npc(next, 'bob').status, 'alive', 'a cured disease is canon');
  resetLegacy();
});
