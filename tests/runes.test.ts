import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/game/engine/GameEngine';
import {
  BASE_RUNES,
  getRunePairKey,
  getRuneResonance,
  RUNE_RESONANCES,
} from '../src/game/data/runes';
import {
  applyExperimentToKnowledge,
  createEmptyRuneKnowledge,
  estimateExperimentStability,
  getKnownSpellIds,
  getSpellQuality,
  normalizeRuneKnowledge,
  resolveRuneExperiment,
  seedRuneKnowledgeFromLegacy,
  spendRuneInsight,
} from '../src/game/systems/runeExperimentation';
import { getDefaultLegacy, loadLegacy, resetLegacy, saveLegacy } from '../src/game/systems/legacy';
import type { CharacterAppearance, RuneExperimentResult, RuneKnowledge } from '../src/game/types';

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

const appearance: CharacterAppearance = {
  name: 'Test Mage',
  hairStyle: 'short',
  hairColor: '#111111',
  cloakColor: '#2563eb',
  skinColor: '#f2c9a0',
};

function makeEngine(): GameEngine {
  installMemoryStorageIfMissing();
  return new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
}

function cleanResult(seed = 0.99): RuneExperimentResult {
  return resolveRuneExperiment({
    runes: ['fire', 'water'],
    knowledge: createEmptyRuneKnowledge(),
    arcanaLevel: 2,
    focusRatio: 0.8,
    mode: 'standard',
    day: 3,
    rng: () => seed,
  });
}

test('all 28 base rune pairs have a distinct named resonance', () => {
  const seen = new Set<string>();
  for (const a of BASE_RUNES) {
    for (const b of BASE_RUNES) {
      const key = getRunePairKey(a, b);
      if (seen.has(key)) continue;
      seen.add(key);
      const resonance = getRuneResonance(a, b);
      assert.ok(resonance.name.length > 0, `${key} has a name`);
      assert.ok(resonance.id.length > 0, `${key} has an id`);
    }
  }
  assert.equal(seen.size, 28);
  assert.equal(new Set(RUNE_RESONANCES.map((r) => r.id)).size, 28);
  assert.equal(new Set(RUNE_RESONANCES.map((r) => r.name)).size, 28);
});

test('pair keys are order-independent and deterministic', () => {
  assert.equal(getRunePairKey('fire', 'water'), getRunePairKey('water', 'fire'));
  assert.equal(getRuneResonance('fire', 'air').name, 'Thunderbolt Arc');
  assert.equal(getRuneResonance('air', 'fire').name, 'Thunderbolt Arc');
  assert.equal(getRuneResonance('life', 'death').breakthroughRune, 'spirit');
});

test('unknown future rune pairs use the intentional fallback grammar', () => {
  const fallback = getRuneResonance('spirit', 'fire');
  assert.ok(fallback.name.length > 0);
  assert.match(fallback.id, /^spell_/);
  assert.ok(fallback.stability > 0 && fallback.stability < 1);
});

test('stability stays bounded and responds to mode and mastery', () => {
  const knowledge = createEmptyRuneKnowledge();
  const careful = estimateExperimentStability(knowledge, 'fire', 'water', 3, 0.9, 'careful');
  const standard = estimateExperimentStability(knowledge, 'fire', 'water', 3, 0.9, 'standard');
  const push = estimateExperimentStability(knowledge, 'fire', 'water', 3, 0.9, 'push');
  assert.ok(careful > standard && standard > push);
  assert.ok(careful <= 0.98 && push >= 0.05);
});

test('resolution can produce clean, imperfect, backfire and breakthrough', () => {
  const knowledge = createEmptyRuneKnowledge();
  const resolve = (seed: number, runes: ['fire', 'water'] | ['life', 'death'] = ['fire', 'water']) =>
    resolveRuneExperiment({
      runes,
      knowledge,
      arcanaLevel: 2,
      focusRatio: 0.8,
      mode: 'standard',
      day: 4,
      rng: () => seed,
    });

  assert.equal(resolve(0.99).outcome, 'clean');
  assert.equal(resolve(0.2).outcome, 'backfire');
  assert.equal(resolve(0.01, ['life', 'death']).outcome, 'breakthrough');
  assert.equal(resolve(0.4).outcome, 'imperfect');
});

test('first discovery, repeated experiments and mastery are recorded', () => {
  let knowledge = createEmptyRuneKnowledge();
  const result = cleanResult();
  knowledge = applyExperimentToKnowledge(knowledge, result, ['fire', 'water'], 5);
  const key = getRunePairKey('fire', 'water');
  assert.equal(knowledge.pairs[key].state, 'tested');
  assert.equal(knowledge.pairs[key].mastery, 1);
  assert.equal(knowledge.pairs[key].spellId, result.resonance.id);
  assert.ok(knowledge.insight > 0);

  for (let i = 0; i < 2; i++) {
    knowledge = applyExperimentToKnowledge(knowledge, result, ['fire', 'water'], 6 + i);
  }
  assert.equal(knowledge.pairs[key].state, 'mastered');
  assert.equal(knowledge.pairs[key].mastery, 3);
  assert.ok(knowledge.pairs[key].notes.length <= 8);
});

