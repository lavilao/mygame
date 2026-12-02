import { soundEngine } from '../../audio/soundEngine';
import { getInitialMineDungeonState } from '../../data/dungeons';
import { getItem } from '../../data/itemsAndRecipes';
import { computeAggregateLegacyBonuses } from '../../data/legacyPerks';
import {
  createInitialAmbientObjects,
  createInitialCropPlots,
  createInitialDestructibles,
  WORLD_MAPS,
} from '../../data/maps';
import { createInitialNPCRuntimeStates } from '../../data/npcs';
import { getNPCStoryArc } from '../../data/npcStoryArcs';
import { evaluateProfessionEnding } from '../../data/professionEndings';
import { getSpecializationXpMultiplier } from '../../data/professionIdentity';
import { getProfessionById } from '../../data/professions';
import { createInitialSoldierSquad } from '../../data/soldierSquad';
import {
  describeActiveLegacyModifiers,
  loadLegacy,
  recordRunIntoLegacy,
} from '../../systems/legacy';
import { getNextXpForLevel, getQuestXpForLevel, getSkillRankInfo } from '../../systems/ranks';
import { normalizeRuneKnowledge, seedRuneKnowledgeFromLegacy } from '../../systems/runeExperimentation';
import {
  CharacterAppearance,
  LegacyData,
  NPCChronicleEntry,
  NPCRuntimeState,
  ProfessionId,
  SkillKey,
  SkillProgress,
  WorldRuntimeState,
} from '../../types';
import { TILE_SIZE } from '../worldRenderer';
import { EngineContext } from './EngineContext';

export const ACTIVE_RUN_KEY = 'walls_of_hope_active_run_v1';

export const ALL_SKILL_KEYS: SkillKey[] = [
  'combat',
  'smithing',
  'farming',
  'arcana',
  'cultivation',
  'commerce',
  'stealth',
  'alchemy',
  'cooking',
  'tailoring',
  'fishing',
  'woodcutting',
  'mining',
  'lore',
  'politics',
];

export function hasSavedRunInStorage(): boolean {
  try {
    return !!localStorage.getItem(ACTIVE_RUN_KEY);
  } catch {
    return false;
  }
}

