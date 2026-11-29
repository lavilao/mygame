import { GameEngine } from '../engine/GameEngine';
import { describeActiveLegacyModifiers, loadLegacy, resetLegacy, saveLegacy } from '../systems/legacy';
import type { BotAssertionResult } from './jobBots';

/**
 * Legacy persistence bot checks (P0 fixes for issues #1-#4). These run
 * alongside the main job bot suite from scripts/runJobBots.ts.
 */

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
  return new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
}

// Issue #1: NPC narrative state (trust/respect, canon fate, quest canon) must
// survive the end of a run and be restored on the next life.
function runNPCNarrativePersistenceTest(): BotAssertionResult {
  installMemoryStorageIfMissing();
  resetLegacy();

  const engine = makeEngine();
  engine.startNewRun('hero', {
    name: 'CanonSeed',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#e11d48',
  });
  const friendly = engine.npcs[0];
  const fallen = engine.npcs[1];
  friendly.trust = 82;
  friendly.respect = 74;
  friendly.questCompleted = true;
  friendly.testimonyCollected = true;
  fallen.status = 'dead';
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'NPC canon persistence seed run.');

  const persisted = loadLegacy().npcNarrativeStates || {};
  const nextEngine = makeEngine();
  nextEngine.startNewRun('cook', {
    name: 'CanonHeir',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'long',
    cloakColor: '#0ea5e9',
  });

  const heirFriendly = nextEngine.npcs.find((n) => n.id === friendly.id)!;
  const heirFallen = nextEngine.npcs.find((n) => n.id === fallen.id)!;
  const canonHeld =
    !!persisted[friendly.id] &&
    heirFriendly.trust === 82 &&
    heirFriendly.respect === 74 &&
    heirFriendly.questCompleted === true &&
    heirFriendly.testimonyCollected === true;
  const deathIsCanon = heirFallen.status === 'dead';
  const temporalsReset = heirFriendly.talkCount === 0;

  const passed = canonHeld && deathIsCanon && temporalsReset;
  resetLegacy();
  return {
    name: 'Cross-Run NPC Narrative Persistence (trust, quests, canon deaths)',
    passed,
    details: passed
      ? `${friendly.id} trust/quest canon carried over; ${fallen.id} stayed dead; temporals reset`
      : `canon=${canonHeld}, deathCanon=${deathIsCanon}, temporalsReset=${temporalsReset} (persisted=${Object.keys(persisted).length})`,
  };
}

// Issue #3: current persistent reserves must reflect the last run (losses
// included) while peak fields keep the all-time historical record.
function runLegacyReserveFluctuationTest(): BotAssertionResult {
  installMemoryStorageIfMissing();
  resetLegacy();

  const boomEngine = makeEngine();
  boomEngine.startNewRun('farmer', {
    name: 'BoomFarmer',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#16a34a',
  });
  boomEngine.world.foodReserves = 90;
  boomEngine.world.armySupplies = 85;
  boomEngine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Boom harvest run.');
  const afterBoom = loadLegacy();
  const boomRecorded =
    afterBoom.foodReserves === 90 &&
    afterBoom.armyReadiness === 85 &&
    afterBoom.peakFoodReserves === 90 &&
    afterBoom.peakArmyReadiness === 85;

  const crashEngine = makeEngine();
  crashEngine.startNewRun('merchant', {
    name: 'WarMerchant',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#f59e0b',
  });
  crashEngine.world.foodReserves = 25;
  crashEngine.world.armySupplies = 30;
  crashEngine.commitVictoryLegacy('VICTORY_SURVIVOR', 'War-bled survivor run.');
  const afterCrash = loadLegacy();
  const lossPropagated = afterCrash.foodReserves === 25 && afterCrash.armyReadiness === 30;
  const peaksAreHistorical = afterCrash.peakFoodReserves === 90 && afterCrash.peakArmyReadiness === 85;

  const passed = boomRecorded && lossPropagated && peaksAreHistorical;
  resetLegacy();
  return {
    name: 'Legacy Reserves: Losses Propagate, Peaks Keep History',
    passed,
    details: passed
      ? 'boom 90/85 -> crash 25/30, peaks kept at 90/85'
      : `boom=${boomRecorded}, loss=${lossPropagated}, peaks=${peaksAreHistorical} (food=${afterCrash.foodReserves}, army=${afterCrash.armyReadiness}, peaks=${afterCrash.peakFoodReserves}/${afterCrash.peakArmyReadiness})`,
  };
}

