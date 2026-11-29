/**
 * Legacy & persistence regression tests (issues #1-#9).
 *
 * Run with:  npx tsx scripts/testLegacyPersistence.ts
 * - Pure-logic tests always run (no DOM required).
 * - Engine lifecycle tests run when the engine can be imported headlessly
 *   (a localStorage stub is installed first); otherwise they are skipped.
 */
import {
  applyPersistedNpcStates,
  snapshotNpcRuntime,
} from '../src/game/systems/npcPersistence';
import {
  buildCookLegacyUpdate,
  buildMerchantCapitalUpdate,
  buildSpellLegacyUpdate,
  buildTailorMantle,
  getCookLegacyStartLevel,
  getCookLegacyStarterStews,
  getSpellLegacyFocusBonus,
  MERCHANT_CAPITAL_CAP,
} from '../src/game/systems/professionLegacy';
import {
  getDefaultLegacy,
  recordRunIntoLegacy,
  mergeSpellLists,
} from '../src/game/systems/legacy';
import { LegacyData, LegacyNpcRuntime, NPCRuntimeState } from '../src/game/types';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function assert(cond: boolean, label: string) {
  if (cond) {
    passed += 1;
    console.log(`  ok - ${label}`);
  } else {
    failed += 1;
    failures.push(label);
    console.error(`  FAIL - ${label}`);
  }
}

function makeNpc(overrides: Partial<NPCRuntimeState> = {}): NPCRuntimeState {
  return {
    id: 'kael',
    zone: 'plaza',
    targetZone: 'plaza',
    x: 10,
    y: 10,
    targetX: 10,
    targetY: 10,
    facing: 'down',
    walkFrame: 0,
    talkCount: 0,
    trust: 10,
    respect: 5,
    status: 'alive',
    questCompleted: false,
    secretDiscovered: false,
    testimonyCollected: false,
    currentActivity: 'idle',
    speechBubble: '',
    speechTimer: 0,
    ...overrides,
  };
}

console.log('NPC persistence rules (issue #1)');
{
  const snapshot = snapshotNpcRuntime(
    [
      makeNpc({ id: 'kael', trust: 88, respect: 44, questCompleted: true }),
      makeNpc({ id: 'mira', status: 'sick', trust: 30 }),
      makeNpc({ id: 'dorn', status: 'dead' }),
      makeNpc({ id: 'bren', status: 'enlisted', trust: 55 }),
    ],
    120,
    2
  );
  assert(snapshot.kael.trust === 88, 'snapshot keeps trust');
  assert(snapshot.dorn.status === 'dead', 'snapshot keeps dead status');

  const result = applyPersistedNpcStates(
    [
      makeNpc({ id: 'kael' }),
      makeNpc({ id: 'mira' }),
      makeNpc({ id: 'dorn' }),
      makeNpc({ id: 'bren' }),
      makeNpc({ id: 'unknown-newcomer' }),
    ],
    snapshot
  );
  const byId = new Map(result.states.map((n) => [n.id, n]));
  assert(byId.get('kael')!.questCompleted === true, 'completed quest persists');
  assert(byId.get('kael')!.trust === 88, 'trust restored (no accidental reset)');
  assert(byId.get('mira')!.status === 'alive', 'sickness is temporal (resets to alive)');
  assert(byId.get('dorn')!.status === 'dead', 'death is canon (no resurrection)');
  assert(byId.get('bren')!.status === 'enlisted', 'enlistment is canon');
  assert(byId.get('unknown-newcomer')!.status === 'alive', 'NPCs without snapshot start fresh');
  assert(result.persistedCount === 4, 'persisted count reported');
  assert(result.deadCount === 1, 'dead count reported');
}