export function initializeNewRunState(
  ctx: EngineContext,
  professionId: ProfessionId,
  appearance: CharacterAppearance
) {
  ctx.legacy = loadLegacy();
  ctx.legacyBonuses = computeAggregateLegacyBonuses(ctx.legacy);
  const prof = getProfessionById(professionId);

  const startLevel = 1;
  const skills = {} as Record<SkillKey, SkillProgress>;
  for (const k of ALL_SKILL_KEYS) {
    const perkLvBonus =
      (ctx.legacyBonuses.bonusSkillLevels as Partial<Record<SkillKey, number>>)[k] || 0;
    const startLv = startLevel + perkLvBonus;
    skills[k] = { level: startLv, xp: 0, nextXp: getNextXpForLevel(startLv) };
  }

  const inventory = [{ id: prof.startingToolId, qty: 1 }];
  let equippedWeaponId = prof.startingToolId;
  let equippedOutfitId = 'peasant_tunic';
  let startGold =
    (professionId === 'merchant' ? 140 : professionId === 'noble' ? 120 : 45) +
    ctx.legacyBonuses.bonusGold;
  const inheritedCapital = Math.min(120, Math.round((ctx.legacy.merchantCapital || 0) * 0.5));
  startGold += inheritedCapital;

  if (professionId === 'blacksmith') {
    inventory.push({ id: 'iron_ore', qty: 4 }, { id: 'coal', qty: 4 }, { id: 'wood_common', qty: 2 });
  } else if (professionId === 'farmer') {
    inventory.push({ id: 'wheat', qty: 4 }, { id: 'carrot', qty: 3 });
  } else if (professionId === 'cook') {
    inventory.push({ id: 'wheat', qty: 3 }, { id: 'river_fish', qty: 2 }, { id: 'wild_herb', qty: 2 });
  } else if (professionId === 'alchemist') {
    inventory.push({ id: 'wild_herb', qty: 5 }, { id: 'herbal_tonic', qty: 2 });
  } else if (professionId === 'tailor') {
    inventory.push({ id: 'linen_cloth', qty: 5 });
  } else if (professionId === 'mage') {
    inventory.push({ id: 'mana_crystal', qty: 3 });
  } else if (professionId === 'hero' || professionId === 'soldier') {
    inventory.push({ id: 'herbal_tonic', qty: 2 });
  }

  if (professionId === 'hero' && ctx.legacy.forgedWeaponId) {
    inventory.push({ id: ctx.legacy.forgedWeaponId, qty: 1 });
    equippedWeaponId = ctx.legacy.forgedWeaponId;
  }
  if (ctx.legacy.officialChronicle === 'raw_truth') {
    startGold += 25;
  }
  if (ctx.legacy.cultivatorAwakened && professionId === 'hero') {
    inventory.push({ id: 'plague_panacea', qty: 1 });
  }
  if (
    ctx.legacy.fishRelicFound &&
    (professionId === 'fisher' || professionId === 'alchemist')
  ) {
    inventory.push({ id: 'sleepless_fish', qty: 1 });
  }

  const legacySpells = ctx.legacy.discoveredSpells || [];

  const cookTraditions = ctx.legacy.cookTraditions || [];
  if (cookTraditions.length > 0) {
    if (professionId === 'cook') {
      for (const dish of cookTraditions.slice(0, 2)) inventory.push({ id: dish, qty: 1 });
    } else if (
      (professionId === 'hero' || professionId === 'soldier') &&
      cookTraditions.includes('war_feast')
    ) {
      inventory.push({ id: 'war_feast', qty: 1 });
    }
  }

  if (professionId === 'hero' && ctx.legacy.tailorMantles > 0) {
    inventory.push({ id: 'unbroken_mantle', qty: 1 });
    equippedOutfitId = 'unbroken_mantle';
  }

  let carriedMorale = Math.min(100, Math.max(0, ctx.legacy.villageMorale));
  let carriedSupplies = Math.min(100, Math.max(0, ctx.legacy.armyReadiness));
  const carriedFood = Math.min(100, Math.max(0, ctx.legacy.foodReserves));

  if (ctx.legacy.soldierTrainedRecruits) carriedSupplies += 10;
  if (ctx.legacy.plagueCured) carriedMorale += 4;
  if (ctx.legacy.demonKingDefeated) carriedSupplies += 6;
  if (professionId === 'hero' && legacySpells.length > 0) {
    carriedMorale += Math.min(6, legacySpells.length * 2);
  }
  if (cookTraditions.length > 0) carriedMorale += Math.min(9, cookTraditions.length * 3);
  if (professionId === 'hero' && ctx.legacy.tailorMantles > 0) {
    carriedMorale += Math.min(6, ctx.legacy.tailorMantles * 2);
  }
  if (ctx.legacy.nobleBribedDemon) {
    carriedMorale -= 12;
    carriedSupplies -= 8;
    startGold += 30;
  }
  if (ctx.legacy.heroFellEarly) carriedMorale -= 6;

  const baseMorale = Math.min(
    100,
    Math.max(0, carriedMorale + ctx.legacyBonuses.bonusMoraleAndArmy)
  );
  const baseSupplies = Math.min(
    100,
    Math.max(0, carriedSupplies + ctx.legacyBonuses.bonusMoraleAndArmy)
  );
  const marketMult =
    carriedFood < 25 ? 1.6 : carriedFood < 45 ? 1.2 : carriedFood >= 75 ? 0.85 : 1.0;
  const carriedThreat = Math.min(
    80,
    Math.max(
      4,
      10 -
        (ctx.legacy.demonKingDefeated ? 6 : 0) -
        (ctx.legacy.nobleBribedDemon ? 4 : 0) +
        (ctx.legacy.heroFellEarly ? 6 : 0)
    )
  );

  const startMaxHp = prof.baseStats.maxHp + ctx.legacyBonuses.bonusMaxHp;
  const startMaxStamina = prof.baseStats.maxStamina + ctx.legacyBonuses.bonusMaxStamina;
  const arcaneFocusBonus = professionId === 'hero' ? Math.min(18, legacySpells.length * 6) : 0;
  const startMaxFocus =
    prof.baseStats.maxFocus + ctx.legacyBonuses.bonusMaxFocus + arcaneFocusBonus;

  const starterBuff =
    professionId === 'hero' && ctx.legacy.forgedWeaponId && ctx.legacy.forgedWeaponQuality >= 80
      ? {
          name: ctx.legacy.forgedWeaponQuality >= 95 ? 'Masterwork Edge' : 'Tempered Edge',
          attackBonus: ctx.legacy.forgedWeaponQuality >= 95 ? 6 : 4,
          defenseBonus: ctx.legacy.forgedWeaponQuality >= 95 ? 3 : 2,
          hoursLeft: ctx.legacy.forgedWeaponQuality >= 95 ? 16 : 12,
        }
      : null;

  ctx.player = {
    appearance,
    professionId,
    level: startLevel,
    questXp: 0,
    questNextXp: getQuestXpForLevel(startLevel),
    questsCompletedCount: 0,
    zone: prof.startZone,
    x: prof.startX,
    y: prof.startY,
    facing: 'down',
    walkFrame: 0,
    hp: startMaxHp,
    maxHp: startMaxHp,
    stamina: startMaxStamina,
    maxStamina: startMaxStamina,
    fatigue: 0,
    maxFatigue: 100,
    focus: startMaxFocus,
    maxFocus: startMaxFocus,
    gold: startGold,
    trauma: 0,
    qiStage: ctx.legacyBonuses.bonusQiStage,
    equippedWeaponId,
    equippedOutfitId,
    inventory,
    skills,
    discoveredSpells:
      professionId === 'mage'
        ? Array.from(new Set(['Fire Spark', ...legacySpells]))
        : professionId === 'hero'
          ? [...legacySpells]
          : [],
    runeKnowledge:
      professionId === 'mage' || professionId === 'hero'
        ? seedRuneKnowledgeFromLegacy(ctx.legacy.runeKnowledge)
        : normalizeRuneKnowledge(undefined),
    spellLoadout: [],
    spellCooldowns: {},
    spellShield: 0,
    revealTimer: 0,
    activeBuff: starterBuff,
    cheatCooldownHours: 0,
    cheatCooldownSec: 0,
    attackSwingTimer: 0,
    attackAngle: 0,
    invulnTimer: 0,
    hitFlash: 0,
    isStealthed: false,
    asciiVision: false,
  };

  for (const starter of ctx.legacyBonuses.starterItems) {
    ctx.addItem(starter.id, starter.qty);
  }

  const initialWeather = ctx.computeWeatherForTime(1, 7, 1);
  ctx.world = {
    day: 1,
    hour: 7,
    minute: 0,
    phase: 1,
    weather: initialWeather,
    weatherIntensity: initialWeather === 'clear' ? 0 : 0.75,
    armySupplies: baseSupplies,
    villageMorale: baseMorale,
    foodReserves: carriedFood,
    demonThreat: carriedThreat,
    marketMultiplier: marketMult,
    marketEventLabel:
      marketMult > 1.3
        ? 'Famine Legacy (+60% food cost)'
        : marketMult > 1.1
          ? 'Lean Granaries (+20% food cost)'
          : marketMult < 0.95
            ? 'Full Granaries (-15% food cost)'
            : 'Stable Spring Markets',
    discoveredZones: [prof.startZone],
    testimoniesCollected: [],
    secretsFound: [...ctx.legacy.secretsUnlocked],
    decreesResolved: 0,
    patientsHealed: 0,
    songsPerformed: 0,
    chronicleWritten: 'none',
    demonKingDefeated: false,
    demonsSlainThisRun: 0,
    acceptedTaskIds: [],
    completedTaskIds: [],
    completedActGoals: [],
    claimedOpportunityKeys: [],
    cookedDishes: [],
    mantleWovenThisRun: false,
    eventResolvedDay: 0,
    incursionEnemiesRemaining: 0,
    restsUsedToday: 0,
    skillUsesToday: 0,
    lastDecreeDay: 0,
    lastPerformDay: 0,
    dailyTradeXp: 0,
    dailyContractsClaimedToday: [],
    lastWellHourStamp: -99,
    zoneLastEnemyDay: { forest: 1, mine: 1 },
    dungeonMine: getInitialMineDungeonState(),
    plagueCuredThisRun: false,
    fishRelicFoundThisRun: false,
    forestPactMadeThisRun: false,
    forgeOverdriveActive: false,
    climaxCompletedThisRun: false,
    plagueActiveCount: 0,
    eclipseFissuresSealed: 0,
    forgedItemsThisRun: [],
    cropsHarvestedThisRun: 0,
    goodsShippedThisRun: 0,
    harvestedDemonRootThisRun: false,
    marketTradesThisRun: 0,
    potionsBrewedThisRun: [],
    outfitsSewnThisRun: [],
    fishCaughtThisRun: 0,
    treesFelledThisRun: 0,
    oresMinedThisRun: 0,
    nobleBribedThisRun: false,
    soldierSquad: professionId === 'soldier' ? createInitialSoldierSquad() : undefined,
    runEnded: false,
    endingType: null,
    endingReason: '',
    endingTitle: '',
  };

  ctx.npcPathCache.clear();
  ctx.npcs = createInitialNPCRuntimeStates();
  ctx.applyLegacyNpcChronicle();
  ctx.syncNPCSchedules(true);
  ctx.destructibles = createInitialDestructibles();
  ctx.crops = createInitialCropPlots();
  ctx.ambientObjects = createInitialAmbientObjects();
  ctx.enemies = [];
  ctx.spawnEnemiesForPhase(1);
  ctx.particles = [];
  ctx.projectiles = [];
  ctx.lootDrops = [];
  ctx.dashGhosts = [];
  ctx.floatingTexts = [];
  ctx.toasts = [];
  ctx.comboCount = 0;
  ctx.comboTimer = 0;
  ctx.dashTimer = 0;
  ctx.dashCooldown = 0;
  ctx.squadSupportTimer = 0;
  ctx.encounteredInSession.clear();

  ctx.camX = ctx.player.x * TILE_SIZE;
  ctx.camY = ctx.player.y * TILE_SIZE;
  ctx.visualHour = ctx.world.hour + ctx.world.minute / 60;
  ctx.setPaused(false);

  ctx.pushToast(`Day 1 · Began life as ${prof.name} in ${WORLD_MAPS[prof.startZone].name}.`, 'good');
  if (ctx.legacyBonuses.unlockedCount > 0) {
    ctx.pushToast(
      `${ctx.legacyBonuses.unlockedCount} Legacy ${ctx.legacyBonuses.unlockedCount === 1 ? 'Perk' : 'Perks'} active from past lives.`,
      'good'
    );
  }
  const legacyNotes = describeActiveLegacyModifiers(ctx.legacy);
  if (legacyNotes.length > 0) {
    ctx.pushToast(legacyNotes[0], 'info');
  }
  if (legacyNotes.length > 1) {
    ctx.pushToast(legacyNotes[1], 'info');
  }

  ctx.saveActiveRun();
  ctx.emitHud();
}

