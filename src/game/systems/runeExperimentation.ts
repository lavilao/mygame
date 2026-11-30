import {
  BASE_RUNES,
  getFamilyStability,
  getPairFamilyLabel,
  getRuneAspectLabel,
  getRuneFamily,
  getRunePairKey,
  getRuneResonance,
  RUNE_ORDER,
  RUNES,
} from '../data/runes';
import type {
  ExperimentMode,
  ExperimentOutcome,
  RuneExperimentResult,
  RuneId,
  RuneKnowledge,
  RunePairKnowledge,
  RuneResonance,
} from '../types';

export const RUNE_INSIGHT_COSTS = {
  hint: 3,
  third_rune: 5,
  loadout_slot: 8,
  stabilize: 10,
  spirit_rune: 12,
} as const;

export type RuneInsightSpend = keyof typeof RUNE_INSIGHT_COSTS;

const OUTCOME_RANK: Record<ExperimentOutcome, number> = {
  backfire: 0,
  imperfect: 1,
  clean: 2,
  breakthrough: 3,
};

export function createEmptyPairKnowledge(pairKey: string): RunePairKnowledge {
  return {
    pairKey,
    state: 'unknown',
    bestOutcome: null,
    mastery: 0,
    lastTestedDay: 0,
    notes: [],
    spellId: null,
    stabilized: false,
  };
}

export function createEmptyRuneKnowledge(): RuneKnowledge {
  const pairs: Record<string, RunePairKnowledge> = {};
  for (const a of RUNE_ORDER) {
    for (const b of RUNE_ORDER) {
      const key = getRunePairKey(a, b);
      if (!pairs[key]) pairs[key] = createEmptyPairKnowledge(key);
    }
  }
  return {
    pairs,
    unlockedRunes: [...BASE_RUNES],
    insight: 0,
    anomalies: [],
    thirdRuneUnlocked: false,
    loadoutSlots: 1,
  };
}

function isRuneId(value: unknown): value is RuneId {
  return typeof value === 'string' && RUNE_ORDER.includes(value as RuneId);
}

export function normalizeRuneKnowledge(raw?: Partial<RuneKnowledge> | null): RuneKnowledge {
  const base = createEmptyRuneKnowledge();
  if (!raw || typeof raw !== 'object') return base;

  const unlockedRunes = Array.from(
    new Set([
      ...BASE_RUNES,
      ...(Array.isArray(raw.unlockedRunes) ? raw.unlockedRunes.filter(isRuneId) : []),
    ])
  );

  const pairs: Record<string, RunePairKnowledge> = { ...base.pairs };
  if (raw.pairs && typeof raw.pairs === 'object') {
    for (const [key, value] of Object.entries(raw.pairs)) {
      if (!value || typeof value !== 'object') continue;
      const fallback = pairs[key] || createEmptyPairKnowledge(key);
      const state =
        value.state === 'mastered' || value.state === 'tested' || value.state === 'unknown'
          ? value.state
          : fallback.state;
      const bestOutcome =
        value.bestOutcome === 'clean' ||
        value.bestOutcome === 'imperfect' ||
        value.bestOutcome === 'backfire' ||
        value.bestOutcome === 'breakthrough'
          ? value.bestOutcome
          : fallback.bestOutcome;
      pairs[key] = {
        pairKey: key,
        state,
        bestOutcome,
        mastery: Math.max(0, Math.min(3, Math.trunc(value.mastery ?? fallback.mastery))),
        lastTestedDay: Math.max(0, Math.trunc(value.lastTestedDay ?? 0)),
        notes: Array.isArray(value.notes)
          ? value.notes.filter((n): n is string => typeof n === 'string').slice(-8)
          : [],
        spellId: typeof value.spellId === 'string' ? value.spellId : fallback.spellId,
        stabilized: Boolean(value.stabilized),
      };
    }
  }

  return {
    pairs,
    unlockedRunes,
    insight: Math.max(0, Math.trunc(raw.insight ?? 0)),
    anomalies: Array.isArray(raw.anomalies)
      ? raw.anomalies.filter((a): a is string => typeof a === 'string').slice(-8)
      : [],
    thirdRuneUnlocked: Boolean(raw.thirdRuneUnlocked),
    loadoutSlots: Math.max(1, Math.min(3, Math.trunc(raw.loadoutSlots ?? 1))),
  };
}

