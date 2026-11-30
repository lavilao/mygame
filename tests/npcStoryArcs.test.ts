import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NPCS } from '../src/game/data/npcs';
import { NPC_STORY_ARCS } from '../src/game/data/npcStoryArcs';
import { GameEngine } from '../src/game/engine/GameEngine';
import { loadLegacy, resetLegacy } from '../src/game/systems/legacy';
import type { CharacterAppearance, NPCRuntimeState } from '../src/game/types';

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

test('all 24 NPCs have distinct multi-step arcs with varied mechanics and branching choices', () => {
  assert.equal(Object.keys(NPC_STORY_ARCS).length, NPCS.length);
  const usedReqTypes = new Set<string>();
  const stepTitles = new Set<string>();

  for (const def of NPCS) {
    const arc = NPC_STORY_ARCS[def.id];
    assert.ok(arc && arc.length >= 2, `${def.id} must have at least 2 steps`);
    const hasChoices = arc.some((s) => (s.choices?.length || 0) >= 2);
    assert.equal(hasChoices, true, `${def.id} should include meaningful branching choices`);
    for (const step of arc) {
      assert.ok(!step.title.includes('Follow-up: bring a Moonleaf Tonic'), `${def.id} still uses copy-paste template`);
      assert.ok(step.narrativePrompt.length > 20, `${def.id} step ${step.step} needs narrative context`);
      usedReqTypes.add(step.reqType);
      stepTitles.add(step.title);
    }
  }

  assert.ok(usedReqTypes.has('item'));
  assert.ok(usedReqTypes.has('secret'));
  assert.ok(usedReqTypes.has('testimony'));
  assert.ok(usedReqTypes.has('talk_npc'));
  assert.ok(usedReqTypes.has('event'));
  assert.ok(usedReqTypes.has('choice'));
  assert.ok(stepTitles.size >= 60, 'step titles should be unique and tailored per NPC');
});

test('vertical slice: Sgt. Kael arc requires ore, uncovering his secret, and resolving a branching choice', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('soldier', appearance('VanguardTest'));

  // Step 1 requires 2 iron_ore
  engine.addItem('iron_ore', 1);
  assert.equal(engine.completeNpcQuest('kael'), false, '1 ore should not satisfy 2-ore requirement');
  engine.addItem('iron_ore', 1);
  assert.equal(engine.completeNpcQuest('kael'), true, '2 ore completes Kael step 1');
  assert.equal(npc(engine, 'kael').questStep, 1);

  // Step 2 requires uncovering Kael's secret
  assert.equal(engine.completeNpcQuest('kael'), false, 'cannot skip step 2 without uncovering secret');
  assert.equal(engine.extractNpcSecret('kael'), true);
  assert.equal(engine.completeNpcQuest('kael'), true, 'secret uncovered completes Kael step 2');
  assert.equal(npc(engine, 'kael').questStep, 2);

  // Step 3 branching choice: expose_vance
  const armyBefore = engine.world.armySupplies;
  const moraleBefore = engine.world.villageMorale;
  assert.equal(engine.completeNpcQuest('kael', 'expose_vance'), true);

  const kael = npc(engine, 'kael');
  assert.equal(kael.questCompleted, true);
  assert.equal(kael.questStep, 3);
  assert.equal(kael.status, 'enlisted');
  assert.equal(kael.testimonyCollected, true);
  assert.equal(kael.questChoices['3'], 'expose_vance');
  assert.ok(kael.questOutcome && kael.questOutcome.includes('manifests'));
  assert.equal(engine.world.armySupplies, Math.min(100, armyBefore + 10));
  assert.equal(engine.world.villageMorale, Math.max(0, moraleBefore - 5));

  const storyState = engine.getNPCStoryState('kael')!;
  assert.equal(storyState.completed, true);
  assert.ok(storyState.dialogueEcho && storyState.dialogueEcho.includes('six spears'));

  // Cannot replay once completed
  const goldAfter = engine.player.gold;
  assert.equal(engine.completeNpcQuest('kael', 'shield_recruits'), false);
  assert.equal(engine.player.gold, goldAfter);
  resetLegacy();
});