export function loadSavedRunState(ctx: EngineContext): boolean {
  try {
    const raw = localStorage.getItem(ACTIVE_RUN_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    ctx.legacy = loadLegacy();
    ctx.legacyBonuses = computeAggregateLegacyBonuses(ctx.legacy);
    ctx.player = saved.player;
    ctx.world = saved.world;
    if (!ctx.world.weather) {
      ctx.world.weather = ctx.computeWeatherForTime(ctx.world.day, ctx.world.hour, ctx.world.phase);
    }
    if (typeof ctx.world.weatherIntensity !== 'number') {
      ctx.world.weatherIntensity = ctx.world.weather === 'clear' ? 0 : 0.7;
    }
    if (!Array.isArray(ctx.world.acceptedTaskIds)) ctx.world.acceptedTaskIds = [];
    if (!Array.isArray(ctx.world.completedTaskIds)) ctx.world.completedTaskIds = [];
    if (!Array.isArray(ctx.world.claimedOpportunityKeys)) ctx.world.claimedOpportunityKeys = [];
    if (!Array.isArray(ctx.world.cookedDishes)) ctx.world.cookedDishes = [];
    if (typeof ctx.world.mantleWovenThisRun !== 'boolean') ctx.world.mantleWovenThisRun = false;
    if (typeof ctx.world.demonsSlainThisRun !== 'number') ctx.world.demonsSlainThisRun = 0;
    if (typeof ctx.world.eventResolvedDay !== 'number') ctx.world.eventResolvedDay = 0;
    if (typeof ctx.world.incursionEnemiesRemaining !== 'number') {
      ctx.world.incursionEnemiesRemaining = 0;
    }
    if (typeof ctx.world.restsUsedToday !== 'number') ctx.world.restsUsedToday = 0;
    if (typeof ctx.world.skillUsesToday !== 'number') ctx.world.skillUsesToday = 0;
    if (typeof ctx.world.lastDecreeDay !== 'number') ctx.world.lastDecreeDay = 0;
    if (typeof ctx.world.lastPerformDay !== 'number') ctx.world.lastPerformDay = 0;
    if (typeof ctx.world.dailyTradeXp !== 'number') ctx.world.dailyTradeXp = 0;
    if (!Array.isArray(ctx.world.dailyContractsClaimedToday)) ctx.world.dailyContractsClaimedToday = [];
    if (typeof ctx.world.lastWellHourStamp !== 'number') ctx.world.lastWellHourStamp = -99;
    if (!ctx.world.zoneLastEnemyDay) ctx.world.zoneLastEnemyDay = { forest: ctx.world.day, mine: ctx.world.day };
    if (!ctx.world.dungeonMine) {
      ctx.world.dungeonMine = getInitialMineDungeonState();
    } else {
      const dungeon = ctx.world.dungeonMine;
      if (typeof dungeon.depth !== 'number') dungeon.depth = 1;
      if (typeof dungeon.maxDepthReached !== 'number') dungeon.maxDepthReached = dungeon.depth;
      if (!Array.isArray(dungeon.visitedFloors)) dungeon.visitedFloors = [];
      if (typeof dungeon.bossDefeated !== 'boolean') dungeon.bossDefeated = false;
      if (typeof dungeon.shortcutUnlocked !== 'boolean') dungeon.shortcutUnlocked = false;
      if (typeof dungeon.campsRested !== 'number') dungeon.campsRested = 0;
      if (typeof dungeon.hazardTimer !== 'number') dungeon.hazardTimer = 0;
    }
    if (typeof ctx.world.plagueCuredThisRun !== 'boolean') ctx.world.plagueCuredThisRun = false;
    if (typeof ctx.world.fishRelicFoundThisRun !== 'boolean') ctx.world.fishRelicFoundThisRun = false;
    if (typeof ctx.world.forestPactMadeThisRun !== 'boolean') ctx.world.forestPactMadeThisRun = false;
    if (typeof ctx.world.forgeOverdriveActive !== 'boolean') ctx.world.forgeOverdriveActive = false;
    if (typeof ctx.world.climaxCompletedThisRun !== 'boolean') ctx.world.climaxCompletedThisRun = false;
    if (typeof ctx.world.plagueActiveCount !== 'number') ctx.world.plagueActiveCount = 0;
    if (typeof ctx.world.eclipseFissuresSealed !== 'number') ctx.world.eclipseFissuresSealed = 0;
    if (!Array.isArray(ctx.world.completedActGoals)) ctx.world.completedActGoals = [];
    if (!Array.isArray(ctx.world.forgedItemsThisRun)) ctx.world.forgedItemsThisRun = [];
    if (typeof ctx.world.cropsHarvestedThisRun !== 'number') ctx.world.cropsHarvestedThisRun = 0;
    if (typeof ctx.world.goodsShippedThisRun !== 'number') ctx.world.goodsShippedThisRun = 0;
    if (typeof ctx.world.harvestedDemonRootThisRun !== 'boolean') ctx.world.harvestedDemonRootThisRun = false;
    if (typeof ctx.world.marketTradesThisRun !== 'number') ctx.world.marketTradesThisRun = 0;
    if (!Array.isArray(ctx.world.potionsBrewedThisRun)) ctx.world.potionsBrewedThisRun = [];
    if (!Array.isArray(ctx.world.outfitsSewnThisRun)) ctx.world.outfitsSewnThisRun = [];
    if (typeof ctx.world.fishCaughtThisRun !== 'number') ctx.world.fishCaughtThisRun = 0;
    if (typeof ctx.world.treesFelledThisRun !== 'number') ctx.world.treesFelledThisRun = 0;
    if (typeof ctx.world.oresMinedThisRun !== 'number') ctx.world.oresMinedThisRun = 0;
    if (typeof ctx.world.nobleBribedThisRun !== 'boolean') ctx.world.nobleBribedThisRun = false;
    if (ctx.player.professionId === 'soldier') {
      if (!ctx.world.soldierSquad || !Array.isArray(ctx.world.soldierSquad.members)) {
        ctx.world.soldierSquad = createInitialSoldierSquad();
      } else {
        const sq = ctx.world.soldierSquad;
        sq.formation = sq.formation === 'wedge' || sq.formation === 'skirmish' ? sq.formation : 'phalanx';
        sq.readiness = typeof sq.readiness === 'number' ? Math.max(0, Math.min(100, sq.readiness)) : 100;
        sq.lastOrderDay = typeof sq.lastOrderDay === 'number' ? sq.lastOrderDay : 0;
        sq.lastOrderId = sq.lastOrderId ?? null;
        sq.ordersIssuedCount = typeof sq.ordersIssuedCount === 'number' ? sq.ordersIssuedCount : 0;
      }
    } else {
      ctx.world.soldierSquad = undefined;
    }
    if (typeof ctx.world.endingTitle !== 'string') ctx.world.endingTitle = '';
    if (typeof ctx.player.cheatCooldownSec !== 'number') ctx.player.cheatCooldownSec = 0;
    if (typeof ctx.player.level !== 'number') {
      const primary = getProfessionById(ctx.player.professionId).primarySkill;
      ctx.player.level = Math.max(1, ctx.player.skills[primary]?.level || 1);
    }
    if (typeof ctx.player.questXp !== 'number') ctx.player.questXp = 0;
    if (typeof ctx.player.questNextXp !== 'number') {
      ctx.player.questNextXp = getQuestXpForLevel(ctx.player.level);
    }
    if (typeof ctx.player.questsCompletedCount !== 'number') {
      ctx.player.questsCompletedCount = ctx.world.completedTaskIds?.length || 0;
    }
    if (typeof ctx.player.fatigue !== 'number') ctx.player.fatigue = 0;
    if (typeof ctx.player.maxFatigue !== 'number') ctx.player.maxFatigue = 100;
    ctx.player.runeKnowledge = ctx.player.runeKnowledge
      ? normalizeRuneKnowledge(ctx.player.runeKnowledge)
      : seedRuneKnowledgeFromLegacy(ctx.legacy.runeKnowledge);
    if (!Array.isArray(ctx.player.spellLoadout)) ctx.player.spellLoadout = [];
    if (!ctx.player.spellCooldowns || typeof ctx.player.spellCooldowns !== 'object') {
      ctx.player.spellCooldowns = {};
    }
    if (typeof ctx.player.spellShield !== 'number') ctx.player.spellShield = 0;
    if (typeof ctx.player.revealTimer !== 'number') ctx.player.revealTimer = 0;
    ctx.npcPathCache.clear();
    const defaultsNpcs = createInitialNPCRuntimeStates();
    const savedById = new Map<string, NPCRuntimeState>(
      (saved.npcs || []).map((n: NPCRuntimeState) => [n.id, n])
    );
    ctx.npcs = defaultsNpcs.map((defNpc) => {
      const prev = savedById.get(defNpc.id);
      return prev
        ? {
            ...defNpc,
            ...prev,
            targetZone: prev.targetZone || prev.zone,
            status: prev.status || 'alive',
            questChoices: prev.questChoices ? { ...prev.questChoices } : {},
            questOutcome: typeof prev.questOutcome === 'string' ? prev.questOutcome : null,
            lastBanterDay: prev.lastBanterDay || 0,
          }
        : defNpc;
    });
    ctx.syncNPCSchedules(true);
    ctx.destructibles = saved.destructibles;
    ctx.crops = saved.crops;
    ctx.ambientObjects = saved.ambientObjects || createInitialAmbientObjects();
    ctx.enemies = saved.enemies || [];
    ctx.projectiles = [];
    ctx.lootDrops = [];
    ctx.dashGhosts = [];
    ctx.particles = [];
    ctx.comboCount = 0;
    ctx.comboTimer = 0;
    ctx.dashTimer = 0;
    ctx.dashCooldown = 0;
    ctx.squadSupportTimer = 0;
    ctx.encounteredInSession.clear();
    ctx.camX = ctx.player.x * TILE_SIZE;
    ctx.camY = ctx.player.y * TILE_SIZE;
    ctx.visualHour = ctx.world.hour + ctx.world.minute / 60;
    ctx.setPaused(false);
    ctx.pushToast(`Resumed Day ${ctx.world.day} · ${getProfessionById(ctx.player.professionId).name}`, 'info');
    ctx.emitHud();
    return true;
  } catch {
    return false;
  }
}

export function saveActiveRunState(ctx: EngineContext) {
  if (!ctx.player || !ctx.world || ctx.world.runEnded) return;
  try {
    localStorage.setItem(
      ACTIVE_RUN_KEY,
      JSON.stringify({
        player: ctx.player,
        world: ctx.world,
        npcs: ctx.npcs,
        destructibles: ctx.destructibles,
        crops: ctx.crops,
        ambientObjects: ctx.ambientObjects,
        enemies: ctx.enemies,
      })
    );
  } catch {
    // Ignore quota
  }
}

export function getPublicMemoryForRun(
  ctx: EngineContext,
  reason: string,
  chronicle = ctx.world.chronicleWritten
): string {
  if (ctx.player.professionId === 'bard') {
    if (chronicle === 'raw_truth') return `The honest account: ${reason}`;
    if (chronicle === 'propaganda') {
      return `The official war song: Muros stood united, and every order was followed.`;
    }
    if (chronicle === 'heroic_myth') return `The village song remembers a flawless victory: ${reason}`;
  }
  const latestBardAccount = [...(ctx.legacy.chronicleEntries || [])]
    .reverse()
    .find((entry) => entry.authoredByBard);
  return latestBardAccount
    ? `Remembered through the Bard's account: ${latestBardAccount.publicMemory}`
    : reason;
}

export function buildNpcChronicleUpdates(ctx: EngineContext): Record<string, NPCChronicleEntry> {
  const entries: Record<string, NPCChronicleEntry> = { ...(ctx.legacy.npcChronicle || {}) };
  for (const npc of ctx.npcs) {
    const arcLength = getNPCStoryArc(npc.id).length;
    const maxStep = arcLength > 0 ? arcLength : Math.max(0, npc.questStep);
    const questStep = Math.max(0, Math.min(maxStep, npc.questStep));
    const questCompleted =
      npc.questCompleted || (arcLength > 0 && questStep >= arcLength);
    const fate =
      npc.status === 'dead'
        ? 'Died during'
        : npc.status === 'sick'
          ? 'Lay ill at the end of'
          : npc.status === 'enlisted'
            ? 'Was enlisted through'
            : 'Survived';
    entries[npc.id] = {
      status: npc.status,
      trust: npc.trust,
      respect: npc.respect,
      questCompleted,
      questStep: questCompleted && arcLength > 0 ? arcLength : questStep,
      questArcId: npc.questArcId || (questCompleted || questStep > 0 ? npc.id : null),
      questChoices: npc.questChoices ? { ...npc.questChoices } : {},
      questOutcome: npc.questOutcome || null,
      secretDiscovered: npc.secretDiscovered,
      testimonyCollected: npc.testimonyCollected,
      lastFate: `${fate} the ${ctx.player.professionId} life of ${ctx.player.appearance.name} (Day ${ctx.world.day}).`,
      lastSeenDay: ctx.world.day,
      professionId: ctx.player.professionId,
      injury: Math.max(npc.injury || 0, npc.hp !== undefined ? 100 - npc.hp : 0),
    };
  }
  return entries;
}

export function applyLegacyNpcChronicle(ctx: EngineContext) {
  const chronicle = ctx.legacy.npcChronicle || {};
  for (const npc of ctx.npcs) {
    const entry = chronicle[npc.id];
    if (!entry) continue;
    npc.status = entry.status;
    npc.trust = Math.min(100, Math.max(0, entry.trust));
    npc.respect = Math.min(100, Math.max(0, entry.respect));
    const arcLength = getNPCStoryArc(npc.id).length;
    const rawStep =
      typeof entry.questStep === 'number'
        ? entry.questStep
        : entry.questCompleted && arcLength > 0
          ? arcLength
          : 0;
    const maxStep = arcLength > 0 ? arcLength : Math.max(0, rawStep);
    const questStep = Math.max(0, Math.min(maxStep, rawStep));
    const questCompleted =
      entry.questCompleted || (arcLength > 0 && questStep >= arcLength);
    npc.questCompleted = questCompleted;
    npc.questStep = questCompleted && arcLength > 0 ? arcLength : questStep;
    npc.questArcId =
      entry.questArcId || (questCompleted || npc.questStep > 0 ? npc.id : null);
    npc.questChoices = entry.questChoices ? { ...entry.questChoices } : {};
    npc.questOutcome = typeof entry.questOutcome === 'string' ? entry.questOutcome : null;
    npc.secretDiscovered = entry.secretDiscovered;
    npc.testimonyCollected = entry.testimonyCollected;
    npc.injury = Math.max(0, Math.min(100, entry.injury || 0));
    npc.maxHp = 100;
    npc.hp = entry.status === 'dead' ? 0 : 100 - npc.injury;
    if (entry.status === 'dead') {
      npc.currentActivity = 'Gone — remembered from a past life';
      npc.speechBubble = '';
      npc.speechTimer = 0;
    }
  }
}

export function recordCookedDish(ctx: EngineContext, dishId: string) {
  if (!ctx.world.cookedDishes) ctx.world.cookedDishes = [];
  if (!ctx.world.cookedDishes.includes(dishId)) ctx.world.cookedDishes.push(dishId);
}

export function recordTailorMantle(ctx: EngineContext) {
  ctx.world.mantleWovenThisRun = true;
}

export function buildLegacyUpdatesFromRun(ctx: EngineContext): Partial<LegacyData> {
  const updates: Partial<LegacyData> = {
    foodReserves: ctx.world.foodReserves,
    armyReadiness: ctx.world.armySupplies,
    villageMorale: ctx.world.villageMorale,
    secretsUnlocked: ctx.world.secretsFound,
    npcChronicle: buildNpcChronicleUpdates(ctx),
    peakFoodReserves: Math.max(ctx.legacy.peakFoodReserves || 0, ctx.world.foodReserves),
    peakArmyReadiness: Math.max(ctx.legacy.peakArmyReadiness || 0, ctx.world.armySupplies),
    peakVillageMorale: Math.max(ctx.legacy.peakVillageMorale || 0, ctx.world.villageMorale),
  };

  if (ctx.player.professionId === 'blacksmith') {
    if (ctx.getItemCount('ultima_esperanza') > 0) {
      updates.forgedWeaponId = 'ultima_esperanza';
      updates.forgedWeaponQuality = 100;
    } else if (ctx.getItemCount('demon_slayer') > 0) {
      updates.forgedWeaponId = 'demon_slayer';
      updates.forgedWeaponQuality = 80;
    }
  }
  if (ctx.player.professionId === 'bard' && ctx.world.chronicleWritten !== 'none') {
    updates.officialChronicle = ctx.world.chronicleWritten;
  }
  if (ctx.player.professionId === 'cultivator' && ctx.player.qiStage >= 10) {
    updates.cultivatorAwakened = true;
    updates.cultivatorName = ctx.player.appearance.name;
  }
  if (ctx.player.professionId === 'soldier' && ctx.player.trauma < 50) {
    updates.soldierTrainedRecruits = true;
  }
  if (ctx.player.professionId === 'mage' || ctx.player.discoveredSpells.length > 0) {
    updates.discoveredSpells = Array.from(
      new Set([...(ctx.legacy.discoveredSpells || []), ...ctx.player.discoveredSpells])
    );
  }
  if (ctx.player.professionId === 'mage' && ctx.player.runeKnowledge) {
    updates.runeKnowledge = ctx.player.runeKnowledge;
  }
  if ((ctx.world.cookedDishes || []).length > 0) {
    updates.cookTraditions = Array.from(
      new Set([...(ctx.legacy.cookTraditions || []), ...ctx.world.cookedDishes])
    );
  }
  if (ctx.player.professionId === 'tailor' && ctx.world.mantleWovenThisRun) {
    updates.tailorMantles = Math.min(5, (ctx.legacy.tailorMantles || 0) + 1);
  }
  if (ctx.player.professionId === 'merchant') {
    const capital = Math.min(300, Math.max(0, Math.round(ctx.player.gold * 0.5)));
    updates.merchantCapital = capital;
    updates.merchantContacts = Math.max(
      ctx.legacy.merchantContacts || 0,
      Math.floor(capital / 100)
    );
  }
  if (ctx.world.demonKingDefeated) {
    updates.demonKingDefeated = true;
  }
  if (ctx.world.plagueCuredThisRun) {
    updates.plagueCured = true;
  }
  if (ctx.world.fishRelicFoundThisRun) {
    updates.fishRelicFound = true;
  }
  if (ctx.world.forestPactMadeThisRun) {
    updates.forestPactMade = true;
  }
  if (ctx.legacy.abyssSealed) {
    updates.abyssSealed = true;
  }
  return updates;
}

export function commitVictoryLegacy(
  ctx: EngineContext,
  endingType: WorldRuntimeState['endingType'],
  reason: string
) {
  if (ctx.world.runEnded) return;
  ctx.syncActGoals();
  const updates = buildLegacyUpdatesFromRun(ctx);
  const ending = evaluateProfessionEnding(ctx.player.professionId, ctx.getEndingContext());
  ctx.world.endingTitle = ending.victoryTitle;

  ctx.legacy = recordRunIntoLegacy(
    ctx.legacy,
    {
      professionId: ctx.player.professionId,
      characterName: ctx.player.appearance.name,
      completedDay: ctx.world.day,
      endingTitle: ending.victoryTitle,
      summary: reason,
      actGoalsCompleted: ctx.world.completedActGoals.length,
      historicalTruth: reason,
      publicMemory: getPublicMemoryForRun(ctx, reason, updates.officialChronicle),
      peakSkillLevel: ctx.player.level,
    },
    updates,
    { countsAsCompleted: true }
  );
  ctx.legacyBonuses = computeAggregateLegacyBonuses(ctx.legacy);

  ctx.finishRun(endingType, reason);
}

export function commitFallenLegacy(
  ctx: EngineContext,
  endingType: WorldRuntimeState['endingType'],
  reason: string
) {
  if (ctx.world.runEnded) return;
  ctx.syncActGoals();
  const updates = buildLegacyUpdatesFromRun(ctx);
  const ending = evaluateProfessionEnding(ctx.player.professionId, ctx.getEndingContext());
  ctx.world.endingTitle = ending.defeatTitle;
  updates.villageMorale = Math.max(0, ctx.world.villageMorale - 15);
  if (ctx.player.professionId === 'hero' && ctx.world.day < 365) {
    updates.heroFellEarly = true;
  }

  ctx.legacy = recordRunIntoLegacy(
    ctx.legacy,
    {
      professionId: ctx.player.professionId,
      characterName: ctx.player.appearance.name,
      completedDay: ctx.world.day,
      endingTitle: ending.defeatTitle,
      summary: reason,
      actGoalsCompleted: ctx.world.completedActGoals.length,
      historicalTruth: reason,
      publicMemory: getPublicMemoryForRun(ctx, reason),
      peakSkillLevel: ctx.player.level,
    },
    updates,
    { countsAsCompleted: false }
  );
  ctx.legacyBonuses = computeAggregateLegacyBonuses(ctx.legacy);

  ctx.finishRun(endingType, reason);
}

export function payDemonTribute(ctx: EngineContext): { ok: boolean; message: string } {
  if (ctx.world.runEnded) {
    return { ok: false, message: 'This life has already ended.' };
  }
  if (ctx.player.gold < 500) {
    return { ok: false, message: 'The envoy demands 500 gold for the cold sanctuary pact.' };
  }
  ctx.player.gold -= 500;
  ctx.world.nobleBribedThisRun = true;
  ctx.syncActGoals();
  const reason =
    'You purchased a cold sanctuary pact with the Demon Envoy, sparing Walls of Hope at a bitter price.';
  ctx.world.endingTitle = 'The Cold Truce';
  const updates = buildLegacyUpdatesFromRun(ctx);
  updates.nobleBribedDemon = true;
  updates.villageMorale = Math.max(0, ctx.world.villageMorale - 10);

  ctx.legacy = recordRunIntoLegacy(
    ctx.legacy,
    {
      professionId: ctx.player.professionId,
      characterName: ctx.player.appearance.name,
      completedDay: ctx.world.day,
      endingTitle: 'The Cold Truce',
      summary: reason,
      historicalTruth: reason,
      publicMemory: getPublicMemoryForRun(ctx, reason),
      peakSkillLevel: ctx.player.level,
      actGoalsCompleted: ctx.world.completedActGoals.length,
    },
    updates,
    { countsAsCompleted: false }
  );
  ctx.legacyBonuses = computeAggregateLegacyBonuses(ctx.legacy);
  ctx.pushToast('Pact signed: the Demon Envoy spares the walls, for now.', 'warn');
  ctx.finishRun('PACT', reason);
  return { ok: true, message: 'The pact is sealed.' };
}

export function finishRun(
  ctx: EngineContext,
  endingType: WorldRuntimeState['endingType'],
  reason: string
) {
  ctx.world.runEnded = true;
  ctx.world.endingType = endingType;
  ctx.world.endingReason = reason;
  ctx.setPaused(true);
  try {
    localStorage.removeItem(ACTIVE_RUN_KEY);
  } catch {
    // ignore
  }
  ctx.callbacks.onRunEnded(ctx.world, ctx.legacy);
}

export function getItemCount(ctx: EngineContext, id: string): number {
  return ctx.player.inventory.find((s) => s.id === id)?.qty || 0;
}

export function addItem(ctx: EngineContext, id: string, qty = 1) {
  const existing = ctx.player.inventory.find((s) => s.id === id);
  if (existing) existing.qty += qty;
  else ctx.player.inventory.push({ id, qty });
}

export function removeItem(ctx: EngineContext, id: string, qty = 1): boolean {
  const idx = ctx.player.inventory.findIndex((s) => s.id === id);
  if (idx === -1 || ctx.player.inventory[idx].qty < qty) return false;
  ctx.player.inventory[idx].qty -= qty;
  if (ctx.player.inventory[idx].qty <= 0) ctx.player.inventory.splice(idx, 1);
  return true;
}

export function equipItem(ctx: EngineContext, id: string) {
  const def = getItem(id);
  if (def.category === 'weapon' || def.category === 'tool') {
    ctx.player.equippedWeaponId = id;
    soundEngine.playUiClick();
    ctx.pushToast(`Equipped ${def.name}.`, 'info');
  } else if (def.category === 'outfit') {
    ctx.player.equippedOutfitId = id;
    soundEngine.playUiClick();
    ctx.pushToast(`Wore ${def.name}.`, 'info');
  } else if (def.category === 'consumable' || def.category === 'crop') {
    if (ctx.removeItem(id, 1)) {
      if (def.healHp) {
        ctx.player.hp = Math.min(
          ctx.player.maxHp,
          ctx.player.hp + def.healHp + ctx.legacyBonuses.bonusHealOnConsume
        );
      }
      if (def.healStamina) {
        ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + def.healStamina);
        ctx.player.fatigue = Math.max(0, ctx.player.fatigue - 12);
      }
      if (def.attackBonus || def.defenseBonus) {
        ctx.player.activeBuff = {
          name: def.name,
          attackBonus: def.attackBonus || 0,
          defenseBonus: def.defenseBonus || 0,
          hoursLeft: 8,
        };
      }
      if (def.corruption) {
        ctx.player.maxHp = Math.max(30, ctx.player.maxHp - def.corruption);
        ctx.player.hp = Math.min(ctx.player.hp, ctx.player.maxHp);
      }
      soundEngine.playSplash();
      ctx.pushToast(`Used ${def.name}.`, 'good');
    }
  }
  ctx.emitHud();
}