test('a backfire still teaches and can leave a persistent scar', () => {
  const knowledge = createEmptyRuneKnowledge();
  let roll = 0;
  const result = resolveRuneExperiment({
    runes: ['fire', 'water'],
    knowledge,
    arcanaLevel: 2,
    focusRatio: 0.5,
    mode: 'push',
    day: 7,
    rng: () => (roll++ === 0 ? 0.2 : 0),
  });
  assert.equal(result.outcome, 'backfire');
  assert.equal(result.consequences.spawnAnomaly, true);
  const next = applyExperimentToKnowledge(knowledge, result, ['fire', 'water'], 7);
  assert.equal(next.pairs[getRunePairKey('fire', 'water')].state, 'tested');
  assert.equal(next.anomalies.length, 1);
  assert.ok(next.insight >= 1);
});

test('insight spending validates costs, prerequisites and unlocks', () => {
  const knowledge = createEmptyRuneKnowledge();
  knowledge.insight = 50;
  const key = getRunePairKey('fire', 'water');

  const hint = spendRuneInsight(knowledge, 'hint', 1, key);
  assert.equal(hint.ok, true);
  assert.ok(hint.knowledge.pairs[key].notes.some((n) => n.includes('hypothesis')));

  const third = spendRuneInsight(hint.knowledge, 'third_rune', 3);
  assert.equal(third.ok, true);
  assert.equal(third.knowledge.thirdRuneUnlocked, true);

  const loadout = spendRuneInsight(third.knowledge, 'loadout_slot', 3);
  assert.equal(loadout.ok, true);
  assert.equal(loadout.knowledge.loadoutSlots, 2);

  const tested = normalizeRuneKnowledge(loadout.knowledge);
  tested.pairs[key] = {
    ...tested.pairs[key],
    state: 'tested',
    bestOutcome: 'imperfect',
    spellId: getRuneResonance('fire', 'water').id,
  };
  const stabilized = spendRuneInsight(tested, 'stabilize', 3, key);
  assert.equal(stabilized.ok, true);
  assert.equal(stabilized.knowledge.pairs[key].stabilized, true);

  const mastered = normalizeRuneKnowledge(stabilized.knowledge);
  mastered.pairs[getRunePairKey('life', 'death')].state = 'mastered';
  mastered.pairs[getRunePairKey('life', 'death')].spellId = getRuneResonance('life', 'death').id;
  const spirit = spendRuneInsight(mastered, 'spirit_rune', 3);
  assert.equal(spirit.ok, true);
  assert.ok(spirit.knowledge.unlockedRunes.includes('spirit'));
});

test('insight spending fails cleanly without enough insight or prerequisites', () => {
  const knowledge = createEmptyRuneKnowledge();
  const poor = spendRuneInsight(knowledge, 'third_rune', 1);
  assert.equal(poor.ok, false);
  assert.equal(poor.knowledge, knowledge);

  knowledge.insight = 20;
  const lowArcana = spendRuneInsight(knowledge, 'third_rune', 1);
  assert.equal(lowArcana.ok, false);
  assert.equal(lowArcana.knowledge.insight, 20);
});

test('legacy seeds knowledge but not free mastery', () => {
  const knowledge = createEmptyRuneKnowledge();
  const key = getRunePairKey('fire', 'water');
  knowledge.pairs[key] = {
    ...knowledge.pairs[key],
    state: 'mastered',
    mastery: 3,
    spellId: getRuneResonance('fire', 'water').id,
  };
  knowledge.unlockedRunes.push('spirit');
  knowledge.insight = 20;

  const seeded = seedRuneKnowledgeFromLegacy(knowledge);
  assert.equal(seeded.pairs[key].state, 'tested');
  assert.equal(seeded.pairs[key].mastery, 0);
  assert.ok(seeded.unlockedRunes.includes('spirit'));
  assert.equal(seeded.insight, 10);
});

test('legacy persistence round-trips rune knowledge', () => {
  installMemoryStorageIfMissing();
  resetLegacy();
  const knowledge = createEmptyRuneKnowledge();
  const key = getRunePairKey('earth', 'life');
  knowledge.pairs[key] = {
    ...knowledge.pairs[key],
    state: 'tested',
    bestOutcome: 'clean',
    mastery: 1,
    spellId: getRuneResonance('earth', 'life').id,
    notes: ['Bastion Heal settled.'],
  };
  const legacy = { ...getDefaultLegacy(), runeKnowledge: knowledge };
  saveLegacy(legacy);
  const loaded = loadLegacy();
  assert.equal(loaded.runeKnowledge.pairs[key].state, 'tested');
  assert.equal(loaded.runeKnowledge.pairs[key].spellId, getRuneResonance('earth', 'life').id);
});