test('branching choices on Elder Vance produce divergent world, reputation, and chronicle consequences', () => {
  // Branch A: burn_truce_publicly
  resetLegacy();
  const publicEngine = makeEngine();
  publicEngine.startNewRun('noble', appearance('VancePublic'));
  publicEngine.recordNpcTalk('tomas');
  assert.equal(publicEngine.completeNpcQuest('vance'), true);
  assert.equal(publicEngine.extractNpcSecret('vance'), true);
  assert.equal(publicEngine.completeNpcQuest('vance'), true);

  const pubThreatBefore = publicEngine.world.demonThreat;
  const pubMoraleBefore = publicEngine.world.villageMorale;
  assert.equal(publicEngine.completeNpcQuest('vance', 'burn_truce_publicly'), true);
  assert.equal(publicEngine.world.demonThreat, Number((pubThreatBefore + 4).toFixed(1)));
  assert.equal(publicEngine.world.villageMorale, Math.min(100, pubMoraleBefore + 12));
  assert.equal(npc(publicEngine, 'vance').questChoices['3'], 'burn_truce_publicly');

  // Branch B: quiet_delay_ploy
  resetLegacy();
  const quietEngine = makeEngine();
  quietEngine.startNewRun('noble', appearance('VanceQuiet'));
  quietEngine.recordNpcTalk('tomas');
  assert.equal(quietEngine.completeNpcQuest('vance'), true);
  assert.equal(quietEngine.extractNpcSecret('vance'), true);
  assert.equal(quietEngine.completeNpcQuest('vance'), true);

  const qThreatBefore = quietEngine.world.demonThreat;
  const qMoraleBefore = quietEngine.world.villageMorale;
  const qGoldBefore = quietEngine.player.gold;
  assert.equal(quietEngine.completeNpcQuest('vance', 'quiet_delay_ploy'), true);
  assert.equal(quietEngine.world.demonThreat, Math.max(0, Number((qThreatBefore - 6).toFixed(1))));
  assert.equal(quietEngine.world.villageMorale, Math.max(0, qMoraleBefore - 5));
  assert.equal(quietEngine.player.gold, qGoldBefore + 60 + 45);
  assert.equal(npc(quietEngine, 'vance').questChoices['3'], 'quiet_delay_ploy');
  resetLegacy();
});

test('calendar event and cross-NPC testimony requirements gate arc steps properly', () => {
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('mage', appearance('LoreCheck'));

  // Cedric Step 2 requires Market Day or Festival
  engine.addItem('wood_common', 3);
  assert.equal(engine.completeNpcQuest('cedric'), true);
  engine.world.day = 2; // calm day
  assert.equal(engine.completeNpcQuest('cedric'), false, 'cannot complete Market Audit on calm day');
  engine.world.day = 7; // Grand Market Day
  assert.equal(engine.completeNpcQuest('cedric'), true, 'Market Day unlocks Cedric step 2');

  // Orin Step 2 requires Archivist Tomas testimony
  engine.addItem('mana_crystal', 2);
  assert.equal(engine.completeNpcQuest('orin'), true);
  assert.equal(engine.completeNpcQuest('orin'), false, 'Orin step 2 requires Tomas testimony');
  assert.equal(engine.collectNpcTestimony('tomas'), true);
  assert.equal(engine.completeNpcQuest('orin'), true, 'Tomas testimony unlocks Orin step 2');
  resetLegacy();
});

test('arc step, choice history, and outcome persist across save/load and profession transitions', () => {
  resetLegacy();
  const first = makeEngine();
  first.startNewRun('cook', appearance('InnkeeperAlly'));
  first.addItem('hearth_stew', 1);
  assert.equal(first.completeNpcQuest('lyra'), true);
  assert.equal(first.extractNpcSecret('lyra'), true);
  assert.equal(first.completeNpcQuest('lyra'), true);
  assert.equal(first.completeNpcQuest('lyra', 'reconcile_garrison'), true);
  first.saveActiveRun();

  // Reload active run from localStorage
  const reloaded = makeEngine();
  assert.equal(reloaded.loadSavedRun(), true);
  const lyraReloaded = npc(reloaded, 'lyra');
  assert.equal(lyraReloaded.questStep, 3);
  assert.equal(lyraReloaded.questCompleted, true);
  assert.equal(lyraReloaded.questChoices['3'], 'reconcile_garrison');
  assert.ok(lyraReloaded.questOutcome?.includes('East Gate'));

  // Commit legacy and start next life under another profession
  reloaded.commitVictoryLegacy('VICTORY_SURVIVOR', 'Lyra reconciled the deserters.');
  const chronicleLyra = loadLegacy().npcChronicle.lyra;
  assert.equal(chronicleLyra.questChoices?.['3'], 'reconcile_garrison');
  assert.ok(chronicleLyra.questOutcome?.includes('East Gate'));

  const second = makeEngine();
  second.startNewRun('hero', appearance('HeirCheck'));
  const lyraNext = npc(second, 'lyra');
  assert.equal(lyraNext.questCompleted, true);
  assert.equal(lyraNext.questStep, 3);
  assert.equal(lyraNext.questChoices['3'], 'reconcile_garrison');
  assert.ok(second.getNPCStoryState('lyra')?.dialogueEcho?.includes('Dorn gave them soup'));
  assert.equal(second.completeNpcQuest('lyra', 'smuggle_to_forest'), false, 'cannot replay finished arc');
  resetLegacy();
});