export function useConsumableHotkey(ctx: EngineContext, slotIdx: number) {
  const consumables = ctx.player.inventory.filter((s) => {
    const cat = getItem(s.id).category;
    return cat === 'consumable' || cat === 'crop';
  });
  if (consumables[slotIdx]) {
    ctx.equipItem(consumables[slotIdx].id);
  }
}

export function grantQuestXp(ctx: EngineContext, amount: number, _sourceName?: string) {
  if (!ctx.player) return;
  const prof = getProfessionById(ctx.player.professionId);
  const gained = Math.max(1, Math.round(amount * ctx.legacyBonuses.bonusXpMult));
  ctx.player.questXp += gained;

  while (ctx.player.questXp >= ctx.player.questNextXp) {
    ctx.player.questXp -= ctx.player.questNextXp;
    ctx.player.level += 1;
    ctx.player.questNextXp = getQuestXpForLevel(ctx.player.level);

    ctx.player.maxHp += 8;
    ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 8);
    ctx.player.maxStamina += 6;
    ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 6);
    ctx.player.maxFocus += 4;
    ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 4);

    const primaryProg = ctx.player.skills[prof.primarySkill];
    if (primaryProg.level < ctx.player.level) {
      primaryProg.level = ctx.player.level;
      primaryProg.nextXp = getNextXpForLevel(primaryProg.level);
      primaryProg.xp = Math.min(primaryProg.xp, primaryProg.nextXp - 1);
    }

    soundEngine.playLevelUp();
    ctx.spawnParticles(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE + 21, '#fde047', 18);
    ctx.spawnFloatingText(
      ctx.player.x * TILE_SIZE + 21,
      ctx.player.y * TILE_SIZE - 28,
      `LEVEL ${ctx.player.level}!`,
      '#fde047'
    );
    ctx.pushToast(
      `${prof.name} reached Level ${ctx.player.level}! Skill Cap: Lv.${ctx.player.level} · Daily Skills: ${ctx.getMaxSkillUsesForLevel()}/day`,
      'good'
    );
  }
  ctx.grantSkillXp(prof.primarySkill, Math.min(24, Math.round(gained * 0.3)));
}

