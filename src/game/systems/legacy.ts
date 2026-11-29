import {
  BestiaryRecord,
  LegacyData,
  LegacyNpcRuntime,
  LegacyProfessionRecord,
  ProfessionId,
} from '../types';

const LEGACY_KEY = 'walls_of_hope_legacy_v1';

/**
 * Persistent world-state values are stored clamped to 0..100.
 * They REPLACE the previous value on every finished run — a disastrous run
 * can absolutely leave the next run with less food / army / morale than
 * before (issue #3: negative outcomes must be able to reach the legacy).
 * `highestProfessionLevels` is the ONLY best-ever (Math.max) record kept.
 */
function clampReserve(value: unknown, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function getDefaultLegacy(): LegacyData {
  return {
    runsCompleted: 0,
    runsFallen: 0,
    completedProfessions: [],
    completedJobClimaxes: [],
    highestProfessionLevels: {},
    records: [],
    chronicleEntries: [],
    bestiary: {},
    forgedWeaponId: null,
    forgedWeaponQuality: 0,
    foodReserves: 50,
    armyReadiness: 50,
    villageMorale: 60,
    officialChronicle: 'none',
    cultivatorAwakened: false,
    cultivatorName: null,
    heroFellEarly: false,
    plagueCured: false,
    secretsUnlocked: [],
    nobleBribedDemon: false,
    fishRelicFound: false,
    forestPactMade: false,
    abyssSealed: false,
    soldierTrainedRecruits: false,
    demonKingDefeated: false,
    npcRuntime: {},
    discoveredSpells: [],
    cookFeastMastery: 0,
    tailorMantle: null,
    merchantCapital: 0,
  };
}

export function loadLegacy(): LegacyData {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return getDefaultLegacy();
    const parsed = JSON.parse(raw) as Partial<LegacyData>;
    const defaults = getDefaultLegacy();
    return {
      ...defaults,
      ...parsed,
      records: parsed.records || [],
      chronicleEntries: parsed.chronicleEntries || [],
      completedJobClimaxes: parsed.completedJobClimaxes || [],
      highestProfessionLevels: parsed.highestProfessionLevels || {},
      bestiary: parsed.bestiary || {},
      secretsUnlocked: parsed.secretsUnlocked || [],
      discoveredSpells: parsed.discoveredSpells || [],
      npcRuntime: parsed.npcRuntime || {},
      runsFallen: parsed.runsFallen || 0,
      cookFeastMastery: parsed.cookFeastMastery || 0,
      tailorMantle: parsed.tailorMantle || null,
      merchantCapital: parsed.merchantCapital || 0,
      // Reserves are always re-clamped on load so corrupted saves cannot
      // smuggle out-of-range persistent values into a new run.
      foodReserves: clampReserve(parsed.foodReserves, defaults.foodReserves),
      armyReadiness: clampReserve(parsed.armyReadiness, defaults.armyReadiness),
      villageMorale: clampReserve(parsed.villageMorale, defaults.villageMorale),
    };
  } catch {
    return getDefaultLegacy();
  }
}

export function logBestiaryEvent(
  current: LegacyData,
  bestiaryId: string,
  day: number,
  defeated: boolean
): { next: LegacyData; isNewDiscovery: boolean } {
  const existing: BestiaryRecord = current.bestiary?.[bestiaryId] || {
    encountered: 0,
    defeated: 0,
    firstSeenDay: day,
  };
  const isNewDiscovery = existing.encountered === 0;
  const updatedRecord: BestiaryRecord = {
    encountered: existing.encountered + (defeated ? 0 : 1),
    defeated: existing.defeated + (defeated ? 1 : 0),
    firstSeenDay: existing.firstSeenDay || day,
  };
  if (updatedRecord.encountered === 0) updatedRecord.encountered = 1;

  const next: LegacyData = {
    ...current,
    bestiary: {
      ...(current.bestiary || {}),
      [bestiaryId]: updatedRecord,
    },
  };
  saveLegacy(next);
  return { next, isNewDiscovery };
}