// Issue #4: the Noble bribery pact must be recorded into the legacy (run
// record, profession, durable flag) and can never be double-registered.
// This also covers the UI path, since finishRun('PACT', ...) routes through
// the same recorder as commitPactLegacy.
function runPactEndingRecordingTest(): BotAssertionResult {
  installMemoryStorageIfMissing();
  resetLegacy();

  const engine = makeEngine();
  engine.startNewRun('noble', {
    name: 'PactNoble',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'crown',
    cloakColor: '#a855f7',
  });
  engine.player.gold = 600;
  engine.commitPactLegacy('PACT', 'Bot Cold Sanctuary pact ending test.');

  const recorded = loadLegacy();
  const registered =
    recorded.runsCompleted === 1 &&
    recorded.nobleBribedDemon === true &&
    recorded.records.length === 1 &&
    recorded.records[0].professionId === 'noble';
  const endedProperly = engine.world.runEnded && engine.world.endingType === 'PACT';

  // The UI path (direct finishRun('PACT')) must never double-register either.
  engine.player.gold = 600;
  engine.finishRun('PACT', 'Second pact attempt must be ignored.');
  const afterSecond = loadLegacy();
  const noDoubleRecord = afterSecond.runsCompleted === 1 && afterSecond.records.length === 1;

  const passed = registered && endedProperly && noDoubleRecord;
  resetLegacy();
  return {
    name: 'Noble Cold-Sanctuary Pact Ending Records Into Legacy',
    passed,
    details: passed
      ? 'PACT run registered (noble), flag persisted, double-register blocked'
      : `registered=${registered}, ended=${endedProperly}, noDouble=${noDoubleRecord} (runs=${recorded.runsCompleted}, records=${recorded.records.length}, flag=${recorded.nobleBribedDemon})`,
  };
}

// Issue #2: previously-saved legacy flags (demonKingDefeated,
// nobleBribedDemon) must have functional consequences on the next run.
function runLegacyFlagApplicationTest(): BotAssertionResult {
  installMemoryStorageIfMissing();
  resetLegacy();

  const seed = loadLegacy();
  seed.demonKingDefeated = true;
  seed.nobleBribedDemon = true;
  saveLegacy(seed);

  const engine = makeEngine();
  engine.startNewRun('hero', {
    name: 'FlagHeir',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#e11d48',
  });
  const notes = describeActiveLegacyModifiers(engine.legacy);
  const threatLowered = engine.world.demonThreat === 5;
  const pactNoteShown = notes.some((n) => n.includes('Cold Sanctuary'));

  resetLegacy();
  const baselineEngine = makeEngine();
  baselineEngine.startNewRun('hero', {
    name: 'FlagBase',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#64748b',
  });
  const baselineThreat = baselineEngine.world.demonThreat;
  const baselineMorale = baselineEngine.world.villageMorale;
  const moraleShameApplied = baselineMorale - engine.world.villageMorale === 8;

  const passed = threatLowered && pactNoteShown && baselineThreat === 10 && moraleShameApplied;
  resetLegacy();
  return {
    name: 'Legacy Flags Apply to New Runs (Pact & Victory Echo)',
    passed,
    details: passed
      ? 'threat 10 -> 5, morale -8 (bitter pact), Cold Sanctuary note shown'
      : `threatLowered=${threatLowered} (got ${engine.world.demonThreat}, base ${baselineThreat}), pactNote=${pactNoteShown}, moraleShame=${moraleShameApplied} (${engine.world.villageMorale} vs ${baselineMorale})`,
  };
}

/** Legacy persistence checks for issues #1-#4 (P0). */
export function runLegacyPersistenceChecks(): BotAssertionResult[] {
  return [
    runNPCNarrativePersistenceTest(),
    runLegacyReserveFluctuationTest(),
    runPactEndingRecordingTest(),
    runLegacyFlagApplicationTest(),
  ];
}
