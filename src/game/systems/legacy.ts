import { getNPCStoryArc } from '../data/npcStoryArcs';
import {
  createEmptyRuneKnowledge,
  normalizeRuneKnowledge,
} from './runeExperimentation';
import {
  BestiaryRecord,
  LegacyData,
  LegacyProfessionRecord,
  NPCChronicleEntry,
  ProfessionId,
} from '../types';

const LEGACY_KEY = 'walls_of_hope_legacy_v1';

function clampNpcSocial(value: unknown, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Normalize stored NPC chronicle entries, including saves written before
 * multi-step quests existed. Missing quest state is inferred safely:
 * completed quests imply the full arc length; untouched quests start at 0.
 */
function normalizeNpcChronicle(
  entries: Record<string, NPCChronicleEntry> | undefined
): Record<string, NPCChronicleEntry> {
  const normalized: Record<string, NPCChronicleEntry> = {};
  if (!entries || typeof entries !== 'object') return normalized;

  for (const [id, raw] of Object.entries(entries)) {
    if (!raw || typeof raw !== 'object') continue;
    const arcLength = getNPCStoryArc(id).length;
    const rawStep =
      typeof raw.questStep === 'number' && Number.isFinite(raw.questStep)
        ? Math.trunc(raw.questStep)
        : raw.questCompleted
          ? arcLength
          : 0;
    const questStep = Math.max(0, Math.min(arcLength, rawStep));
    const questCompleted = Boolean(raw.questCompleted) || (arcLength > 0 && questStep >= arcLength);

    const normalizedChoices: Record<string, string> = {};
    if (raw.questChoices && typeof raw.questChoices === 'object') {
      for (const [stepKey, choiceVal] of Object.entries(raw.questChoices)) {
        if (typeof choiceVal === 'string' && choiceVal.length > 0) {
          normalizedChoices[stepKey] = choiceVal;
        }
      }
    }

    normalized[id] = {
      status: raw.status || 'alive',
      trust: clampNpcSocial(raw.trust, 0),
      respect: clampNpcSocial(raw.respect, 0),
      questCompleted,
      questStep: questCompleted && arcLength > 0 ? arcLength : questStep,
      questArcId:
        raw.questArcId || (questCompleted || questStep > 0 ? id : null),
      questChoices: normalizedChoices,
      questOutcome: typeof raw.questOutcome === 'string' && raw.questOutcome.length > 0 ? raw.questOutcome : null,
      secretDiscovered: Boolean(raw.secretDiscovered),
      testimonyCollected: Boolean(raw.testimonyCollected),
      lastFate: raw.lastFate || '',
      lastSeenDay: typeof raw.lastSeenDay === 'number' ? raw.lastSeenDay : 0,
      professionId: raw.professionId,
      injury:
        typeof raw.injury === 'number' && Number.isFinite(raw.injury)
          ? Math.max(0, Math.min(100, Math.trunc(raw.injury)))
          : 0,
    };
  }
  return normalized;
}

export function getDefaultLegacy(): LegacyData {
  return {
    runsCompleted: 0,
    fallenRuns: 0,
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
    npcChronicle: {},
    peakFoodReserves: 0,
    peakArmyReadiness: 0,
    peakVillageMorale: 0,
    discoveredSpells: [],
    runeKnowledge: createEmptyRuneKnowledge(),
    cookTraditions: [],
    tailorMantles: 0,
    merchantCapital: 0,
    merchantContacts: 0,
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
      npcChronicle: normalizeNpcChronicle(parsed.npcChronicle),
      discoveredSpells: parsed.discoveredSpells || [],
      runeKnowledge: normalizeRuneKnowledge(parsed.runeKnowledge),
      cookTraditions: parsed.cookTraditions || [],
      merchantCapital: parsed.merchantCapital || 0,
      merchantContacts: parsed.merchantContacts || 0,
      tailorMantles: parsed.tailorMantles || 0,
      peakFoodReserves: parsed.peakFoodReserves || 0,
      peakArmyReadiness: parsed.peakArmyReadiness || 0,
      peakVillageMorale: parsed.peakVillageMorale || 0,
      fallenRuns: parsed.fallenRuns || 0,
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

export interface RunRecordingOptions {
  /** A fallen or pacted life is recorded, but does not count as a completed profession arc. */
  countsAsCompleted?: boolean;
}

export function recordRunIntoLegacy(
  current: LegacyData,
  record: LegacyProfessionRecord,
  updates: Partial<LegacyData>,
  options: RunRecordingOptions = {}
): LegacyData {
  const countsAsCompleted = options.countsAsCompleted ?? true;
  const completedSet = new Set<ProfessionId>(current.completedProfessions);
  if (countsAsCompleted) completedSet.add(record.professionId);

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
        authoredByBard: record.professionId === 'bard' && !!updates.officialChronicle && updates.officialChronicle !== 'none',
      },
    ].slice(-128),
    runsCompleted: current.runsCompleted + 1,
    fallenRuns: countsAsCompleted ? current.fallenRuns : current.fallenRuns + 1,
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
    notes.push('Tragic Echo: A prior Hero fell before Day 365—the town begins less prepared, and the Cultivator Awakening path is resonant.');
  }

  if (legacy.nobleBribedDemon) {
    notes.push('Pact Shame: A Noble bought the envoy’s sanctuary—public trust and garrison strength begin lower, but the gate is quieter.');
  }

  if ((legacy.discoveredSpells || []).length > 0) {
    notes.push(
      `Mage Legacy: ${legacy.discoveredSpells.join(', ')} are remembered, widening every future Hero's focus.`
    );
  }

  const runeKnowledge = legacy.runeKnowledge;
  if (runeKnowledge) {
    const tested = Object.values(runeKnowledge.pairs || {}).filter(
      (p) => p.state !== 'unknown'
    ).length;
    if (tested > 0) {
      notes.push(
        `Rune Legacy: ${tested} resonance${tested === 1 ? '' : 's'} documented, ${runeKnowledge.unlockedRunes.length} rune${runeKnowledge.unlockedRunes.length === 1 ? '' : 's'} known.`
      );
    }
    if ((runeKnowledge.anomalies || []).length > 0) {
      notes.push(
        `Rune Scars: ${runeKnowledge.anomalies.length} unstable anomaly${runeKnowledge.anomalies.length === 1 ? '' : 'ies'} still trouble the ley lines.`
      );
    }
  }

  if ((legacy.cookTraditions || []).length > 0) {
    notes.push(`Cook Legacy: ${legacy.cookTraditions.join(', ')} traditions feed the village from the first morning.`);
  }

  if (legacy.tailorMantles > 0) {
    notes.push(`Tailor Legacy: ${legacy.tailorMantles} signature mantle${legacy.tailorMantles === 1 ? '' : 's'} clothe future Heroes.`);
  }

  if (legacy.merchantCapital > 0) {
    notes.push(`Merchant Legacy: ${legacy.merchantCapital}g of house capital backs the next life's purse.`);
  }

  const npcFates = Object.entries(legacy.npcChronicle || {});
  if (npcFates.length > 0) {
    const dead = npcFates.filter(([, e]) => e.status === 'dead').length;
    notes.push(
      `Human Legacy: ${npcFates.length} villagers remember past lives${dead > 0 ? ` (${dead} gone forever)` : ''}.`
    );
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
    notes.push('Victory Echo: A prior Hero shattered Malakor—the new life begins with lower demon threat and a steadier garrison.');
  }

  const climaxCount = (legacy.completedJobClimaxes || []).length;
  if (climaxCount > 0) {
    notes.push(
      `United 16 Voices (${climaxCount}/16 Climaxes): Malakor HP reduced by ${Math.min(35, Math.round(climaxCount * 2.5))}% and garrison fortified.`
    );
  }

  return notes;
}