/**
 * A new Mage remembers what past lives discovered, but must re-earn mastery.
 */
export function seedRuneKnowledgeFromLegacy(legacy?: RuneKnowledge | null): RuneKnowledge {
  const next = normalizeRuneKnowledge(legacy);
  for (const pair of Object.values(next.pairs)) {
    if (pair.state !== 'unknown') {
      pair.state = 'tested';
      pair.mastery = 0;
    }
  }
  next.insight = Math.floor(next.insight / 2);
  return next;
}

export function getPairKnowledge(
  knowledge: RuneKnowledge,
  a: RuneId,
  b: RuneId
): RunePairKnowledge {
  const key = getRunePairKey(a, b);
  return knowledge.pairs[key] || createEmptyPairKnowledge(key);
}

export function getExperimentCost(mode: ExperimentMode): {
  focus: number;
  stamina: number;
  fatigue: number;
  shards: number;
} {
  return {
    focus: mode === 'push' ? 16 : 12,
    stamina: 4,
    fatigue: 4,
    shards: 1,
  };
}

export function estimateExperimentStability(
  knowledge: RuneKnowledge,
  a: RuneId,
  b: RuneId,
  arcanaLevel: number,
  focusRatio: number,
  mode: ExperimentMode,
  anchor?: RuneId
): number {
  const resonance = getRuneResonance(a, b);
  const pair = getPairKnowledge(knowledge, a, b);
  const modeMod = mode === 'careful' ? 0.18 : mode === 'push' ? -0.18 : 0;
  const focusMod = Math.max(-0.08, Math.min(0.08, (focusRatio - 0.5) * 0.16));
  const arcanaMod = Math.min(0.18, Math.max(0, arcanaLevel - 1) * 0.025);
  const masteryMod = pair.mastery * 0.07;
  const anomalyMod = knowledge.anomalies.length * 0.035;
  const anchorMod = anchor ? 0.1 : 0;
  return Math.max(
    0.05,
    Math.min(
      0.98,
      resonance.stability + modeMod + focusMod + arcanaMod + masteryMod - anomalyMod + anchorMod
    )
  );
}

export interface ResolveExperimentInput {
  runes: [RuneId, RuneId];
  knowledge: RuneKnowledge;
  arcanaLevel: number;
  focusRatio: number;
  mode: ExperimentMode;
  day: number;
  rng: () => number;
  anchor?: RuneId;
}