console.log('Victory & defeat legacy recording (issues #3 and #5)');
{
  // Victory with a bled-out village must LOWER persistent reserves (no Math.max).
  const legacy: LegacyData = { ...getDefaultLegacy(), foodReserves: 80, armyReadiness: 70 };
  const afterVictory = recordRunIntoLegacy(
    legacy,
    {
      professionId: 'farmer',
      characterName: 'Ruth',
      completedDay: 365,
      endingTitle: 'Farmer Chronicle Complete',
      summary: 'Survived, but the granaries are empty.',
      peakSkillLevel: 9,
    },
    { foodReserves: 12, armyReadiness: 20 },
    { countsAsCompleted: true }
  );
  assert(afterVictory.foodReserves === 12, 'victory can decrease food reserves (no best-ever on state)');
  assert(afterVictory.armyReadiness === 20, 'victory can decrease army readiness');
  assert(afterVictory.completedProfessions.includes('farmer'), 'victory marks profession completed');
  assert(afterVictory.runsCompleted === 1, 'victory counts the run');
  assert(afterVictory.runsFallen === 0, 'victory does not count as fallen');

  // Best-ever record still uses Math.max (historical peak, not current state).
  assert(
    afterVictory.highestProfessionLevels.farmer === 9,
    'peak profession level recorded as best-ever'
  );

  // A fallen run must NOT mark the profession completed and must be counted.
  const afterFallen = recordRunIntoLegacy(
    afterVictory,
    {
      professionId: 'hero',
      characterName: 'Aldric',
      completedDay: 34,
      endingTitle: 'Hero Fallen',
      summary: 'Cut down by raiders before the wall was ready.',
      peakSkillLevel: 4,
    },
    {},
    { countsAsCompleted: false }
  );
  assert(!afterFallen.completedProfessions.includes('hero'), 'fallen run is not marked completed');
  assert(afterFallen.runsFallen === 1, 'fallen run counted in runsFallen');
  assert(afterFallen.runsCompleted === 2, 'fallen run still recorded in runsCompleted');
  assert(afterFallen.records[0].professionId === 'hero', 'fallen run appears in records');
  assert(
    afterFallen.chronicleEntries.some((e) => e.professionId === 'hero'),
    'fallen run appears in the chronicle'
  );

  // Reserves are clamped on write.
  const clamped = recordRunIntoLegacy(
    afterFallen,
    {
      professionId: 'merchant',
      characterName: 'Otto',
      completedDay: 100,
      endingTitle: 'Merchant Chronicle Complete',
      summary: 'Rich, guarded, gone.',
    },
    { foodReserves: 250, armyReadiness: -5 },
    { countsAsCompleted: true }
  );
  assert(clamped.foodReserves === 100, 'reserves clamp to 100');
  assert(clamped.armyReadiness === 0, 'reserves clamp to 0');
}

console.log('Profession legacy benefits (issues #6, #7, #8, #9)');
{
  assert(
    JSON.stringify(mergeSpellLists(['Fire Spark'], ['Frost Ward', 'Fire Spark'])) ===
      JSON.stringify(['Fire Spark', 'Frost Ward']),
    'spell merge is deduplicated and order-stable'
  );

  const legacy: LegacyData = getDefaultLegacy();
  const spells = buildSpellLegacyUpdate(legacy, ['Fire Spark', 'Frost Ward']);
  assert(!!spells && spells.length === 2, 'mage spells queued for inscription');
  const withSpells: LegacyData = { ...legacy, discoveredSpells: spells || [] };
  assert(getSpellLegacyFocusBonus(withSpells) === 4, 'hero gains +2 focus per spell');
  assert(
    getSpellLegacyFocusBonus({ ...withSpells, discoveredSpells: new Array(8).fill('x') }) === 10,
    'hero spell focus bonus caps at +10'
  );
  assert(buildSpellLegacyUpdate(legacy, []) === undefined, 'no spells -> no legacy update');

  assert(buildCookLegacyUpdate(legacy, 14, true) === 70, 'cook mastery = cooking level * 5');
  assert(buildCookLegacyUpdate(legacy, 30, true) === 100, 'cook mastery caps at 100');
  assert(buildCookLegacyUpdate(legacy, 14, false) === undefined, 'non-cooks gain no feast mastery');
  const cookLegacy: LegacyData = { ...legacy, cookFeastMastery: 70 };
  assert(getCookLegacyStartLevel(cookLegacy) === 1, 'feast mastery grants cook start levels');
  assert(getCookLegacyStarterStews(cookLegacy) === 2, 'feast mastery stocks hearth stew');

  assert(buildTailorMantle(4) === null, 'mantle requires tailoring Lv.5');
  assert(
    JSON.stringify(buildTailorMantle(5)) === JSON.stringify({ defenseBonus: 1, weaveLevel: 5 }),
    'mantle starts at +1 DEF on Lv.5'
  );
  assert(buildTailorMantle(20)!.defenseBonus === 6, 'mantle DEF caps at +6');

  assert(buildMerchantCapitalUpdate(legacy, 2000, true) === MERCHANT_CAPITAL_CAP, 'merchant capital caps at 500');
  assert(buildMerchantCapitalUpdate(legacy, 100, true) === 40, 'merchant capital banks 40% of gold');
  assert(buildMerchantCapitalUpdate(legacy, 100, false) === undefined, 'non-merchants bank nothing');
  assert(buildMerchantCapitalUpdate(legacy, -50, true) === 0, 'negative gold banks nothing');
}

console.log('Engine lifecycle (headless, skipped if engine cannot import)');
type EngineCtor = new (
  callbacks: Record<string, (...args: unknown[]) => void>
) => {
  legacy: LegacyData;
  player: { gold: number; discoveredSpells: string[]; professionId: string; skills: Record<string, { level: number; xp: number; nextXp: number }> };
  world: { day: number; runEnded: boolean; endingType: string | null };
  npcs: NPCRuntimeState[];
  startNewRun: (professionId: string, appearance: Record<string, unknown>) => void;
  finishRun: (endingType: string, reason: string) => void;
};