test('engine: mage can experiment, equip and cast a discovered spell', () => {
  installMemoryStorageIfMissing();
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('mage', appearance);
  engine.addItem('mana_crystal', 5);
  engine.player.focus = engine.player.maxFocus;

  const originalRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const result = engine.experimentRunes(['fire', 'water'], 'standard');
    assert.ok(result);
    const key = getRunePairKey('fire', 'water');
    assert.notEqual(engine.player.runeKnowledge.pairs[key].state, 'unknown');
    assert.ok(engine.player.runeKnowledge.insight > 0);

    const spellId = engine.player.runeKnowledge.pairs[key].spellId!;
    assert.ok(getKnownSpellIds(engine.player.runeKnowledge).includes(spellId));
    assert.equal(engine.equipSpell(0, spellId), true);
    engine.player.focus = engine.player.maxFocus;
    assert.equal(engine.castSpellSlot(0), true);
    assert.ok((engine.player.spellCooldowns[spellId] || 0) > 0);
    assert.equal(engine.castSpellSlot(0), false);
  } finally {
    Math.random = originalRandom;
  }
});

test('engine: invalid experiments fail cleanly and non-mages cannot experiment', () => {
  installMemoryStorageIfMissing();
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('mage', appearance);
  engine.player.focus = 0;
  assert.equal(engine.experimentRunes(['fire', 'water'], 'standard'), null);

  engine.player.focus = engine.player.maxFocus;
  engine.removeItem('mana_crystal', engine.getItemCount('mana_crystal'));
  assert.equal(engine.experimentRunes(['fire', 'water'], 'standard'), null);

  engine.startNewRun('hero', appearance);
  assert.equal(engine.experimentRunes(['fire', 'water'], 'standard'), null);
});

test('engine: backfire applies consequences and persists a scar', () => {
  installMemoryStorageIfMissing();
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('mage', appearance);
  engine.addItem('mana_crystal', 3);
  engine.player.focus = engine.player.maxFocus;
  const hpBefore = engine.player.hp;
  const threatBefore = engine.world.demonThreat;

  const originalRandom = Math.random;
  let call = 0;
  Math.random = () => (call++ === 0 ? 0.2 : 0);
  try {
    const result = engine.experimentRunes(['fire', 'water'], 'push');
    assert.ok(result);
    assert.equal(result.outcome, 'backfire');
    assert.ok(engine.player.hp < hpBefore);
    assert.ok(engine.world.demonThreat > threatBefore);
    assert.ok(engine.player.runeKnowledge.anomalies.length > 0);
  } finally {
    Math.random = originalRandom;
  }
});

test('engine: a later mage inherits documented knowledge without mastery', () => {
  installMemoryStorageIfMissing();
  resetLegacy();
  const knowledge = createEmptyRuneKnowledge();
  const key = getRunePairKey('air', 'fire');
  knowledge.pairs[key] = {
    ...knowledge.pairs[key],
    state: 'mastered',
    mastery: 3,
    bestOutcome: 'clean',
    spellId: getRuneResonance('air', 'fire').id,
  };
  saveLegacy({ ...getDefaultLegacy(), runeKnowledge: knowledge });

  const engine = makeEngine();
  engine.startNewRun('mage', appearance);
  assert.equal(engine.player.runeKnowledge.pairs[key].state, 'tested');
  assert.equal(engine.player.runeKnowledge.pairs[key].mastery, 0);
});

test('engine: synthesizeRuneSpell resolves all rune pairs beyond the original four', () => {
  installMemoryStorageIfMissing();
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('mage', appearance);
  engine.addItem('mana_crystal', 5);
  engine.player.focus = engine.player.maxFocus;

  const res1 = engine.synthesizeRuneSpell(['Fire', 'Death']);
  assert.equal(res1.ok, true);
  assert.equal(res1.spell, getRuneResonance('fire', 'death').name);
  assert.notEqual(res1.spell, 'Arcane Pulse');
  const fireDeathKey = getRunePairKey('fire', 'death');
  assert.equal(engine.player.runeKnowledge.pairs[fireDeathKey].state, 'tested');
  assert.equal(
    engine.player.runeKnowledge.pairs[fireDeathKey].spellId,
    getRuneResonance('fire', 'death').id
  );

  const res2 = engine.synthesizeRuneSpell(['Water', 'Time']);
  assert.equal(res2.ok, true);
  assert.equal(res2.spell, getRuneResonance('water', 'time').name);
  assert.notEqual(res2.spell, 'Arcane Pulse');
});

test('engine: experimentRunes triggers Mage act goal synchronization immediately', () => {
  installMemoryStorageIfMissing();
  resetLegacy();
  const engine = makeEngine();
  engine.startNewRun('mage', appearance);
  engine.addItem('mana_crystal', 4);
  engine.player.skills.arcana.level = 2;
  engine.player.focus = engine.player.maxFocus;
  assert.equal(engine.world.completedActGoals.includes('mage_act1'), false);

  const originalRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const result = engine.experimentRunes(['earth', 'water'], 'standard');
    assert.ok(result);
    assert.equal(engine.world.completedActGoals.includes('mage_act1'), true);
  } finally {
    Math.random = originalRandom;
  }
});