export function resolveRuneExperiment(input: ResolveExperimentInput): RuneExperimentResult {
  const { runes, knowledge, arcanaLevel, focusRatio, mode, day, rng, anchor } = input;
  const [a, b] = runes;
  const resonance = getRuneResonance(a, b);
  const pair = getPairKnowledge(knowledge, a, b);
  const firstDiscovery = pair.state === 'unknown';

  const stability = estimateExperimentStability(
    knowledge,
    a,
    b,
    arcanaLevel,
    focusRatio,
    mode,
    anchor
  );
  const breakthroughChance =
    (mode === 'push' ? 0.14 : 0.025) + pair.mastery * (mode === 'push' ? 0.03 : 0.01);
  const backfireChance = Math.max(
    0.02,
    Math.min(0.45, (1 - stability) * (mode === 'push' ? 0.8 : mode === 'careful' ? 0.35 : 0.58))
  );
  const imperfectChance = Math.max(
    0.05,
    Math.min(0.42, 0.38 - stability * 0.24 + (mode === 'careful' ? 0.1 : 0))
  );

  const roll = rng();
  let outcome: ExperimentOutcome;
  if (roll < breakthroughChance) outcome = 'breakthrough';
  else if (roll < breakthroughChance + backfireChance) outcome = 'backfire';
  else if (roll < breakthroughChance + backfireChance + imperfectChance) outcome = 'imperfect';
  else outcome = 'clean';

  const consequences: RuneExperimentResult['consequences'] = {};
  const modeInsight = mode === 'push' ? 1 : mode === 'careful' ? -1 : 0;
  let insightGained = 0;
  let arcanaXp = 0;
  let unlockedRune: RuneId | undefined;
  let message = '';

  if (outcome === 'breakthrough') {
    insightGained = Math.max(1, (firstDiscovery ? 6 : 5) + modeInsight);
    arcanaXp = 34;
    if (resonance.breakthroughRune && !knowledge.unlockedRunes.includes(resonance.breakthroughRune)) {
      unlockedRune = resonance.breakthroughRune;
      message = `BREAKTHROUGH! ${resonance.name} reveals the ${RUNES[resonance.breakthroughRune].name} rune. New experiments are possible.`;
    } else {
      message = `BREAKTHROUGH! ${resonance.name} stabilizes into a cleaner, stronger formula.`;
    }
  } else if (outcome === 'backfire') {
    insightGained = 1;
    arcanaXp = 10;
    consequences.hp = 8 + arcanaLevel * 2;
    consequences.focus = 10;
    consequences.fatigue = 6;
    consequences.demonThreat = mode === 'push' ? 2 : 1;
    consequences.spawnAnomaly = rng() < 0.3;
    message = consequences.spawnAnomaly
      ? `BACKFIRE! ${resonance.name} tears open a rune scar. Something answers from the other side.`
      : `BACKFIRE! ${resonance.name} lashes back. You keep a residue of insight, but the altar is scorched.`;
  } else if (outcome === 'imperfect') {
    insightGained = Math.max(1, (firstDiscovery ? 2 : 1) + modeInsight);
    arcanaXp = 16;
    consequences.focus = 4;
    message = `IMPERFECT. ${resonance.name} works, but the weave is unstable. It can be stabilized with insight.`;
  } else {
    insightGained = Math.max(1, (firstDiscovery ? 3 : 2) + modeInsight);
    arcanaXp = 24;
    consequences.armySupplies = 1;
    message = `CLEAN. ${resonance.name} settles into a usable spell. The tower wards brighten.`;
  }

  return {
    outcome,
    resonance,
    spellName: resonance.name,
    insightGained,
    arcanaXp,
    consequences,
    unlockedRune,
    message,
  };
}

export function applyExperimentToKnowledge(
  knowledge: RuneKnowledge,
  result: RuneExperimentResult,
  runes: [RuneId, RuneId],
  day: number
): RuneKnowledge {
  const next = normalizeRuneKnowledge(knowledge);
  const key = getRunePairKey(runes[0], runes[1]);
  const pair = next.pairs[key] || createEmptyPairKnowledge(key);
  const mastery = Math.min(3, pair.mastery + 1);
  const previousBest = pair.bestOutcome ? OUTCOME_RANK[pair.bestOutcome] : -1;
  const bestOutcome =
    previousBest > OUTCOME_RANK[result.outcome] ? pair.bestOutcome : result.outcome;

  next.pairs[key] = {
    ...pair,
    state: mastery >= 3 ? 'mastered' : pair.state === 'unknown' ? 'tested' : pair.state,
    bestOutcome,
    mastery,
    lastTestedDay: day,
    notes: [...pair.notes, result.message].slice(-8),
    spellId: result.outcome === 'backfire' ? pair.spellId : result.resonance.id,
  };

  next.insight += result.insightGained;
  if (result.unlockedRune && !next.unlockedRunes.includes(result.unlockedRune)) {
    next.unlockedRunes.push(result.unlockedRune);
  }
  if (result.outcome === 'backfire' && result.consequences.spawnAnomaly) {
    next.anomalies = [...next.anomalies, `Rune Scar (Day ${day})`].slice(-8);
  }
  return next;
}

export interface InsightSpendResult {
  ok: boolean;
  knowledge: RuneKnowledge;
  message: string;
}