async function runEngineTests() {
  // Install a localStorage stub BEFORE importing the engine so loadLegacy/saveLegacy work headlessly.
  let stored: string | null = null;
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: () => stored,
    setItem: (_k: string, v: string) => {
      stored = v;
    },
    removeItem: () => {
      stored = null;
    },
  };

  let GameEngine: EngineCtor;
  try {
    // @ts-ignore - the engine module only exists in a full repo checkout
    const mod = (await import('../src/game/engine/GameEngine.ts')) as {
      GameEngine: EngineCtor;
    };
    GameEngine = mod.GameEngine;
  } catch (err) {
    console.log('  skip - engine import failed headlessly (audio/DOM dependency):', (err as Error).message);
    return;
  }

  const noop = () => undefined;
  const callbacks = { onHudUpdate: noop, onOpenPanel: noop, onRunEnded: noop };
  const appearance = { name: 'Test', hairStyle: 'short', hairColor: '#000', cloakColor: '#111', skinColor: '#222' };

  // Seed the persisted legacy with canon NPC state + inscribed spells + capital.
  const persisted: LegacyData = {
    ...getDefaultLegacy(),
    discoveredSpells: ['Fire Spark', 'Frost Ward'],
    merchantCapital: 300,
    npcRuntime: {
      kael: {
        status: 'dead',
        trust: 90,
        respect: 80,
        questCompleted: true,
        secretDiscovered: true,
        testimonyCollected: true,
        recordedAtDay: 200,
        recordedAtRun: 1,
      } as LegacyNpcRuntime,
    },
  };
  stored = JSON.stringify(persisted);

  const mage = new GameEngine(callbacks);
  mage.startNewRun('mage', appearance);
  assert(mage.player.discoveredSpells.includes('Frost Ward'), 'mage starts knowing inscribed spells');
  const kael = mage.npcs.find((n) => n.id === 'kael');
  assert(kael?.status === 'dead', 'canonically dead NPC is not resurrected in a new run');

  ((mage as unknown as Record<string, (...a: unknown[]) => void>).commitVictoryLegacy)(
    'VICTORY_SURVIVOR',
    'Test survived.'
  );
  const savedAfterVictory = JSON.parse(stored || '{}') as LegacyData;
  assert(savedAfterVictory.runsCompleted === 1, 'victory run recorded into legacy');
  assert(!!savedAfterVictory.npcRuntime && Object.keys(savedAfterVictory.npcRuntime).length > 0, 'NPC snapshot persisted at run end');
  assert(
    (savedAfterVictory.discoveredSpells || []).includes('Frost Ward'),
    'mage spells inscribed into legacy'
  );

  const merchant = new GameEngine(callbacks);
  merchant.startNewRun('merchant', appearance);
  const merchantBase = 140; // merchant base gold
  assert(
    merchant.player.gold === merchantBase + 300,
    'merchant starts with banked family capital (+300g)'
  );

  const hero = new GameEngine(callbacks);
  hero.startNewRun('hero', appearance);
  ((hero as unknown as Record<string, (...a: unknown[]) => void>).commitFallenLegacy)(
    'FALLEN',
    'Test hero fell.'
  );
  const savedAfterFallen = JSON.parse(stored || '{}') as LegacyData;
  assert(savedAfterFallen.runsFallen === 1, 'fallen run recorded in runsFallen');
  assert(!savedAfterFallen.completedProfessions.includes('hero'), 'fallen hero not marked completed');

  const noble = new GameEngine(callbacks);
  noble.startNewRun('noble', appearance);
  noble.finishRun('PACT', 'Bought Malakor with gold.');
  const savedAfterPact = JSON.parse(stored || '{}') as LegacyData;
  assert(savedAfterPact.nobleBribedDemon === true, 'PACT ending persists nobleBribedDemon');
  assert(savedAfterPact.records.some((r) => r.endingTitle.includes('Pact')), 'PACT ending recorded in run records');
  assert(savedAfterPact.runsCompleted === 3, 'PACT run counted exactly once');
  noble.finishRun('PACT', 'Second attempt must be ignored.');
  const savedAfterDoubleFinish = JSON.parse(stored || '{}') as LegacyData;
  assert(
    savedAfterDoubleFinish.runsCompleted === 3,
    'repeat finishRun cannot record the run twice'
  );
}

try {
  await runEngineTests();
} catch (err) {
  failed += 1;
  failures.push(`engine lifecycle: ${(err as Error).message}`);
  console.error('  FAIL - engine lifecycle suite threw:', err);
}

console.log(`\n${passed} passed, ${failed} failed${failures.length ? `: ${failures.join('; ')}` : ''}`);
process.exit(failed > 0 ? 1 : 0);