export function saveLegacy(legacy: LegacyData): void {
  try {
    localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function resetLegacy(): LegacyData {
  const clean = getDefaultLegacy();
  saveLegacy(clean);
  return clean;
}

export interface RecordRunOptions {
  /**
   * Whether this run counts as a "completed" outcome for the profession
   * (issue #5). Victories and deliberate endings (e.g. the Noble's pact)
   * pass true; fallen runs pass false, so a defeat never marks a
   * profession as completed. The run is still recorded in `records` /
   * `chronicleEntries` and counted in `runsCompleted` + `runsFallen`.
   */
  countsAsCompleted?: boolean;
}

export function recordRunIntoLegacy(
  current: LegacyData,
  record: LegacyProfessionRecord,
  updates: Partial<LegacyData>,
  options: RecordRunOptions = {}
): LegacyData {
  const countsAsCompleted = options.countsAsCompleted !== false;

  const completedSet = new Set<ProfessionId>(current.completedProfessions);
  if (countsAsCompleted) {
    completedSet.add(record.professionId);
  }

  const mergedSecrets = Array.from(
    new Set([...(current.secretsUnlocked || []), ...(updates.secretsUnlocked || [])])
  );

  // Best-EVER historical record only. This is intentionally the single
  // Math.max in the legacy flow: it records peak performance and never
  // simulates consequences (issue #3).
  const mergedLevels: Partial<Record<ProfessionId, number>> = {
    ...(current.highestProfessionLevels || {}),
  };
  if (typeof record.peakSkillLevel === 'number') {
    const prevPeak = mergedLevels[record.professionId] || 0;
    mergedLevels[record.professionId] = Math.max(prevPeak, record.peakSkillLevel);
  }

  const completedClimaxes = Array.from(
    new Set<ProfessionId>([
      ...(current.completedJobClimaxes || []),
      ...(updates.completedJobClimaxes || []),
    ])
  );

  // Persistent world state: replace, clamp to 0..100. No Math.max —
  // a bad ending must be able to leave the village poorer (issue #3).
  const mergedFoodReserves = clampReserve(
    updates.foodReserves !== undefined ? updates.foodReserves : current.foodReserves,
    current.foodReserves
  );
  const mergedArmyReadiness = clampReserve(
    updates.armyReadiness !== undefined ? updates.armyReadiness : current.armyReadiness,
    current.armyReadiness
  );
  const mergedVillageMorale = clampReserve(
    updates.villageMorale !== undefined ? updates.villageMorale : current.villageMorale,
    current.villageMorale
  );

  const mergedNpcRuntime: Record<string, LegacyNpcRuntime> = {
    ...(current.npcRuntime || {}),
    ...(updates.npcRuntime || {}),
  };

  const mergedSpells = mergeSpellLists(current.discoveredSpells, updates.discoveredSpells);

  const recordWithMemory: LegacyProfessionRecord & {
    historicalTruth?: string;
    publicMemory?: string;
    authoredByBard?: boolean;
  } = record;
  const historicalTruth = recordWithMemory.historicalTruth || record.summary;
  let publicMemory = recordWithMemory.publicMemory || record.summary;
  if (record.professionId === 'bard' && !recordWithMemory.publicMemory) {
    publicMemory =
      updates.officialChronicle === 'raw_truth'
        ? `The honest account by ${record.characterName}: ${record.summary}`
        : updates.officialChronicle === 'propaganda'
          ? `The official wartime account presents ${record.characterName}'s actions as a decisive victory.`
          : `The village song remembers ${record.characterName} as the hero of the day.`;
  }

  const next: LegacyData = {
    ...current,
    ...updates,
    chronicleEntries: [
      ...(current.chronicleEntries || []),
      {
        professionId: record.professionId,
        characterName: record.characterName,
        day: record.completedDay,
        historicalTruth,
        publicMemory,
        authoredByBard:
          record.professionId === 'bard' &&
          !!updates.officialChronicle &&
          updates.officialChronicle !== 'none',
      },
    ].slice(-128),
    runsCompleted: current.runsCompleted + 1,
    runsFallen: countsAsCompleted ? current.runsFallen || 0 : (current.runsFallen || 0) + 1,
    completedProfessions: Array.from(completedSet),
    completedJobClimaxes: completedClimaxes,
    highestProfessionLevels: mergedLevels,
    records: [record, ...current.records].slice(0, 24),
    secretsUnlocked: mergedSecrets,
    npcRuntime: mergedNpcRuntime,
    discoveredSpells: mergedSpells,
    foodReserves: mergedFoodReserves,
    armyReadiness: mergedArmyReadiness,
    villageMorale: mergedVillageMorale,
    cookFeastMastery: Math.max(
      0,
      Math.min(100, updates.cookFeastMastery !== undefined ? updates.cookFeastMastery : current.cookFeastMastery || 0)
    ),
    merchantCapital: Math.max(
      0,
      Math.min(
        500,
        updates.merchantCapital !== undefined ? updates.merchantCapital : current.merchantCapital || 0
      )
    ),
  };

  saveLegacy(next);
  return next;
}

/** Deduplicated union of discovered spell names (order preserved). */
export function mergeSpellLists(...lists: Array<string[] | null | undefined>): string[] {
  const out: string[] = [];
  for (const list of lists) {
    if (!list) continue;
    for (const spell of list) {
      if (spell && !out.includes(spell)) out.push(spell);
    }
  }
  return out;
}

export function describeActiveLegacyModifiers(legacy: LegacyData): string[] {
  const notes: string[] = [];

  if (legacy.runsCompleted > 0) {
    notes.push(
      `The Keeper's Loom has recorded ${legacy.runsCompleted} lives${
        (legacy.runsFallen || 0) > 0 ? ` (${legacy.runsFallen} of them fallen)` : ''
      }. This life begins again on Day 1, carrying the world's accumulated history.`
    );
  }

  if (legacy.forgedWeaponId === 'ultima_esperanza') {
    notes.push('Smith Legacy: "Última Esperanza" awaits the Hero in the Plaza Armory.');
  } else if (legacy.forgedWeaponId === 'demon_slayer') {
    notes.push('Smith Legacy: "Matademonios" was forged and stocked for Heroes.');
  } else if (legacy.forgedWeaponId === 'broken_sword') {
    notes.push('Smith Legacy: A flawed Broken Blade haunts the armory (-damage until reforged).');
  }

  if (legacy.foodReserves >= 75) {
    notes.push('Farmer Legacy: Full granaries cut food prices and fortify militia HP.');
  } else if (legacy.foodReserves < 30) {
    notes.push('Famine Legacy: Low granary reserves double market food prices.');
  }

  if (legacy.officialChronicle === 'heroic_myth') {
    notes.push('Bard Canon: Townsfolk believe the Heroic Myth (+Morale, hidden flaws).');
  } else if (legacy.officialChronicle === 'raw_truth') {
    notes.push('Bard Canon: The Raw Truth is published (+Intel & honest preparation).');
  } else if (legacy.officialChronicle === 'propaganda') {
    notes.push('Bard Canon: War Propaganda shapes every plaza speech.');
  }

  if (legacy.cultivatorAwakened) {
    notes.push(`Cultivator Legacy: Sage ${legacy.cultivatorName || 'Unknown'} watches from the Peaks.`);
  }

  if (legacy.heroFellEarly) {
    notes.push('Tragic Echo: A prior Hero fell before Day 365—Cultivator Awakening path is resonant.');
  }

  if (legacy.plagueCured) {
    notes.push('Alchemist Legacy: Panacea formula curbs Phase 4 plague threats.');
  }

  if (legacy.soldierTrainedRecruits) {
    notes.push('Soldier Legacy: Veteran drills strengthened the Plaza Garrison.');
  }

  if (legacy.abyssSealed) {
    notes.push('Miner Legacy: Deep abyssal shaft sealed (slower Demon Threat rise).');
  }

  if (legacy.forestPactMade) {
    notes.push('Lumberjack Legacy: Old Forest spirits stand allied against demons.');
  }

  if (legacy.demonKingDefeated) {
    notes.push(
      'Victory Echo: A prior Hero shattered the Demon King—his vanguard is weaker and the tide rises slower.'
    );
  }

  if (legacy.nobleBribedDemon) {
    notes.push(
      'Noble Pact Echo: Gold once bought Malakor\'s patience—the Demon Threat rises slower and the gate boss weakens.'
    );
  }

  if (legacy.fishRelicFound) {
    notes.push('Tidal Legacy: The Sleepless Leviathan-Fry was landed of old—Fisher runs begin with renown gold.');
  }

  if ((legacy.discoveredSpells || []).length > 0) {
    notes.push(
      `Arcane Legacy: ${legacy.discoveredSpells.length} spell(s) inscribed in the Loom—Heroes attune +2 Focus per spell (max +10).`
    );
  }

  if ((legacy.cookFeastMastery || 0) >= 20) {
    notes.push(
      'Feast Legacy: Hearth mastery endures—Cooks start with trained skill and a stocked pot of hearth stew.'
    );
  }

  if (legacy.tailorMantle) {
    notes.push(
      `Mantle Legacy: The Woven Mantle of Hope (+${legacy.tailorMantle.defenseBonus} DEF) still shields its wearer.`
    );
  }

  if ((legacy.merchantCapital || 0) >= 100) {
    notes.push(
      `Merchant Legacy: ${legacy.merchantCapital}g of family capital backs the next venture.`
    );
  }

  const climaxCount = (legacy.completedJobClimaxes || []).length;
  if (climaxCount > 0) {
    notes.push(
      `United 16 Voices (${climaxCount}/16 Climaxes): Malakor HP reduced by ${Math.min(
        35,
        Math.round(climaxCount * 2.5)
      )}% and garrison fortified.`
    );
  }

  return notes;
}
