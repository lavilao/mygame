import { BestiaryRecord, LegacyData, LegacyProfessionRecord, ProfessionId } from '../types';

const LEGACY_KEY = 'walls_of_hope_legacy_v1';

export function getDefaultLegacy(): LegacyData {
  return {
    runsCompleted: 0,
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
    npcNarrativeStates: {},
    peakFoodReserves: 50,
    peakArmyReadiness: 50,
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
      npcNarrativeStates: parsed.npcNarrativeStates || {},
      peakFoodReserves:
        typeof parsed.peakFoodReserves === 'number' ? parsed.peakFoodReserves : defaults.peakFoodReserves,
      peakArmyReadiness:
        typeof parsed.peakArmyReadiness === 'number' ? parsed.peakArmyReadiness : defaults.peakArmyReadiness,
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

export function recordRunIntoLegacy(
  current: LegacyData,
  record: LegacyProfessionRecord,
  updates: Partial<LegacyData>
): LegacyData {
  const completedSet = new Set<ProfessionId>(current.completedProfessions);
  completedSet.add(record.professionId);

  const mergedSecrets = Array.from(
    new Set([...current.secretsUnlocked, ...(updates.secretsUnlocked || [])])
  );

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

  const recordWithMemory: LegacyProfessionRecord & { historicalTruth?: string; publicMemory?: string; authoredByBard?: boolean } = record;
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

  // Current persistent state reflects the LAST run's outcome (losses included);
  // peak fields keep the all-time historical record. Math.max is used ONLY for
  // the historical record, never to compute the current persistent state (issue #3).
  const nextFoodReserves =
    typeof updates.foodReserves === 'number' ? updates.foodReserves : current.foodReserves;
  const nextArmyReadiness =
    typeof updates.armyReadiness === 'number' ? updates.armyReadiness : current.armyReadiness;

  const next: LegacyData = {
    ...current,
    ...updates,
    foodReserves: nextFoodReserves,
    armyReadiness: nextArmyReadiness,
    peakFoodReserves: Math.max(current.peakFoodReserves ?? nextFoodReserves, nextFoodReserves),
    peakArmyReadiness: Math.max(current.peakArmyReadiness ?? nextArmyReadiness, nextArmyReadiness),
    chronicleEntries: [
      ...(current.chronicleEntries || []),
      {
        professionId: record.professionId,
        characterName: record.characterName,
        day: record.completedDay,
        historicalTruth,
        publicMemory,
        authoredByBard: record.professionId === 'bard' && !!updates.officialChronicle && updates.officialChronicle !== 'none',
      },
    ].slice(-128),
    runsCompleted: current.runsCompleted + 1,
    completedProfessions: Array.from(completedSet),
    completedJobClimaxes: completedClimaxes,
    highestProfessionLevels: mergedLevels,
    records: [record, ...current.records].slice(0, 24),
    secretsUnlocked: mergedSecrets,
  };

  saveLegacy(next);
  return next;
}

export function describeActiveLegacyModifiers(legacy: LegacyData): string[] {
  const notes: string[] = [];

  if (legacy.runsCompleted > 0) {
    notes.push(`The Keeper's Loom has recorded ${legacy.runsCompleted} lives. This life begins again on Day 1, carrying the world's accumulated history.`);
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
    notes.push('Tragic Echo: A prior Hero fell before Day 365—Cultivator Awakening path is resonant (+1 starting Qi Stage).');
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
    notes.push('Victory Echo: A prior Hero shattered the Demon King’s vanguard (Demon Threat starts at 6 and rises slower).');
  }

  if (legacy.nobleBribedDemon) {
    notes.push('Cold Sanctuary: A noble’s pact with the Demon Envoy slows the Demon tide, but the bitter price lingers (-8 starting Morale).');
  }

  if (legacy.fishRelicFound) {
    notes.push('Fisher Legacy: The Sleepless Leviathan’s song blesses the river (+1 River Fish on every new life).');
  }

  const climaxCount = (legacy.completedJobClimaxes || []).length;
  if (climaxCount > 0) {
    notes.push(
      `United 16 Voices (${climaxCount}/16 Climaxes): Malakor HP reduced by ${Math.min(35, Math.round(climaxCount * 2.5))}% and garrison fortified.`
    );
  }

  return notes;
}

/**
 * Audit of every LegacyData field (issue #2): each field is classified as
 * 'gameplay' (changes how future runs play), 'narrative' (changes world
 * memory/text), or 'statistics' (pure bookkeeping for UI). No field may be
 * saved without either an active consumer or an explicit classification here.
 */
export type LegacyFieldCategory = 'gameplay' | 'narrative' | 'statistics';

export const LEGACY_FIELD_AUDIT: Record<
  keyof LegacyData,
  { category: LegacyFieldCategory; note: string }
> = {
  runsCompleted: { category: 'statistics', note: 'HUD lives counter; legacy modifier notes.' },
  completedProfessions: { category: 'statistics', note: 'Profession completion tracking for UI.' },
  completedJobClimaxes: {
    category: 'gameplay',
    note: 'Garrison fortify scaling in GameEngine; Day-365 synergy score.',
  },
  highestProfessionLevels: {
    category: 'gameplay',
    note: 'Legacy perk tiers via computeAggregateLegacyBonuses.',
  },
  records: { category: 'statistics', note: 'Run history list for UI (last 24 runs).' },
  chronicleEntries: {
    category: 'narrative',
    note: 'Bard public memory vs historical truth; getPublicMemoryForRun.',
  },
  bestiary: { category: 'statistics', note: 'Monster discovery log; logBestiaryEvent.' },
  forgedWeaponId: { category: 'gameplay', note: 'Hero heirloom weapon granted on startNewRun.' },
  forgedWeaponQuality: { category: 'gameplay', note: 'Heirloom starter buff (Tempered/Masterwork Edge).' },
  foodReserves: { category: 'gameplay', note: 'Starting reserves + market price multiplier on startNewRun.' },
  armyReadiness: { category: 'gameplay', note: 'Starting army supplies on startNewRun.' },
  villageMorale: { category: 'gameplay', note: 'Starting morale on startNewRun.' },
  peakFoodReserves: {
    category: 'statistics',
    note: 'Best-ever record only; never used as gameplay state (issue #3).',
  },
  peakArmyReadiness: {
    category: 'statistics',
    note: 'Best-ever record only; never used as gameplay state (issue #3).',
  },
  officialChronicle: {
    category: 'gameplay',
    note: 'raw_truth grants +25 starting gold; shapes chronicle memory.',
  },
  cultivatorAwakened: { category: 'gameplay', note: 'Hero starts with plague_panacea.' },
  cultivatorName: { category: 'narrative', note: 'Sage name in legacy modifier notes.' },
  heroFellEarly: {
    category: 'gameplay',
    note: 'Tragic Echo note; Cultivator runs start with +1 Qi Stage.',
  },
  plagueCured: { category: 'gameplay', note: 'Skips plague outbreaks and slows threat growth.' },
  secretsUnlocked: { category: 'gameplay', note: 'secretsFound seeds on startNewRun.' },
  nobleBribedDemon: {
    category: 'gameplay',
    note: 'Cold Sanctuary: threat starts at 5 and rises slower, -8 starting morale (issue #2).',
  },
  fishRelicFound: {
    category: 'gameplay',
    note: 'Fisher river blessing: +1 river_fish at start (issue #2).',
  },
  forestPactMade: { category: 'gameplay', note: 'Prevents phase-2 forest ambush event.' },
  abyssSealed: { category: 'gameplay', note: 'Slower daily threat growth (0.35 vs 0.55).' },
  soldierTrainedRecruits: { category: 'gameplay', note: 'Raises starting army supplies floor to 65.' },
  demonKingDefeated: {
    category: 'gameplay',
    note: 'Victory Echo: threat starts at 6 and rises slower (issue #2).',
  },
  npcNarrativeStates: {
    category: 'narrative',
    note: 'Canon NPC trust/fate/quests restored on startNewRun (issue #1).',
  },
};