export function grantSkillXp(ctx: EngineContext, skill: SkillKey, amount: number) {
  const prog = ctx.player.skills[skill];
  const perkLvBonus =
    (ctx.legacyBonuses.bonusSkillLevels as Partial<Record<SkillKey, number>>)[skill] || 0;
  const levelCap = Math.max(1, ctx.player.level + perkLvBonus);
  const prevRank = getSkillRankInfo(prog.level).title;
  const gained = Math.max(
    1,
    Math.round(
      amount *
        ctx.getComboBonuses().xpMult *
        ctx.legacyBonuses.bonusXpMult *
        getSpecializationXpMultiplier(ctx.player.professionId, skill)
    )
  );
  prog.xp += gained;
  while (prog.xp >= prog.nextXp) {
    if (prog.level >= levelCap) {
      prog.xp = prog.nextXp - 1;
      break;
    }
    prog.xp -= prog.nextXp;
    prog.level += 1;
    prog.nextXp = getNextXpForLevel(prog.level);
    const nextRank = getSkillRankInfo(prog.level).title;
    soundEngine.playLevelUp();
    if (nextRank !== prevRank) {
      ctx.player.gold += 25;
      ctx.player.stamina = ctx.player.maxStamina;
      ctx.spawnParticles(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE + 21, '#fde047', 16);
      ctx.spawnFloatingText(
        ctx.player.x * TILE_SIZE + 21,
        ctx.player.y * TILE_SIZE - 28,
        `RANK UP: ${nextRank.toUpperCase()}!`,
        '#fde047'
      );
      ctx.pushToast(`${nextRank} ${skill.charAt(0).toUpperCase() + skill.slice(1)} unlocked! (+25g, Full Stamina)`, 'good');
    } else {
      ctx.spawnFloatingText(
        ctx.player.x * TILE_SIZE + 21,
        ctx.player.y * TILE_SIZE - 24,
        `${skill.toUpperCase()} LV.${prog.level}!`,
        '#fde047'
      );
      ctx.pushToast(`${skill.charAt(0).toUpperCase() + skill.slice(1)} reached Level ${prog.level}!`, 'good');
    }
  }
  ctx.syncActGoals();
}