export function spendRuneInsight(
  knowledge: RuneKnowledge,
  kind: RuneInsightSpend,
  arcanaLevel: number,
  pairKey?: string
): InsightSpendResult {
  const cost = RUNE_INSIGHT_COSTS[kind];
  if (knowledge.insight < cost) {
    return { ok: false, knowledge, message: `Need ${cost} insight (you have ${knowledge.insight}).` };
  }

  const next = normalizeRuneKnowledge(knowledge);
  next.insight -= cost;

  if (kind === 'hint') {
    if (!pairKey || !next.pairs[pairKey]) {
      return { ok: false, knowledge, message: 'Choose an unknown rune pair first.' };
    }
    const pair = next.pairs[pairKey];
    if (pair.spellId) {
      return { ok: false, knowledge, message: 'That pair has already been solved.' };
    }
    const [a, b] = pairKey.split('+') as [RuneId, RuneId];
    const family = getRuneFamily(a, b);
    const aspects = [...RUNES[a].aspects, ...RUNES[b].aspects].map(getRuneAspectLabel).join(' / ');
    pair.notes = [...pair.notes, `Orin's hypothesis: ${getPairFamilyLabel(family)}. Aspects: ${aspects}.`].slice(-8);
    return { ok: true, knowledge: next, message: `Orin sketches a hypothesis for ${RUNES[a].name}+${RUNES[b].name}.` };
  }

  if (kind === 'third_rune') {
    if (next.thirdRuneUnlocked) {
      return { ok: false, knowledge, message: 'The third rune slot is already open.' };
    }
    if (arcanaLevel < 3) {
      return { ok: false, knowledge, message: 'Arcana Lv.3 is required to hold three runes.' };
    }
    next.thirdRuneUnlocked = true;
    return { ok: true, knowledge: next, message: 'Third rune slot unlocked.' };
  }

  if (kind === 'loadout_slot') {
    if (next.loadoutSlots >= 3) {
      return { ok: false, knowledge, message: 'All three spell slots are already open.' };
    }
    const requiredLevel = next.loadoutSlots === 1 ? 3 : 5;
    if (arcanaLevel < requiredLevel) {
      return { ok: false, knowledge, message: `Arcana Lv.${requiredLevel} is required for the next spell slot.` };
    }
    next.loadoutSlots += 1;
    return { ok: true, knowledge: next, message: `Spell loadout expanded to ${next.loadoutSlots} slots.` };
  }

  if (kind === 'stabilize') {
    if (!pairKey || !next.pairs[pairKey]) {
      return { ok: false, knowledge, message: 'Choose a tested spell to stabilize.' };
    }
    const pair = next.pairs[pairKey];
    if (!pair.spellId || pair.state === 'unknown') {
      return { ok: false, knowledge, message: 'That spell has not been tested yet.' };
    }
    if (pair.stabilized) {
      return { ok: false, knowledge, message: 'That spell is already stable.' };
    }
    pair.stabilized = true;
    return { ok: true, knowledge: next, message: 'The imperfect weave is stabilized. Its drawback is gone.' };
  }

  if (kind === 'spirit_rune') {
    const lifeDeath = next.pairs[getRunePairKey('life', 'death')];
    if (!lifeDeath || lifeDeath.state !== 'mastered' || !lifeDeath.spellId) {
      return { ok: false, knowledge, message: 'Master Life+Death before attempting the Spirit ritual.' };
    }
    if (next.unlockedRunes.includes('spirit')) {
      return { ok: false, knowledge, message: 'The Spirit rune is already known.' };
    }
    next.unlockedRunes.push('spirit');
    return { ok: true, knowledge: next, message: 'The Spirit rune answers. Memory and will are now part of your grammar.' };
  }

  return { ok: false, knowledge, message: 'Unknown insight spend.' };
}

export function getSpellQuality(
  knowledge: RuneKnowledge,
  spellId: string
): 'clean' | 'imperfect' | 'mastered' {
  const pair = Object.values(knowledge.pairs).find((p) => p.spellId === spellId);
  if (!pair) return 'clean';
  if (pair.stabilized || pair.state === 'mastered') return 'mastered';
  if (pair.bestOutcome === 'imperfect') return 'imperfect';
  return 'clean';
}

export function getKnownSpellIds(knowledge: RuneKnowledge): string[] {
  return Object.values(knowledge.pairs)
    .filter((p) => p.state !== 'unknown' && p.spellId)
    .map((p) => p.spellId as string);
}

export function getResonanceForSpell(knowledge: RuneKnowledge, spellId: string): RuneResonance | undefined {
  const pair = Object.values(knowledge.pairs).find((p) => p.spellId === spellId);
  if (!pair) return undefined;
  const [a, b] = pair.pairKey.split('+') as [RuneId, RuneId];
  return getRuneResonance(a, b);
}

export function getFamilyStabilityForPair(a: RuneId, b: RuneId): number {
  return getFamilyStability(getRuneFamily(a, b));
}
