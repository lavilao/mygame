import { soundEngine, SurfaceType, tileToSurfaceType } from '../audio/soundEngine';
import { getItem } from '../data/itemsAndRecipes';
import {
  createInitialAmbientObjects,
  createInitialCropPlots,
  createInitialDestructibles,
  WORLD_MAPS,
} from '../data/maps';
import {
  createInitialNPCRuntimeStates,
  getNPCDef,
  isOpportunityMatch,
  NPCS,
  resolveNPCScheduleEntry,
} from '../data/npcs';
import { getProfessionById } from '../data/professions';
import { evaluateProfessionEnding } from '../data/professionEndings';
import {
  evaluateProfessionActProgression,
  PROFESSION_ACT_GOALS,
} from '../data/professionActGoals';
import {
  evaluateNPCStoryStep,
  EvaluatedNPCStoryStep,
  getNPCStoryArc,
  NPCStoryConsequences,
} from '../data/npcStoryArcs';
import { getSpecializationXpMultiplier } from '../data/professionIdentity';
import {
  computeSquadCombatModifiers,
  createInitialSoldierSquad,
  getMaxSquadSize,
  SQUAD_FORMATIONS,
  SQUAD_ORDERS,
  SQUAD_ROLE_DEFS,
} from '../data/soldierSquad';
import {
  BestiaryDef,
  getBestiaryDef,
  isWeaknessHit,
  pickMonsterPoolForZone,
} from '../data/bestiary';
import { getTownEventForDay } from '../data/calendarEvents';
import { TASK_BOARD_QUESTS } from '../data/taskBoard';
import {
  getRuneDef,
  getRuneFamily,
  getPairFamilyLabel,
  getRunePairKey,
  getRuneResonance,
  getRuneResonanceById,
  RUNES,
} from '../data/runes';
import {
  applyExperimentToKnowledge,
  estimateExperimentStability,
  getExperimentCost,
  getKnownSpellIds,
  getPairKnowledge,
  getSpellQuality,
  resolveRuneExperiment,
  seedRuneKnowledgeFromLegacy,
  spendRuneInsight as spendInsightOnRunes,
  normalizeRuneKnowledge,
  type RuneInsightSpend,
} from '../systems/runeExperimentation';
import { computeAggregateLegacyBonuses } from '../data/legacyPerks';
import {
  EvaluatedJobClimax,
  JOB_CLIMAXES,
  evaluateJobClimax,
} from '../data/jobClimaxes';
import {
  describeActiveLegacyModifiers,
  loadLegacy,
  logBestiaryEvent,
  recordRunIntoLegacy,
  saveLegacy,
} from '../systems/legacy';
import { getNextXpForLevel, getQuestXpForLevel, getSkillRankInfo } from '../systems/ranks';
import {
  ActivePanelType,
  AmbientObject,
  CharacterAppearance,
  CropPlot,
  DashGhost,
  DestructibleNode,
  EnemyEntity,
  EnemyKind,
  ExperimentMode,
  FloatingText,
  HUDSnapshot,
  InvasionPhase,
  LegacyData,
  NPCChronicleEntry,
  NPCHudSummary,
  NPCOpportunityDef,
  NPCRuntimeState,
  Particle,
  PlayerRuntimeState,
  ProfessionId,
  ProjectileEntity,
  RuneExperimentResult,
  RuneId,
  RuneKnowledge,
  RuneResonance,
  SkillKey,
  SkillProgress,
  SquadFormation,
  SquadOrderId,
  SquadRole,
  TaskBoardQuest,
  TileKind,
  TownEventDef,
  WeatherType,
  WorldLootDrop,
  WorldRuntimeState,
  ZoneId,
} from '../types';
import { renderGameWorld, TILE_SIZE } from './worldRenderer';

const ACTIVE_RUN_KEY = 'walls_of_hope_active_run_v1';

const ALL_SKILL_KEYS: SkillKey[] = [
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

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HUDSnapshot) => void;
  onOpenPanel: (panel: ActivePanelType, contextId?: string) => void;
  onRunEnded: (world: WorldRuntimeState, legacy: LegacyData) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsedSec = 0;
  private paused = false;

  private heldKeys = new Set<string>();
  private callbacks: EngineCallbacks;

  public legacy: LegacyData;
  public player!: PlayerRuntimeState;
  public world!: WorldRuntimeState;
  public npcs: NPCRuntimeState[] = [];
  public destructibles: DestructibleNode[] = [];
  public crops: CropPlot[] = [];
  public ambientObjects: AmbientObject[] = [];
  public enemies: EnemyEntity[] = [];

  private particles: Particle[] = [];
  private projectiles: ProjectileEntity[] = [];
  private lootDrops: WorldLootDrop[] = [];
  private dashGhosts: DashGhost[] = [];
  private floatingTexts: FloatingText[] = [];
  private toasts: { id: number; text: string; tone: 'info' | 'warn' | 'good' | 'danger'; ttl: number }[] = [];
  private nextId = 1;

  private camX = 0;
  private camY = 0;
  private shakeMag = 0;
  private hitstopTimer = 0;
  private stepSoundTimer = 0;
  private hudSyncTimer = 0;
  private minuteAccumulator = 0;
  private visualHour = 7;
  private nearbyPrompt: string | null = null;

  private dashTimer = 0;
  private dashCooldown = 0;
  private dashVx = 0;
  private dashVy = 0;
  private dashGhostAccum = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private readonly comboMaxTimer = 5.5;
  private encounteredInSession = new Set<string>();
  private legacyBonuses = computeAggregateLegacyBonuses(loadLegacy());
  private npcPathCache = new Map<string, { sig: string; steps: Array<{ x: number; y: number }> }>();
  private syncingActGoals = false;
  private squadSupportTimer = 0;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.legacy = loadLegacy();
    this.legacyBonuses = computeAggregateLegacyBonuses(this.legacy);
  }

  public attachCanvas(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resizeCanvas();
  }

  public resizeCanvas() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public hasSavedRun(): boolean {
    try {
      return !!localStorage.getItem(ACTIVE_RUN_KEY);
    } catch {
      return false;
    }
  }

  public startNewRun(professionId: ProfessionId, appearance: CharacterAppearance) {
    this.legacy = loadLegacy();
    this.legacyBonuses = computeAggregateLegacyBonuses(this.legacy);
    const prof = getProfessionById(professionId);

    const startLevel = 1;
    const skills = {} as Record<SkillKey, SkillProgress>;
    for (const k of ALL_SKILL_KEYS) {
      const perkLvBonus =
        (this.legacyBonuses.bonusSkillLevels as Partial<Record<SkillKey, number>>)[k] || 0;
      const startLv = startLevel + perkLvBonus;
      skills[k] = { level: startLv, xp: 0, nextXp: getNextXpForLevel(startLv) };
    }

    const inventory = [{ id: prof.startingToolId, qty: 1 }];
    let equippedWeaponId = prof.startingToolId;
    let equippedOutfitId = 'peasant_tunic';
    let startGold =
      (professionId === 'merchant' ? 140 : professionId === 'noble' ? 120 : 45) +
      this.legacyBonuses.bonusGold;
    // Merchant legacy: inherited house capital backs the next purse once, at run start.
    const inheritedCapital = Math.min(120, Math.round((this.legacy.merchantCapital || 0) * 0.5));
    startGold += inheritedCapital;

    // Starting class supplies for immediate cozy loop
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

    // Apply Legacy Cross-Run Effects!
    if (professionId === 'hero' && this.legacy.forgedWeaponId) {
      inventory.push({ id: this.legacy.forgedWeaponId, qty: 1 });
      equippedWeaponId = this.legacy.forgedWeaponId;
    }
    if (this.legacy.officialChronicle === 'raw_truth') {
      startGold += 25;
    }
    if (this.legacy.cultivatorAwakened && professionId === 'hero') {
      inventory.push({ id: 'plague_panacea', qty: 1 });
    }
    // Fisher legacy: the Sleepless Leviathan-Fry is stocked for future anglers and alchemists.
    if (
      this.legacy.fishRelicFound &&
      (professionId === 'fisher' || professionId === 'alchemist')
    ) {
      inventory.push({ id: 'sleepless_fish', qty: 1 });
    }

    // Knowledge legacy: spells discovered by past Mages are remembered.
    const legacySpells = this.legacy.discoveredSpells || [];
    if (professionId === 'hero' && legacySpells.length > 0) {
      // Future Heroes inherit the research as permanent focus and known formulas.
    }

    // Cook legacy: feast traditions feed the village from day one.
    const cookTraditions = this.legacy.cookTraditions || [];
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

    // Tailor legacy: the signature mantle clothes future Heroes.
    if (professionId === 'hero' && this.legacy.tailorMantles > 0) {
      inventory.push({ id: 'unbroken_mantle', qty: 1 });
      equippedOutfitId = 'unbroken_mantle';
    }

    // Carried world state: the real end state of the last life, never a best-ever floor.
    let carriedMorale = Math.min(100, Math.max(0, this.legacy.villageMorale));
    let carriedSupplies = Math.min(100, Math.max(0, this.legacy.armyReadiness));
    const carriedFood = Math.min(100, Math.max(0, this.legacy.foodReserves));

    if (this.legacy.soldierTrainedRecruits) carriedSupplies += 10;
    if (this.legacy.plagueCured) carriedMorale += 4;
    if (this.legacy.demonKingDefeated) carriedSupplies += 6;
    if (professionId === 'hero' && legacySpells.length > 0) {
      carriedMorale += Math.min(6, legacySpells.length * 2);
    }
    if (cookTraditions.length > 0) carriedMorale += Math.min(9, cookTraditions.length * 3);
    if (professionId === 'hero' && this.legacy.tailorMantles > 0) {
      carriedMorale += Math.min(6, this.legacy.tailorMantles * 2);
    }
    if (this.legacy.nobleBribedDemon) {
      carriedMorale -= 12;
      carriedSupplies -= 8;
      startGold += 30;
    }
    if (this.legacy.heroFellEarly) carriedMorale -= 6;

    const baseMorale = Math.min(
      100,
      Math.max(0, carriedMorale + this.legacyBonuses.bonusMoraleAndArmy)
    );

    const baseSupplies = Math.min(
      100,
      Math.max(0, carriedSupplies + this.legacyBonuses.bonusMoraleAndArmy)
    );
    const marketMult =
      carriedFood < 25 ? 1.6 : carriedFood < 45 ? 1.2 : carriedFood >= 75 ? 0.85 : 1.0;
    const carriedThreat = Math.min(
      80,
      Math.max(
        4,
        10 -
          (this.legacy.demonKingDefeated ? 6 : 0) -
          (this.legacy.nobleBribedDemon ? 4 : 0) +
          (this.legacy.heroFellEarly ? 6 : 0)
      )
    );

    const startMaxHp = prof.baseStats.maxHp + this.legacyBonuses.bonusMaxHp;
    const startMaxStamina = prof.baseStats.maxStamina + this.legacyBonuses.bonusMaxStamina;
    const arcaneFocusBonus = professionId === 'hero' ? Math.min(18, legacySpells.length * 6) : 0;
    const startMaxFocus =
      prof.baseStats.maxFocus + this.legacyBonuses.bonusMaxFocus + arcaneFocusBonus;

    const starterBuff =
      professionId === 'hero' && this.legacy.forgedWeaponId && this.legacy.forgedWeaponQuality >= 80
        ? {
            name: this.legacy.forgedWeaponQuality >= 95 ? 'Masterwork Edge' : 'Tempered Edge',
            attackBonus: this.legacy.forgedWeaponQuality >= 95 ? 6 : 4,
            defenseBonus: this.legacy.forgedWeaponQuality >= 95 ? 3 : 2,
            hoursLeft: this.legacy.forgedWeaponQuality >= 95 ? 16 : 12,
          }
        : null;

    this.player = {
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
      qiStage: this.legacyBonuses.bonusQiStage,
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
          ? seedRuneKnowledgeFromLegacy(this.legacy.runeKnowledge)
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

    for (const starter of this.legacyBonuses.starterItems) {
      this.addItem(starter.id, starter.qty);
    }

    const initialWeather = this.computeWeatherForTime(1, 7, 1);
    this.world = {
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
      secretsFound: [...this.legacy.secretsUnlocked],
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

    this.npcPathCache.clear();
    this.npcs = createInitialNPCRuntimeStates();
    this.applyLegacyNpcChronicle();
    this.syncNPCSchedules(true);
    this.destructibles = createInitialDestructibles();
    this.crops = createInitialCropPlots();
    this.ambientObjects = createInitialAmbientObjects();
    this.enemies = [];
    this.spawnEnemiesForPhase(1);
    this.particles = [];
    this.projectiles = [];
    this.lootDrops = [];
    this.dashGhosts = [];
    this.floatingTexts = [];
    this.toasts = [];
    this.comboCount = 0;
    this.comboTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.squadSupportTimer = 0;
    this.encounteredInSession.clear();

    this.camX = this.player.x * TILE_SIZE;
    this.camY = this.player.y * TILE_SIZE;
    this.visualHour = this.world.hour + this.world.minute / 60;
    this.paused = false;

    this.pushToast(`Day 1 · Began life as ${prof.name} in ${WORLD_MAPS[prof.startZone].name}.`, 'good');
    if (this.legacyBonuses.unlockedCount > 0) {
      this.pushToast(
        `${this.legacyBonuses.unlockedCount} Legacy ${this.legacyBonuses.unlockedCount === 1 ? 'Perk' : 'Perks'} active from past lives.`,
        'good'
      );
    }
    const legacyNotes = describeActiveLegacyModifiers(this.legacy);
    if (legacyNotes.length > 0) {
      this.pushToast(legacyNotes[0], 'info');
    }
    if (legacyNotes.length > 1) {
      this.pushToast(legacyNotes[1], 'info');
    }

    this.saveActiveRun();
    this.emitHud();
  }

  public loadSavedRun(): boolean {
    try {
      const raw = localStorage.getItem(ACTIVE_RUN_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      this.legacy = loadLegacy();
      this.legacyBonuses = computeAggregateLegacyBonuses(this.legacy);
      this.player = saved.player;
      this.world = saved.world;
      if (!this.world.weather) {
        this.world.weather = this.computeWeatherForTime(this.world.day, this.world.hour, this.world.phase);
      }
      if (typeof this.world.weatherIntensity !== 'number') {
        this.world.weatherIntensity = this.world.weather === 'clear' ? 0 : 0.7;
      }
      if (!Array.isArray(this.world.acceptedTaskIds)) this.world.acceptedTaskIds = [];
      if (!Array.isArray(this.world.completedTaskIds)) this.world.completedTaskIds = [];
      if (!Array.isArray(this.world.claimedOpportunityKeys)) this.world.claimedOpportunityKeys = [];
      if (!Array.isArray(this.world.cookedDishes)) this.world.cookedDishes = [];
      if (typeof this.world.mantleWovenThisRun !== 'boolean') this.world.mantleWovenThisRun = false;
      if (typeof this.world.demonsSlainThisRun !== 'number') this.world.demonsSlainThisRun = 0;
      if (typeof this.world.eventResolvedDay !== 'number') this.world.eventResolvedDay = 0;
      if (typeof this.world.incursionEnemiesRemaining !== 'number') {
        this.world.incursionEnemiesRemaining = 0;
      }
      if (typeof this.world.restsUsedToday !== 'number') this.world.restsUsedToday = 0;
      if (typeof this.world.skillUsesToday !== 'number') this.world.skillUsesToday = 0;
      if (typeof this.world.lastDecreeDay !== 'number') this.world.lastDecreeDay = 0;
      if (typeof this.world.lastPerformDay !== 'number') this.world.lastPerformDay = 0;
      if (typeof this.world.dailyTradeXp !== 'number') this.world.dailyTradeXp = 0;
      if (!Array.isArray(this.world.dailyContractsClaimedToday)) this.world.dailyContractsClaimedToday = [];
      if (typeof this.world.lastWellHourStamp !== 'number') this.world.lastWellHourStamp = -99;
      if (!this.world.zoneLastEnemyDay) this.world.zoneLastEnemyDay = { forest: this.world.day, mine: this.world.day };
      if (typeof this.world.plagueCuredThisRun !== 'boolean') this.world.plagueCuredThisRun = false;
      if (typeof this.world.fishRelicFoundThisRun !== 'boolean') this.world.fishRelicFoundThisRun = false;
      if (typeof this.world.forestPactMadeThisRun !== 'boolean') this.world.forestPactMadeThisRun = false;
      if (typeof this.world.forgeOverdriveActive !== 'boolean') this.world.forgeOverdriveActive = false;
      if (typeof this.world.climaxCompletedThisRun !== 'boolean') this.world.climaxCompletedThisRun = false;
      if (typeof this.world.plagueActiveCount !== 'number') this.world.plagueActiveCount = 0;
      if (typeof this.world.eclipseFissuresSealed !== 'number') this.world.eclipseFissuresSealed = 0;
      if (!Array.isArray(this.world.completedActGoals)) this.world.completedActGoals = [];
      if (!Array.isArray(this.world.forgedItemsThisRun)) this.world.forgedItemsThisRun = [];
      if (typeof this.world.cropsHarvestedThisRun !== 'number') this.world.cropsHarvestedThisRun = 0;
      if (typeof this.world.goodsShippedThisRun !== 'number') this.world.goodsShippedThisRun = 0;
      if (typeof this.world.harvestedDemonRootThisRun !== 'boolean') this.world.harvestedDemonRootThisRun = false;
      if (typeof this.world.marketTradesThisRun !== 'number') this.world.marketTradesThisRun = 0;
      if (!Array.isArray(this.world.potionsBrewedThisRun)) this.world.potionsBrewedThisRun = [];
      if (!Array.isArray(this.world.outfitsSewnThisRun)) this.world.outfitsSewnThisRun = [];
      if (typeof this.world.fishCaughtThisRun !== 'number') this.world.fishCaughtThisRun = 0;
      if (typeof this.world.treesFelledThisRun !== 'number') this.world.treesFelledThisRun = 0;
      if (typeof this.world.oresMinedThisRun !== 'number') this.world.oresMinedThisRun = 0;
      if (typeof this.world.nobleBribedThisRun !== 'boolean') this.world.nobleBribedThisRun = false;
      if (this.player.professionId === 'soldier') {
        if (!this.world.soldierSquad || !Array.isArray(this.world.soldierSquad.members)) {
          this.world.soldierSquad = createInitialSoldierSquad();
        } else {
          const sq = this.world.soldierSquad;
          sq.formation = sq.formation === 'wedge' || sq.formation === 'skirmish' ? sq.formation : 'phalanx';
          sq.readiness = typeof sq.readiness === 'number' ? Math.max(0, Math.min(100, sq.readiness)) : 100;
          sq.lastOrderDay = typeof sq.lastOrderDay === 'number' ? sq.lastOrderDay : 0;
          sq.lastOrderId = sq.lastOrderId ?? null;
          sq.ordersIssuedCount = typeof sq.ordersIssuedCount === 'number' ? sq.ordersIssuedCount : 0;
        }
      } else {
        this.world.soldierSquad = undefined;
      }
      if (typeof this.world.endingTitle !== 'string') this.world.endingTitle = '';
      if (typeof this.player.cheatCooldownSec !== 'number') this.player.cheatCooldownSec = 0;
      if (typeof this.player.level !== 'number') {
        const primary = getProfessionById(this.player.professionId).primarySkill;
        this.player.level = Math.max(1, this.player.skills[primary]?.level || 1);
      }
      if (typeof this.player.questXp !== 'number') this.player.questXp = 0;
      if (typeof this.player.questNextXp !== 'number') {
        this.player.questNextXp = getQuestXpForLevel(this.player.level);
      }
      if (typeof this.player.questsCompletedCount !== 'number') {
        this.player.questsCompletedCount = this.world.completedTaskIds?.length || 0;
      }
      if (typeof this.player.fatigue !== 'number') this.player.fatigue = 0;
      if (typeof this.player.maxFatigue !== 'number') this.player.maxFatigue = 100;
      this.player.runeKnowledge = this.player.runeKnowledge
        ? normalizeRuneKnowledge(this.player.runeKnowledge)
        : seedRuneKnowledgeFromLegacy(this.legacy.runeKnowledge);
      if (!Array.isArray(this.player.spellLoadout)) this.player.spellLoadout = [];
      if (!this.player.spellCooldowns || typeof this.player.spellCooldowns !== 'object') {
        this.player.spellCooldowns = {};
      }
      if (typeof this.player.spellShield !== 'number') this.player.spellShield = 0;
      if (typeof this.player.revealTimer !== 'number') this.player.revealTimer = 0;
      this.npcPathCache.clear();
      const defaultsNpcs = createInitialNPCRuntimeStates();
      const savedById = new Map<string, NPCRuntimeState>(
        (saved.npcs || []).map((n: NPCRuntimeState) => [n.id, n])
      );
      this.npcs = defaultsNpcs.map((defNpc) => {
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
      this.syncNPCSchedules(true);
      this.destructibles = saved.destructibles;
      this.crops = saved.crops;
      this.ambientObjects = saved.ambientObjects || createInitialAmbientObjects();
      this.enemies = saved.enemies || [];
      this.projectiles = [];
      this.lootDrops = [];
      this.dashGhosts = [];
      this.particles = [];
      this.comboCount = 0;
      this.comboTimer = 0;
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.squadSupportTimer = 0;
      this.encounteredInSession.clear();
      this.camX = this.player.x * TILE_SIZE;
      this.camY = this.player.y * TILE_SIZE;
      this.visualHour = this.world.hour + this.world.minute / 60;
      this.paused = false;
      this.pushToast(`Resumed Day ${this.world.day} · ${getProfessionById(this.player.professionId).name}`, 'info');
      this.emitHud();
      return true;
    } catch {
      return false;
    }
  }

  public saveActiveRun() {
    if (!this.player || !this.world || this.world.runEnded) return;
    try {
      localStorage.setItem(
        ACTIVE_RUN_KEY,
        JSON.stringify({
          player: this.player,
          world: this.world,
          npcs: this.npcs,
          destructibles: this.destructibles,
          crops: this.crops,
          ambientObjects: this.ambientObjects,
          enemies: this.enemies,
        })
      );
    } catch {
      // Ignore quota
    }
  }

  public startLoop() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public stepSimulation(dt: number) {
    this.update(Math.min(Math.max(dt, 0), 0.05));
  }

  public setPaused(val: boolean) {
    this.paused = val;
    if (val) this.heldKeys.clear();
  }

  public clearHeldKeys() {
    this.heldKeys.clear();
  }

  public handleKeyDown(key: string) {
    const k = key.toLowerCase();
    const wasHeld = this.heldKeys.has(k);
    this.heldKeys.add(k);

    if (this.paused || !this.player || this.world.runEnded) return;

    if (!wasHeld) {
      if (k === ' ' || k === 'e') {
        this.performPrimaryAction();
      } else if (k === 'shift') {
        this.performDash();
      } else if (k === 'f') {
        this.activateCheatSkill();
      } else if (k === 't') {
        this.restField();
      } else if (k === 'v') {
        this.player.asciiVision = !this.player.asciiVision;
        soundEngine.playUiClick();
        this.pushToast(
          this.player.asciiVision ? 'ASCII Chronicle Vision enabled.' : 'Painted 2D Vision restored.',
          'info'
        );
        this.emitHud();
      } else if (k === 'j' || k === 'm') {
        this.callbacks.onOpenPanel('JOURNAL_MAP');
      } else if (k === 'b') {
        this.callbacks.onOpenPanel('TASK_BOARD');
      } else if (k === 'g' && this.player.professionId === 'soldier') {
        this.callbacks.onOpenPanel('SOLDIER_SQUAD');
      } else if (k === '1' || k === '2' || k === '3' || k === '4') {
        this.useConsumableHotkey(parseInt(k, 10) - 1);
      } else if (k === '5' || k === '6' || k === '7') {
        this.castSpellSlot(parseInt(k, 10) - 5);
      }
    }
  }

  public handleKeyUp(key: string) {
    this.heldKeys.delete(key.toLowerCase());
  }

  public handleCanvasClick(clientX: number, clientY: number) {
    if (this.paused || !this.canvas || !this.player || this.world.runEnded) return;
    const rect = this.canvas.getBoundingClientRect();
    const screenX = clientX - rect.left;
    const screenY = clientY - rect.top;
    const worldX = screenX - rect.width / 2 + this.camX;
    const worldY = screenY - rect.height / 2 + this.camY;
    const dx = worldX - (this.player.x * TILE_SIZE + TILE_SIZE / 2);
    const dy = worldY - (this.player.y * TILE_SIZE + TILE_SIZE / 2);
    if (Math.abs(dx) > Math.abs(dy)) {
      this.player.facing = dx > 0 ? 'right' : 'left';
    } else {
      this.player.facing = dy > 0 ? 'down' : 'up';
    }
    this.performPrimaryAction();
  }

  private update(dt: number) {
    this.elapsedSec += dt;
    if (this.paused || !this.player || this.world.runEnded) return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Decay timers
    if (this.player.attackSwingTimer > 0) this.player.attackSwingTimer -= dt;
    if (this.player.invulnTimer > 0) this.player.invulnTimer -= dt;
    if (this.player.hitFlash > 0) this.player.hitFlash -= dt;
    if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 28);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if ((this.player.cheatCooldownSec ?? 0) > 0) {
      this.player.cheatCooldownSec = Math.max(0, (this.player.cheatCooldownSec ?? 0) - dt);
    }
    for (const [spellId, remaining] of Object.entries(this.player.spellCooldowns || {})) {
      if (remaining > 0) {
        this.player.spellCooldowns[spellId] = Math.max(0, remaining - dt);
      }
    }
    if (this.player.revealTimer > 0) {
      this.player.revealTimer = Math.max(0, this.player.revealTimer - dt);
    }

    if (this.comboCount > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.comboTimer = 0;
      }
    }

    // 1. Player Movement (Dash override or smooth directional stride)
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const nextX = this.player.x + this.dashVx * dt;
      const nextY = this.player.y + this.dashVy * dt;
      if (this.isPositionWalkable(this.player.zone, nextX, this.player.y)) {
        this.player.x = nextX;
      }
      if (this.isPositionWalkable(this.player.zone, this.player.x, nextY)) {
        this.player.y = nextY;
      }
      this.dashGhostAccum -= dt;
      if (this.dashGhostAccum <= 0) {
        this.dashGhostAccum = 0.032;
        const prof = getProfessionById(this.player.professionId);
        this.dashGhosts.push({
          x: this.player.x,
          y: this.player.y,
          color: this.comboCount >= 6 ? '#fde047' : prof.accentColor,
          life: 0.22,
          maxLife: 0.22,
        });
      }
      this.checkPortals();
    } else {
      let moveX = 0;
      let moveY = 0;
      if (this.heldKeys.has('w') || this.heldKeys.has('arrowup')) moveY -= 1;
      if (this.heldKeys.has('s') || this.heldKeys.has('arrowdown')) moveY += 1;
      if (this.heldKeys.has('a') || this.heldKeys.has('arrowleft')) moveX -= 1;
      if (this.heldKeys.has('d') || this.heldKeys.has('arrowright')) moveX += 1;

      if (moveX !== 0 || moveY !== 0) {
        const len = Math.hypot(moveX, moveY);
        moveX /= len;
        moveY /= len;

        if (Math.abs(moveX) > Math.abs(moveY)) {
          this.player.facing = moveX > 0 ? 'right' : 'left';
        } else {
          this.player.facing = moveY > 0 ? 'down' : 'up';
        }

        const rankBonus = getSkillRankInfo(this.player.level).powerBonus;
        const comboBonus = this.getComboBonuses();
        const fatigueSpeedMult = this.player.fatigue >= 70 ? 0.85 : 1.0;
        const baseSpeed = (this.player.isStealthed ? 7.8 : 5.1) * (1 + rankBonus * 0.015);
        const squadSpeedMult = this.getActiveSoldierSquadModifiers().speedMult;
        const speed =
          baseSpeed *
          this.getWeatherSpeedMultiplier() *
          comboBonus.speedMult *
          fatigueSpeedMult *
          squadSpeedMult *
          this.legacyBonuses.bonusSpeedMult;
        const nextX = this.player.x + moveX * speed * dt;
        const nextY = this.player.y + moveY * speed * dt;

        if (this.isPositionWalkable(this.player.zone, nextX, this.player.y)) {
          this.player.x = nextX;
        }
        if (this.isPositionWalkable(this.player.zone, this.player.x, nextY)) {
          this.player.y = nextY;
        }

        this.player.walkFrame += dt * 16;
        const surface = this.getPlayerSurface();
        soundEngine.updateSurface(surface);

        this.stepSoundTimer -= dt;
        if (this.stepSoundTimer <= 0) {
          soundEngine.playSurfaceStep(surface, { stealthed: this.player.isStealthed });
          this.stepSoundTimer = (this.player.isStealthed ? 0.21 : 0.27) / comboBonus.speedMult;

          // Subtle surface-matched footprint dust/droplet particle
          if (!this.player.isStealthed && surface !== 'stone' && surface !== 'wood') {
            const stepCol =
              surface === 'wet_soil' || surface === 'water' ? '#38bdf8' :
              surface === 'abyss' ? '#c084fc' :
              surface === 'grass' ? '#4ade80' :
              surface === 'soil' ? '#78350f' : '#d6b68c';
            this.particles.push({
              x: this.player.x * TILE_SIZE + 21 + (Math.random() - 0.5) * 8,
              y: this.player.y * TILE_SIZE + 34,
              vx: -moveX * 14 + (Math.random() - 0.5) * 10,
              vy: -8 - Math.random() * 6,
              size: 2.5,
              color: stepCol,
              life: 0.28,
              maxLife: 0.28,
            });
          }
        }

        this.checkPortals();
      }
    }

    // 2. Camera smooth follow
    const targetCamX = this.player.x * TILE_SIZE + TILE_SIZE / 2;
    const targetCamY = this.player.y * TILE_SIZE + TILE_SIZE / 2;
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 10);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 10);

    // 3. Time Progression (~1 game hour every 12 real seconds)
    this.minuteAccumulator += dt * 5;
    if (this.minuteAccumulator >= 1) {
      const mins = Math.floor(this.minuteAccumulator);
      this.minuteAccumulator -= mins;
      this.advanceMinutes(mins);
    }

    // Smooth visual day-night hour interpolation (glides smoothly across continuous time & rests)
    const targetHour = (this.world.hour + (this.world.minute + this.minuteAccumulator) / 60) % 24;
    const forwardDelta = (targetHour - this.visualHour + 24) % 24;
    if (forwardDelta > 0.0005) {
      const step = forwardDelta > 18
        ? Math.min(forwardDelta, dt * 20)
        : Math.min(forwardDelta, Math.max(forwardDelta * dt * 4.5, dt * 0.25));
      this.visualHour = (this.visualHour + step) % 24;
    }

    // Smooth weather intensity interpolation (fades out indoors, builds smoothly outdoors)
    const targetWeatherIntensity = this.getTargetWeatherIntensity();
    this.world.weatherIntensity += (targetWeatherIntensity - this.world.weatherIntensity) * Math.min(1, dt * 1.4);

    // Passive stamina recovery scaled by weather & current day (blocked when exhausted >= 95)
    if (
      this.player.stamina < this.player.maxStamina &&
      this.player.fatigue < 95 &&
      this.dashTimer <= 0 &&
      this.player.attackSwingTimer <= 0
    ) {
      const isMovingNow =
        this.heldKeys.has('w') ||
        this.heldKeys.has('a') ||
        this.heldKeys.has('s') ||
        this.heldKeys.has('d') ||
        this.heldKeys.has('arrowup') ||
        this.heldKeys.has('arrowdown') ||
        this.heldKeys.has('arrowleft') ||
        this.heldKeys.has('arrowright');
      const basePerSec = isMovingNow
        ? this.player.fatigue >= 70
          ? 0
          : 0.45
        : this.player.fatigue >= 70
          ? 0.65
          : 1.8;
      if (basePerSec > 0) {
        const recMult = this.getWeatherStaminaRecoveryMultiplier();
        this.player.stamina = Math.min(
          this.player.maxStamina,
          this.player.stamina + basePerSec * recMult * dt
        );
      }
    }

    // 4. Dynamic NPC movement & multi-zone portal commuting
    this.updateNPCMovement(dt);

    // 5. Enemies (in current zone)
    this.updateEnemies(dt);

    // 5a. Soldier Squad autonomous tactical fire
    this.updateSoldierSquadSupport(dt);

    // 5b. Projectiles
    this.updateProjectiles(dt);

    // 5c. Interactive Ambient Objects (proximity + gentle decay)
    this.updateAmbientObjects(dt);

    // 6. Destructible hit flash decay & Magnetic Loot Drops
    for (const d of this.destructibles) {
      if (d.hitFlash > 0) d.hitFlash -= dt;
    }

    this.updateLootDrops(dt);

    for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
      this.dashGhosts[i].life -= dt;
      if (this.dashGhosts[i].life <= 0) this.dashGhosts.splice(i, 1);
    }

    // 7. Particles & Floating Texts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      this.toasts[i].ttl -= dt;
      if (this.toasts[i].ttl <= 0) this.toasts.splice(i, 1);
    }

    // 8. Ambient atmosphere particles (fireflies/pollen in Phase 1-2 outdoors, embers in Phase 3-4)
    const curMap = WORLD_MAPS[this.player.zone];
    if (this.world.phase >= 3 && Math.random() < (this.world.phase === 4 ? 0.3 : 0.12)) {
      this.particles.push({
        x: this.camX + (Math.random() - 0.5) * 800,
        y: this.camY + (Math.random() - 0.5) * 500,
        vx: -18 - Math.random() * 20,
        vy: -14 - Math.random() * 18,
        size: 3,
        color: this.world.phase === 4 ? '#f43f5e' : '#fb923c',
        life: 1.8,
        maxLife: 1.8,
      });
    } else if (!curMap.isIndoor && this.world.phase <= 2 && Math.random() < 0.08) {
      const isNight = this.world.hour >= 19 || this.world.hour < 5;
      this.particles.push({
        x: this.camX + (Math.random() - 0.5) * 760,
        y: this.camY + (Math.random() - 0.5) * 480,
        vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 8,
        size: isNight ? 3 : 2,
        color: isNight ? '#fef08a' : '#bbf7d0',
        life: 2.2,
        maxLife: 2.2,
      });
    }

    // 9. Nearby prompt & HUD sync
    this.nearbyPrompt = this.computeNearbyPrompt();
    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.12;
      this.emitHud();
    }
  }

  private render() {
    if (!this.canvas || !this.ctx || !this.player) return;
    const rect = this.canvas.getBoundingClientRect();
    const map = WORLD_MAPS[this.player.zone];

    const shakeX = (Math.random() - 0.5) * this.shakeMag;
    const shakeY = (Math.random() - 0.5) * this.shakeMag;

    renderGameWorld(this.ctx, rect.width, rect.height, {
      map,
      world: this.world,
      player: this.player,
      npcs: this.npcs,
      destructibles: this.destructibles,
      crops: this.crops,
      ambientObjects: this.ambientObjects,
      enemies: this.enemies,
      projectiles: this.projectiles,
      lootDrops: this.lootDrops,
      dashGhosts: this.dashGhosts,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      camX: this.camX,
      camY: this.camY,
      shakeX,
      shakeY,
      timeSec: this.elapsedSec,
      visualHour: this.visualHour,
      comboCount: this.comboCount,
      nearbyLabel: this.nearbyPrompt,
    });
  }

  public isPositionWalkable(zone: ZoneId, tx: number, ty: number): boolean {
    const map = WORLD_MAPS[zone];
    const margin = 0.28;
    const corners = [
      [tx - margin, ty - margin],
      [tx + margin, ty - margin],
      [tx - margin, ty + margin],
      [tx + margin, ty + margin],
    ];
    for (const [cx, cy] of corners) {
      const col = Math.round(cx);
      const row = Math.round(cy);
      if (row < 0 || row >= map.height || col < 0 || col >= map.width) return false;
      const t = map.tiles[row][col];
      if (
        t === 'wall_stone' ||
        t === 'wall_wood' ||
        t === 'roof' ||
        t === 'water' ||
        t === 'deep_water' ||
        t === 'mountain'
      ) {
        return false;
      }
    }
    return true;
  }

  private getPlayerSurface(): SurfaceType {
    const map = WORLD_MAPS[this.player.zone];
    const col = Math.max(0, Math.min(map.width - 1, Math.round(this.player.x)));
    const row = Math.max(0, Math.min(map.height - 1, Math.round(this.player.y)));
    const tile = map.tiles[row][col];
    const rainWet =
      !map.isIndoor &&
      this.world.weather === 'rain' &&
      this.world.weatherIntensity > 0.35 &&
      (tile === 'path' || tile === 'soil');
    const wateredPlot =
      rainWet ||
      this.crops.some(
        (c) =>
          c.zone === this.player.zone &&
          c.wateredToday &&
          Math.abs(c.x - this.player.x) < 0.6 &&
          Math.abs(c.y - this.player.y) < 0.6
      );
    return tileToSurfaceType(tile, wateredPlot);
  }

  private computeWeatherForTime(day: number, hour: number, phase: InvasionPhase): WeatherType {
    const dailySeed = (day * 7 + Math.floor(day / 3)) % 10;

    if (
      (phase >= 3 && (hour >= 19 || hour < 5)) ||
      (phase >= 2 && hour >= 21 && (day + hour) % 4 === 0) ||
      (day >= 181 && phase >= 3 && dailySeed >= 8)
    ) {
      return 'ash_fall';
    }
    if (
      (hour >= 5 && hour <= 8 && ((day + Math.floor(hour / 4)) % 2 === 0 || phase >= 2)) ||
      (dailySeed <= 1 && hour < 13)
    ) {
      return 'mist';
    }
    if (
      (hour >= 13 && hour <= 20 && (day + Math.floor((hour - 13) / 4)) % 3 === 1) ||
      (dailySeed === 2 || dailySeed === 3)
    ) {
      return 'rain';
    }
    if (phase >= 3 && (day + Math.floor(hour / 6)) % 3 === 2) {
      return 'ash_fall';
    }
    return 'clear';
  }

  private getWeatherLabel(weather: WeatherType): string {
    switch (weather) {
      case 'mist':
        return 'Mist';
      case 'rain':
        return 'Rain';
      case 'ash_fall':
        return 'Ash-Fall';
      default:
        return 'Clear';
    }
  }

  private getTargetWeatherIntensity(): number {
    if (!this.player || !this.world) return 0;
    if (WORLD_MAPS[this.player.zone].isIndoor) return 0;
    const dayWave = Math.sin(this.world.day * 0.9) * 0.08;
    switch (this.world.weather) {
      case 'mist':
        return Math.max(0.45, Math.min(0.96, 0.62 + Math.max(0, 1 - Math.abs(this.visualHour - 6.5) / 3.5) * 0.28 + dayWave));
      case 'rain':
        return Math.max(0.5, Math.min(0.96, 0.72 + Math.sin(this.world.day * 1.9 + this.world.hour * 0.5) * 0.16));
      case 'ash_fall':
        return Math.min(1, (this.world.phase === 4 ? 0.92 : 0.72) + Math.max(0, dayWave));
      default:
        return 0;
    }
  }

  public getWeatherStaminaRecoveryMultiplier(): number {
    if (!this.player || !this.world) return 1;
    const day = Math.max(1, this.world.day);
    // Subtle seasonal + daily barometric drift across the 365-day countdown
    const seasonMod =
      day <= 90 ? 0.04 :
      day <= 180 ? 0.0 :
      day <= 270 ? -0.03 : -0.06;
    const dailyBarometer = Math.sin(day * 0.85) * 0.02;

    const zone = this.player.zone;
    const isIndoor = WORLD_MAPS[zone].isIndoor;
    if (isIndoor) {
      const shelterMod = zone === 'mine' || zone === 'deep_mine' ? -0.04 : 0.05;
      return Number(Math.max(0.8, Math.min(1.14, 1 + seasonMod * 0.5 + shelterMod)).toFixed(2));
    }

    const intensity = Math.max(0, Math.min(1, this.world.weatherIntensity));
    const prof = this.player.professionId;
    let weatherMod = 0;

    switch (this.world.weather) {
      case 'clear': {
        const isDaylight = this.world.hour >= 6 && this.world.hour <= 18;
        weatherMod = isDaylight ? 0.06 : 0.02;
        break;
      }
      case 'mist':
        weatherMod = (prof === 'mage' || prof === 'cultivator' ? -0.02 : -0.06) * intensity;
        break;
      case 'rain':
        weatherMod = (prof === 'fisher' || prof === 'alchemist' ? 0.02 : -0.10) * intensity;
        break;
      case 'ash_fall':
        weatherMod = (prof === 'hero' || prof === 'soldier' ? -0.09 : -0.15) * intensity;
        break;
    }

    return Number(Math.max(0.76, Math.min(1.14, 1 + seasonMod + dailyBarometer + weatherMod)).toFixed(2));
  }

  private getWeatherSpeedMultiplier(): number {
    if (!this.player || !this.world) return 1;
    if (WORLD_MAPS[this.player.zone].isIndoor) return 1;
    const t = Math.max(0, Math.min(1, this.world.weatherIntensity));
    if (t <= 0.02 || this.world.weather === 'clear') return 1;

    const prof = this.player.professionId;
    switch (this.world.weather) {
      case 'mist': {
        const penalty = prof === 'mage' || prof === 'cultivator' ? 0.04 : 0.1;
        return 1 - penalty * t;
      }
      case 'rain': {
        const penalty = prof === 'fisher' || prof === 'alchemist' ? 0.05 : 0.16;
        return 1 - penalty * t;
      }
      case 'ash_fall': {
        const penalty = prof === 'hero' || prof === 'soldier' ? 0.1 : 0.2;
        return 1 - penalty * t;
      }
      default:
        return 1;
    }
  }

  private checkPortals() {
    const map = WORLD_MAPS[this.player.zone];
    for (const portal of map.portals) {
      if (Math.hypot(portal.x - this.player.x, portal.y - this.player.y) <= 0.65) {
        this.teleportToZone(portal.targetZone, portal.targetX, portal.targetY);
        return;
      }
    }
  }

  public hasNearbyDanger(radius = 7.0): boolean {
    if (!this.player) return false;
    return this.enemies.some(
      (e) =>
        e.zone === this.player.zone &&
        e.hp > 0 &&
        Math.hypot(e.x - this.player.x, e.y - this.player.y) <= radius
    );
  }

  public getMaxSkillUsesForLevel(): number {
    return 1 + Math.floor(Math.max(1, this.player?.level || 1) / 2);
  }

  public consumeActionEffort(staminaCost: number, fatigueGain: number, actionLabel: string = 'act'): boolean {
    if (!this.player) return false;
    if (this.player.fatigue >= 95) {
      this.pushToast('Exhausted! Use [T] Rest or sleep in a Bed to recover.', 'warn');
      return false;
    }
    const effectiveCost = this.player.fatigue >= 70 ? Math.ceil(staminaCost * 1.25) : staminaCost;
    if (this.player.stamina < effectiveCost) {
      this.pushToast(`Low Stamina (${Math.ceil(effectiveCost)} STA needed to ${actionLabel}). Use [T] Rest.`, 'warn');
      return false;
    }
    this.player.stamina = Math.max(0, this.player.stamina - effectiveCost);
    this.player.fatigue = Math.min(this.player.maxFatigue, this.player.fatigue + fatigueGain);
    this.emitHud();
    return true;
  }

  public fastTravelToZone(zone: ZoneId, x: number, y: number): boolean {
    if (!this.player || !this.world || this.world.runEnded) return false;
    if (this.player.zone === zone) return true;
    if (!this.world.discoveredZones.includes(zone)) {
      this.pushToast(`${WORLD_MAPS[zone].name} is uncharted. Reach it through the gates on foot first!`, 'warn');
      return false;
    }
    if (this.hasNearbyDanger(7.5)) {
      this.pushToast('Enemies nearby! Defeat them or escape through a gate on foot.', 'warn');
      return false;
    }
    if (!this.consumeActionEffort(10, 6, 'fast travel')) {
      return false;
    }
    this.advanceHours(1, false);
    this.teleportToZone(zone, x, y);
    return true;
  }

  public restField() {
    if (!this.player || !this.world || this.world.runEnded) return;
    if (this.hasNearbyDanger(7.5)) {
      this.pushToast('Danger nearby! Clear foes or flee to safety before resting.', 'warn');
      return;
    }
    this.world.restsUsedToday = (this.world.restsUsedToday || 0) + 1;
    this.advanceHours(2, false);
    const recMult = this.getWeatherStaminaRecoveryMultiplier();
    const staGain = Math.round((55 + this.legacyBonuses.bonusRestStamina) * recMult);
    this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + staGain);
    this.player.fatigue = Math.max(0, this.player.fatigue - 55);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 16);
    this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 16);
    soundEngine.playSplash();
    const weatherNote =
      recMult >= 1.05
        ? ' (Brisk air)'
        : recMult <= 0.92
          ? ` (${this.getWeatherLabel(this.world.weather)} drag)`
          : '';
    this.pushToast(
      `Rested 2h (+${staGain} Stamina, -55% Fatigue, +16 HP)${weatherNote}.`,
      'good'
    );
    this.emitHud();
  }

  public teleportToZone(zone: ZoneId, x: number, y: number) {
    this.player.zone = zone;
    this.player.x = x;
    this.player.y = y;
    this.projectiles = [];
    this.lootDrops = [];
    this.dashGhosts = [];
    this.particles = [];
    this.camX = x * TILE_SIZE;
    this.camY = y * TILE_SIZE;
    if (!this.world.discoveredZones.includes(zone)) {
      this.world.discoveredZones.push(zone);
      this.grantSkillXp(getProfessionById(this.player.professionId).primarySkill, 18);
      this.grantQuestXp(20, `Charted ${WORLD_MAPS[zone].name}`);
      soundEngine.playLevelUp();
      this.pushToast(`Charted New District: ${WORLD_MAPS[zone].name}! (+20 Quest XP)`, 'good');
      this.syncActGoals();
    } else {
      soundEngine.playUiClick();
      this.pushToast(`Entered ${WORLD_MAPS[zone].name}`, 'info');
    }
    if ((this.world.zoneLastEnemyDay?.[zone] ?? 0) < this.world.day) {
      if (!this.world.zoneLastEnemyDay) this.world.zoneLastEnemyDay = {};
      this.world.zoneLastEnemyDay[zone] = this.world.day;
      this.replenishFrontierDemons(zone);
    }
    this.emitHud();
  }

  private computeNearbyPrompt(): string | null {
    const px = this.player.x;
    const py = this.player.y;

    for (const npc of this.npcs) {
      if (npc.zone === this.player.zone && npc.status !== 'dead') {
        if (Math.hypot(npc.x - px, npc.y - py) < 1.8) {
          const def = getNPCDef(npc.id);
          const readyTasks = this.getNPCReadyTasks(npc.id).length;
          const opp = this.getNPCOpportunity(npc.id);
          if (readyTasks > 0 || (!npc.questCompleted && this.getItemCount(def.questItemRequired) > 0)) {
            return `[Space/E] Talk to ${def.name} · Contract Ready!`;
          }
          if (opp.opportunity && opp.isMatch && !opp.claimed) {
            return `[Space/E] Talk to ${def.name} · ${opp.opportunity.title}`;
          }
          return `[Space/E] Talk to ${def.name}`;
        }
      }
    }

    const map = WORLD_MAPS[this.player.zone];
    for (const st of map.stations) {
      if (Math.hypot(st.x - px, st.y - py) < 1.8) {
        if (st.kind === 'notice_board') {
          const ready = this.getReadyTaskCount();
          return ready > 0
            ? `[Space/E] ${st.label} · ${ready} Ready`
            : `[Space/E] ${st.label}`;
        }
        return `[Space/E] ${st.label}`;
      }
    }

    for (const plot of this.crops) {
      if (plot.zone === this.player.zone && Math.hypot(plot.x - px, plot.y - py) < 1.3) {
        if (!plot.cropType) return '[Space/E] Plant Crop';
        const cropLabel = getItem(plot.cropType).name;
        if (plot.stage >= 3) return `[Space/E] Harvest ${cropLabel}!`;
        if (!plot.wateredToday) return `[Space/E] Water ${cropLabel} (${plot.daysGrown}/${plot.daysRequired}d)`;
        return `${cropLabel} growing (${plot.daysGrown}/${plot.daysRequired}d)`;
      }
    }

    for (const node of this.destructibles) {
      if (node.zone === this.player.zone && node.respawnDay === 0) {
        if (Math.hypot(node.x - px, node.y - py) < 1.8) {
          return `[Space/E] Harvest ${node.kind.replace('_', ' ')}`;
        }
      }
    }

    for (const obj of this.ambientObjects) {
      if (obj.hidden && this.player.revealTimer <= 0 && this.player.skills.arcana.level < 2) {
        continue;
      }
      if (obj.zone === this.player.zone && Math.hypot(obj.x - px, obj.y - py) < 1.65) {
        return `[Space/E] ${this.getAmbientActionLabel(obj)}`;
      }
    }

    return null;
  }

  public performPrimaryAction() {
    if (!this.player || this.world.runEnded) return;
    const px = this.player.x;
    const py = this.player.y;

    // 1. Check NPCs nearby
    for (const npc of this.npcs) {
      if (npc.zone === this.player.zone && npc.status !== 'dead') {
        if (Math.hypot(npc.x - px, npc.y - py) < 1.85) {
          soundEngine.playUiClick();
          this.setPaused(true);
          this.callbacks.onOpenPanel('NPC_DIALOG', npc.id);
          return;
        }
      }
    }

    // 2. Check Interactive Stations nearby
    const map = WORLD_MAPS[this.player.zone];
    for (const st of map.stations) {
      if (Math.hypot(st.x - px, st.y - py) < 1.85) {
        this.triggerStation(st.kind, st.id);
        return;
      }
    }

    // 3. Check Farm Crop Plot
    for (const plot of this.crops) {
      if (plot.zone === this.player.zone && Math.hypot(plot.x - px, plot.y - py) < 1.35) {
        this.interactCropPlot(plot);
        return;
      }
    }

    // 4. Direct Ambient Interaction (no combat stamina needed)
    for (const obj of this.ambientObjects) {
      if (obj.hidden && this.player.revealTimer <= 0 && this.player.skills.arcana.level < 2) {
        continue;
      }
      if (obj.zone === this.player.zone && Math.hypot(obj.x - px, obj.y - py) < 1.65) {
        this.reactAmbientObject(obj, 'direct');
        return;
      }
    }

    // 5. Swing Attack / Class Action (requires Stamina & acceptable Fatigue!)
    if (!this.consumeActionEffort(4, 3, 'strike')) {
      return;
    }

    const angle =
      this.player.facing === 'right' ? 0 :
      this.player.facing === 'down' ? Math.PI / 2 :
      this.player.facing === 'left' ? Math.PI : -Math.PI / 2;
    this.player.attackAngle = angle;
    this.player.attackSwingTimer = 0.24;

    const profId = this.player.professionId;
    const reach =
      profId === 'soldier' ? 1.85 :
      profId === 'hero' || profId === 'lumberjack' ? 1.3 : 1.1;
    const hitRadius =
      profId === 'hero' || profId === 'lumberjack' || profId === 'blacksmith' ? 1.85 : 1.5;

    const hitX = px + Math.cos(angle) * reach;
    const hitY = py + Math.sin(angle) * reach;

    // Hit Enemies first
    let hitAnyEnemy = false;
    const weapon = getItem(this.player.equippedWeaponId);
    const buffAtk = this.player.activeBuff ? this.player.activeBuff.attackBonus : 0;
    const combatLvl = this.player.skills.combat.level;
    const rankPower = getSkillRankInfo(this.player.level).powerBonus;
    const comboBonuses = this.getComboBonuses();
    const fatigueDmgMult = this.player.fatigue >= 70 ? 0.8 : 1.0;
    const baseDmg =
      ((weapon.attackBonus || 6) +
        buffAtk +
        this.legacyBonuses.bonusAttack +
        Math.floor(this.player.level * 1.2) +
        Math.floor(combatLvl * 0.8) +
        Math.floor(rankPower * 0.6)) *
      fatigueDmgMult;
    const wasStealthed = this.player.isStealthed;

    const warSynergyMult =
      1 + Math.min(0.35, (this.legacy.completedJobClimaxes || []).length * 0.05);
    const squadMods = this.getActiveSoldierSquadModifiers();

    for (const enemy of this.enemies) {
      if (enemy.zone !== this.player.zone || enemy.hp <= 0) continue;
      if (Math.hypot(enemy.x - hitX, enemy.y - hitY) < hitRadius || Math.hypot(enemy.x - px, enemy.y - py) < 1.35) {
        hitAnyEnemy = true;
        this.recordEnemyEncounter(enemy);
        this.player.isStealthed = false;
        const crit = profId === 'rogue' && wasStealthed ? 2 : 1;
        const weak = isWeaknessHit(enemy.bestiaryId || enemy.kind, profId, this.player.equippedWeaponId);
        const profBonus =
          profId === 'hero' ? 3 :
          profId === 'blacksmith' ? 2 :
          profId === 'soldier' ? squadMods.atkBonus : 0;
        const bossBoost = enemy.kind === 'demon_king' || enemy.isMiniBoss ? warSynergyMult : 1;
        const squadBossBoost =
          profId === 'soldier' && (enemy.kind === 'demon_king' || enemy.isMiniBoss || enemy.shielded)
            ? squadMods.bossDmgMult
            : 1;
        const vulnerableBoost = enemy.vulnerableTimer && enemy.vulnerableTimer > 0 ? 1.25 : 1;
        let rawDmg =
          (baseDmg + profBonus) *
          crit *
          comboBonuses.dmgMult *
          (weak ? 1.55 : 1) *
          bossBoost *
          squadBossBoost *
          vulnerableBoost;

        if (enemy.shielded) {
          const shieldBreakPower = weak || crit > 1 ? 2 : 1;
          enemy.shieldHitsRemaining = Math.max(0, (enemy.shieldHitsRemaining ?? 3) - shieldBreakPower);
          if (enemy.shieldHitsRemaining <= 0) {
            enemy.shielded = false;
            this.spawnFloatingText(enemy.x * TILE_SIZE + 21, enemy.y * TILE_SIZE - 16, 'BARRIER SHATTERED!', '#fde047');
            soundEngine.playWeaknessCrit();
          } else {
            rawDmg *= 0.3;
          }
        }

        const dmg = Math.max(2, Math.round(rawDmg));
        enemy.hp -= dmg;
        enemy.hitFlash = 0.16;
        const kAngle = Math.atan2(enemy.y - py, enemy.x - px);
        const knock = enemy.kind === 'demon_king' ? 0.15 : profId === 'blacksmith' || profId === 'hero' ? 0.65 : 0.4;
        enemy.x += Math.cos(kAngle) * knock;
        enemy.y += Math.sin(kAngle) * knock;
        this.hitstopTimer = weak || profId === 'blacksmith' ? 0.065 : 0.045;
        this.shakeMag = weak || profId === 'blacksmith' || crit > 1 ? 8 : 5;

        this.registerComboHit(weak || crit > 1 ? 2 : 1);
        if (weak) soundEngine.playWeaknessCrit();
        else soundEngine.playHit(enemy.hp <= 0);

        this.spawnParticles(
          enemy.x * TILE_SIZE + 21,
          enemy.y * TILE_SIZE + 21,
          weak ? '#fde047' : profId === 'blacksmith' ? '#fbbf24' : crit > 1 ? '#e11d48' : '#f43f5e',
          weak ? 14 : 10
        );
        this.spawnFloatingText(
          enemy.x * TILE_SIZE + 21,
          enemy.y * TILE_SIZE,
          enemy.shielded ? `WARD -${dmg}` : weak ? `WEAKNESS -${dmg}!` : crit > 1 ? `CRIT -${dmg}!` : `-${dmg}`,
          enemy.shielded ? '#c084fc' : weak || crit > 1 ? '#fde047' : '#fda4af'
        );
        this.grantSkillXp('combat', weak ? 10 : 7);

        if (enemy.hp <= 0) {
          this.onEnemyDefeated(enemy);
        }
      }
    }
    if (hitAnyEnemy) {
      this.emitHud();
      return;
    }

    // Hit Destructibles (Trees, Ores, Herbs, Crystals, Crates)
    for (const node of this.destructibles) {
      if (node.zone !== this.player.zone || node.respawnDay !== 0) continue;
      if (Math.hypot(node.x - hitX, node.y - hitY) < 1.45 || Math.hypot(node.x - px, node.y - py) < 1.5) {
        this.strikeDestructible(node);
        return;
      }
    }

    // Resonate Nearby Ambient Object with Skill Swing
    for (const obj of this.ambientObjects) {
      if (obj.zone !== this.player.zone) continue;
      if (Math.hypot(obj.x - hitX, obj.y - hitY) < 1.35) {
        this.reactAmbientObject(obj, 'skill');
      }
    }

    // Class-Specific Ranged / Flourish Casts when swinging into open space!
    const muzzleX = px + Math.cos(angle) * 0.55;
    const muzzleY = py + Math.sin(angle) * 0.55;
    const muzzlePx = muzzleX * TILE_SIZE + 21;
    const muzzlePy = muzzleY * TILE_SIZE + 21;

    if (profId === 'mage') {
      const hasFocus = this.player.focus >= 3;
      if (hasFocus) this.player.focus = Math.max(0, this.player.focus - 3);
      const boltDmg = Math.round((baseDmg + Math.floor(this.player.skills.arcana.level * 1.6)) * (hasFocus ? 1 : 0.55));
      this.projectiles.push({
        id: this.nextId++,
        zone: this.player.zone,
        kind: 'arcane_bolt',
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * 10.5,
        vy: Math.sin(angle) * 10.5,
        damage: boltDmg,
        color: '#60a5fa',
        life: 0.9,
        maxLife: 0.9,
      });
      this.spawnParticles(muzzlePx, muzzlePy, '#93c5fd', 6);
      soundEngine.playSpell();
      return;
    }
    if (profId === 'cultivator') {
      const hasFocus = this.player.focus >= 3;
      if (hasFocus) this.player.focus = Math.max(0, this.player.focus - 3);
      const qiDmg = Math.round((baseDmg + this.player.qiStage * 2 + Math.floor(this.player.skills.cultivation.level * 1.4)) * (hasFocus ? 1 : 0.6));
      this.projectiles.push({
        id: this.nextId++,
        zone: this.player.zone,
        kind: 'qi_crescent',
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * 9.5,
        vy: Math.sin(angle) * 9.5,
        damage: qiDmg,
        color: '#c084fc',
        life: 0.85,
        maxLife: 0.85,
      });
      this.spawnParticles(muzzlePx, muzzlePy, '#34d399', 6);
      soundEngine.playSpell();
      return;
    }
    if (profId === 'alchemist') {
      this.projectiles.push({
        id: this.nextId++,
        zone: this.player.zone,
        kind: 'alchemy_flask',
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * 8.2,
        vy: Math.sin(angle) * 8.2,
        damage: baseDmg + Math.floor(this.player.skills.alchemy.level * 1.2),
        color: '#22d3ee',
        life: 0.75,
        maxLife: 0.75,
      });
      this.spawnParticles(muzzlePx, muzzlePy, '#4ade80', 5);
      soundEngine.playSplash();
      return;
    }
    if (profId === 'rogue') {
      this.projectiles.push({
        id: this.nextId++,
        zone: this.player.zone,
        kind: 'throwing_knife',
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * 13.0,
        vy: Math.sin(angle) * 13.0,
        damage: Math.max(4, baseDmg - 1),
        color: '#f43f5e',
        life: 0.55,
        maxLife: 0.55,
      });
      soundEngine.playSlash();
      return;
    }
    if (profId === 'bard') {
      this.projectiles.push({
        id: this.nextId++,
        zone: this.player.zone,
        kind: 'sonic_note',
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * 7.8,
        vy: Math.sin(angle) * 7.8,
        damage: Math.max(4, baseDmg),
        color: '#f472b6',
        life: 0.85,
        maxLife: 0.85,
      });
      this.spawnParticles(muzzlePx, muzzlePy, '#fde047', 4);
      soundEngine.playLevelUp();
      return;
    }

    // Visual flourish particles for martial/craft swings
    const prof = getProfessionById(profId);
    this.spawnParticles(
      hitX * TILE_SIZE + 21,
      hitY * TILE_SIZE + 21,
      profId === 'fisher' ? '#38bdf8' : profId === 'blacksmith' ? '#fbbf24' : prof.accentColor,
      4
    );
    soundEngine.playSlash();
  }

  private strikeDestructible(node: DestructibleNode) {
    if (!this.consumeActionEffort(2, 1.5, 'gather')) {
      return;
    }

    // Sweet Spot timing check (oscillates cleanly)
    const phase = (this.elapsedSec * 1.4) % 1;
    const sweet = Math.abs(phase - node.sweetSpotAngle) < 0.24;
    const isWood = node.kind.startsWith('tree');
    const isOre = node.kind.startsWith('ore');

    const comboBonuses = this.getComboBonuses();
    const fatigueMult = this.player.fatigue >= 70 ? 0.8 : 1.0;
    let power = Math.round(
      (12 +
        this.legacyBonuses.bonusGatherPower +
        (isWood && this.player.professionId === 'lumberjack' ? 10 : 0) +
        (isOre && this.player.professionId === 'miner' ? 10 : 0)) *
        comboBonuses.dmgMult *
        fatigueMult
    );
    if (sweet) {
      power = Math.floor(power * 1.8);
      this.registerComboHit(1);
    }

    node.hp -= power;
    node.hitFlash = 0.14;
    this.shakeMag = sweet ? 5 : 2.5;
    this.hitstopTimer = sweet ? 0.035 : 0;

    if (isWood) soundEngine.playChop();
    else if (isOre) soundEngine.playMine();
    else soundEngine.playHit(false);

    const cx = node.x * TILE_SIZE + 21;
    const cy = node.y * TILE_SIZE + 21;
    this.spawnParticles(cx, cy, isWood ? '#4ade80' : isOre ? '#94a3b8' : '#60a5fa', sweet ? 10 : 6);
    this.spawnFloatingText(cx, cy - 10, sweet ? `SWEET -${power}!` : `-${power}`, sweet ? '#fde047' : '#e2e8f0');

    if (node.hp <= 0) {
      node.respawnDay = node.kind === 'tree_ancient' || node.kind === 'ore_abyssal' ? this.world.day + 6 : this.world.day + 2;
      this.rewardDestructibleDrops(node, sweet);
    }
    this.emitHud();
  }

  private rewardDestructibleDrops(node: DestructibleNode, sweet: boolean) {
    const bonus = sweet ? 1 : 0;
    if (node.kind === 'tree_young' || node.kind === 'tree_mature') {
      this.world.treesFelledThisRun = (this.world.treesFelledThisRun ?? 0) + 1;
      this.addItem('wood_common', 2 + bonus);
      this.grantSkillXp('woodcutting', 13);
      this.pushToast(`Felled tree (+${2 + bonus} Oak Timber)`, 'good');
    } else if (node.kind === 'tree_ancient') {
      this.world.treesFelledThisRun = (this.world.treesFelledThisRun ?? 0) + 1;
      this.addItem('spirit_wood', 1 + bonus);
      this.addItem('wood_common', 2);
      this.grantSkillXp('woodcutting', 26);
      this.pushToast(`Harvested Ancient Spirit Wood!`, 'good');
      if ((this.world.phase >= 2 && !this.world.forestPactMadeThisRun && !this.legacy.forestPactMade) && Math.random() < 0.45) {
        this.spawnEnemyNear('corrupted_ent', node.zone, node.x, node.y);
        this.pushToast('The Old Forest stirs angrily at the felling!', 'danger');
      }
    } else if (node.kind === 'ore_iron') {
      this.world.oresMinedThisRun = (this.world.oresMinedThisRun ?? 0) + 1;
      this.addItem('iron_ore', 2 + bonus);
      this.grantSkillXp('mining', 14);
      this.pushToast(`Mined +${2 + bonus} Iron Ore`, 'good');
    } else if (node.kind === 'ore_coal') {
      this.world.oresMinedThisRun = (this.world.oresMinedThisRun ?? 0) + 1;
      this.addItem('coal', 2 + bonus);
      this.grantSkillXp('mining', 12);
      this.pushToast(`Mined +${2 + bonus} Black Coal`, 'good');
    } else if (node.kind === 'ore_abyssal') {
      this.world.oresMinedThisRun = (this.world.oresMinedThisRun ?? 0) + 1;
      this.addItem('abyssal_ore', 1 + bonus);
      this.grantSkillXp('mining', 28);
      this.pushToast(`Extracted whispering Abyssal Ore!`, 'good');
    } else if (node.kind === 'herb_wild') {
      this.addItem('wild_herb', 2 + bonus);
      this.grantSkillXp('alchemy', 11);
      this.pushToast(`Foraged +${2 + bonus} Moonleaf Herb`, 'good');
    } else if (node.kind === 'crystal_mana') {
      const eventBonus = this.getCurrentTownEvent().type === 'arcane_night' ? 1 : 0;
      this.addItem('mana_crystal', 1 + bonus + eventBonus);
      this.grantSkillXp('arcana', 15 + eventBonus * 8);
      this.pushToast(
        eventBonus > 0
          ? `Ley Convergence! Harvested +${1 + bonus + eventBonus} Mana Shard`
          : `Harvested +${1 + bonus} Mana Shard`,
        'good'
      );
    } else if (node.kind === 'crate') {
      const goldFound = 10 + Math.floor(Math.random() * 14);
      this.player.gold += goldFound;
      this.addItem('linen_cloth', 1);
      this.grantSkillXp('stealth', 12);
      soundEngine.playCoin();
      this.pushToast(`Looted crate (+${goldFound}g, +1 Woven Linen)`, 'good');
    } else if (node.kind === 'barricade') {
      this.addItem('wood_common', 2);
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 3);
      this.pushToast('Cleared frontier barricade (+3 Army Supplies)', 'good');
    }
  }

  private interactCropPlot(plot: CropPlot) {
    if (!plot.cropType) {
      if (!this.consumeActionEffort(5, 4, 'plant')) return;
      const cropCycle: Array<'wheat' | 'carrot' | 'potato' | 'demon_root'> =
        this.world.phase >= 3 ? ['wheat', 'carrot', 'potato', 'demon_root'] : ['wheat', 'carrot', 'potato'];
      const plotIdx = Math.max(0, this.crops.indexOf(plot));
      const chosen = cropCycle[(plotIdx + this.world.day) % cropCycle.length] || 'wheat';
      const daysReq = chosen === 'carrot' ? 3 : chosen === 'wheat' ? 4 : chosen === 'potato' ? 5 : 6;
      plot.cropType = chosen;
      plot.stage = 0;
      plot.daysGrown = 0;
      plot.daysRequired = daysReq;
      plot.wateredToday = true;
      soundEngine.playSplash();
      this.grantSkillXp('farming', 8);
      this.spawnFloatingText(plot.x * TILE_SIZE + 21, plot.y * TILE_SIZE, `Planted ${getItem(chosen).name}`, '#86efac');
    } else if (plot.stage >= 3) {
      if (!this.consumeActionEffort(2, 2, 'harvest')) return;
      const qty = this.player.professionId === 'farmer' ? 3 : 2;
      this.addItem(plot.cropType, qty);
      this.world.cropsHarvestedThisRun = (this.world.cropsHarvestedThisRun ?? 0) + 1;
      if (plot.cropType === 'demon_root') {
        this.world.harvestedDemonRootThisRun = true;
      }
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 4);
      this.grantSkillXp('farming', 16);
      soundEngine.playCoin();
      this.spawnFloatingText(plot.x * TILE_SIZE + 21, plot.y * TILE_SIZE, `+${qty} ${getItem(plot.cropType).name}`, '#fde047');
      plot.cropType = null;
      plot.stage = 0;
      plot.daysGrown = 0;
      plot.wateredToday = false;
      this.syncActGoals();
    } else if (!plot.wateredToday) {
      if (!this.consumeActionEffort(3, 2, 'water crops')) return;
      plot.wateredToday = true;
      soundEngine.playSplash();
      this.grantSkillXp('farming', 6);
      this.spawnFloatingText(plot.x * TILE_SIZE + 21, plot.y * TILE_SIZE, 'Watered!', '#38bdf8');
    } else {
      this.pushToast(`${getItem(plot.cropType).name} watered today (${plot.daysGrown}/${plot.daysRequired}d).`, 'info');
    }
    this.emitHud();
  }

  private triggerStation(kind: string, id: string) {
    soundEngine.playUiClick();
    switch (kind) {
      case 'anvil':
      case 'furnace':
        this.setPaused(true);
        this.callbacks.onOpenPanel('SMITHY_FORGE');
        break;
      case 'fishing_pier':
        this.setPaused(true);
        this.callbacks.onOpenPanel('FISHING');
        break;
      case 'rune_altar':
        this.setPaused(true);
        this.callbacks.onOpenPanel('MAGE_GRIMOIRE');
        break;
      case 'alchemy_bench':
        this.setPaused(true);
        this.callbacks.onOpenPanel('ALCHEMY_LAB');
        break;
      case 'hearth':
        this.setPaused(true);
        this.callbacks.onOpenPanel('COOKING_HEARTH');
        break;
      case 'tailor_loom':
        this.setPaused(true);
        this.callbacks.onOpenPanel('TAILOR_LOOM');
        break;
      case 'bard_stage':
        this.setPaused(true);
        this.callbacks.onOpenPanel('BARD_CHRONICLE');
        break;
      case 'noble_desk':
        this.setPaused(true);
        this.callbacks.onOpenPanel('NOBLE_DECREE');
        break;
      case 'market_ledger':
        this.setPaused(true);
        this.callbacks.onOpenPanel('MERCHANT_LEDGER');
        break;
      case 'meditation_shrine':
        this.setPaused(true);
        this.callbacks.onOpenPanel('CULTIVATOR_SHRINE');
        break;
      case 'army_banner':
        this.setPaused(true);
        this.callbacks.onOpenPanel('ARMY_SUPPLY');
        break;
      case 'notice_board':
        this.setPaused(true);
        this.callbacks.onOpenPanel('TASK_BOARD');
        break;
      case 'training_yard': {
        if (!this.consumeActionEffort(6, 5, 'run squad drills')) break;
        const isSoldier = this.player.professionId === 'soldier';
        this.grantSkillXp('combat', isSoldier ? 28 : 12);
        if (isSoldier && this.world.soldierSquad) {
          this.world.soldierSquad.readiness = Math.min(100, this.world.soldierSquad.readiness + 12);
        }
        this.pushToast(
          isSoldier
            ? 'Garrison Drill · +28 Combat XP, +12 Squad Readiness.'
            : 'Weapons Practice · +12 Combat XP.',
          'good'
        );
        this.saveActiveRun();
        this.emitHud();
        break;
      }
      case 'bed':
        this.sleepUntilMorning();
        break;
      case 'well': {
        const nowStamp = this.world.day * 24 + this.world.hour;
        const lastStamp = this.world.lastWellHourStamp ?? -99;
        if (nowStamp - lastStamp < 6) {
          const waitHrs = 6 - (nowStamp - lastStamp);
          this.pushToast(`The well spring is recharging (${waitHrs}h remaining).`, 'info');
          break;
        }
        this.world.lastWellHourStamp = nowStamp;
        this.advanceMinutes(15);
        this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 22);
        this.player.fatigue = Math.max(0, this.player.fatigue - 10);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 12);
        this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 15);
        soundEngine.playSplash();
        this.pushToast('Drank cool spring water (+22 STA, -10% Fatigue, +12 HP, +15 Focus).', 'good');
        this.emitHud();
        break;
      }
      case 'shipping_bin':
        this.deliverFarmAndForgeGoods();
        break;
      case 'bar_counter':
        if (this.player.gold >= 10) {
          this.player.gold -= 10;
          this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 55);
          this.player.fatigue = Math.max(0, this.player.fatigue - 40);
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
          this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 25);
          this.player.trauma = Math.max(0, this.player.trauma - 12);
          soundEngine.playCoin();
          this.pushToast('Bought hot tavern meal (-10g, +55 STA, -40% Fatigue, +Focus).', 'good');
        } else {
          this.pushToast('Lyra smiles: "10 gold for a full mug and hot bowl."', 'info');
        }
        this.emitHud();
        break;
      case 'demon_gate':
        this.confrontDemonGate();
        break;
      case 'abyss_seal':
        // The upper-shaft warning seal only wards the rift; the Primordial Rift
        // Seal in the Lower Depths is the one that ends the run.
        this.interactAbyssSeal(id);
        break;
      case 'forest_shrine':
        this.interactForestShrine();
        break;
    }
  }

  public deliverFarmAndForgeGoods(): { delivered: number; earned: number } {
    let delivered = 0;
    let earned = 0;
    const shippable = [
      'wheat',
      'carrot',
      'potato',
      'demon_root',
      'river_fish',
      'hearth_stew',
      'war_feast',
      'wood_common',
      'spirit_wood',
      'iron_ore',
      'abyssal_ore',
      'steel_blade',
      'demon_slayer',
      'guard_uniform',
      'herbal_tonic',
      'plague_panacea',
    ];
    const { sellMult } = this.getEffectiveMarketMultiplier();
    for (const id of shippable) {
      const qty = this.getItemCount(id);
      if (qty <= 0) continue;
      this.removeItem(id, qty);
      const item = getItem(id);
      const val = Math.max(1, Math.round(item.basePrice * qty * sellMult));
      earned += val;
      delivered += qty;

      if (item.category === 'crop') {
        this.world.foodReserves = Math.min(100, this.world.foodReserves + qty * 3);
      } else if (id === 'river_fish') {
        this.world.foodReserves = Math.min(100, this.world.foodReserves + qty * 4);
      } else if (id === 'hearth_stew') {
        this.world.foodReserves = Math.min(100, this.world.foodReserves + qty * 5);
        this.world.villageMorale = Math.min(100, this.world.villageMorale + qty * 2);
      } else if (id === 'war_feast') {
        this.world.foodReserves = Math.min(100, this.world.foodReserves + qty * 8);
        this.world.armySupplies = Math.min(100, this.world.armySupplies + qty * 6);
        this.world.villageMorale = Math.min(100, this.world.villageMorale + qty * 4);
      } else if (id === 'wood_common') {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + qty);
      } else if (id === 'spirit_wood') {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + qty * 5);
        this.world.villageMorale = Math.min(100, this.world.villageMorale + qty * 2);
      } else if (id === 'iron_ore') {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + qty * 2);
      } else if (id === 'abyssal_ore') {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + qty * 6);
      } else if (id === 'steel_blade') {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + qty * 10);
      } else if (id === 'demon_slayer') {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + qty * 16);
      } else if (id === 'guard_uniform') {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + qty * 7);
        this.world.villageMorale = Math.min(100, this.world.villageMorale + qty * 3);
      } else if (id === 'herbal_tonic') {
        this.world.villageMorale = Math.min(100, this.world.villageMorale + qty * 4);
      } else if (id === 'plague_panacea') {
        this.world.villageMorale = Math.min(100, this.world.villageMorale + qty * 8);
      }
    }
    if (delivered > 0) {
      this.player.gold += earned;
      this.world.goodsShippedThisRun = (this.world.goodsShippedThisRun ?? 0) + delivered;
      soundEngine.playCoin();
      this.pushToast(`Shipped ${delivered} goods (+${earned}g, boosted town reserves!).`, 'good');
      this.syncActGoals();
    } else {
      this.pushToast('Carry crops, fish, stews, timber, ore, or forged gear to ship to town.', 'info');
    }
    this.emitHud();
    return { delivered, earned };
  }

  public contributeArmySupply(
    kind:
      | 'gold'
      | 'gold_army'
      | 'gold_food'
      | 'gold_morale'
      | 'food'
      | 'wheat'
      | 'fish'
      | 'stew'
      | 'steel'
      | 'uniform'
      | 'timber'
      | 'tonic'
  ): { ok: boolean; message: string } {
    if (kind === 'gold' || kind === 'gold_army') {
      if (this.player.gold < 40) return { ok: false, message: 'Need 40 gold to equip patrols.' };
      this.player.gold -= 40;
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 8);
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 1.5).toFixed(1)));
      soundEngine.playCoin();
      this.emitHud();
      return { ok: true, message: 'Funded garrison munitions (+8% Army Supplies, -1.5% Threat).' };
    }
    if (kind === 'gold_food') {
      if (this.player.gold < 35) return { ok: false, message: 'Need 35 gold to purchase granary rations.' };
      this.player.gold -= 35;
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 10);
      soundEngine.playCoin();
      this.emitHud();
      return { ok: true, message: 'Bought caravan grain & rations (-35g, +10% Food Reserves).' };
    }
    if (kind === 'gold_morale') {
      if (this.player.gold < 35) return { ok: false, message: 'Need 35 gold to sponsor civic relief.' };
      this.player.gold -= 35;
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 8);
      soundEngine.playCoin();
      this.emitHud();
      return { ok: true, message: 'Sponsored town relief & infirmary stipends (-35g, +8% Morale).' };
    }
    if (kind === 'food' || kind === 'wheat') {
      if (!this.removeItem('wheat', 2)) return { ok: false, message: 'Need Golden Wheat x2.' };
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 8);
      this.world.goodsShippedThisRun = (this.world.goodsShippedThisRun ?? 0) + 1;
      soundEngine.playSplash();
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Delivered Golden Wheat x2 to granaries (+8% Food).' };
    }
    if (kind === 'fish') {
      if (!this.removeItem('river_fish', 2)) return { ok: false, message: 'Need Silver Perch x2.' };
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 9);
      this.world.goodsShippedThisRun = (this.world.goodsShippedThisRun ?? 0) + 1;
      soundEngine.playSplash();
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Delivered Silver Perch x2 to barracks (+9% Food).' };
    }
    if (kind === 'stew') {
      if (!this.removeItem('hearth_stew', 1)) return { ok: false, message: 'Need Hearthside Stew x1.' };
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 8);
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 3);
      this.world.goodsShippedThisRun = (this.world.goodsShippedThisRun ?? 0) + 1;
      soundEngine.playSplash();
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Served Hearthside Stew on the wall (+8% Food, +3% Morale).' };
    }
    if (kind === 'steel') {
      if (!this.removeItem('steel_blade', 1)) return { ok: false, message: 'Need Tempered Steel Blade x1.' };
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 15);
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 2).toFixed(1)));
      this.world.goodsShippedThisRun = (this.world.goodsShippedThisRun ?? 0) + 1;
      soundEngine.playAnvil(true);
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Armed garrison with Tempered Steel (+15% Army, -2% Threat).' };
    }
    if (kind === 'uniform') {
      if (!this.removeItem('guard_uniform', 1)) return { ok: false, message: 'Need Militia Brigandine x1.' };
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 12);
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 4);
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 2).toFixed(1)));
      this.world.goodsShippedThisRun = (this.world.goodsShippedThisRun ?? 0) + 1;
      soundEngine.playUiClick();
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Outfitted squad in Militia Brigandine (+12% Army, +4% Morale).' };
    }
    if (kind === 'timber') {
      if (!this.removeItem('wood_common', 4)) return { ok: false, message: 'Need Oak Timber x4.' };
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 8);
      this.world.goodsShippedThisRun = (this.world.goodsShippedThisRun ?? 0) + 1;
      soundEngine.playChop();
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Reinforced eastern palisades (+8% Army Supplies).' };
    }
    if (kind === 'tonic') {
      if (!this.removeItem('herbal_tonic', 1)) return { ok: false, message: 'Need Moonleaf Tonic x1.' };
      const sickNpc = this.npcs.find((n) => n.status === 'sick');
      if (sickNpc) {
        sickNpc.status = 'alive';
        this.world.patientsHealed += 1;
        this.world.plagueActiveCount = this.npcs.filter((n) => n.status === 'sick').length;
      }
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 6);
      this.world.goodsShippedThisRun = (this.world.goodsShippedThisRun ?? 0) + 1;
      soundEngine.playSplash();
      this.syncActGoals();
      this.emitHud();
      return {
        ok: true,
        message: sickNpc
          ? `Sent Moonleaf Tonic to infirmary: cured ${getNPCDef(sickNpc.id).name} (+6% Morale)!`
          : 'Donated Moonleaf Tonic to infirmary stores (+6% Morale).',
      };
    }
    return { ok: false, message: 'Unsupported supply action.' };
  }

  private getActiveSoldierSquadModifiers() {
    if (!this.player || this.player.professionId !== 'soldier') {
      return computeSquadCombatModifiers(undefined, 1);
    }
    return computeSquadCombatModifiers(
      this.world?.soldierSquad,
      this.player.skills.combat.level
    );
  }

  private updateSoldierSquadSupport(dt: number) {
    if (
      this.player.professionId !== 'soldier' ||
      !this.world.soldierSquad ||
      this.world.soldierSquad.members.length === 0 ||
      this.world.soldierSquad.readiness < 15
    ) {
      return;
    }

    const mods = this.getActiveSoldierSquadModifiers();
    if (mods.supportBoltDmg <= 0 || mods.supportIntervalSec <= 0) return;

    this.squadSupportTimer = Math.max(0, this.squadSupportTimer - dt);
    if (this.squadSupportTimer > 0) return;

    let nearest: EnemyEntity | null = null;
    let bestDist = 6.5;
    for (const e of this.enemies) {
      if (e.zone !== this.player.zone || e.hp <= 0) continue;
      const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
      if (d < bestDist) {
        bestDist = d;
        nearest = e;
      }
    }
    if (!nearest) return;

    const ang = Math.atan2(nearest.y - this.player.y, nearest.x - this.player.x);
    const muzzleX = this.player.x + Math.cos(ang) * 0.45;
    const muzzleY = this.player.y + Math.sin(ang) * 0.45;
    this.projectiles.push({
      id: this.nextId++,
      zone: this.player.zone,
      kind: 'squad_bolt',
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(ang) * 11.2,
      vy: Math.sin(ang) * 11.2,
      damage: mods.supportBoltDmg,
      color: '#fbbf24',
      life: 0.72,
      maxLife: 0.72,
    });
    this.spawnParticles(muzzleX * TILE_SIZE + 21, muzzleY * TILE_SIZE + 21, '#fbbf24', 4);
    soundEngine.playSlash();
    this.world.soldierSquad.readiness = Math.max(15, this.world.soldierSquad.readiness - 1);
    this.squadSupportTimer = mods.supportIntervalSec;
  }

  public recruitSquadMember(
    role: SquadRole,
    sourceNpcId?: string
  ): { ok: boolean; message: string } {
    if (this.player.professionId !== 'soldier') {
      return { ok: false, message: 'Only Soldiers command a tactical garrison squad.' };
    }
    if (!this.world.soldierSquad) {
      this.world.soldierSquad = createInitialSoldierSquad();
    }
    const squad = this.world.soldierSquad;
    const maxSlots = getMaxSquadSize(this.player.skills.combat.level);
    if (squad.members.length >= maxSlots) {
      return {
        ok: false,
        message: `Squad full (${squad.members.length}/${maxSlots}). Reach Combat Lv.${this.player.skills.combat.level + 1} for more slots.`,
      };
    }

    const def = SQUAD_ROLE_DEFS[role];
    let costGold = def.costGold;
    let memberName = def.rosterNames.find((n) => !squad.members.some((m) => m.name === n)) || `${def.label} #${squad.members.length + 1}`;

    if (sourceNpcId) {
      const npcState = this.npcs.find((n) => n.id === sourceNpcId);
      if (!npcState || npcState.status === 'dead') {
        return { ok: false, message: 'That villager is unavailable for militia draft.' };
      }
      if (squad.members.some((m) => m.sourceNpcId === sourceNpcId)) {
        return { ok: false, message: `${getNPCDef(sourceNpcId).name} is already serving in your squad.` };
      }
      if (npcState.status !== 'enlisted' && npcState.trust < 50) {
        return { ok: false, message: `Build at least 50 trust with ${getNPCDef(sourceNpcId).name} first.` };
      }
      costGold = Math.max(18, def.costGold - 18);
      memberName = getNPCDef(sourceNpcId).name;
    }

    if (this.player.gold < costGold) {
      return { ok: false, message: `Need ${costGold}g to outfit a ${def.label}.` };
    }

    this.player.gold -= costGold;
    squad.members.push({
      id: `sq_${this.nextId++}`,
      name: memberName,
      role,
      recruitedDay: this.world.day,
      sourceNpcId,
    });
    squad.readiness = Math.min(100, squad.readiness + 5);
    this.world.armySupplies = Math.min(100, this.world.armySupplies + 3);
    this.grantSkillXp('combat', 10);
    soundEngine.playCoin();
    this.pushToast(`Recruited ${memberName} (${def.label}) into squad!`, 'good');
    this.saveActiveRun();
    this.emitHud();
    return {
      ok: true,
      message: `Recruited ${memberName} as ${def.label} (-${costGold}g, +3% Army Supplies).`,
    };
  }

  public setSoldierFormation(formation: SquadFormation): { ok: boolean; message: string } {
    if (this.player.professionId !== 'soldier' || !this.world.soldierSquad) {
      return { ok: false, message: 'Only Soldiers command squad formations.' };
    }
    this.world.soldierSquad.formation = formation;
    const def = SQUAD_FORMATIONS[formation];
    soundEngine.playUiClick();
    this.pushToast(`Formation set to ${def.label} (${def.stance}).`, 'info');
    this.saveActiveRun();
    this.emitHud();
    return { ok: true, message: `Squad formed ${def.label}: ${def.summary}` };
  }

  public issueSoldierOrder(orderId: SquadOrderId): { ok: boolean; message: string } {
    if (this.player.professionId !== 'soldier' || !this.world.soldierSquad) {
      return { ok: false, message: 'Only Soldiers can issue tactical squad orders.' };
    }
    const squad = this.world.soldierSquad;
    if (squad.lastOrderDay === this.world.day) {
      return { ok: false, message: 'Already issued today’s tactical squad order.' };
    }
    const order = SQUAD_ORDERS.find((o) => o.id === orderId);
    if (!order) return { ok: false, message: 'Unknown tactical order.' };

    if (order.minMembers && squad.members.length < order.minMembers) {
      return { ok: false, message: `Need at least ${order.minMembers} squad members for ${order.label}.` };
    }
    if (order.minArmy && this.world.armySupplies < order.minArmy) {
      return { ok: false, message: `Need ${order.minArmy}% Army Supplies for ${order.label}.` };
    }
    if (this.player.stamina < order.staminaCost) {
      return { ok: false, message: `Need ${order.staminaCost} Stamina to lead ${order.label}.` };
    }
    if (order.goldCost && this.player.gold < order.goldCost) {
      return { ok: false, message: `Need ${order.goldCost}g to fund ${order.label}.` };
    }
    if (order.foodCost && this.world.foodReserves < order.foodCost) {
      return { ok: false, message: `Need ${order.foodCost}% Food Reserves for ${order.label}.` };
    }

    this.player.stamina = Math.max(0, this.player.stamina - order.staminaCost);
    if (order.goldCost) this.player.gold -= order.goldCost;
    if (order.foodCost) this.world.foodReserves = Math.max(0, this.world.foodReserves - order.foodCost);
    if (order.armyCost) this.world.armySupplies = Math.max(0, this.world.armySupplies - order.armyCost);

    let msg = `${order.label} executed.`;
    if (orderId === 'hold_perimeter') {
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 5);
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 3);
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 2).toFixed(1)));
      this.player.trauma = Math.max(0, this.player.trauma - 6);
      squad.readiness = Math.min(100, squad.readiness + 15);
      this.grantSkillXp('combat', 12);
      msg = 'Hold Perimeter: +5% Army, +3% Morale, -2% Threat, -6 Trauma, +15 Readiness.';
    } else if (orderId === 'sortie_sweep') {
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 6).toFixed(1)));
      this.player.gold += 18;
      this.player.trauma = Math.min(100, this.player.trauma + 5);
      this.grantSkillXp('combat', 18);
      if (this.world.incursionEnemiesRemaining > 0) {
        this.world.incursionEnemiesRemaining = Math.max(0, this.world.incursionEnemiesRemaining - 1);
        const idx = this.enemies.findIndex((e) => e.id.startsWith('incursion_') && e.hp > 0);
        if (idx >= 0) this.enemies.splice(idx, 1);
      }
      msg = 'Frontier Sortie: -6% Threat, +18g, +18 Combat XP, +5 Trauma.';
    } else if (orderId === 'supply_convoy') {
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 7);
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 4);
      this.grantSkillXp('combat', 18);
      msg = 'Escort Convoy: +7% Food Reserves, +4% Army Supplies, +18 Combat XP.';
    } else if (orderId === 'rest_rotate') {
      this.player.trauma = Math.max(0, this.player.trauma - 14);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 18);
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 25);
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 5);
      squad.readiness = 100;
      msg = 'Drill & Stand-Down: -14 Trauma, +18 HP, +25 STA, +5% Morale, 100% Readiness.';
    }

    squad.lastOrderId = orderId;
    squad.lastOrderDay = this.world.day;
    squad.ordersIssuedCount += 1;
    soundEngine.playLevelUp();
    this.pushToast(msg, 'good');
    this.syncActGoals();
    this.saveActiveRun();
    this.emitHud();
    return { ok: true, message: msg };
  }

  public burnCharcoal(): { ok: boolean; message: string } {
    if (this.getItemCount('wood_common') < 2) {
      return { ok: false, message: 'Need Oak Timber x2.' };
    }
    if (!this.consumeActionEffort(4, 3, 'burn charcoal')) {
      return { ok: false, message: 'Too tired to tend the kiln.' };
    }
    this.removeItem('wood_common', 2);
    this.addItem('coal', 2);
    this.grantSkillXp('smithing', 10);
    this.advanceMinutes(45);
    soundEngine.playAnvil(false);
    this.emitHud();
    return { ok: true, message: 'Kiln burned Oak Timber x2 into Black Coal x2!' };
  }

  public smeltGarrisonFittings(): { ok: boolean; message: string } {
    if (this.getItemCount('iron_ore') < 1 || this.getItemCount('coal') < 1) {
      return { ok: false, message: 'Need Iron Ore x1 and Black Coal x1.' };
    }
    if (!this.consumeActionEffort(4, 3, 'smelt iron stock')) {
      return { ok: false, message: 'Too tired to work the furnace.' };
    }
    this.removeItem('iron_ore', 1);
    this.removeItem('coal', 1);
    this.player.gold += 24;
    this.world.armySupplies = Math.min(100, this.world.armySupplies + 3);
    if (!this.world.forgedItemsThisRun) this.world.forgedItemsThisRun = [];
    this.world.forgedItemsThisRun.push('garrison_fittings');
    this.grantSkillXp('smithing', 14);
    this.advanceMinutes(45);
    soundEngine.playCoin();
    this.syncActGoals();
    this.emitHud();
    return { ok: true, message: 'Cast garrison fittings (+24g, +3 Army Supplies).' };
  }

  public startForgeRecipe(recipe: 'steel_blade' | 'demon_slayer' | 'ultima_esperanza'): boolean {
    const reqs: Record<typeof recipe, Record<string, number>> = {
      steel_blade: { iron_ore: 2, coal: 2 },
      demon_slayer: { iron_ore: 2, coal: 2, demon_ichor: 1 },
      ultima_esperanza: { abyssal_ore: 2, spirit_wood: 1, coal: 2 },
    };
    const req = reqs[recipe];
    if (!Object.entries(req).every(([id, q]) => this.getItemCount(id) >= q)) return false;
    if (!this.consumeActionEffort(12, 8, 'forge')) return false;
    Object.entries(req).forEach(([id, q]) => this.removeItem(id, q));
    soundEngine.playAnvil(false);
    this.emitHud();
    return true;
  }

  public completeForgeRecipe(
    recipe: 'steel_blade' | 'demon_slayer' | 'ultima_esperanza',
    avgQuality: number
  ): { outId: string; message: string } {
    const avg = Math.max(0, Math.min(100, Math.round(avgQuality)));
    this.world.forgeOverdriveActive = false;
    const outId = avg < 30 ? 'broken_sword' : recipe;
    this.addItem(outId, 1);
    this.equipItem(outId);
    if (outId !== 'broken_sword') {
      if (!this.world.forgedItemsThisRun) this.world.forgedItemsThisRun = [];
      this.world.forgedItemsThisRun.push(outId);
    }
    this.grantSkillXp('smithing', 24 + Math.round(avg * 0.25));
    if (outId === 'demon_slayer' || outId === 'ultima_esperanza') {
      this.legacy.forgedWeaponId = outId;
      this.legacy.forgedWeaponQuality = Math.max(this.legacy.forgedWeaponQuality || 0, avg);
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 8);
    }
    this.advanceHours(3, false);
    this.syncActGoals();
    this.emitHud();
    return { outId, message: `Forged ${getItem(outId).name} (${avg}% Temper Quality)!` };
  }

  public castFishingLine(): boolean {
    return this.consumeActionEffort(4, 3, 'cast line');
  }

  public resolveFishingCatch(goodCatch: boolean): { caughtId: string | null; rare: boolean; message: string } {
    if (!goodCatch) {
      soundEngine.playSplash();
      return { caughtId: null, rare: false, message: 'The line slipped! Cast again.' };
    }
    const rareChance = this.player.professionId === 'fisher' ? 0.32 : 0.22;
    const rare = this.world.phase >= 2 && Math.random() < rareChance;
    const item = rare ? 'sleepless_fish' : 'river_fish';
    this.addItem(item, 1);
    this.world.fishCaughtThisRun = (this.world.fishCaughtThisRun ?? 0) + 1;
    this.grantSkillXp('fishing', rare ? 36 : 14);
    this.advanceHours(1, false);
    soundEngine.playCoin();
    if (rare) {
      this.world.fishRelicFoundThisRun = true;
      this.legacy.fishRelicFound = true;
    }
    this.syncActGoals();
    this.emitHud();
    return { caughtId: item, rare, message: `Caught ${getItem(item).name}!` };
  }

  public synthesizeRuneSpell(runes: [string, string]): { ok: boolean; spell?: string; message: string } {
    if (runes.length < 2 || this.getItemCount('mana_crystal') < 1 || this.player.focus < 12) {
      return { ok: false, message: 'Need 2 runes, Mana Shard x1, and 12 Focus.' };
    }
    if (!this.consumeActionEffort(4, 4, 'synthesize runes')) {
      return { ok: false, message: 'Too exhausted to channel runes.' };
    }
    this.removeItem('mana_crystal', 1);
    this.player.focus = Math.max(0, this.player.focus - 12);
    const pair = [...runes].sort().join('+');
    let spell = 'Arcane Pulse';
    if (pair === 'Air+Fire') spell = 'Thunderbolt Arc';
    else if (pair === 'Earth+Life') spell = 'Bastion Heal';
    else if (pair === 'Death+Time') spell = 'Chrono Seal';
    else if (pair === 'Fire+Water') spell = 'Boiling Mist';

    if (!this.player.discoveredSpells.includes(spell)) {
      this.player.discoveredSpells.push(spell);
    }
    this.grantSkillXp('arcana', 24);
    this.world.armySupplies = Math.min(100, this.world.armySupplies + 5);
    this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 3).toFixed(1)));
    soundEngine.playSpell();
    this.syncActGoals();
    this.emitHud();
    return {
      ok: true,
      spell,
      message: `Synthesized "${spell}"! Town wards strengthened (+5 Army, -3% Threat).`,
    };
  }

  public brewAlchemyRecipe(
    outId: 'herbal_tonic' | 'plague_panacea' | 'ashen_tonic' | 'leviathan_elixir'
  ): { ok: boolean; message: string } {
    if (outId === 'herbal_tonic') {
      if (this.getItemCount('wild_herb') < 2) return { ok: false, message: 'Need Moonleaf Herb x2.' };
      if (!this.consumeActionEffort(8, 5, 'brew tonic')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('wild_herb', 2);
      this.addItem('herbal_tonic', 1);
      if (!this.world.potionsBrewedThisRun) this.world.potionsBrewedThisRun = [];
      this.world.potionsBrewedThisRun.push('herbal_tonic');
      this.grantSkillXp('alchemy', 16);
      soundEngine.playSplash();
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Brewed Moonleaf Tonic.' };
    }
    if (outId === 'ashen_tonic') {
      if (this.getItemCount('demon_root') < 1 || this.getItemCount('wild_herb') < 1) {
        return { ok: false, message: 'Need Ashen Demon-Root x1 and Moonleaf x1.' };
      }
      if (!this.consumeActionEffort(8, 5, 'distill antitoxin')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('demon_root', 1);
      this.removeItem('wild_herb', 1);
      this.addItem('herbal_tonic', 2);
      if (!this.world.potionsBrewedThisRun) this.world.potionsBrewedThisRun = [];
      this.world.potionsBrewedThisRun.push('ashen_tonic');
      this.grantSkillXp('alchemy', 24);
      soundEngine.playSplash();
      this.pushToast('Distilled Moonleaf Tonic x2 from Ashen Demon-Root!', 'good');
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Distilled Moonleaf Tonic x2!' };
    }
    if (outId === 'plague_panacea') {
      if (this.getItemCount('wild_herb') < 2 || this.getItemCount('demon_ichor') < 1) {
        return { ok: false, message: 'Need Moonleaf Herb x2 and Demon Essence x1.' };
      }
      if (!this.consumeActionEffort(8, 6, 'distill panacea')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('wild_herb', 2);
      this.removeItem('demon_ichor', 1);
      this.addItem('plague_panacea', 1);
      if (!this.world.potionsBrewedThisRun) this.world.potionsBrewedThisRun = [];
      this.world.potionsBrewedThisRun.push('plague_panacea');
      this.world.plagueCuredThisRun = true;
      this.legacy.plagueCured = true;
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 8);
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 3).toFixed(1)));
      this.grantSkillXp('alchemy', 38);
      soundEngine.playLevelUp();
      this.pushToast('Distilled Sanctified Panacea (+8 Morale, -3% Threat)!', 'good');
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Distilled Sanctified Panacea!' };
    }
    if (outId === 'leviathan_elixir') {
      if (this.getItemCount('sleepless_fish') < 1) {
        return { ok: false, message: 'Need Sleepless Leviathan-Fry x1.' };
      }
      if (!this.consumeActionEffort(8, 6, 'refine abyssal elixir')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('sleepless_fish', 1);
      this.addItem('plague_panacea', 2);
      if (!this.world.potionsBrewedThisRun) this.world.potionsBrewedThisRun = [];
      this.world.potionsBrewedThisRun.push('plague_panacea');
      this.player.maxHp += 12;
      this.player.hp = this.player.maxHp;
      this.player.trauma = 0;
      this.grantSkillXp('alchemy', 48);
      soundEngine.playLevelUp();
      this.pushToast('Abyssal Catalyst refined! (+12 Max HP, Trauma cleared, Panacea x2)', 'good');
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Abyssal Catalyst refined!' };
    }
    return { ok: false, message: 'Unknown formula.' };
  }

  public cookHearthRecipe(
    id: 'hearth_stew' | 'root_stew' | 'war_feast' | 'demon_delicacy'
  ): { ok: boolean; message: string } {
    if (id === 'hearth_stew') {
      const hasGrain = this.getItemCount('wheat') >= 1 || this.getItemCount('carrot') >= 1;
      if (!hasGrain || this.getItemCount('wild_herb') < 1) {
        return { ok: false, message: 'Need Wheat or Carrot x1 + Moonleaf x1.' };
      }
      if (!this.consumeActionEffort(8, 5, 'cook stew')) return { ok: false, message: 'Exhausted.' };
      if (this.getItemCount('wheat') >= 1) this.removeItem('wheat', 1);
      else this.removeItem('carrot', 1);
      this.removeItem('wild_herb', 1);
      this.addItem('hearth_stew', 1);
      this.recordCookedDish('hearth_stew');
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 3);
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 3);
      this.grantSkillXp('cooking', 16);
      soundEngine.playSplash();
      this.emitHud();
      return { ok: true, message: 'Cooked Hearthside Stew (+3 Food, +3 Morale).' };
    }
    if (id === 'root_stew') {
      if (this.getItemCount('potato') < 1 || this.getItemCount('carrot') < 1) {
        return { ok: false, message: 'Need Potato x1 + Carrot x1.' };
      }
      if (!this.consumeActionEffort(8, 5, 'cook root stew')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('potato', 1);
      this.removeItem('carrot', 1);
      this.addItem('hearth_stew', 2);
      this.recordCookedDish('hearth_stew');
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 4);
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 4);
      this.grantSkillXp('cooking', 22);
      soundEngine.playSplash();
      this.emitHud();
      return { ok: true, message: 'Cooked Root Cellar Pot (Stew x2, +4 Food, +4 Morale).' };
    }
    if (id === 'war_feast') {
      if (this.getItemCount('wheat') < 2 || this.getItemCount('river_fish') < 1) {
        return { ok: false, message: 'Need Wheat x2 + Silver Perch x1.' };
      }
      if (!this.consumeActionEffort(8, 5, 'cook banquet')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('wheat', 2);
      this.removeItem('river_fish', 1);
      this.addItem('war_feast', 1);
      this.recordCookedDish('war_feast');
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 5);
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 6);
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 4);
      this.grantSkillXp('cooking', 28);
      soundEngine.playLevelUp();
      this.emitHud();
      return { ok: true, message: 'Prepared Vanguard War Banquet (+6 Food, +5 Army, +4 Morale).' };
    }
    if (id === 'demon_delicacy') {
      if (this.getItemCount('demon_ichor') < 1 || this.getItemCount('wild_herb') < 1) {
        return { ok: false, message: 'Need Demon Essence x1 + Moonleaf x1.' };
      }
      if (!this.consumeActionEffort(8, 6, 'cook roast')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('demon_ichor', 1);
      this.removeItem('wild_herb', 1);
      this.addItem('demon_delicacy', 1);
      this.recordCookedDish('demon_delicacy');
      this.grantSkillXp('cooking', 34);
      soundEngine.playSpell();
      this.emitHud();
      return { ok: true, message: 'Cooked Forbidden Ember Roast.' };
    }
    return { ok: false, message: 'Unknown dish.' };
  }

  public sewTailorRecipe(
    id: 'guard_uniform' | 'demon_disguise' | 'unbroken_mantle'
  ): { ok: boolean; message: string } {
    if (id === 'guard_uniform') {
      if (this.getItemCount('linen_cloth') < 2 || this.getItemCount('iron_ore') < 1) {
        return { ok: false, message: 'Need Woven Linen x2 + Iron Ore x1.' };
      }
      if (!this.consumeActionEffort(10, 6, 'sew uniform')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('linen_cloth', 2);
      this.removeItem('iron_ore', 1);
      this.addItem('guard_uniform', 1);
      this.equipItem('guard_uniform');
      if (!this.world.outfitsSewnThisRun) this.world.outfitsSewnThisRun = [];
      this.world.outfitsSewnThisRun.push('guard_uniform');
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 5);
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 2);
      this.grantSkillXp('tailoring', 18);
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Sewed Militia Brigandine (+5 Army, +2 Morale).' };
    }
    if (id === 'demon_disguise') {
      if (this.getItemCount('linen_cloth') < 2 || this.getItemCount('demon_ichor') < 1) {
        return { ok: false, message: 'Need Woven Linen x2 + Demon Essence x1.' };
      }
      if (!this.consumeActionEffort(10, 6, 'weave cloak')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('linen_cloth', 2);
      this.removeItem('demon_ichor', 1);
      this.addItem('demon_disguise', 1);
      this.equipItem('demon_disguise');
      if (!this.world.outfitsSewnThisRun) this.world.outfitsSewnThisRun = [];
      this.world.outfitsSewnThisRun.push('demon_disguise');
      this.grantSkillXp('tailoring', 30);
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Wove Ashen Veil Cloak.' };
    }
    if (id === 'unbroken_mantle') {
      if (this.getItemCount('linen_cloth') < 3 || this.getItemCount('spirit_wood') < 1) {
        return { ok: false, message: 'Need Woven Linen x3 + Spirit Wood x1.' };
      }
      if (!this.consumeActionEffort(10, 7, 'weave mantle')) return { ok: false, message: 'Exhausted.' };
      this.removeItem('linen_cloth', 3);
      this.removeItem('spirit_wood', 1);
      this.addItem('unbroken_mantle', 1);
      this.equipItem('unbroken_mantle');
      if (!this.world.outfitsSewnThisRun) this.world.outfitsSewnThisRun = [];
      this.world.outfitsSewnThisRun.push('unbroken_mantle');
      this.recordTailorMantle();
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 8);
      this.grantSkillXp('tailoring', 45);
      this.syncActGoals();
      this.emitHud();
      return { ok: true, message: 'Wove The Unbroken Mantle (+8 Morale)!' };
    }
    return { ok: false, message: 'Unknown pattern.' };
  }

  public performBardStage(advanceTime = true): { ok: boolean; message: string } {
    if ((this.world.lastPerformDay ?? 0) === this.world.day) {
      return { ok: false, message: 'Already performed today (1/day).' };
    }
    if (!this.consumeActionEffort(18, 12, 'perform')) {
      return { ok: false, message: 'Exhausted — rest before taking the stage.' };
    }
    this.world.lastPerformDay = this.world.day;
    this.world.songsPerformed += 1;
    this.world.villageMorale = Math.min(100, this.world.villageMorale + 4);
    this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 1.5).toFixed(1)));
    this.player.gold += 16;
    this.grantSkillXp('lore', 18);
    if (advanceTime) this.advanceHours(2, false);
    soundEngine.playLevelUp();
    this.pushToast('Performed at The Cracked Cup (+16g, +4 Morale).', 'good');
    this.syncActGoals();
    this.emitHud();
    return { ok: true, message: 'Performed ballad (+16g, +4 Morale).' };
  }

  public publishBardChronicle(canon: 'heroic_myth' | 'raw_truth' | 'propaganda'): { ok: boolean; message: string } {
    if (this.world.testimoniesCollected.length < 2) {
      return { ok: false, message: 'Record at least 2 villager testimonies first.' };
    }
    const firstPublish = this.world.chronicleWritten === 'none';
    this.world.chronicleWritten = canon;
    if (firstPublish) {
      this.grantSkillXp('lore', 45);
    }
    soundEngine.playSpell();
    const label = canon.replace('_', ' ');
    this.pushToast(`Published Official Chronicle (${label})!`, 'good');
    this.syncActGoals();
    this.emitHud();
    return { ok: true, message: `Published Official Chronicle (${label}).` };
  }

  public issueNobleDecree(
    kind: 'tax' | 'relief' | 'conscript',
    advanceTime = true
  ): { ok: boolean; message: string } {
    if ((this.world.lastDecreeDay ?? 0) === this.world.day) {
      return { ok: false, message: 'Already issued today’s Town Hall decree.' };
    }
    if (this.player.focus < 14) {
      return { ok: false, message: 'Need 14 Authority Focus to sign a decree.' };
    }
    if (kind === 'tax') {
      this.player.gold += 60;
      this.world.villageMorale = Math.max(0, this.world.villageMorale - 8);
      this.pushToast('Levied Emergency War Tax (+60g, -8 Morale).', 'warn');
    } else if (kind === 'relief') {
      if (this.player.gold < 50) return { ok: false, message: 'Need 50 gold to subsidize granaries.' };
      this.player.gold -= 50;
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 12);
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 10);
      this.pushToast('Funded Granary Relief (-50g, +12 Food, +10 Morale).', 'good');
    } else {
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 14);
      this.world.foodReserves = Math.max(0, this.world.foodReserves - 8);
      this.pushToast('Enlisted Farm Militia (+14 Army, -8 Food).', 'warn');
    }

    this.player.focus = Math.max(0, this.player.focus - 14);
    this.world.lastDecreeDay = this.world.day;
    this.world.decreesResolved += 1;
    this.grantSkillXp('politics', 22);
    if (advanceTime) this.advanceHours(2, false);
    soundEngine.playUiClick();
    this.syncActGoals();
    this.emitHud();
    return { ok: true, message: `Issued ${kind} decree.` };
  }

  public getMarketTradeIds(): string[] {
    return [
      'wheat',
      'iron_ore',
      'coal',
      'wood_common',
      'wild_herb',
      'linen_cloth',
      'river_fish',
      'mana_crystal',
      'herbal_tonic',
    ];
  }

  public getMarketTradeQuote(id: string): { buyPrice: number; sellPrice: number; craftedSellPrice: number } {
    const { buyMult, sellMult } = this.getEffectiveMarketMultiplier();
    const cedricTrust = this.npcs.find((n) => n.id === 'cedric')?.trust || 0;
    const trustDiscountMult = cedricTrust >= 50 ? 0.9 : 1;
    const skillBonus = 1 + this.player.skills.commerce.level * 0.04;
    const basePrice = getItem(id).basePrice;
    const buyPrice = Math.max(2, Math.round(basePrice * buyMult * trustDiscountMult));
    const rawSell = Math.max(1, Math.round(basePrice * sellMult * 0.85 * skillBonus));
    const sellPrice = Math.min(buyPrice - 1, rawSell);
    const craftedSellPrice = Math.max(2, Math.round(basePrice * sellMult * 0.9 * skillBonus));
    return { buyPrice, sellPrice, craftedSellPrice };
  }

  public buyMarketItem(id: string, qty = 1): boolean {
    const { buyPrice } = this.getMarketTradeQuote(id);
    const total = buyPrice * qty;
    if (qty <= 0 || this.player.gold < total) return false;
    this.player.gold -= total;
    this.addItem(id, qty);
    this.world.marketTradesThisRun = (this.world.marketTradesThisRun ?? 0) + 1;
    soundEngine.playCoin();
    this.syncActGoals();
    this.emitHud();
    return true;
  }

  public sellMarketItem(id: string, isCraftedOrRare = false): { ok: boolean; earned: number } {
    if (!this.removeItem(id, 1)) return { ok: false, earned: 0 };
    const quote = this.getMarketTradeQuote(id);
    const price = isCraftedOrRare ? quote.craftedSellPrice : quote.sellPrice;
    this.player.gold += price;
    this.world.marketTradesThisRun = (this.world.marketTradesThisRun ?? 0) + 1;
    const curXp = this.world.dailyTradeXp ?? 0;
    if (curXp < 60) {
      const xpGain = Math.min(8, 60 - curXp);
      this.world.dailyTradeXp = curXp + xpGain;
      this.grantSkillXp('commerce', xpGain);
    }
    soundEngine.playCoin();
    this.syncActGoals();
    this.emitHud();
    return { ok: true, earned: price };
  }

  public attemptQiBreakthrough(advanceTime = true): { ok: boolean; message: string } {
    const stage = this.player.qiStage;
    if (stage >= 10) return { ok: false, message: 'Already Awakened Immortal (Stage 10).' };
    const nextStage = stage + 1;
    const reqLevel = nextStage + 1;
    const cultLv = this.player.skills.cultivation.level;
    if (cultLv < reqLevel) {
      return { ok: false, message: `Need Cultivation Lv.${reqLevel} (Current Lv.${cultLv}).` };
    }
    const catalysts: Array<{ id: string; qty: number }> =
      nextStage <= 3
        ? [{ id: 'wild_herb', qty: 1 }]
        : nextStage <= 6
          ? [{ id: 'mana_crystal', qty: 1 }]
          : nextStage <= 9
            ? [{ id: 'spirit_wood', qty: 1 }]
            : [{ id: 'spirit_wood', qty: 1 }, { id: 'mana_crystal', qty: 1 }];
    if (!catalysts.every((c) => this.getItemCount(c.id) >= c.qty)) {
      return { ok: false, message: 'Missing breakthrough catalyst.' };
    }
    if (this.player.focus < 25) return { ok: false, message: 'Need 25 Qi Focus.' };
    if (!this.consumeActionEffort(25, 14, 'breakthrough')) {
      return { ok: false, message: 'Exhausted — rest before breakthrough.' };
    }
    catalysts.forEach((c) => this.removeItem(c.id, c.qty));
    this.player.focus = Math.max(0, this.player.focus - 25);
    if (advanceTime) this.advanceHours(4, false);
    this.player.qiStage = Math.min(10, this.player.qiStage + 1);
    this.player.maxHp += 6;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
    this.grantSkillXp('cultivation', 18);
    soundEngine.playSpell();
    this.pushToast(`Breakthrough! Reached Qi Stage ${this.player.qiStage}/10 (+6 Max HP)!`, 'good');
    this.syncActGoals();
    this.emitHud();
    return { ok: true, message: `Reached Qi Stage ${this.player.qiStage}/10!` };
  }

  public extractNpcSecret(npcId: string): boolean {
    const npc = this.npcs.find((n) => n.id === npcId);
    if (!npc || npc.status === 'dead' || npc.secretDiscovered) return false;
    const def = getNPCDef(npcId);
    npc.secretDiscovered = true;
    if (!this.world.secretsFound.includes(def.secret)) {
      this.world.secretsFound.push(def.secret);
    }
    this.grantSkillXp('stealth', 35);
    soundEngine.playSpell();
    this.pushToast(`Uncovered secret about ${def.name}!`, 'good');
    this.syncActGoals();
    this.emitHud();
    return true;
  }

  public collectNpcTestimony(npcId: string): boolean {
    const npc = this.npcs.find((n) => n.id === npcId);
    if (!npc || npc.status === 'dead' || npc.testimonyCollected) return false;
    const def = getNPCDef(npcId);
    npc.testimonyCollected = true;
    const line = `${def.name}: ${def.testimony}`;
    if (!this.world.testimoniesCollected.includes(line)) {
      this.world.testimoniesCollected.push(line);
    }
    this.grantSkillXp('lore', 35);
    soundEngine.playUiClick();
    this.pushToast(`Recorded ${def.name}'s testimony.`, 'good');
    this.syncActGoals();
    this.emitHud();
    return true;
  }

  public interactAbyssSeal(stationId?: string) {
    if (
      stationId !== 'mine_shrine' &&
      this.player.professionId === 'miner' &&
      this.world.phase >= 3 &&
      this.player.skills.mining.level >= 4
    ) {
      this.legacy.abyssSealed = true;
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 25).toFixed(1)));
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 10);
      this.commitVictoryLegacy(
        'VICTORY_SURVIVOR',
        'You collapsed the Abyssal Shaft, halting the subterranean tide for future generations.'
      );
      return;
    }

    const key = `${this.world.day}___abyss_purify`;
    if (this.world.claimedOpportunityKeys.includes(key)) {
      this.pushToast(
        this.player.professionId === 'miner'
          ? 'Reach Phase 3 (Day 181+) & Mining Lv.4+ to permanently seal this Abyssal Shaft.'
          : 'The Abyssal Rift hums quietly. Miners in Phase 3+ with Mining Lv.4+ can collapse it permanently.',
        'info'
      );
      return;
    }
    if (!this.consumeActionEffort(8, 5, 'ward the rift')) return;
    this.world.claimedOpportunityKeys.push(key);
    this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 6).toFixed(1)));
    this.grantSkillXp('mining', 15);
    this.grantQuestXp(25, 'Abyssal Rift Ward');
    soundEngine.playSpell();
    this.pushToast(
      this.player.professionId === 'miner'
        ? 'Anchored warning pitons (-6% Demon Threat, +25 Quest XP). Return in Phase 3+ at Mining Lv.4+ to seal it!'
        : 'Warded abyssal miasma (-6% Demon Threat, +25 Quest XP).',
      'good'
    );
    this.emitHud();
  }

  private interactForestShrine() {
    const canForgePact =
      !this.world.forestPactMadeThisRun &&
      (this.player.professionId === 'lumberjack' || this.player.skills.woodcutting.level >= 4) &&
      (this.world.phase >= 2 || this.player.skills.woodcutting.level >= 4);

    if (canForgePact) {
      if (!this.consumeActionEffort(10, 6, 'forge forest pact')) return;
      this.world.forestPactMadeThisRun = true;
      this.addItem('spirit_wood', 2);
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 8);
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 8).toFixed(1)));
      this.enemies = this.enemies.filter((e) => !(e.zone === 'forest' && e.kind === 'corrupted_ent'));
      this.grantSkillXp('woodcutting', 28);
      this.grantQuestXp(60, 'Ancient Forest Pact');
      soundEngine.playLevelUp();
      this.spawnParticles(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE + 21, '#34d399', 20);
      this.pushToast('Ancient Forest Pact forged! Old Forest calms & Spirit Wood (+2) gifted (+60 Quest XP)!', 'good');
      this.syncActGoals();
      this.emitHud();
      return;
    }

    const key = `${this.world.day}___forest_commune`;
    if (this.world.claimedOpportunityKeys.includes(key)) {
      this.pushToast(
        this.world.forestPactMadeThisRun
          ? 'The Heartwood Spirit guards Old Forest peacefully.'
          : 'Already communed today. Lumberjacks or Woodcutting Lv.4+ can forge a Forest Pact here.',
        'info'
      );
      return;
    }
    this.world.claimedOpportunityKeys.push(key);
    this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 18);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 10);
    this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 4).toFixed(1)));
    this.grantQuestXp(20, 'Heartwood Communion');
    soundEngine.playSplash();
    this.pushToast('Heartwood Shrine: +18 Focus, +10 HP, -4% Threat (+20 Quest XP).', 'good');
    this.emitHud();
  }

  /**
   * The Frontier Gate is the final-act confrontation. It opens with the Crimson
   * Eclipse (Phase 4, Day 271+); approaching earlier explains why it stays sealed.
   * Deliberately defeating Malakor in Phase 4 is an alternate early ending.
   */
  public canConfrontDemonGate(): { allowed: boolean; reason: string } {
    if (this.world.runEnded) {
      return { allowed: false, reason: 'This life has already ended.' };
    }
    if (this.world.phase < 4) {
      return {
        allowed: false,
        reason:
          'The Frontier Gate is sealed until the Crimson Eclipse (Day 271+). Malakor answers only the final call.',
      };
    }
    return { allowed: true, reason: 'The Gate yawns open. Malakor awaits within.' };
  }

  /** Public defeat pathway so UI and tests share the single defeat legacy rule. */
  public endRunInDefeat(reason: string) {
    this.commitFallenLegacy('FALLEN', reason);
  }

  public confrontDemonGate() {
    if (this.world.runEnded) return;
    const availability = this.canConfrontDemonGate();
    if (!availability.allowed) {
      this.pushToast(availability.reason, 'warn');
      this.emitHud();
      return;
    }
    const existingBoss = this.enemies.find((e) => e.zone === 'battlefield' && e.kind === 'demon_king' && e.hp > 0);
    if (!existingBoss) {
      const synergyCount = (this.legacy.completedJobClimaxes || []).length;
      const hpMult = Math.max(0.65, 1 - synergyCount * 0.025);
      const bossMaxHp = Math.round(460 * hpMult);
      const boss: EnemyEntity = {
        id: 'demon_king_boss',
        bestiaryId: 'demon_king',
        zone: 'battlefield',
        kind: 'demon_king',
        name: 'Malakor, the Demon King',
        x: 35,
        y: 13,
        vx: 0,
        vy: 0,
        hp: bossMaxHp,
        maxHp: bossMaxHp,
        damage: 22,
        speed: 2.55,
        color: '#be123c',
        accentColor: '#fbbf24',
        state: 'chase',
        stateTimer: 0,
        hitFlash: 0,
        attackAngle: 0,
        bossPhase: 1,
        bossActionTimer: 2.0,
        shielded: false,
        shieldHitsRemaining: 0,
        abilityKind: 'summon',
      };
      this.enemies.push(boss);
      this.recordEnemyEncounter(boss);
      soundEngine.playHit(true);
      this.shakeMag = 10;
      this.pushToast(
        synergyCount > 0
          ? `Malakor steps forth! (${synergyCount}/16 Voices lowered his HP to ${bossMaxHp})`
          : 'Malakor, the Demon King steps through the Frontier Gate!',
        'danger'
      );
    } else {
      this.pushToast('Defeat Malakor right here at the Frontier Gate!', 'warn');
    }
  }

  public sleepUntilMorning() {
    const hoursToSix = this.world.hour >= 6 ? 24 - this.world.hour + 6 : 6 - this.world.hour;
    this.advanceHours(hoursToSix, true);
    const starved = this.world.foodReserves <= 0;
    this.player.hp = starved ? Math.round(this.player.maxHp * 0.65) : this.player.maxHp;
    this.player.stamina = starved ? Math.round(this.player.maxStamina * 0.65) : this.player.maxStamina;
    this.player.fatigue = starved ? 30 : 0;
    this.player.focus = starved ? Math.round(this.player.maxFocus * 0.7) : this.player.maxFocus;
    this.player.cheatCooldownHours = 0;
    this.player.cheatCooldownSec = 0;
    this.world.restsUsedToday = 0;
    this.world.skillUsesToday = 0;
    this.syncActGoals();
    this.saveActiveRun();
    soundEngine.playLevelUp();
    this.pushToast(
      starved
        ? `Dawn of Day ${this.world.day}. Granaries empty—slept hungry! (-Morale, 65% recovery)`
        : `Dawn of Day ${this.world.day}. Fully rested & game saved.`,
      starved ? 'warn' : 'good'
    );
    this.emitHud();
  }

  public activateCheatSkill() {
    const prof = getProfessionById(this.player.professionId);

    // Exiting Rogue Stealth is free & doesn't spend daily charges or stamina
    if (this.player.professionId === 'rogue' && this.player.isStealthed) {
      this.player.isStealthed = false;
      soundEngine.playUiClick();
      this.pushToast('Stepped out of Veil of Cracks.', 'info');
      this.emitHud();
      return;
    }

    const maxUses = this.getMaxSkillUsesForLevel();
    const usedToday = this.world.skillUsesToday || 0;
    if (usedToday >= maxUses) {
      this.pushToast(
        `Daily skill limit reached (${usedToday}/${maxUses} at Lv.${this.player.level}). Complete quests to raise cap or sleep in a Bed.`,
        'warn'
      );
      return;
    }

    const cd = Math.ceil(this.player.cheatCooldownSec ?? 0);
    if (cd > 0) {
      this.pushToast(`Signature Skill ready in ${cd}s.`, 'warn');
      return;
    }

    const usesFocus =
      prof.id === 'cultivator' ||
      prof.id === 'alchemist' ||
      prof.id === 'bard' ||
      prof.id === 'noble';

    if (usesFocus && this.player.focus < 14) {
      this.pushToast(`Need 14 ${prof.baseStats.focusLabel} to use ${prof.cheatSkillName}.`, 'warn');
      return;
    }

    // Alchemist "Instant Diagnosis" promises no stamina consumed; Cook "Divine Flavor" is light effort
    if (prof.id === 'alchemist') {
      if (this.player.fatigue >= 95) {
        this.pushToast('Exhausted! Use [T] Rest or sleep in a Bed first.', 'warn');
        return;
      }
    } else if (prof.id === 'cook') {
      if (!this.consumeActionEffort(5, 3, prof.cheatSkillName)) {
        return;
      }
    } else {
      if (!this.consumeActionEffort(15, 10, prof.cheatSkillName)) {
        return;
      }
    }

    if (usesFocus) {
      this.player.focus = Math.max(0, this.player.focus - 14);
    }

    this.world.skillUsesToday = usedToday + 1;
    this.player.cheatCooldownSec = 16;
    soundEngine.playSpell();
    const px = this.player.x * TILE_SIZE + 21;
    const py = this.player.y * TILE_SIZE + 21;
    this.spawnParticles(px, py, prof.accentColor, 18);
    this.spawnFloatingText(px, py - 14, prof.cheatSkillName, prof.accentColor);

    switch (this.player.professionId) {
      case 'hero': {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
        for (const e of this.enemies) {
          if (e.zone === this.player.zone && e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 4.2) {
            e.hp -= 28 + Math.round(this.player.skills.combat.level * 1.5);
            e.hitFlash = 0.22;
            const kAng = Math.atan2(e.y - this.player.y, e.x - this.player.x);
            e.x += Math.cos(kAng) * 0.7;
            e.y += Math.sin(kAng) * 0.7;
            if (e.state !== 'recover') {
              e.state = 'recover';
              e.stateTimer = 1.0;
            }
            if (e.hp <= 0) this.onEnemyDefeated(e);
          }
        }
        this.grantSkillXp('combat', 12);
        this.pushToast('Vow of the Vanguard (+15 HP, staggered nearby fiends)!', 'good');
        break;
      }
      case 'soldier': {
        const sqMods = this.getActiveSoldierSquadModifiers();
        const squadCount = this.world.soldierSquad?.members.length ?? 0;
        const atkHold = 4 + Math.min(6, Math.floor(sqMods.atkBonus / 2));
        const defHold = 10 + Math.min(8, sqMods.defBonus);
        this.player.activeBuff = {
          name: 'Hold the Line',
          attackBonus: atkHold,
          defenseBonus: defHold,
          hoursLeft: 6,
        };
        this.player.trauma = Math.max(0, this.player.trauma - 14);
        if (this.world.soldierSquad) {
          this.world.soldierSquad.readiness = Math.min(100, this.world.soldierSquad.readiness + 20);
        }
        for (const e of this.enemies) {
          if (e.zone === this.player.zone && e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 4.0) {
            e.hp -= 26 + squadCount * 4 + Math.round(this.player.skills.combat.level * 1.4);
            e.hitFlash = 0.2;
            if (e.hp <= 0) this.onEnemyDefeated(e);
          }
        }
        this.grantSkillXp('combat', 12);
        this.pushToast(`Hold the Line (+${defHold} DEF for 6h, -14 Trauma, +20 Readiness)!`, 'good');
        break;
      }
      case 'farmer': {
        let affected = 0;
        let grown = 0;
        for (const plot of this.crops) {
          if (plot.zone === this.player.zone && Math.hypot(plot.x - this.player.x, plot.y - this.player.y) < 6.5) {
            affected += 1;
            if (plot.cropType) {
              plot.wateredToday = true;
              if (plot.stage < 3) {
                plot.stage += 1;
                plot.daysGrown = Math.max(
                  plot.daysGrown + 1,
                  Math.ceil((plot.stage / 3) * plot.daysRequired)
                );
                grown += 1;
                this.spawnParticles(plot.x * TILE_SIZE + 21, plot.y * TILE_SIZE + 21, '#86efac', 8);
              }
            }
          }
        }
        this.grantSkillXp('farming', 12 + grown * 2);
        this.pushToast(
          grown > 0
            ? `Fertile Blessing: Watered ${affected} plots & grew ${grown} crops +1 stage!`
            : `Fertile Blessing: Watered ${affected} plots!`,
          'good'
        );
        break;
      }
      case 'blacksmith':
        this.addItem('coal', 1);
        this.world.forgeOverdriveActive = true;
        this.player.activeBuff = { name: 'Appraisal Eye', attackBonus: 5, defenseBonus: 3, hoursLeft: 8 };
        this.grantSkillXp('smithing', 12);
        this.pushToast('Appraisal Eye active (+1 Coal, next Forge sweet spot doubled)!', 'good');
        break;
      case 'mage': {
        this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 35);
        let blasted = 0;
        for (const e of this.enemies) {
          if (e.zone === this.player.zone && e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 5.0) {
            blasted += 1;
            e.hp -= 32 + Math.round(this.player.skills.arcana.level * 2.5);
            e.hitFlash = 0.25;
            const kAng = Math.atan2(e.y - this.player.y, e.x - this.player.x);
            e.x += Math.cos(kAng) * 0.65;
            e.y += Math.sin(kAng) * 0.65;
            if (e.hp <= 0) this.onEnemyDefeated(e);
          }
        }
        this.grantSkillXp('arcana', 14);
        this.pushToast(
          blasted > 0
            ? `Arcane Clarity (+35 Sanity, nova struck ${blasted} foes)!`
            : 'Arcane Clarity (+35 Sanity restored)!',
          'good'
        );
        break;
      }
      case 'cultivator':
        this.player.activeBuff = { name: 'Qi Meridian Guard', attackBonus: 5, defenseBonus: 6, hoursLeft: 6 };
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
        for (const e of this.enemies) {
          if (e.zone === this.player.zone && e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 4.5) {
            e.hp -= 24 + Math.round(this.player.qiStage * 3.5);
            e.hitFlash = 0.22;
            if (e.hp <= 0) this.onEnemyDefeated(e);
          }
        }
        this.grantSkillXp('cultivation', 14);
        this.pushToast('Daoist Stillness (+5 ATK / +6 DEF, +15 HP, Qi pulse)!', 'good');
        break;
      case 'merchant': {
        const gain = 18 + this.player.skills.commerce.level * 2;
        this.player.gold += gain;
        this.player.activeBuff = { name: 'Golden Ledger', attackBonus: 3, defenseBonus: 4, hoursLeft: 14 };
        this.grantSkillXp('commerce', 12);
        soundEngine.playCoin();
        this.pushToast(`Golden Ledger (+${gain}g, +25% Sell Bonus for 14h)!`, 'good');
        break;
      }
      case 'rogue': {
        this.player.isStealthed = true;
        this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 12);
        let cratesPinged = 0;
        for (const node of this.destructibles) {
          if (node.zone === this.player.zone && node.respawnDay === 0 && node.kind === 'crate') {
            cratesPinged += 1;
            this.spawnParticles(node.x * TILE_SIZE + 21, node.y * TILE_SIZE + 21, '#fde047', 10);
            this.spawnFloatingText(node.x * TILE_SIZE + 21, node.y * TILE_SIZE - 8, 'CACHE', '#fde047');
          }
        }
        this.grantSkillXp('stealth', 12);
        this.pushToast(
          cratesPinged > 0
            ? `Veil of Cracks active! ${cratesPinged} hidden caches revealed.`
            : 'Veil of Cracks active (+Speed, Backstab Crit ready).',
          'good'
        );
        break;
      }
      case 'alchemist':
        this.addItem('herbal_tonic', 1);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 24);
        this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 18);
        this.grantSkillXp('alchemy', 12);
        this.pushToast('Instant Diagnosis: Synthesized Moonleaf Tonic (+24 HP, +18 STA, 0 STA cost)!', 'good');
        break;
      case 'cook':
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
        this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 40);
        this.player.fatigue = Math.max(0, this.player.fatigue - 12);
        this.world.villageMorale = Math.min(100, this.world.villageMorale + 5);
        this.grantSkillXp('cooking', 12);
        this.pushToast('Divine Flavor (+20 HP, +40 STA, +5 Village Morale)!', 'good');
        break;
      case 'tailor':
        this.player.activeBuff = { name: 'Silken Ward', attackBonus: 3, defenseBonus: 10, hoursLeft: 6 };
        this.grantSkillXp('tailoring', 12);
        this.pushToast('Dancing Needle (+10 Defense for 6h)!', 'good');
        break;
      case 'fisher': {
        const atWater =
          (this.player.zone === 'plaza' && this.player.y >= 17) ||
          (this.player.zone === 'forest' && this.player.y >= 14) ||
          (this.player.zone === 'harbor' && this.player.y >= 17);
        if (atWater) {
          this.addItem('river_fish', 2);
          this.world.fishCaughtThisRun = (this.world.fishCaughtThisRun ?? 0) + 2;
          const gotRelic = this.world.phase >= 2 && Math.random() < 0.35;
          if (gotRelic) {
            this.addItem('sleepless_fish', 1);
            this.world.fishRelicFoundThisRun = true;
            this.legacy.fishRelicFound = true;
            this.pushToast('Tidal Call: Hauled Silver Perch x2 & The Sleepless Leviathan-Fry!', 'good');
          } else {
            this.pushToast('Tidal Call: Reeled in Silver Perch x2 from deep currents!', 'good');
          }
          soundEngine.playCoin();
          this.grantSkillXp('fishing', gotRelic ? 24 : 14);
        } else {
          this.addItem('river_fish', 1);
          this.world.fishCaughtThisRun = (this.world.fishCaughtThisRun ?? 0) + 1;
          this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 10);
          this.grantSkillXp('fishing', 10);
          this.pushToast('Tidal Call: Hooked Silver Perch x1 (+10 Patience). Cast at water for 2x!', 'good');
        }
        this.syncActGoals();
        break;
      }
      case 'lumberjack': {
        let felled = 0;
        for (const node of this.destructibles) {
          if (
            node.zone === this.player.zone &&
            node.respawnDay === 0 &&
            node.kind.startsWith('tree') &&
            Math.hypot(node.x - this.player.x, node.y - this.player.y) < 3.6
          ) {
            felled += 1;
            const dmg = 45 + this.legacyBonuses.bonusGatherPower * 2;
            node.hp -= dmg;
            node.hitFlash = 0.2;
            this.spawnParticles(node.x * TILE_SIZE + 21, node.y * TILE_SIZE + 21, '#4ade80', 12);
            if (node.hp <= 0) {
              node.respawnDay = node.kind === 'tree_ancient' ? this.world.day + 6 : this.world.day + 2;
              this.rewardDestructibleDrops(node, true);
              this.addItem('wild_herb', 1);
            }
          }
        }
        for (const e of this.enemies) {
          if (e.zone === this.player.zone && e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 3.6) {
            e.hp -= 30 + this.player.skills.woodcutting.level;
            e.hitFlash = 0.2;
            if (e.hp <= 0) this.onEnemyDefeated(e);
          }
        }
        this.grantSkillXp('woodcutting', 12);
        if (felled > 0) this.pushToast(`Heartwood Strike cleaved ${felled} trees with bonus resin!`, 'good');
        break;
      }
      case 'miner': {
        let shattered = 0;
        for (const node of this.destructibles) {
          if (
            node.zone === this.player.zone &&
            node.respawnDay === 0 &&
            node.kind.startsWith('ore') &&
            Math.hypot(node.x - this.player.x, node.y - this.player.y) < 3.6
          ) {
            shattered += 1;
            const dmg = 45 + this.legacyBonuses.bonusGatherPower * 2;
            node.hp -= dmg;
            node.hitFlash = 0.2;
            this.spawnParticles(node.x * TILE_SIZE + 21, node.y * TILE_SIZE + 21, '#cbd5e1', 12);
            if (node.hp <= 0) {
              node.respawnDay = node.kind === 'ore_abyssal' ? this.world.day + 6 : this.world.day + 2;
              this.rewardDestructibleDrops(node, true);
            }
          }
        }
        for (const e of this.enemies) {
          if (e.zone === this.player.zone && e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 3.8) {
            e.hp -= 28 + this.player.skills.mining.level;
            e.hitFlash = 0.25;
            e.state = 'recover';
            e.stateTimer = 2.0;
            if (e.hp <= 0) this.onEnemyDefeated(e);
          }
        }
        this.grantSkillXp('mining', 12);
        if (shattered > 0) this.pushToast(`Seismic Sense cracked ${shattered} veins & stunned foes!`, 'good');
        break;
      }
      case 'bard':
        this.world.villageMorale = Math.min(100, this.world.villageMorale + 5);
        this.player.gold += 18;
        this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 12);
        this.grantSkillXp('lore', 12);
        soundEngine.playCoin();
        this.pushToast('Ballad of Memory (+5 Morale, +18g, +12 Inspiration)!', 'good');
        break;
      case 'noble':
        this.world.armySupplies = Math.min(100, this.world.armySupplies + 6);
        this.player.gold += 20;
        this.grantSkillXp('politics', 12);
        soundEngine.playCoin();
        this.pushToast('Sovereign Decree (+6 Army Supplies, +20g)!', 'good');
        break;
    }

    // Trigger Signature Skill resonance on all ambient objects nearby!
    for (const obj of this.ambientObjects) {
      if (obj.zone === this.player.zone && Math.hypot(obj.x - this.player.x, obj.y - this.player.y) < 5.0) {
        this.reactAmbientObject(obj, 'cheat');
      }
    }
    this.emitHud();
  }

  public advanceMinutes(mins: number) {
    this.world.minute += mins;
    while (this.world.minute >= 60) {
      this.world.minute -= 60;
      this.advanceHours(1, false);
    }
  }

  public advanceHours(hours: number, recoverStamina: boolean) {
    const prevWeather = this.world.weather;
    for (let i = 0; i < hours; i++) {
      this.world.hour += 1;
      for (const obj of this.ambientObjects) {
        if (obj.cooldownHours > 0) obj.cooldownHours -= 1;
      }
      if (this.player.activeBuff) {
        this.player.activeBuff.hoursLeft -= 1;
        if (this.player.activeBuff.hoursLeft <= 0) this.player.activeBuff = null;
      }
      if (recoverStamina) {
        const recMult = this.getWeatherStaminaRecoveryMultiplier();
        this.player.stamina = Math.min(
          this.player.maxStamina,
          this.player.stamina + Math.round((18 + this.legacyBonuses.bonusRestStamina) * recMult)
        );
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 6);
      }

      if (this.world.hour >= 24) {
        this.world.hour = 0;
        this.onNewDay();
      }

      const hourWeather = this.computeWeatherForTime(this.world.day, this.world.hour, this.world.phase);
      if (hourWeather === 'rain') {
        for (const plot of this.crops) {
          if (plot.cropType && !plot.wateredToday) {
            plot.wateredToday = true;
          }
        }
      }
      this.world.weather = hourWeather;
    }

    if (this.world.weather !== prevWeather && !WORLD_MAPS[this.player.zone].isIndoor) {
      const msg =
        this.world.weather === 'mist'
          ? 'Cool mist rolls gently over the valley.'
          : this.world.weather === 'rain'
          ? 'Steady rain begins to fall, watering the fields.'
          : this.world.weather === 'ash_fall'
          ? 'Dark ash-fall drifts across the horizon.'
          : 'The skies clear above the frontier.';
      this.pushToast(msg, this.world.weather === 'ash_fall' ? 'warn' : 'info');
    }

    this.syncNPCSchedules(hours >= 2);
    this.emitHud();
  }

  private onNewDay() {
    this.world.day += 1;
    this.world.restsUsedToday = 0;
    this.world.skillUsesToday = 0;
    this.world.dailyTradeXp = 0;
    this.world.dailyContractsClaimedToday = [];

    // Daily Village Upkeep: phase-scaled granary draw prevents zero-effort day skipping
    // while keeping 365-day survival viable across all 16 distinct professions.
    const foodCost =
      this.world.phase >= 4 ? 2 :
      this.world.phase === 3 ? (this.world.day % 2 === 0 ? 2 : 1) : 1;
    if (this.world.foodReserves >= foodCost) {
      this.world.foodReserves -= foodCost;
    } else {
      this.world.foodReserves = 0;
      this.world.villageMorale = Math.max(0, this.world.villageMorale - 3);
    }

    // Prune previous days' opportunity claim keys cleanly
    const prefix = `${this.world.day}_`;
    this.world.claimedOpportunityKeys = this.world.claimedOpportunityKeys.filter((k) =>
      k.startsWith(prefix)
    );

    // Grow watered crops (Phase 3+ Ash Blight stalls 25% of ordinary crops unless Demon Root or Farmer!)
    for (const plot of this.crops) {
      if (plot.cropType && plot.wateredToday && plot.stage < 3) {
        const blighted =
          this.world.phase >= 3 &&
          plot.cropType !== 'demon_root' &&
          this.player.professionId !== 'farmer' &&
          Math.random() < 0.25;
        if (!blighted) {
          plot.daysGrown += 1;
          plot.stage = Math.min(3, Math.floor((plot.daysGrown / plot.daysRequired) * 3));
        }
      }
      plot.wateredToday = false;
    }

    // Respawn destructibles
    for (const node of this.destructibles) {
      if (node.respawnDay > 0 && this.world.day >= node.respawnDay) {
        node.respawnDay = 0;
        node.hp = node.maxHp;
      }
    }

    // Phase Transitions (Day 91, 181, 271, 365)
    const prevPhase = this.world.phase;
    const nextPhase: InvasionPhase =
      this.world.day >= 271 ? 4 :
      this.world.day >= 181 ? 3 :
      this.world.day >= 91 ? 2 : 1;

    if (nextPhase !== prevPhase) {
      this.world.phase = nextPhase;
      this.spawnEnemiesForPhase(nextPhase);
      soundEngine.playLevelUp();
      const phaseTitle =
        nextPhase === 2 ? 'Phase 2: The Wind (Refugees & Shortages)' :
        nextPhase === 3 ? 'Phase 3: The Storm (Open War & Plague)' :
        'Phase 4: The End (Crimson Eclipse)';
      this.pushToast(phaseTitle, 'danger');
    }

    const squadMods = this.getActiveSoldierSquadModifiers();
    if (this.player.professionId === 'soldier' && this.world.soldierSquad) {
      this.world.soldierSquad.readiness = Math.min(
        100,
        this.world.soldierSquad.readiness + squadMods.overnightReadinessGain
      );
    }

    // Phase 3+: War attrition on Garrison Supplies (mitigated by Soldier veteran squads & Phalanx)
    if (this.world.phase >= 3 && !this.world.demonKingDefeated) {
      const trained = Boolean(this.legacy.soldierTrainedRecruits);
      let armyAttrition =
        this.world.phase === 3
          ? (this.world.day % (trained ? 3 : 2) === 0 ? 1 : 0)
          : (trained && this.world.day % 3 === 0 ? 0 : 1);
      if (this.player.professionId === 'soldier') {
        armyAttrition = Math.max(0, armyAttrition - squadMods.overnightAttritionSave);
      }
      if (armyAttrition > 0) {
        this.world.armySupplies = Math.max(0, this.world.armySupplies - armyAttrition);
        if (this.world.armySupplies === 0) {
          this.world.villageMorale = Math.max(0, this.world.villageMorale - 2);
        }
      }
    }

    // Phase 3+: Demon Plague outbreaks among townsfolk
    if (this.world.phase >= 3 && !this.world.plagueCuredThisRun && !this.legacy.plagueCured) {
      const cap = this.world.phase >= 4 ? 4 : 3;
      const healthyCivs = this.npcs.filter(
        (n) => n.status === 'alive' && n.id !== 'kael' && n.id !== 'dorn' && n.id !== 'corvus'
      );
      const currentSick = this.npcs.filter((n) => n.status === 'sick').length;
      if (currentSick < cap && healthyCivs.length > 0 && (nextPhase === 3 || Math.random() < 0.4)) {
        const victim = healthyCivs[Math.floor(Math.random() * healthyCivs.length)];
        victim.status = 'sick';
        victim.speechBubble = '*cough* Need tonic...';
        victim.speechTimer = 4;
        this.pushToast(`PLAGUE · ${getNPCDef(victim.id).name} fell ill! Treat with Moonleaf Tonic or Panacea.`, 'warn');
      }
    }
    const sickNow = this.npcs.filter((n) => n.status === 'sick').length;
    this.world.plagueActiveCount = sickNow;
    if (sickNow > 0) {
      this.world.villageMorale = Math.max(0, this.world.villageMorale - Math.ceil(sickNow / 2));
    }

    // Market fluctuations
    if (this.world.day % 5 === 0) {
      const base = this.world.phase === 1 ? 1.0 : this.world.phase === 2 ? 1.35 : this.world.phase === 3 ? 1.85 : 2.4;
      const variance = (Math.random() - 0.3) * 0.4;
      this.world.marketMultiplier = Number(Math.max(0.75, base + variance).toFixed(2));
      this.world.marketEventLabel =
        this.world.marketMultiplier > 1.7 ? 'Wartime Scarcity Surge' :
        this.world.marketMultiplier > 1.2 ? 'Supply Routes Strained' : 'Steady Market';
    }

    // Demon threat pressure & natural scout replenishment
    let threatStep =
      this.world.phase === 1 ? 0.25 :
      this.world.phase === 2 ? 0.4 :
      this.world.phase === 3 ? 0.55 : 0.7;
    if (this.legacy.abyssSealed) threatStep = Math.max(0.15, threatStep - 0.18);
    if (this.legacy.plagueCured) threatStep = Math.max(0.12, threatStep - 0.06);
    this.world.demonThreat = Math.min(100, Number((this.world.demonThreat + threatStep).toFixed(1)));
    if (!this.world.zoneLastEnemyDay) this.world.zoneLastEnemyDay = {};
    this.world.zoneLastEnemyDay.forest = this.world.day;
    this.world.zoneLastEnemyDay.mine = this.world.day;
    this.replenishFrontierDemons('forest');
    this.replenishFrontierDemons('mine');
    if (this.world.phase >= 2) this.replenishFrontierDemons('tower');
    if (this.world.discoveredZones.includes('deep_mine')) {
      this.world.zoneLastEnemyDay.deep_mine = this.world.day;
      this.replenishFrontierDemons('deep_mine');
    }
    if (this.world.discoveredZones.includes('battlefield')) {
      this.world.zoneLastEnemyDay.battlefield = this.world.day;
      this.replenishFrontierDemons('battlefield');
    }
    if (this.world.discoveredZones.includes('harbor')) {
      this.world.zoneLastEnemyDay.harbor = this.world.day;
      this.replenishFrontierDemons('harbor');
    }

    // Phase 4: Crimson Eclipse Siege pressure on Plaza perimeter if Garrison weak or Threat high
    if (
      this.world.phase === 4 &&
      (this.world.armySupplies < 70 || this.world.demonThreat >= 85) &&
      !this.world.demonKingDefeated &&
      this.world.day % 2 === 0
    ) {
      const plazaRaiders = this.enemies.filter((e) => e.zone === 'plaza' && e.hp > 0).length;
      if (plazaRaiders < 2) {
        this.spawnMonsterFromDef(
          getBestiaryDef(this.world.day % 4 === 0 ? 'siege_colossus' : 'eclipse_zealot'),
          'plaza',
          28,
          13
        );
        this.pushToast('ECLIPSE SIEGE · Demons breached Plaza East Gate!', 'danger');
      }
    }

    // Resolve lingering yesterday incursion if ignored, then trigger today's Town Calendar Event
    if (this.world.incursionEnemiesRemaining > 0) {
      const lossScale = this.player.professionId === 'soldier' ? squadMods.incursionLossScale : 1;
      const threatGain = Math.max(1, Math.round(6 * lossScale));
      const moraleLoss = Math.max(1, Math.round(4 * lossScale));
      const armyLoss = Math.max(1, Math.round(3 * lossScale));
      this.world.demonThreat = Math.min(100, this.world.demonThreat + threatGain);
      this.world.villageMorale = Math.max(0, this.world.villageMorale - moraleLoss);
      this.world.armySupplies = Math.max(0, this.world.armySupplies - armyLoss);
      this.world.foodReserves = Math.max(0, this.world.foodReserves - 1);
      this.enemies = this.enemies.filter((e) => !e.id.startsWith('incursion_'));
      this.world.incursionEnemiesRemaining = 0;
      this.pushToast(
        `Yesterday’s unrepelled demon raiders withdrew (+${threatGain}% Threat, -${moraleLoss} Morale, -${armyLoss} Army).`,
        'warn'
      );
    }

    const todayEvent = getTownEventForDay(this.world.day, this.world.phase);
    if (todayEvent.type === 'demon_incursion') {
      this.spawnIncursionWave(this.world.day, this.world.phase);
      soundEngine.playHit(true);
      this.pushToast(`EVENT · ${todayEvent.title}: Raiders spotted near Plaza & Forest!`, 'danger');
    } else if (todayEvent.type === 'market_day') {
      soundEngine.playCoin();
      this.pushToast(`EVENT · ${todayEvent.title}: +35% sell prices & -15% buys today!`, 'good');
    } else if (todayEvent.type === 'festival') {
      soundEngine.playLevelUp();
      this.pushToast(`EVENT · ${todayEvent.title}: Open Board [B] to join the festival!`, 'good');
    } else if (todayEvent.type === 'arcane_night') {
      soundEngine.playSpell();
      this.pushToast(`EVENT · ${todayEvent.title}: Tower Mana Shards yield double drops!`, 'info');
    }

    // Day 365 Climax Check!
    if (this.world.day >= 365 && !this.world.runEnded) {
      this.resolveDay365Climax();
    }
  }

  public getCurrentTownEvent(): TownEventDef {
    return getTownEventForDay(this.world.day, this.world.phase);
  }

  public getEffectiveMarketMultiplier(): { buyMult: number; sellMult: number } {
    const base = this.world.marketMultiplier;
    const isMarketDay = this.getCurrentTownEvent().type === 'market_day';
    const hasLedgerBuff = this.player?.activeBuff?.name === 'Golden Ledger';
    // Merchant legacy: inherited trade contacts lower wholesale prices.
    const contactDiscount = 1 - Math.min(0.08, (this.legacy.merchantContacts || 0) * 0.02);
    const buyMult = (isMarketDay ? Number((base * 0.85).toFixed(2)) : base) * contactDiscount;
    let sellMult = isMarketDay ? base * 1.35 : base;
    if (hasLedgerBuff) sellMult *= 1.25;
    return {
      buyMult,
      sellMult: Number(sellMult.toFixed(2)),
    };
  }

  private spawnIncursionWave(day: number, phase: InvasionPhase) {
    const waveSpecs: Array<{ kind: EnemyKind; zone: ZoneId; x: number; y: number }> = [
      { kind: phase >= 3 ? 'shadow_stalker' : 'imp', zone: 'plaza', x: 27, y: 12 },
      { kind: phase >= 4 ? 'demon_vanguard' : phase >= 2 ? 'shadow_stalker' : 'imp', zone: 'plaza', x: 29, y: 14 },
    ];
    if (phase >= 2) {
      waveSpecs.push({ kind: phase >= 3 ? 'abyss_golem' : 'imp', zone: 'forest', x: 10, y: 12 });
    }
    if (phase >= 3) {
      waveSpecs.push({ kind: 'demon_vanguard', zone: 'battlefield', x: 20, y: 13 });
    }
    if (phase >= 4) {
      waveSpecs.push({ kind: 'demon_vanguard', zone: 'farm', x: 16, y: 12 });
    }

    for (let i = 0; i < waveSpecs.length; i++) {
      const s = waveSpecs[i];
      const stats =
        s.kind === 'imp' ? { name: 'Incursion Imp', hp: 34, dmg: 6, spd: 2.3, col: '#f43f5e' } :
        s.kind === 'shadow_stalker' ? { name: 'Raider Stalker', hp: 58, dmg: 10, spd: 2.9, col: '#a855f7' } :
        s.kind === 'abyss_golem' ? { name: 'Breach Golem', hp: 88, dmg: 14, spd: 1.5, col: '#6366f1' } :
        { name: 'Raid Vanguard', hp: 125, dmg: 17, spd: 2.1, col: '#dc2626' };

      this.enemies.push({
        id: `incursion_${day}_${i}_${this.nextId++}`,
        zone: s.zone,
        kind: s.kind,
        name: stats.name,
        x: s.x,
        y: s.y,
        vx: 0,
        vy: 0,
        hp: stats.hp,
        maxHp: stats.hp,
        damage: stats.dmg,
        speed: stats.spd,
        color: stats.col,
        state: 'patrol',
        stateTimer: 1,
        hitFlash: 0,
        attackAngle: 0,
      });
    }
    this.world.incursionEnemiesRemaining = waveSpecs.length;
  }

  public triggerTownEventAction(): string | null {
    const ev = this.getCurrentTownEvent();
    if (ev.type === 'none') return 'No special town event active today.';
    if (this.world.eventResolvedDay === this.world.day) {
      return 'Today’s special event action has already been claimed.';
    }

    if (ev.type === 'festival') {
      this.world.eventResolvedDay = this.world.day;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 30);
      this.player.gold += 25;
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 6);
      this.player.activeBuff = {
        name: `${ev.title} Spirit`,
        attackBonus: 7,
        defenseBonus: 5,
        hoursLeft: 14,
      };
      this.grantQuestXp(45, ev.title);
      soundEngine.playLevelUp();
      this.spawnParticles(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE + 21, '#fbbf24', 18);
      this.pushToast(`${ev.title}: Claimed +25g, +6 Morale, +45 Quest XP & +7 ATK/+5 DEF!`, 'good');
      this.emitHud();
      return 'Festival boon claimed!';
    }

    if (ev.type === 'market_day') {
      if (this.player.gold < 20) return 'Need 20 gold for the Caravan Parcel.';
      this.player.gold -= 20;
      this.world.eventResolvedDay = this.world.day;
      this.addItem('herbal_tonic', 1);
      this.addItem('mana_crystal', 1);
      this.addItem('iron_ore', 2);
      this.grantQuestXp(45, ev.title);
      soundEngine.playCoin();
      this.pushToast('Grand Market Parcel claimed (+45 Quest XP): Tonic, Mana Shard & Iron Ore x2!', 'good');
      this.emitHud();
      return 'Caravan Parcel acquired!';
    }

    if (ev.type === 'arcane_night') {
      if (!this.consumeActionEffort(8, 5, 'channel leylines')) {
        return 'Exhausted! Rest before channeling leylines.';
      }
      this.world.eventResolvedDay = this.world.day;
      this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 35);
      this.addItem('mana_crystal', 1);
      this.grantQuestXp(45, ev.title);
      soundEngine.playSpell();
      this.pushToast('Leyline Convergence channeled (+35 Focus, +1 Mana Shard, +45 Quest XP)!', 'good');
      this.emitHud();
      return 'Leyline channeled!';
    }

    if (ev.type === 'demon_incursion') {
      if (this.world.incursionEnemiesRemaining <= 0) {
        return 'All incursion raiders have already been repelled today.';
      }
      if (this.player.gold < 30) return 'Need 30 gold to fund a Garrison Volley.';
      this.player.gold -= 30;
      this.world.eventResolvedDay = this.world.day;
      this.grantQuestXp(30, ev.title);
      const volleyDmg = 65 + Math.round(this.world.armySupplies * 0.75);
      let repelled = 0;
      for (const e of this.enemies) {
        if (e.id.startsWith('incursion_') && e.hp > 0) {
          e.hp -= volleyDmg;
          e.hitFlash = 0.25;
          if (e.hp <= 0) {
            e.hp = 0;
            repelled += 1;
            const res = logBestiaryEvent(this.legacy, e.bestiaryId || e.kind, this.world.day, true);
            this.legacy = res.next;
          }
        }
      }
      const aliveAfter = this.enemies.filter((e) => e.id.startsWith('incursion_') && e.hp > 0).length;
      this.world.incursionEnemiesRemaining = aliveAfter;
      if (repelled > 0) {
        this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - repelled * 1.5).toFixed(1)));
      }
      if (aliveAfter === 0) {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + 4);
        this.world.villageMorale = Math.min(100, this.world.villageMorale + 4);
        this.syncNPCSchedules(false);
      }
      soundEngine.playAnvil(true);
      this.pushToast(
        aliveAfter === 0
          ? `Garrison Volley (${volleyDmg} DMG) repelled all raiders! (+4 Army, +4 Morale)`
          : `Garrison Volley (${volleyDmg} DMG) weakened the breach; ${aliveAfter} vanguard remain!`,
        aliveAfter === 0 ? 'good' : 'warn'
      );
      this.emitHud();
      return 'Garrison volley launched!';
    }

    return null;
  }

  public getBoardTasksForProfession(): TaskBoardQuest[] {
    const pid = this.player.professionId;
    return TASK_BOARD_QUESTS.filter(
      (q) => q.professionId === pid || q.professionId === 'any'
    );
  }

  public isTaskRequirementMet(task: TaskBoardQuest): boolean {
    if (this.world.completedTaskIds.includes(task.id)) return false;
    if (task.requiresZone && !this.world.discoveredZones.includes(task.requiresZone)) return false;
    switch (task.reqType) {
      case 'item':
        return task.reqItemId ? this.getItemCount(task.reqItemId) >= task.reqQty : false;
      case 'demon_kills':
        return this.world.demonsSlainThisRun >= task.reqQty;
      case 'gold':
        return this.player.gold >= task.reqQty;
      case 'qi_stage':
        return this.player.qiStage >= task.reqQty;
      case 'skill_level': {
        return this.player.level >= task.reqQty;
      }
    }
  }

  public getTaskProgressLabel(task: TaskBoardQuest): string {
    if (task.requiresZone && !this.world.discoveredZones.includes(task.requiresZone)) {
      return `Discover ${WORLD_MAPS[task.requiresZone].name} to unlock this contract`;
    }
    switch (task.reqType) {
      case 'item': {
        const item = getItem(task.reqItemId || '');
        const have = task.reqItemId ? this.getItemCount(task.reqItemId) : 0;
        return `${item.name}: ${have}/${task.reqQty}`;
      }
      case 'demon_kills':
        return `Demons Slain: ${this.world.demonsSlainThisRun}/${task.reqQty}`;
      case 'gold':
        return `Gold: ${this.player.gold}/${task.reqQty}g`;
      case 'qi_stage':
        return `Qi Stage: ${this.player.qiStage}/${task.reqQty}`;
      case 'skill_level': {
        return `Profession Lv: ${this.player.level}/${task.reqQty}`;
      }
    }
  }

  public getDailyGuildContracts(): Array<{
    id: string;
    title: string;
    reqItemId: string;
    reqQty: number;
    rewardGold: number;
    rewardQuestXp: number;
    rewardSkillXp: number;
    reserveNote: string;
    reserveKind: 'food' | 'army' | 'morale';
    claimed: boolean;
    ready: boolean;
  }> {
    const day = this.world.day;
    const phase = this.world.phase;
    const claimedList = this.world.dailyContractsClaimedToday || [];

    const gatherPool = [
      { itemId: 'wood_common', qty: 3, title: 'Timber Palisade Quota', gold: 28, reserve: 'army' as const, note: '+4 Army Supplies' },
      { itemId: 'iron_ore', qty: 3, title: 'Foundry Iron Order', gold: 34, reserve: 'army' as const, note: '+4 Army Supplies' },
      { itemId: 'wild_herb', qty: 2, title: 'Infirmary Herb Quota', gold: 26, reserve: 'morale' as const, note: '+4 Village Morale' },
      { itemId: 'wheat', qty: 2, title: 'Granary Flour Call', gold: 30, reserve: 'food' as const, note: '+5 Food Reserves' },
      { itemId: 'river_fish', qty: 2, title: 'Garrison Rations: Fish', gold: 32, reserve: 'food' as const, note: '+5 Food Reserves' },
      { itemId: 'coal', qty: 3, title: 'Smithy Coal Shipment', gold: 30, reserve: 'army' as const, note: '+4 Army Supplies' },
    ];
    const artisanPool = [
      { itemId: 'herbal_tonic', qty: 1, title: 'Patrol Tonic Supply', gold: 36, reserve: 'morale' as const, note: '+5 Village Morale' },
      { itemId: 'hearth_stew', qty: 1, title: 'Gatehouse Warm Bowls', gold: 38, reserve: 'food' as const, note: '+6 Food Reserves' },
      { itemId: 'linen_cloth', qty: 2, title: 'Cloak Seam Requisition', gold: 34, reserve: 'army' as const, note: '+4 Army Supplies' },
      { itemId: 'mana_crystal', qty: 1, title: 'Beacon Shard Relay', gold: 40, reserve: 'army' as const, note: '+5 Army Supplies' },
    ];

    const gPick = gatherPool[day % gatherPool.length];
    const aPick = artisanPool[(day + phase) % artisanPool.length];
    const huntQty = phase >= 3 ? 2 : 1;

    const specs = [
      {
        id: 'daily_gather',
        title: gPick.title,
        reqItemId: gPick.itemId,
        reqQty: gPick.qty,
        rewardGold: gPick.gold,
        rewardQuestXp: 40,
        rewardSkillXp: 16,
        reserveNote: gPick.note,
        reserveKind: gPick.reserve,
      },
      {
        id: 'daily_artisan',
        title: aPick.title,
        reqItemId: aPick.itemId,
        reqQty: aPick.qty,
        rewardGold: aPick.gold,
        rewardQuestXp: 45,
        rewardSkillXp: 20,
        reserveNote: aPick.note,
        reserveKind: aPick.reserve,
      },
      {
        id: 'daily_bounty',
        title: 'Daily Abyssal Essence Bounty',
        reqItemId: 'demon_ichor',
        reqQty: huntQty,
        rewardGold: 45 * huntQty,
        rewardQuestXp: 55,
        rewardSkillXp: 22,
        reserveNote: '+5 Army & -3% Threat',
        reserveKind: 'army' as const,
      },
    ];

    return specs.map((s) => {
      const claimed = claimedList.includes(s.id);
      const ready = !claimed && this.getItemCount(s.reqItemId) >= s.reqQty;
      return { ...s, claimed, ready };
    });
  }

  public completeDailyContract(contractId: string): boolean {
    const contract = this.getDailyGuildContracts().find((c) => c.id === contractId);
    if (!contract || contract.claimed || !contract.ready) return false;
    if (!this.removeItem(contract.reqItemId, contract.reqQty)) return false;

    if (!Array.isArray(this.world.dailyContractsClaimedToday)) {
      this.world.dailyContractsClaimedToday = [];
    }
    this.world.dailyContractsClaimedToday.push(contractId);
    this.player.gold += contract.rewardGold;
    this.player.questsCompletedCount += 1;

    if (contract.reserveKind === 'food') {
      this.world.foodReserves = Math.min(100, this.world.foodReserves + 5);
    } else if (contract.reserveKind === 'morale') {
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 5);
    } else {
      this.world.armySupplies = Math.min(100, this.world.armySupplies + 5);
      if (contract.id === 'daily_bounty') {
        this.world.demonThreat = Math.max(0, Number((this.world.demonThreat - 3).toFixed(1)));
      }
    }

    soundEngine.playCoin();
    this.grantSkillXp(getProfessionById(this.player.professionId).primarySkill, contract.rewardSkillXp);
    this.grantQuestXp(contract.rewardQuestXp, contract.title);
    this.pushToast(
      `${contract.title} delivered! (+${contract.rewardGold}g, +${contract.rewardQuestXp} Quest XP, ${contract.reserveNote})`,
      'good'
    );
    this.saveActiveRun();
    this.emitHud();
    return true;
  }

  public getReadyTaskCount(): number {
    const boardReady = this.getBoardTasksForProfession().filter(
      (t) => this.world.phase >= t.minPhase && this.isTaskRequirementMet(t)
    ).length;
    const dailyReady = this.getDailyGuildContracts().filter((c) => c.ready).length;
    return boardReady + dailyReady;
  }

  public acceptTask(taskId: string) {
    if (
      this.world.acceptedTaskIds.includes(taskId) ||
      this.world.completedTaskIds.includes(taskId)
    ) {
      return;
    }
    this.world.acceptedTaskIds.push(taskId);
    soundEngine.playUiClick();
    this.emitHud();
  }

  public recordNpcTalk(npcId: string): { lineIdx: number } {
    const def = getNPCDef(npcId);
    const npc = this.npcs.find((n) => n.id === npcId);
    if (!npc) return { lineIdx: 0 };
    npc.talkCount += 1;
    if (npc.status !== 'dead') {
      npc.trust = Math.min(100, npc.trust + 4);
    }
    const phaseLines = def.dialogsByPhase[this.world.phase];
    const lineIdx = phaseLines.length > 0 ? npc.talkCount % phaseLines.length : 0;
    this.saveActiveRun();
    this.emitHud();
    return { lineIdx };
  }

  public getNPCStoryState(npcId: string): EvaluatedNPCStoryStep | null {
    const npc = this.npcs.find((n) => n.id === npcId);
    if (!npc) return null;
    return evaluateNPCStoryStep(npc, this.player, this.world, this.npcs);
  }

  private applyStoryConsequences(
    npc: NPCRuntimeState,
    def: ReturnType<typeof getNPCDef>,
    consequences?: NPCStoryConsequences
  ) {
    const trustDelta =
      typeof consequences?.trustDelta === 'number' ? consequences.trustDelta : 15;
    const respectDelta =
      typeof consequences?.respectDelta === 'number' ? consequences.respectDelta : 10;

    npc.trust = Math.max(0, Math.min(100, npc.trust + trustDelta));
    npc.respect = Math.max(0, Math.min(100, npc.respect + respectDelta));

    if (!consequences) return;

    if (typeof consequences.moraleDelta === 'number') {
      this.world.villageMorale = Math.max(
        0,
        Math.min(100, this.world.villageMorale + consequences.moraleDelta)
      );
    }
    if (typeof consequences.armyDelta === 'number') {
      this.world.armySupplies = Math.max(
        0,
        Math.min(100, this.world.armySupplies + consequences.armyDelta)
      );
    }
    if (typeof consequences.foodDelta === 'number') {
      this.world.foodReserves = Math.max(
        0,
        Math.min(100, this.world.foodReserves + consequences.foodDelta)
      );
    }
    if (typeof consequences.threatDelta === 'number') {
      this.world.demonThreat = Math.max(
        0,
        Math.min(100, Number((this.world.demonThreat + consequences.threatDelta).toFixed(1)))
      );
    }
    if (consequences.status === 'enlisted' && npc.status !== 'dead') {
      npc.status = 'enlisted';
    }
    if (consequences.cureIfSick && npc.status === 'sick') {
      npc.status = 'alive';
      this.world.patientsHealed += 1;
      this.world.plagueActiveCount = this.npcs.filter((n) => n.status === 'sick').length;
    }
    if (consequences.unlockSecret && !npc.secretDiscovered) {
      npc.secretDiscovered = true;
      if (!this.world.secretsFound.includes(def.secret)) {
        this.world.secretsFound.push(def.secret);
      }
    }
    if (consequences.unlockTestimony && !npc.testimonyCollected) {
      npc.testimonyCollected = true;
      const line = `${def.name}: ${def.testimony}`;
      if (!this.world.testimoniesCollected.includes(line)) {
        this.world.testimoniesCollected.push(line);
      }
    }
    if (consequences.legacySecretNote && !this.world.secretsFound.includes(consequences.legacySecretNote)) {
      this.world.secretsFound.push(consequences.legacySecretNote);
    }
    if (typeof consequences.rewardGold === 'number' && consequences.rewardGold > 0) {
      this.player.gold += consequences.rewardGold;
    }
    if (consequences.rewardItems) {
      for (const r of consequences.rewardItems) {
        this.addItem(r.id, r.qty);
      }
    }
    if (consequences.rewardSkillXp && consequences.rewardSkill) {
      this.grantSkillXp(consequences.rewardSkill, consequences.rewardSkillXp);
    }
  }

  public completeNpcQuest(npcId: string, choiceId?: string): boolean {
    const def = getNPCDef(npcId);
    const npc = this.npcs.find((n) => n.id === npcId);
    if (!npc || npc.status === 'dead' || npc.questCompleted) return false;

    const arc = getNPCStoryArc(npcId);
    if (arc.length > 0) {
      npc.questArcId = npc.questArcId || npc.id;
      npc.questStep = Math.max(0, Math.min(arc.length, npc.questStep));
      if (npc.questStep >= arc.length) {
        npc.questCompleted = true;
        return false;
      }

      const evalState = evaluateNPCStoryStep(npc, this.player, this.world, this.npcs);
      const step = evalState.currentStep;
      if (!step || !evalState.requirementMet) return false;

      let chosen = null;
      if (evalState.choices.length > 0) {
        chosen = choiceId
          ? evalState.choices.find((c) => c.id === choiceId && c.available) || null
          : evalState.choices.find((c) => c.available) || null;
        if (!chosen) return false;
      }

      // Consume step requirements after validating everything.
      if (step.reqType === 'item') {
        if (!step.reqItemId || !this.removeItem(step.reqItemId, step.reqQty)) return false;
      } else if (step.reqType === 'gold') {
        if (this.player.gold < step.reqQty) return false;
        this.player.gold -= step.reqQty;
      }

      if (chosen?.reqItemId) {
        if (!this.removeItem(chosen.reqItemId, chosen.reqItemQty || 1)) return false;
      }
      if (chosen?.costGold) {
        if (this.player.gold < chosen.costGold) return false;
        this.player.gold -= chosen.costGold;
      }

      if (!npc.questChoices) npc.questChoices = {};
      if (chosen) {
        npc.questChoices[String(step.step)] = chosen.id;
        npc.questOutcome = chosen.outcomeText;
      } else if (step.outcomeText) {
        npc.questOutcome = step.outcomeText;
      }

      npc.questStep += 1;

      // Apply base step consequences and chosen branch consequences.
      const mergedConsequences: NPCStoryConsequences = {
        ...step.consequences,
        ...chosen?.consequences,
        rewardGold: (step.consequences?.rewardGold || 0) + (chosen?.consequences.rewardGold || 0),
        rewardItems: [
          ...(step.consequences?.rewardItems || []),
          ...(chosen?.consequences.rewardItems || []),
        ],
      };
      this.applyStoryConsequences(npc, def, mergedConsequences);

      this.player.gold += step.rewardGold;
      if (step.rewardItems) {
        for (const r of step.rewardItems) this.addItem(r.id, r.qty);
      }
      this.player.questsCompletedCount += 1;
      soundEngine.playCoin();
      if (step.rewardSkillXp) {
        this.grantSkillXp(step.rewardSkill || 'lore', step.rewardSkillXp);
      }
      this.grantQuestXp(75, step.title);
      const totalGold = step.rewardGold + (chosen?.consequences.rewardGold || 0) + (step.consequences?.rewardGold || 0);
      if (npc.questStep >= arc.length) {
        npc.questCompleted = true;
        this.pushToast(
          `Completed "${def.name}" arc: ${chosen ? chosen.label : step.title} (+${totalGold}g)!`,
          'good'
        );
      } else {
        this.pushToast(
          `Completed "${step.title}" (${npc.questStep}/${arc.length}) (+${totalGold}g)!`,
          'good'
        );
      }
      this.syncActGoals();
      this.saveActiveRun();
      this.emitHud();
      return true;
    }

    // Single-step fallback (safety only).
    if (!this.removeItem(def.questItemRequired, 1)) return false;
    npc.questCompleted = true;
    npc.questStep = 1;
    npc.trust = Math.min(100, npc.trust + 25);
    npc.respect = Math.min(100, npc.respect + 20);
    this.player.gold += def.questRewardGold;
    this.player.questsCompletedCount += 1;
    soundEngine.playCoin();
    this.pushToast(`Completed "${def.questTitle}" (+${def.questRewardGold}g, +75 Quest XP)!`, 'good');
    this.grantQuestXp(75, def.questTitle);
    this.syncActGoals();
    this.saveActiveRun();
    this.emitHud();
    return true;
  }

  public cureOrTreatNpc(npcId: string): { ok: boolean; curedPlague: boolean; message: string } {
    const def = getNPCDef(npcId);
    const npc = this.npcs.find((n) => n.id === npcId);
    if (!npc || npc.status === 'dead') {
      return { ok: false, curedPlague: false, message: 'Villager is unavailable.' };
    }

    if (npc.status === 'sick') {
      const usedPanacea = this.removeItem('plague_panacea', 1);
      const usedTonic = !usedPanacea && this.removeItem('herbal_tonic', 1);
      if (!usedPanacea && !usedTonic) {
        return { ok: false, curedPlague: false, message: 'Need Sanctified Panacea or Moonleaf Tonic.' };
      }
      npc.status = 'alive';
      npc.trust = Math.min(100, npc.trust + 20);
      npc.respect = Math.min(100, npc.respect + 12);
      this.world.patientsHealed += 1;
      this.world.villageMorale = Math.min(100, this.world.villageMorale + (usedPanacea ? 8 : 5));
      this.world.plagueActiveCount = this.npcs.filter((n) => n.status === 'sick').length;
      if (usedPanacea) {
        this.world.plagueCuredThisRun = true;
        this.legacy.plagueCured = true;
      }
      this.grantSkillXp('alchemy', usedPanacea ? 42 : 32);
      this.grantQuestXp(35, `Cured ${def.name}`);
      soundEngine.playSplash();
      const msg = `Cured ${def.name} of Demon Plague (+${usedPanacea ? 8 : 5} Morale, +35 Quest XP)!`;
      this.pushToast(msg, 'good');
      this.saveActiveRun();
      this.emitHud();
      return { ok: true, curedPlague: true, message: msg };
    }

    if (!this.removeItem('herbal_tonic', 1)) {
      return { ok: false, curedPlague: false, message: 'Need Moonleaf Tonic.' };
    }
    npc.trust = Math.min(100, npc.trust + 15);
    this.world.patientsHealed += 1;
    this.world.villageMorale = Math.min(100, this.world.villageMorale + 4);
    this.grantSkillXp('alchemy', 30);
    soundEngine.playSplash();
    const msg = `Treated ${def.name} with Moonleaf Tonic (+4 Morale).`;
    this.pushToast(msg, 'good');
    this.saveActiveRun();
    this.emitHud();
    return { ok: true, curedPlague: false, message: msg };
  }

  public completeTask(taskId: string, inPersonNpcId?: string): boolean {
    const task = TASK_BOARD_QUESTS.find((t) => t.id === taskId);
    if (!task || this.world.completedTaskIds.includes(taskId)) return false;
    if (this.world.phase < task.minPhase || !this.isTaskRequirementMet(task)) return false;

    if (task.reqType === 'item' && task.reqItemId) {
      this.removeItem(task.reqItemId, task.reqQty);
    } else if (task.reqType === 'gold') {
      this.player.gold -= task.reqQty;
    }

    this.world.completedTaskIds.push(taskId);
    this.world.acceptedTaskIds = this.world.acceptedTaskIds.filter((id) => id !== taskId);
    this.player.questsCompletedCount += 1;

    const isInPerson = inPersonNpcId !== undefined && inPersonNpcId === task.issuerNpcId;
    const bonusGold = isInPerson && task.rewardGold > 0 ? Math.max(10, Math.round(task.rewardGold * 0.2)) : 0;
    const totalGold = task.rewardGold + bonusGold;
    if (totalGold > 0) this.player.gold += totalGold;

    if (task.rewardItems) {
      for (const st of task.rewardItems) {
        this.addItem(st.id, st.qty);
      }
    }
    if (task.rewardBuff) {
      this.player.activeBuff = { ...task.rewardBuff };
    }
    if (task.rewardTownStats) {
      if (task.rewardTownStats.army) {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + task.rewardTownStats.army);
      }
      if (task.rewardTownStats.morale) {
        this.world.villageMorale = Math.min(100, this.world.villageMorale + task.rewardTownStats.morale);
      }
      if (task.rewardTownStats.food) {
        this.world.foodReserves = Math.min(100, this.world.foodReserves + task.rewardTownStats.food);
      }
    }

    const tierQuestXp = task.tier === 1 ? 50 : task.tier === 2 ? 90 : 140;
    const totalQuestXp = tierQuestXp + (isInPerson ? 15 : 0);

    const issuer = this.npcs.find((n) => n.id === task.issuerNpcId);
    if (issuer) {
      issuer.trust = Math.min(100, issuer.trust + 12 + (isInPerson ? 5 : 0));
      issuer.respect = Math.min(100, issuer.respect + 10 + (isInPerson ? 5 : 0));
    }

    soundEngine.playLevelUp();
    this.pushToast(
      isInPerson
        ? `Handed "${task.title}" to ${getNPCDef(task.issuerNpcId).name}! (+${bonusGold}g, +${totalQuestXp} Quest XP)`
        : `Task Completed: "${task.title}" (+${totalQuestXp} Quest XP)!`,
      'good'
    );
    this.grantQuestXp(totalQuestXp, task.title);
    if (task.rewardSkillXp) {
      this.grantSkillXp(getProfessionById(this.player.professionId).primarySkill, task.rewardSkillXp);
    }
    this.saveActiveRun();
    this.emitHud();
    return true;
  }

  public getNPCReadyTasks(npcId: string): TaskBoardQuest[] {
    const pid = this.player.professionId;
    return TASK_BOARD_QUESTS.filter(
      (q) =>
        q.issuerNpcId === npcId &&
        (q.professionId === pid || q.professionId === 'any') &&
        this.world.phase >= q.minPhase &&
        this.isTaskRequirementMet(q)
    );
  }

  public getNPCOpportunity(npcId: string): {
    opportunity: NPCOpportunityDef | null;
    isMatch: boolean;
    claimed: boolean;
    sourceLabel: string;
  } {
    const ev = this.getCurrentTownEvent();
    const res = resolveNPCScheduleEntry(
      npcId,
      this.world.hour,
      this.world.phase,
      this.world.weather,
      ev.type,
      this.world.incursionEnemiesRemaining > 0
    );
    const opp = res.entry.opportunity || null;
    if (!opp) {
      return { opportunity: null, isMatch: false, claimed: false, sourceLabel: res.sourceLabel };
    }
    const key = `${this.world.day}_${opp.id}`;
    return {
      opportunity: opp,
      isMatch: isOpportunityMatch(opp, this.player.professionId),
      claimed: this.world.claimedOpportunityKeys.includes(key),
      sourceLabel: res.sourceLabel,
    };
  }

  public claimNPCOpportunity(npcId: string): boolean {
    const npc = this.npcs.find((n) => n.id === npcId);
    const { opportunity, claimed } = this.getNPCOpportunity(npcId);
    if (!npc || !opportunity || claimed) return false;

    const key = `${this.world.day}_${opportunity.id}`;
    this.world.claimedOpportunityKeys.push(key);

    if (opportunity.rewardGold) {
      this.player.gold += opportunity.rewardGold;
      soundEngine.playCoin();
    }
    if (opportunity.rewardItems) {
      for (const st of opportunity.rewardItems) {
        this.addItem(st.id, st.qty);
      }
    }
    if (opportunity.rewardBuff) {
      this.player.activeBuff = { ...opportunity.rewardBuff };
    }
    if (opportunity.rewardSkillXp) {
      this.grantSkillXp(opportunity.rewardSkillXp.skill, opportunity.rewardSkillXp.amount);
    }
    if (opportunity.rewardTownStats) {
      if (opportunity.rewardTownStats.army) {
        this.world.armySupplies = Math.min(100, this.world.armySupplies + opportunity.rewardTownStats.army);
      }
      if (opportunity.rewardTownStats.morale) {
        this.world.villageMorale = Math.min(100, this.world.villageMorale + opportunity.rewardTownStats.morale);
      }
      if (opportunity.rewardTownStats.food) {
        this.world.foodReserves = Math.min(100, this.world.foodReserves + opportunity.rewardTownStats.food);
      }
    }
    if (opportunity.rewardHeal) {
      if (opportunity.rewardHeal.hp) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + opportunity.rewardHeal.hp);
      }
      if (opportunity.rewardHeal.stamina) {
        this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + opportunity.rewardHeal.stamina);
        this.player.fatigue = Math.max(0, this.player.fatigue - 10);
      }
      if (opportunity.rewardHeal.focus) {
        this.player.focus = Math.min(this.player.maxFocus, this.player.focus + opportunity.rewardHeal.focus);
      }
    }
    if (opportunity.rewardQiStage && this.player.professionId === 'cultivator') {
      this.player.qiStage = Math.min(10, this.player.qiStage + opportunity.rewardQiStage);
    }

    npc.trust = Math.min(100, npc.trust + 6);
    npc.respect = Math.min(100, npc.respect + 5);
    npc.speechBubble = opportunity.title;
    npc.speechTimer = 3.5;

    soundEngine.playLevelUp();
    this.spawnParticles(npc.x * TILE_SIZE + 21, npc.y * TILE_SIZE + 21, getNPCDef(npcId).color, 12);
    this.pushToast(`${getNPCDef(npcId).name} · ${opportunity.title}: +35 Quest XP`, 'good');
    this.grantQuestXp(35, opportunity.title);
    this.syncActGoals();
    this.saveActiveRun();
    this.emitHud();
    return true;
  }

  public syncActGoals(silent = false) {
    if (!this.player || !this.world || this.syncingActGoals) return;
    this.syncingActGoals = true;
    try {
      const prevSet = new Set(this.world.completedActGoals || []);
      const progression = evaluateProfessionActProgression(this.player.professionId, this.getEndingContext());
      const newlyCompleted = progression.goals.filter((g) => g.completed && !prevSet.has(g.id));
      const merged = Array.from(new Set([...(this.world.completedActGoals || []), ...progression.completedIds]));
      this.world.completedActGoals = merged;

      if (!silent && !this.world.runEnded && newlyCompleted.length > 0) {
        for (const goal of newlyCompleted) {
          const xp = goal.act === 1 ? 40 : goal.act === 2 ? 60 : 85;
          const nextAct = progression.goals.find((g) => g.act === goal.act + 1);
          soundEngine.playLevelUp();
          if (nextAct) {
            const gateNote =
              this.world.phase >= nextAct.minPhase
                ? `Act ${nextAct.act === 2 ? 'II' : 'III'} unlocked!`
                : `Act ${nextAct.act === 2 ? 'II' : 'III'} opens in Phase ${nextAct.minPhase}.`;
            this.pushToast(`Act ${goal.act === 1 ? 'I' : 'II'} Complete (+${xp} Quest XP) · ${gateNote}`, 'good');
          } else {
            const prof = getProfessionById(this.player.professionId);
            this.pushToast(`Act III Complete (+${xp} Quest XP) · ${prof.name} Mastery ready for Climax!`, 'good');
          }
          this.grantQuestXp(xp, `${getProfessionById(this.player.professionId).name} Act ${goal.act}`);
        }
      }
    } finally {
      this.syncingActGoals = false;
    }
  }

  public getActProgression() {
    return evaluateProfessionActProgression(this.player.professionId, this.getEndingContext());
  }

  private getEndingContext() {
    const npcTrusts: Record<string, number> = {};
    for (const npc of this.npcs) {
      npcTrusts[npc.id] = npc.trust;
    }
    return {
      player: this.player,
      world: this.world,
      legacy: this.legacy,
      sickNpcCount: this.npcs.filter((n) => n.status === 'sick').length,
      npcTrusts,
    };
  }

  /** Public so the summary path and the bot audit resolve endings the same way. */
  public resolveCampaignEnding() {
    if (this.world.runEnded) return;
    this.syncActGoals();
    this.resolveDay365Climax();
  }

  private resolveDay365Climax() {
    const ending = evaluateProfessionEnding(this.player.professionId, this.getEndingContext());
    const townCollapsed =
      this.world.foodReserves <= 0 ||
      (this.world.armySupplies <= 0 && this.world.villageMorale <= 0);

    if (this.world.demonKingDefeated) {
      this.commitVictoryLegacy('VICTORY_SLAYER', ending.victorySummary);
      return;
    }
    if (ending.victory && !townCollapsed) {
      this.commitVictoryLegacy('VICTORY_SURVIVOR', ending.victorySummary);
      return;
    }
    this.commitFallenLegacy('FALLEN', ending.defeatSummary);
  }

  public getJobClimaxStatus(): EvaluatedJobClimax {
    const sickCount = this.npcs.filter((n) => n.status === 'sick').length;
    return evaluateJobClimax(this.player.professionId, {
      player: this.player,
      world: this.world,
      legacy: this.legacy,
      sickNpcCount: sickCount,
    });
  }

  public attemptJobClimax(): { ok: boolean; message: string } {
    if (this.world.climaxCompletedThisRun) {
      return { ok: false, message: 'This run’s Guild War Climax has already been anchored.' };
    }
    const status = this.getJobClimaxStatus();
    if (!status.allMet) {
      return { ok: false, message: 'Not all Climax requirements are fulfilled yet.' };
    }

    this.syncActGoals();
    const actCount = (this.world.completedActGoals || []).length;

    const def = JOB_CLIMAXES[this.player.professionId];
    this.world.climaxCompletedThisRun = true;

    if (def.worldReward.army) {
      this.world.armySupplies = Math.min(100, this.world.armySupplies + def.worldReward.army);
    }
    if (def.worldReward.morale) {
      this.world.villageMorale = Math.min(100, this.world.villageMorale + def.worldReward.morale + (actCount >= 2 ? 5 : 0));
    } else if (actCount >= 2) {
      this.world.villageMorale = Math.min(100, this.world.villageMorale + 5);
    }
    if (def.worldReward.food) {
      this.world.foodReserves = Math.min(100, this.world.foodReserves + def.worldReward.food);
    }
    if (def.worldReward.threatDelta) {
      this.world.demonThreat = Math.max(0, Number((this.world.demonThreat + def.worldReward.threatDelta).toFixed(1)));
    }
    if (def.worldReward.gold) {
      this.player.gold += def.worldReward.gold;
    }

    // Alchemist climax also wipes out active village plague immediately
    if (this.player.professionId === 'alchemist') {
      for (const npc of this.npcs) {
        if (npc.status === 'sick') {
          npc.status = 'alive';
          this.world.patientsHealed += 1;
        }
      }
      this.world.plagueActiveCount = 0;
      this.world.plagueCuredThisRun = true;
    }

    const updatedClimaxes = Array.from(
      new Set<ProfessionId>([...(this.legacy.completedJobClimaxes || []), this.player.professionId])
    );
    this.legacy = {
      ...this.legacy,
      ...def.legacyFlagUpdates,
      completedJobClimaxes: updatedClimaxes,
    };
    saveLegacy(this.legacy);

    this.grantQuestXp(80 + (actCount >= 3 ? 30 : 0), def.title);
    this.syncActGoals();
    soundEngine.playLevelUp();
    this.spawnParticles(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE + 21, '#fde047', 24);
    this.pushToast(
      `WAR CLIMAX COMPLETE · ${def.title} (${updatedClimaxes.length}/16 Voices United!)`,
      'good'
    );
    this.saveActiveRun();
    this.emitHud();
    return { ok: true, message: `${def.title} anchored into the United 16 Voices!` };
  }

  private syncNPCSchedules(instant: boolean) {
    const ev = this.getCurrentTownEvent();
    const incursionActive = this.world.incursionEnemiesRemaining > 0;

    for (const npc of this.npcs) {
      if (npc.status === 'dead') continue;
      const { entry } = resolveNPCScheduleEntry(
        npc.id,
        this.world.hour,
        this.world.phase,
        this.world.weather,
        ev.type,
        incursionActive
      );

      const changedZone = npc.targetZone !== entry.zone;
      const changedSpot = Math.hypot(npc.targetX - entry.x, npc.targetY - entry.y) > 1.2;

      npc.targetZone = entry.zone;
      npc.targetX = entry.x;
      npc.targetY = entry.y;
      npc.currentActivity = entry.activity;

      if (instant) {
        npc.zone = entry.zone;
        npc.x = entry.x;
        npc.y = entry.y;
        this.npcPathCache.delete(npc.id);
      } else if (changedZone || changedSpot) {
        this.npcPathCache.delete(npc.id);
        if (npc.zone === this.player.zone && !npc.speechBubble) {
          npc.speechBubble = changedZone
            ? `Heading to ${WORLD_MAPS[entry.zone].name}`
            : entry.activity.slice(0, 30);
          npc.speechTimer = 3.2;
        }
      }
    }
  }

  private getPortalHop(fromZone: ZoneId, toZone: ZoneId) {
    if (fromZone === toZone) return null;

    // NPCs now use the actual portal graph. This supports nested routes such as
    // Plaza → Forest → Battlefield and Mine → Lower Depths without guessing a hub.
    const queue: ZoneId[] = [fromZone];
    const previous = new Map<ZoneId, { from: ZoneId; portal: (typeof WORLD_MAPS)[ZoneId]['portals'][number] }>();
    const visited = new Set<ZoneId>([fromZone]);

    while (queue.length > 0) {
      const zone = queue.shift()!;
      for (const portal of WORLD_MAPS[zone].portals) {
        if (visited.has(portal.targetZone)) continue;
        visited.add(portal.targetZone);
        previous.set(portal.targetZone, { from: zone, portal });
        if (portal.targetZone === toZone) {
          let step = toZone;
          let edge = previous.get(step)!;
          while (edge.from !== fromZone) {
            step = edge.from;
            edge = previous.get(step)!;
          }
          return edge.portal;
        }
        queue.push(portal.targetZone);
      }
    }
    return null;
  }

  public findGridPath(zone: ZoneId, startX: number, startY: number, goalX: number, goalY: number): Array<{ x: number; y: number }> {
    return this.computeGridPath(zone, startX, startY, goalX, goalY);
  }

  private computeGridPath(zone: ZoneId, startX: number, startY: number, goalX: number, goalY: number): Array<{ x: number; y: number }> {
    const map = WORLD_MAPS[zone];
    const sx = Math.max(0, Math.min(map.width - 1, Math.round(startX)));
    const sy = Math.max(0, Math.min(map.height - 1, Math.round(startY)));
    const gx = Math.max(0, Math.min(map.width - 1, Math.round(goalX)));
    const gy = Math.max(0, Math.min(map.height - 1, Math.round(goalY)));

    if (sx === gx && sy === gy) return [{ x: gx, y: gy }];

    const isTileOpen = (col: number, row: number) => {
      if (col < 0 || col >= map.width || row < 0 || row >= map.height) return false;
      if (col === gx && row === gy) return true;
      if (col === sx && row === sy) return true;
      const t = map.tiles[row][col];
      return (
        t !== 'wall_stone' &&
        t !== 'wall_wood' &&
        t !== 'roof' &&
        t !== 'water' &&
        t !== 'deep_water' &&
        t !== 'mountain'
      );
    };

    const total = map.width * map.height;
    const visited = new Uint8Array(total);
    const parent = new Int32Array(total).fill(-1);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const startIdx = sy * map.width + sx;
    const goalIdx = gy * map.width + gx;
    visited[startIdx] = 1;
    queue[tail++] = startIdx;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let found = false;

    while (head < tail) {
      const cur = queue[head++];
      if (cur === goalIdx) {
        found = true;
        break;
      }
      const cx = cur % map.width;
      const cy = Math.floor(cur / map.width);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!isTileOpen(nx, ny)) continue;
        const nIdx = ny * map.width + nx;
        if (visited[nIdx]) continue;
        visited[nIdx] = 1;
        parent[nIdx] = cur;
        queue[tail++] = nIdx;
      }
    }

    if (!found) return [{ x: gx, y: gy }];

    const path: Array<{ x: number; y: number }> = [];
    let trace = goalIdx;
    while (trace !== -1 && trace !== startIdx) {
      path.push({ x: trace % map.width, y: Math.floor(trace / map.width) });
      trace = parent[trace];
    }
    path.reverse();
    return path.length > 0 ? path : [{ x: gx, y: gy }];
  }

  private updateNPCMovement(dt: number) {
    const moveSpeed = 2.45;
    for (const npc of this.npcs) {
      if (npc.speechTimer > 0) npc.speechTimer = Math.max(0, npc.speechTimer - dt);
      if (npc.status === 'dead') continue;

      let destX = npc.targetX;
      let destY = npc.targetY;
      let hopPortal: ReturnType<GameEngine['getPortalHop']> = null;

      if (npc.zone !== npc.targetZone) {
        hopPortal = this.getPortalHop(npc.zone, npc.targetZone);
        if (hopPortal) {
          destX = hopPortal.x;
          destY = hopPortal.y;
        } else {
          npc.zone = npc.targetZone;
          npc.x = npc.targetX;
          npc.y = npc.targetY;
          this.npcPathCache.delete(npc.id);
          continue;
        }
      }

      const distToFinal = Math.hypot(destX - npc.x, destY - npc.y);
      if (distToFinal <= 0.2) {
        if (hopPortal) {
          npc.zone = hopPortal.targetZone;
          npc.x = hopPortal.targetX;
          npc.y = hopPortal.targetY;
          this.npcPathCache.delete(npc.id);
          if (npc.zone === this.player.zone && !npc.speechBubble) {
            npc.speechBubble =
              npc.zone === npc.targetZone ? npc.currentActivity.slice(0, 30) : 'Passing through Plaza';
            npc.speechTimer = 2.8;
          }
        } else if (npc.zone === this.player.zone) {
          // Living micro-behaviors when settled at work/home!
          if (Math.random() < dt * 0.14) {
            if (npc.status === 'sick') {
              this.spawnParticles(npc.x * TILE_SIZE + 21, npc.y * TILE_SIZE + 14, '#c084fc', 3);
              if (npc.speechTimer <= 0) {
                npc.speechBubble = '*cough* Fever rising...';
                npc.speechTimer = 2.6;
              }
            } else {
              const def = getNPCDef(npc.id);
              // Co-located relationship banter check
              if (def.relationships && npc.lastBanterDay !== this.world.day) {
                const partner = def.relationships.find((r) => {
                  const other = this.npcs.find((o) => o.id === r.npcId);
                  return (
                    other &&
                    other.status !== 'dead' &&
                    other.zone === npc.zone &&
                    Math.hypot(other.x - npc.x, other.y - npc.y) < 5.5
                  );
                });
                if (partner) {
                  const partnerNpc = this.npcs.find((o) => o.id === partner.npcId);
                  const partnerDef = getNPCDef(partner.npcId);
                  npc.lastBanterDay = this.world.day;
                  npc.speechBubble = `Hey ${partnerDef.name.split(' ').pop()}, stay sharp!`;
                  npc.speechTimer = 3.2;
                  if (partnerNpc && partnerNpc.speechTimer <= 0) {
                    partnerNpc.lastBanterDay = this.world.day;
                    partnerNpc.speechBubble = `${def.name.split(' ')[0]}, good to see you!`;
                    partnerNpc.speechTimer = 3.2;
                  }
                }
              } else if (npc.speechTimer <= 0 && Math.random() < 0.15) {
                this.spawnParticles(npc.x * TILE_SIZE + 21, npc.y * TILE_SIZE + 12, def.color, 2);
                npc.speechBubble = npc.currentActivity.slice(0, 28);
                npc.speechTimer = 2.4;
              }
            }
          }
        }
        continue;
      }

      const sig = `${npc.zone}:${Math.round(destX)}:${Math.round(destY)}`;
      let cached = this.npcPathCache.get(npc.id);
      if (!cached || cached.sig !== sig || cached.steps.length === 0) {
        cached = {
          sig,
          steps: this.computeGridPath(npc.zone, npc.x, npc.y, destX, destY),
        };
        this.npcPathCache.set(npc.id, cached);
      }

      const nextNode = cached.steps[0];
      const wx = nextNode ? nextNode.x : destX;
      const wy = nextNode ? nextNode.y : destY;
      const dx = wx - npc.x;
      const dy = wy - npc.y;
      const stepDist = Math.hypot(dx, dy);

      if (stepDist <= 0.14) {
        npc.x = wx;
        npc.y = wy;
        cached.steps.shift();
      } else {
        const move = Math.min(stepDist, moveSpeed * dt);
        npc.x += (dx / stepDist) * move;
        npc.y += (dy / stepDist) * move;
        npc.walkFrame += dt * 10;
        npc.facing =
          Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      }
    }
  }

  public spawnMonsterFromDef(
    def: BestiaryDef,
    zone: ZoneId,
    x: number,
    y: number,
    idPrefix = 'enemy'
  ) {
    const phaseMult = 1 + (this.world.phase - 1) * 0.22;
    const scaledHp = Math.round(def.baseHp * phaseMult);
    const scaledDmg = Math.round(def.baseDmg * (1 + (this.world.phase - 1) * 0.15));

    this.enemies.push({
      id: `${idPrefix}_${this.nextId++}`,
      bestiaryId: def.id,
      zone,
      kind: def.kind,
      name: def.name,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: scaledHp,
      maxHp: scaledHp,
      damage: scaledDmg,
      speed: def.baseSpeed * 0.85,
      color: def.color,
      accentColor: def.accentColor,
      state: 'patrol',
      stateTimer: 1 + Math.random() * 1.8,
      hitFlash: 0,
      attackAngle: 0,
      bossPhase: 1,
      bossActionTimer: 2.2,
      shielded: false,
      shieldHitsRemaining: 0,
      isMiniBoss: def.isMiniBoss,
      abilityKind: def.abilityKind,
    });
  }

  private spawnEnemiesForPhase(phase: InvasionPhase) {
    const forestPool = pickMonsterPoolForZone('forest', phase, this.world.hour, this.world.weather);
    const minePool = pickMonsterPoolForZone('mine', phase, this.world.hour, this.world.weather);
    const towerPool = pickMonsterPoolForZone('tower', phase, this.world.hour, this.world.weather);
    const deepMinePool = pickMonsterPoolForZone('deep_mine', phase, this.world.hour, this.world.weather);
    const battlefieldPool = pickMonsterPoolForZone('battlefield', phase, this.world.hour, this.world.weather);

    const pickFrom = (pool: BestiaryDef[], idx: number) => pool[idx % pool.length] || getBestiaryDef('imp');

    this.spawnMonsterFromDef(pickFrom(forestPool, 0), 'forest', 16, 12);
    this.spawnMonsterFromDef(pickFrom(forestPool, 1), 'forest', 24, 11);
    this.spawnMonsterFromDef(pickFrom(minePool, 0), 'mine', 16, 10);
    this.spawnMonsterFromDef(pickFrom(minePool, 1), 'mine', 20, 5);

    if (phase >= 2) {
      this.spawnMonsterFromDef(pickFrom(towerPool, 0), 'tower', 14, 15);
    }
    if (phase >= 2 && this.world.discoveredZones.includes('deep_mine')) {
      this.spawnMonsterFromDef(pickFrom(deepMinePool, 0), 'deep_mine', 18, 16);
    }
    if (phase >= 3) {
      this.spawnMonsterFromDef(getBestiaryDef('demon_vanguard'), 'forest', 28, 12);
      if (this.world.discoveredZones.includes('battlefield')) {
        this.spawnMonsterFromDef(pickFrom(battlefieldPool, 0), 'battlefield', 20, 13);
      }
    }
    if (phase >= 4) {
      this.spawnMonsterFromDef(getBestiaryDef('siege_colossus'), 'plaza', 29, 13);
    }

    this.ensureRegionalMiniBosses();
  }

  private ensureRegionalMiniBosses() {
    const maybeSpawnMini = (id: string, zone: ZoneId, x: number, y: number) => {
      if (!this.enemies.some((e) => e.bestiaryId === id && e.zone === zone && e.hp > 0)) {
        this.spawnMonsterFromDef(getBestiaryDef(id), zone, x, y, 'miniboss');
      }
    };
    maybeSpawnMini('gnarlheart_patriarch', 'forest', 23, 15);
    maybeSpawnMini('obsidian_colossus', 'mine', 15, 5);
    if (this.world.phase >= 2) {
      maybeSpawnMini('void_harpy_matriarch', 'tower', 12, 10);
      maybeSpawnMini('abyssal_leviathan', 'forest', 16, 17);
    }
    if (this.world.phase >= 3 && this.world.discoveredZones.includes('deep_mine')) {
      maybeSpawnMini('void_driller', 'deep_mine', 18, 14);
    }
    if (this.world.phase >= 3 && this.world.discoveredZones.includes('battlefield')) {
      maybeSpawnMini('battlefield_commander', 'battlefield', 22, 13);
    }
  }

  private spawnEnemyNear(kind: EnemyEntity['kind'], zone: ZoneId, x: number, y: number) {
    const def = getBestiaryDef(kind);
    this.spawnMonsterFromDef(def, zone, x, y);
  }

  private fireEnemyProjectile(
    enemy: EnemyEntity,
    angle: number,
    kind: ProjectileEntity['kind'],
    speed = 6.2,
    dmgScale = 0.85
  ) {
    const color =
      kind === 'enemy_fireball' ? '#fb923c' :
      kind === 'enemy_spore' ? '#a3e635' :
      kind === 'enemy_tidal' ? '#22d3ee' : '#e879f9';
    this.projectiles.push({
      id: this.nextId++,
      zone: enemy.zone,
      kind,
      isEnemy: true,
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      damage: Math.max(4, Math.round(enemy.damage * dmgScale)),
      color,
      life: 2.1,
      maxLife: 2.1,
    });
  }

  private updateEnemies(dt: number) {
    const disguiseFactor = this.player.equippedOutfitId === 'demon_disguise' ? 0.45 : 1.0;
    const aggroRange = (this.player.isStealthed ? 2.2 : 6.5) * disguiseFactor;

    for (const e of this.enemies) {
      if (e.zone !== this.player.zone || e.hp <= 0) continue;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer && e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.vulnerableTimer && e.vulnerableTimer > 0) {
        e.vulnerableTimer = Math.max(0, e.vulnerableTimer - dt);
      }
      if (e.burnTimer && e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickTimer = (e.burnTickTimer ?? 1) - dt;
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 1;
          const burnDmg = Math.max(2, 3 + this.player.skills.arcana.level);
          e.hp -= burnDmg;
          this.spawnFloatingText(
            e.x * TILE_SIZE + 21,
            e.y * TILE_SIZE - 6,
            `BURN -${burnDmg}`,
            '#fb923c'
          );
          if (e.hp <= 0) {
            this.onEnemyDefeated(e);
            continue;
          }
        }
      }

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dist = Math.hypot(dx, dy);
      const baseAngle = Math.atan2(dy, dx);

      // ALttP Multi-Phase Boss AI for Malakor + Shielded Mini-Boss Transitions
      if (e.kind === 'demon_king') {
        const hpRatio = e.hp / e.maxHp;
        if ((e.bossPhase ?? 1) === 1 && hpRatio <= 0.66) {
          e.bossPhase = 2;
          e.shielded = true;
          e.shieldHitsRemaining = 3;
          this.spawnFloatingText(e.x * TILE_SIZE + 21, e.y * TILE_SIZE - 22, 'ECLIPSE SHIELD!', '#c084fc');
          this.pushToast('Malakor raises an Eclipse Shield & summons Ash Imps! Strike 3x or break with Weakness.', 'danger');
          const addsAlive = this.enemies.filter((o) => o.zone === 'forest' && o.kind === 'imp' && o.hp > 0).length;
          if (addsAlive < 2) {
            this.spawnMonsterFromDef(getBestiaryDef('imp'), 'forest', 28, 10, 'summon');
            this.spawnMonsterFromDef(getBestiaryDef('imp'), 'forest', 28, 14, 'summon');
          }
          for (let k = -2; k <= 2; k++) {
            this.fireEnemyProjectile(e, baseAngle + k * 0.34, 'enemy_fireball', 6.4, 0.85);
          }
        } else if ((e.bossPhase ?? 1) === 2 && hpRatio <= 0.33) {
          e.bossPhase = 3;
          e.shielded = false;
          // Blink near Frontier Gate
          const blinkSpots = [
            { x: 27, y: 12 },
            { x: 31, y: 10 },
            { x: 31, y: 14 },
          ];
          const spot = blinkSpots[Math.floor(Math.random() * blinkSpots.length)];
          if (this.isPositionWalkable('forest', spot.x, spot.y)) {
            e.x = spot.x;
            e.y = spot.y;
          }
          for (let k = 0; k < 6; k++) {
            this.fireEnemyProjectile(e, (Math.PI * 2 * k) / 6, 'enemy_voidbolt', 6.8, 0.9);
          }
          e.state = 'recover';
          e.stateTimer = 1.25;
          this.spawnFloatingText(e.x * TILE_SIZE + 21, e.y * TILE_SIZE - 24, 'PHASE 3: ECLIPSE FURY!', '#fbbf24');
          this.pushToast('Malakor blinks & unleashes Void Spirals—dodge with [Shift] and punish his recovery!', 'warn');
        }
      } else if (e.bestiaryId === 'obsidian_colossus' && !e.shielded && e.bossPhase !== 2 && e.hp <= e.maxHp * 0.5) {
        e.bossPhase = 2;
        e.shielded = true;
        e.shieldHitsRemaining = 3;
        this.spawnFloatingText(e.x * TILE_SIZE + 21, e.y * TILE_SIZE - 18, 'OBSIDIAN GUARD!', '#c084fc');
      }

      if (e.state === 'patrol') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          e.vx = Math.cos(ang) * 0.8;
          e.vy = Math.sin(ang) * 0.8;
          e.stateTimer = 1.2 + Math.random() * 1.5;
        }
        const nx = e.x + e.vx * dt;
        const ny = e.y + e.vy * dt;
        if (this.isPositionWalkable(e.zone, nx, ny)) {
          e.x = nx;
          e.y = ny;
        }
        if (dist < aggroRange) {
          e.state = 'chase';
          this.recordEnemyEncounter(e);
        }
      } else if (e.state === 'chase') {
        if (dist > aggroRange * 1.5 && e.kind !== 'demon_king' && !e.isMiniBoss) {
          e.state = 'patrol';
          continue;
        }

        // Periodic ranged projectile volley for Bolt / Mini-Boss / Boss enemies
        if (
          e.abilityKind === 'bolt' ||
          e.kind === 'demon_king' ||
          e.isMiniBoss
        ) {
          e.bossActionTimer = (e.bossActionTimer ?? 2.2) - dt;
          if (e.bossActionTimer <= 0 && dist < 8.5 && dist > 1.8) {
            e.bossActionTimer = e.kind === 'demon_king' ? ((e.bossPhase ?? 1) >= 3 ? 1.8 : 2.5) : e.isMiniBoss ? 2.6 : 3.2;
            const shotKind: ProjectileEntity['kind'] =
              e.kind === 'sea_serpent' ? 'enemy_tidal' :
              e.kind === 'corrupted_ent' || e.kind === 'plague_shade' ? 'enemy_spore' :
              e.kind === 'harpy_drake' || e.kind === 'demon_king' ? 'enemy_voidbolt' : 'enemy_fireball';
            if (e.kind === 'demon_king') {
              for (let k = -1; k <= 1; k++) {
                this.fireEnemyProjectile(e, baseAngle + k * 0.28, 'enemy_fireball', 6.3, 0.8);
              }
            } else if (e.isMiniBoss) {
              this.fireEnemyProjectile(e, baseAngle - 0.2, shotKind, 5.8, 0.78);
              this.fireEnemyProjectile(e, baseAngle + 0.2, shotKind, 5.8, 0.78);
            } else {
              this.fireEnemyProjectile(e, baseAngle, shotKind, 5.2, 0.72);
            }
          }
        }

        const engageDist = e.kind === 'abyss_golem' || e.kind === 'war_colossus' || e.kind === 'demon_king' ? 1.55 : 1.25;
        if (dist < engageDist) {
          e.state = 'windup';
          e.stateTimer =
            e.abilityKind === 'dash' ? 0.42 :
            e.abilityKind === 'slam' ? 0.72 :
            e.kind === 'demon_king' ? 0.62 : 0.55;
          e.attackAngle = baseAngle;
        } else {
          const rushBoost = e.abilityKind === 'dash' ? 1.15 : 1.0;
          const slowFactor = e.slowTimer && e.slowTimer > 0 ? 0.55 : 1;
          const nx = e.x + (dx / dist) * e.speed * rushBoost * slowFactor * dt;
          const ny = e.y + (dy / dist) * e.speed * rushBoost * slowFactor * dt;
          if (this.isPositionWalkable(e.zone, nx, e.y)) e.x = nx;
          if (this.isPositionWalkable(e.zone, e.x, ny)) e.y = ny;
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const hitRadius = e.abilityKind === 'slam' || e.kind === 'demon_king' ? 2.05 : 1.6;
          if (e.abilityKind === 'slam' || e.kind === 'demon_king') {
            this.spawnParticles(e.x * TILE_SIZE + 21, e.y * TILE_SIZE + 21, e.color, 14);
          }
          if (dist < hitRadius && this.player.invulnTimer <= 0) {
            this.damagePlayer(e.damage, e.name);
          }
          e.state = 'recover';
          e.stateTimer = e.abilityKind === 'dash' ? 0.55 : e.abilityKind === 'slam' ? 0.9 : 0.7;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0 || p.zone !== this.player.zone) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;

      if (!this.isPositionWalkable(p.zone, nx, ny)) {
        this.spawnParticles(p.x * TILE_SIZE + 21, p.y * TILE_SIZE + 21, p.color, 6);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.x = nx;
      p.y = ny;

      if (Math.random() < 0.45) {
        this.particles.push({
          x: p.x * TILE_SIZE + 21,
          y: p.y * TILE_SIZE + 21,
          vx: (Math.random() - 0.5) * 18,
          vy: (Math.random() - 0.5) * 18,
          size: 3,
          color: p.color,
          life: 0.22,
          maxLife: 0.22,
        });
      }

      // Enemy Projectile -> hits dodgeable Player!
      if (p.isEnemy) {
        if (Math.hypot(this.player.x - p.x, this.player.y - p.y) < 0.72) {
          if (this.player.invulnTimer <= 0) {
            const label =
              p.kind === 'enemy_fireball' ? 'Crimson Fireball' :
              p.kind === 'enemy_spore' ? 'Blight Spore' :
              p.kind === 'enemy_tidal' ? 'Tidal Bolt' : 'Void Bolt';
            this.damagePlayer(p.damage, label);
          }
          this.spawnParticles(p.x * TILE_SIZE + 21, p.y * TILE_SIZE + 21, p.color, 8);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      for (const obj of this.ambientObjects) {
        if (obj.zone === p.zone && Math.hypot(obj.x - p.x, obj.y - p.y) < 0.95 && obj.resonanceTimer <= 0.4) {
          this.reactAmbientObject(obj, 'skill');
        }
      }

      // Check Player Projectile hitting Enemy
      let hit = false;
      for (const e of this.enemies) {
        if (e.zone !== p.zone || e.hp <= 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < 0.95) {
          hit = true;
          const comboMult = this.getComboBonuses().dmgMult;
          const isSplash = p.kind === 'alchemy_flask' || p.kind === 'qi_crescent';
          let anyWeak = false;
          const applyProjHit = (target: EnemyEntity, mult = 1) => {
            this.recordEnemyEncounter(target);
            const weak = isWeaknessHit(target.bestiaryId || target.kind, this.player.professionId, this.player.equippedWeaponId);
            if (weak) anyWeak = true;
            let raw =
              p.damage *
              comboMult *
              (weak ? 1.55 : 1) *
              mult *
              (target.vulnerableTimer && target.vulnerableTimer > 0 ? 1.25 : 1);
            if (target.shielded) {
              target.shieldHitsRemaining = Math.max(0, (target.shieldHitsRemaining ?? 3) - (weak ? 2 : 1));
              if (target.shieldHitsRemaining <= 0) {
                target.shielded = false;
                this.spawnFloatingText(target.x * TILE_SIZE + 21, target.y * TILE_SIZE - 16, 'BARRIER SHATTERED!', '#fde047');
              } else {
                raw *= 0.3;
              }
            }
            const finalDmg = Math.max(2, Math.round(raw));
            target.hp -= finalDmg;
            target.hitFlash = 0.16;
            if (p.status === 'burn') {
              target.burnTimer = Math.max(target.burnTimer || 0, p.statusDuration || 3);
              target.burnTickTimer = Math.min(target.burnTickTimer ?? 1, 0.5);
            } else if (p.status === 'slow') {
              target.slowTimer = Math.max(target.slowTimer || 0, p.statusDuration || 3);
            } else if (p.status === 'vulnerable') {
              target.vulnerableTimer = Math.max(target.vulnerableTimer || 0, p.statusDuration || 3);
            }
            this.spawnFloatingText(target.x * TILE_SIZE + 21, target.y * TILE_SIZE, weak ? `WEAKNESS -${finalDmg}!` : `-${finalDmg}`, weak ? '#fde047' : p.color);
            if (target.hp <= 0) this.onEnemyDefeated(target);
          };

          if (isSplash) {
            for (const other of this.enemies) {
              if (other.zone === p.zone && other.hp > 0 && Math.hypot(other.x - p.x, other.y - p.y) < 2.1) {
                applyProjHit(other, 0.95);
              }
            }
          } else {
            applyProjHit(e, 1);
          }

          this.registerComboHit(anyWeak ? 2 : 1);
          if (anyWeak) soundEngine.playWeaknessCrit();
          else soundEngine.playHit(e.hp <= 0);
          this.shakeMag = anyWeak ? 6 : 4;
          this.spawnParticles(p.x * TILE_SIZE + 21, p.y * TILE_SIZE + 21, anyWeak ? '#fde047' : p.color, anyWeak ? 14 : 10);
          this.grantSkillXp(
            p.kind === 'arcane_bolt' ? 'arcana' :
            p.kind === 'qi_crescent' ? 'cultivation' :
            p.kind === 'alchemy_flask' ? 'alchemy' :
            p.kind === 'sonic_note' ? 'lore' : 'combat',
            anyWeak ? 10 : 7
          );
          this.emitHud();
          break;
        }
      }

      if (hit) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private getAmbientActionLabel(obj: AmbientObject): string {
    const prof = this.player.professionId;
    if (obj.kind === 'street_lamp' || obj.kind === 'forge_brazier') {
      if (prof === 'rogue' && obj.lit) return `Snuff ${obj.label} (Shadow Cover)`;
      if (prof === 'mage') return `Infuse ${obj.label} with Arcane Flame`;
      if (prof === 'blacksmith' && obj.kind === 'forge_brazier') return `Stoke ${obj.label}`;
      return obj.lit ? `Warm Hands at ${obj.label}` : `Relight ${obj.label}`;
    }
    if (obj.kind === 'swaying_tree') {
      if (prof === 'farmer' || prof === 'cultivator' || prof === 'lumberjack') {
        return `Channel ${prof === 'cultivator' ? 'Qi' : 'Nature'} at ${obj.label}`;
      }
      return `Shake ${obj.label}`;
    }
    if (obj.kind === 'flower_patch') {
      if (prof === 'alchemist' || prof === 'farmer' || prof === 'tailor') {
        return `Gather Pollen from ${obj.label}`;
      }
      return `Admire ${obj.label}`;
    }
    if (obj.kind === 'wind_chime') {
      return prof === 'bard' ? `Harmonize ${obj.label}` : `Ring ${obj.label}`;
    }
    if (obj.kind === 'prayer_banner') {
      return prof === 'hero' || prof === 'soldier' || prof === 'noble'
        ? `Rally ${obj.label}`
        : `Touch ${obj.label}`;
    }
    if (obj.kind === 'ley_fissure') {
      return obj.cooldownHours >= 999 ? `Inspect ${obj.label}` : `Study ${obj.label}`;
    }
    if (obj.kind === 'rune_ward') {
      return obj.cooldownHours >= 999 ? `Inspect ${obj.label}` : `Probe ${obj.label}`;
    }
    return prof === 'mage' || prof === 'cultivator'
      ? `Attune ${obj.label}`
      : `Inspect ${obj.label}`;
  }

  private updateAmbientObjects(dt: number) {
    const profId = this.player.professionId;
    const isMoving =
      this.heldKeys.has('w') ||
      this.heldKeys.has('a') ||
      this.heldKeys.has('s') ||
      this.heldKeys.has('d') ||
      this.heldKeys.has('arrowup') ||
      this.heldKeys.has('arrowdown') ||
      this.heldKeys.has('arrowleft') ||
      this.heldKeys.has('arrowright');

    for (const obj of this.ambientObjects) {
      if (obj.resonanceTimer > 0) {
        obj.resonanceTimer = Math.max(0, obj.resonanceTimer - dt);
      }
      if (obj.zone !== this.player.zone) continue;

      const dist = Math.hypot(obj.x - this.player.x, obj.y - this.player.y);
      let targetEnergy = 0.12;

      if (obj.kind === 'street_lamp' || obj.kind === 'forge_brazier') {
        if (!obj.lit) {
          targetEnergy = 0;
        } else if (dist < 3.6) {
          const nearFactor = 1 - dist / 3.6;
          if (profId === 'rogue' && this.player.isStealthed) {
            targetEnergy = 0.08;
          } else if (profId === 'miner' || profId === 'blacksmith' || profId === 'mage') {
            targetEnergy = 0.5 + nearFactor * 0.7;
          } else {
            targetEnergy = 0.35 + nearFactor * 0.55;
          }
        }
      } else if (obj.kind === 'swaying_tree' || obj.kind === 'flower_patch') {
        if (dist < 2.2) {
          const brush = (1 - dist / 2.2) * (isMoving ? 1.0 : 0.45);
          targetEnergy = 0.25 + brush * 0.85;
          if (isMoving && Math.random() < dt * 2.8) {
            const cx = obj.x * TILE_SIZE + 21;
            const cy = obj.y * TILE_SIZE + 14;
            this.particles.push({
              x: cx + (Math.random() - 0.5) * 18,
              y: cy + (Math.random() - 0.5) * 10,
              vx: (obj.x - this.player.x) * 18 + (Math.random() - 0.5) * 12,
              vy: 14 + Math.random() * 14,
              size: 3.5,
              color:
                obj.kind === 'flower_patch'
                  ? profId === 'alchemist' || profId === 'farmer' ? '#fde047' : '#f472b6'
                  : profId === 'cultivator' ? '#34d399' : '#4ade80',
              life: 0.9,
              maxLife: 0.9,
            });
          }
        }
      } else if (obj.kind === 'mana_obelisk') {
        if (dist < 3.8) {
          const boost = profId === 'mage' || profId === 'cultivator' ? 0.95 : 0.55;
          targetEnergy = 0.2 + (1 - dist / 3.8) * boost;
        }
      } else if (obj.kind === 'wind_chime' || obj.kind === 'prayer_banner') {
        if (dist < 2.8) {
          const boost =
            obj.kind === 'wind_chime' && profId === 'bard' ? 0.95 :
            obj.kind === 'prayer_banner' && (profId === 'hero' || profId === 'soldier' || profId === 'noble') ? 0.95 :
            0.6;
          targetEnergy = 0.2 + (1 - dist / 2.8) * boost;
        }
      }

      if (obj.resonanceTimer > 0) {
        targetEnergy = Math.max(targetEnergy, 1.15);
      }

      obj.energy += (targetEnergy - obj.energy) * Math.min(1, dt * 6);
    }
  }

  private reactAmbientObject(obj: AmbientObject, mode: 'direct' | 'skill' | 'cheat') {
    const prof = getProfessionById(this.player.professionId);
    const profId = prof.id;
    const cx = obj.x * TILE_SIZE + 21;
    const cy = obj.y * TILE_SIZE + 21;

    obj.resonanceTimer = mode === 'cheat' ? 7 : 4.5;
    obj.resonanceTone = prof.accentColor;
    obj.energy = 1.25;

    let msg = `${obj.label} resonates!`;
    let pColor = prof.accentColor;
    let xpReward = 0;

    if (obj.kind === 'street_lamp' || obj.kind === 'forge_brazier') {
      if (profId === 'rogue') {
        if (obj.lit) {
          obj.lit = false;
          this.player.isStealthed = true;
          pColor = '#94a3b8';
          msg = 'Shadowed Flame (+Stealth)';
          soundEngine.playSlash();
        } else {
          obj.lit = true;
          pColor = '#fbbf24';
          msg = 'Sparked Lamp';
          soundEngine.playUiClick();
        }
      } else {
        obj.lit = true;
        if (profId === 'mage') {
          obj.resonanceTone = '#60a5fa';
          pColor = '#60a5fa';
          msg = 'Arcane Lantern (+Focus)';
          soundEngine.playSpell();
          if (obj.cooldownHours <= 0) {
            this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 6);
            xpReward = 8;
          }
        } else if (profId === 'blacksmith' || profId === 'cook' || profId === 'miner') {
          obj.resonanceTone = '#fb923c';
          pColor = '#fb923c';
          msg = obj.kind === 'forge_brazier' ? 'Roaring Embers!' : 'Warm Hearthglow (+Stamina)';
          soundEngine.playHit(false);
          if (obj.cooldownHours <= 0) {
            this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 8);
            xpReward = 8;
          }
        } else {
          msg = 'Warm Light!';
          soundEngine.playUiClick();
        }
      }
    } else if (obj.kind === 'swaying_tree' || obj.kind === 'flower_patch') {
      pColor = obj.kind === 'flower_patch' ? '#f472b6' : '#4ade80';
      if (profId === 'farmer' || profId === 'alchemist' || profId === 'cultivator' || profId === 'lumberjack' || profId === 'tailor') {
        obj.resonanceTone = '#34d399';
        pColor = '#34d399';
        msg = obj.kind === 'flower_patch' ? 'Pollen Bloom (+Stamina)' : 'Verdant Rustle (+Focus)';
        soundEngine.playSplash();
        if (obj.cooldownHours <= 0) {
          this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 6);
          this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 5);
          xpReward = 8;
        }
      } else {
        soundEngine.playChop();
        msg = obj.kind === 'flower_patch' ? 'Petals Scatter!' : 'Leaves Rustle!';
      }
    } else if (obj.kind === 'wind_chime') {
      pColor = '#f472b6';
      soundEngine.playLevelUp();
      if (profId === 'bard') {
        msg = 'Harmonic Resonance (+Morale)';
        if (obj.cooldownHours <= 0) {
          this.world.villageMorale = Math.min(100, this.world.villageMorale + 2);
          xpReward = 10;
        }
      } else {
        msg = 'Chimes Ring Softly';
        if (obj.cooldownHours <= 0) {
          this.player.trauma = Math.max(0, this.player.trauma - 3);
          xpReward = 5;
        }
      }
    } else if (obj.kind === 'prayer_banner') {
      pColor = '#fbbf24';
      soundEngine.playUiClick();
      if (profId === 'hero' || profId === 'soldier' || profId === 'noble') {
        msg = 'Banner Rallied (+Morale)';
        if (obj.cooldownHours <= 0) {
          this.world.villageMorale = Math.min(100, this.world.villageMorale + 2);
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
          xpReward = 10;
        }
      } else {
        msg = 'Banner Ripples';
      }
    } else if (obj.kind === 'mana_obelisk') {
      pColor = profId === 'cultivator' ? '#c084fc' : '#60a5fa';
      obj.resonanceTone = pColor;
      soundEngine.playSpell();
      if (profId === 'mage' || profId === 'cultivator') {
        const knownResonances = getKnownSpellIds(this.player.runeKnowledge)
          .map((id) => getRuneResonanceById(id))
          .filter((r): r is RuneResonance => Boolean(r));
        const attuned = knownResonances.some(
          (r) => r.runes.includes('time') || r.runes.includes('air')
        );
        msg =
          profId === 'cultivator'
            ? 'Qi Surge (+Focus)'
            : attuned
              ? 'Attuned Ley Resonance (+Focus, +Insight)'
              : 'Ley Resonance (+Focus)';
        if (obj.cooldownHours <= 0) {
          this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 10);
          if (attuned) this.player.runeKnowledge.insight += 1;
          xpReward = 10;
        }
      } else {
        msg = 'Runes Hum';
      }
    } else if (obj.kind === 'ley_fissure') {
      pColor = '#eab308';
      if (obj.cooldownHours >= 999) {
        msg = 'Sealed Ley Fissure';
      } else if (profId === 'mage') {
        msg = 'The fissure hums. Cast a Time or slowing spell nearby to seal it.';
        this.pushToast(msg, 'info');
      } else {
        msg = 'A cold seam in the world';
      }
    } else if (obj.kind === 'rune_ward') {
      pColor = '#a855f7';
      if (obj.cooldownHours >= 999) {
        msg = 'Broken Rune Ward';
      } else if (profId === 'mage') {
        msg = 'The ward resists. Cast a force or shielding spell nearby to break it.';
        this.pushToast(msg, 'info');
      } else {
        msg = 'A sealed rune ward';
      }
    }

    if (xpReward > 0) {
      obj.cooldownHours = 6;
      this.grantSkillXp(prof.primarySkill, xpReward);
      this.emitHud();
    }

    this.spawnParticles(cx, cy - 8, pColor, mode === 'cheat' ? 14 : 9);
    this.spawnFloatingText(cx, cy - 18, msg, pColor);
  }

  public getRuneKnowledge(): RuneKnowledge {
    return this.player.runeKnowledge;
  }

  public getRunePairPreview(a: RuneId, b: RuneId) {
    const resonance = getRuneResonance(a, b);
    const pair = getPairKnowledge(this.player.runeKnowledge, a, b);
    return {
      resonance,
      pair,
      family: getPairFamilyLabel(getRuneFamily(a, b)),
      stability: estimateExperimentStability(
        this.player.runeKnowledge,
        a,
        b,
        this.player.skills.arcana.level,
        this.player.focus / Math.max(1, this.player.maxFocus),
        'standard'
      ),
    };
  }

  public experimentRunes(
    runes: [RuneId, RuneId],
    mode: ExperimentMode,
    anchor?: RuneId
  ): RuneExperimentResult | null {
    if (this.player.professionId !== 'mage') {
      this.pushToast('Only a Mage can conduct rune experiments.', 'warn');
      return null;
    }
    const [a, b] = runes;
    const knowledge = this.player.runeKnowledge;
    if (!knowledge.unlockedRunes.includes(a) || !knowledge.unlockedRunes.includes(b)) {
      this.pushToast('That rune is not part of your known grammar yet.', 'warn');
      return null;
    }
    if (anchor && (!knowledge.thirdRuneUnlocked || !knowledge.unlockedRunes.includes(anchor))) {
      this.pushToast('That anchor rune is not available.', 'warn');
      return null;
    }
    const cost = getExperimentCost(mode);
    if (anchor) cost.focus += 2;
    if (this.getItemCount('mana_crystal') < cost.shards) {
      this.pushToast('A rune experiment needs 1 Mana Shard.', 'warn');
      return null;
    }
    if (this.player.focus < cost.focus) {
      this.pushToast(`Need ${cost.focus} Focus to conduct that experiment.`, 'warn');
      return null;
    }
    if (!this.consumeActionEffort(cost.stamina, cost.fatigue, 'experiment with runes')) {
      return null;
    }

    this.removeItem('mana_crystal', cost.shards);
    this.player.focus = Math.max(0, this.player.focus - cost.focus);

    const result = resolveRuneExperiment({
      runes,
      knowledge,
      arcanaLevel: this.player.skills.arcana.level,
      focusRatio: this.player.focus / Math.max(1, this.player.maxFocus),
      mode,
      day: this.world.day,
      rng: Math.random,
      anchor,
    });

    this.player.runeKnowledge = applyExperimentToKnowledge(knowledge, result, runes, this.world.day);

    if (result.consequences.hp) {
      this.player.hp = Math.max(1, this.player.hp - result.consequences.hp);
    }
    if (result.consequences.focus) {
      this.player.focus = Math.max(0, this.player.focus - result.consequences.focus);
    }
    if (result.consequences.fatigue) {
      this.player.fatigue = Math.min(100, this.player.fatigue + result.consequences.fatigue);
    }
    if (result.consequences.demonThreat) {
      this.world.demonThreat = Math.min(100, this.world.demonThreat + result.consequences.demonThreat);
    }
    if (result.consequences.armySupplies) {
      this.world.armySupplies = Math.min(100, this.world.armySupplies + result.consequences.armySupplies);
    }
    if (result.consequences.morale) {
      this.world.villageMorale = Math.min(100, this.world.villageMorale + result.consequences.morale);
    }
    if (result.consequences.spawnAnomaly) {
      this.spawnEnemyNear(
        'shadow_stalker',
        this.player.zone,
        this.player.x + 2,
        this.player.y
      );
      this.pushToast('A rune anomaly tears free nearby!', 'danger');
    }

    if (result.outcome !== 'backfire' && !this.player.discoveredSpells.includes(result.spellName)) {
      this.player.discoveredSpells.push(result.spellName);
    }

    this.grantSkillXp('arcana', result.arcanaXp);

    if (result.outcome === 'backfire') {
      soundEngine.playHit(true);
    } else if (result.outcome === 'breakthrough') {
      soundEngine.playLevelUp();
    } else {
      soundEngine.playSpell();
    }

    const px = this.player.x * TILE_SIZE + 21;
    const py = this.player.y * TILE_SIZE + 21;
    const color =
      result.outcome === 'backfire'
        ? '#fb7185'
        : result.outcome === 'breakthrough'
          ? '#fde047'
          : result.resonance.runes[0] === 'fire'
            ? '#fb923c'
            : '#60a5fa';
    this.spawnParticles(px, py, color, result.outcome === 'backfire' ? 18 : 12);
    this.pushToast(result.message, result.outcome === 'backfire' ? 'danger' : 'good');
    if (result.unlockedRune) {
      this.pushToast(`New rune unlocked: ${getRuneDef(result.unlockedRune).name}!`, 'good');
    }
    this.saveActiveRun();
    this.emitHud();
    return result;
  }

  public equipSpell(slot: number, spellId: string | null): boolean {
    if (this.player.professionId !== 'mage') return false;
    const knowledge = this.player.runeKnowledge;
    if (slot < 0 || slot >= knowledge.loadoutSlots) {
      this.pushToast('That spell slot is still sealed. Spend insight to open it.', 'warn');
      return false;
    }
    if (spellId && !getKnownSpellIds(knowledge).includes(spellId)) {
      this.pushToast('You have not discovered that spell yet.', 'warn');
      return false;
    }
    const loadout = [...this.player.spellLoadout];
    while (loadout.length < 3) loadout.push('');
    if (spellId) {
      for (let i = 0; i < loadout.length; i++) {
        if (loadout[i] === spellId) loadout[i] = '';
      }
    }
    loadout[slot] = spellId || '';
    this.player.spellLoadout = loadout.filter((_, i) => i < 3);
    this.saveActiveRun();
    this.emitHud();
    return true;
  }

  public castSpellSlot(slot: number): boolean {
    if (this.player.professionId !== 'mage') return false;
    const spellId = this.player.spellLoadout[slot];
    if (!spellId) return false;
    const resonance = getRuneResonanceById(spellId);
    if (!resonance) return false;
    if ((this.player.spellCooldowns[spellId] || 0) > 0) {
      this.pushToast(`${resonance.name} is recharging.`, 'warn');
      return false;
    }
    const quality = getSpellQuality(this.player.runeKnowledge, spellId);
    const focusCost = resonance.focusCost + (quality === 'imperfect' ? 4 : 0);
    if (this.player.focus < focusCost) {
      this.pushToast(`Need ${focusCost} Focus to cast ${resonance.name}.`, 'warn');
      return false;
    }

    this.player.focus -= focusCost;
    this.player.spellCooldowns[spellId] =
      resonance.cooldownSec + (quality === 'imperfect' ? 2 : 0);
    this.applySpellEffect(resonance, quality);
    this.tryRuneSpellOnNearbyObject(resonance);
    this.grantSkillXp('arcana', 8);
    soundEngine.playSpell();
    this.spawnParticles(
      this.player.x * TILE_SIZE + 21,
      this.player.y * TILE_SIZE + 21,
      RUNES[resonance.runes[0]].color,
      10
    );
    this.emitHud();
    return true;
  }

  public spendRuneInsight(
    kind: RuneInsightSpend,
    pairKey?: string
  ): { ok: boolean; message: string } {
    const result = spendInsightOnRunes(
      this.player.runeKnowledge,
      kind,
      this.player.skills.arcana.level,
      pairKey
    );
    if (result.ok) {
      this.player.runeKnowledge = result.knowledge;
      this.saveActiveRun();
      this.emitHud();
    }
    this.pushToast(result.message, result.ok ? 'good' : 'warn');
    return { ok: result.ok, message: result.message };
  }

  private damageEnemyWithSpell(
    enemy: EnemyEntity,
    amount: number,
    status?: 'burn' | 'slow' | 'vulnerable',
    duration?: number
  ) {
    if (enemy.hp <= 0) return;
    let damage = Math.max(2, Math.round(amount));
    if (enemy.shielded) {
      enemy.shieldHitsRemaining = Math.max(0, (enemy.shieldHitsRemaining ?? 3) - 1);
      if (enemy.shieldHitsRemaining <= 0) {
        enemy.shielded = false;
        this.spawnFloatingText(enemy.x * TILE_SIZE + 21, enemy.y * TILE_SIZE - 16, 'BARRIER SHATTERED!', '#fde047');
      } else {
        damage = Math.max(1, Math.round(damage * 0.3));
      }
    }
    enemy.hp -= damage;
    enemy.hitFlash = 0.18;
    if (status === 'burn') {
      enemy.burnTimer = Math.max(enemy.burnTimer || 0, duration || 3);
      enemy.burnTickTimer = Math.min(enemy.burnTickTimer ?? 1, 0.5);
    } else if (status === 'slow') {
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, duration || 3);
    } else if (status === 'vulnerable') {
      enemy.vulnerableTimer = Math.max(enemy.vulnerableTimer || 0, duration || 3);
    }
    this.spawnFloatingText(
      enemy.x * TILE_SIZE + 21,
      enemy.y * TILE_SIZE,
      `-${damage}`,
      status === 'burn' ? '#fb923c' : '#93c5fd'
    );
    this.spawnParticles(enemy.x * TILE_SIZE + 21, enemy.y * TILE_SIZE + 21, '#93c5fd', 8);
    if (enemy.hp <= 0) this.onEnemyDefeated(enemy);
  }

  private applySpellEffect(
    resonance: RuneResonance,
    quality: 'clean' | 'imperfect' | 'mastered'
  ) {
    const effect = resonance.effect;
    const qualityMult = quality === 'imperfect' ? 0.75 : quality === 'mastered' ? 1.1 : 1;
    const power = Math.max(1, Math.round(effect.power * qualityMult));
    const radius = effect.radius ?? 2.4;
    const duration = effect.duration ?? 3;
    const enemies = this.enemies.filter((e) => e.zone === this.player.zone && e.hp > 0);

    if (effect.kind === 'bolt') {
      const angle =
        this.player.facing === 'left' ? Math.PI :
        this.player.facing === 'up' ? -Math.PI / 2 :
        this.player.facing === 'down' ? Math.PI / 2 : 0;
      this.projectiles.push({
        id: this.nextId++,
        zone: this.player.zone,
        kind: 'arcane_bolt',
        x: this.player.x + Math.cos(angle) * 0.55,
        y: this.player.y + Math.sin(angle) * 0.55,
        vx: Math.cos(angle) * 11,
        vy: Math.sin(angle) * 11,
        damage: power,
        color: RUNES[resonance.runes[0]].color,
        life: 1.1,
        maxLife: 1.1,
        spellId: resonance.id,
        status: effect.status,
        statusDuration: duration,
      });
      return;
    }

    if (effect.kind === 'burst') {
      for (const enemy of enemies) {
        if (Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) <= radius) {
          this.damageEnemyWithSpell(enemy, power, effect.status, duration);
        }
      }
      this.spawnParticles(
        this.player.x * TILE_SIZE + 21,
        this.player.y * TILE_SIZE + 21,
        RUNES[resonance.runes[0]].color,
        22
      );
      return;
    }

    if (effect.kind === 'chain') {
      const targets = enemies
        .map((e) => ({ e, d: Math.hypot(e.x - this.player.x, e.y - this.player.y) }))
        .filter((t) => t.d <= radius)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3);
      for (const target of targets) {
        this.damageEnemyWithSpell(target.e, power, effect.status, duration);
      }
      return;
    }

    if (effect.kind === 'heal') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + power);
      this.spawnFloatingText(
        this.player.x * TILE_SIZE + 21,
        this.player.y * TILE_SIZE - 10,
        `+${power} HP`,
        '#4ade80'
      );
      return;
    }

    if (effect.kind === 'shield') {
      this.player.spellShield = Math.max(this.player.spellShield, power);
      this.spawnFloatingText(
        this.player.x * TILE_SIZE + 21,
        this.player.y * TILE_SIZE - 10,
        `WARD ${power}`,
        '#38bdf8'
      );
      return;
    }

    if (effect.kind === 'drain') {
      const nearest = enemies
        .map((e) => ({ e, d: Math.hypot(e.x - this.player.x, e.y - this.player.y) }))
        .filter((t) => t.d <= (effect.radius ?? 5))
        .sort((a, b) => a.d - b.d)[0];
      if (nearest) {
        this.damageEnemyWithSpell(nearest.e, power, effect.status, duration);
        const heal = Math.round(power * 0.5);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
        this.spawnFloatingText(
          this.player.x * TILE_SIZE + 21,
          this.player.y * TILE_SIZE - 10,
          `+${heal} HP`,
          '#4ade80'
        );
      }
      return;
    }

    if (effect.kind === 'burn' || effect.kind === 'slow') {
      for (const enemy of enemies) {
        if (Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) <= radius) {
          this.damageEnemyWithSpell(
            enemy,
            effect.kind === 'burn' ? power : 0,
            effect.kind === 'burn' ? 'burn' : 'slow',
            duration
          );
        }
      }
      return;
    }

    if (effect.kind === 'blink') {
      const dir =
        this.player.facing === 'left' ? { x: -1, y: 0 } :
        this.player.facing === 'right' ? { x: 1, y: 0 } :
        this.player.facing === 'up' ? { x: 0, y: -1 } : { x: 0, y: 1 };
      for (let step = 1; step <= effect.power; step++) {
        const nx = this.player.x + dir.x;
        const ny = this.player.y + dir.y;
        if (!this.isPositionWalkable(this.player.zone, nx, ny)) break;
        this.player.x = nx;
        this.player.y = ny;
      }
      this.spawnParticles(
        this.player.x * TILE_SIZE + 21,
        this.player.y * TILE_SIZE + 21,
        '#e2e8f0',
        12
      );
      return;
    }

    if (effect.kind === 'reveal') {
      this.player.revealTimer = Math.max(this.player.revealTimer, duration);
      for (const obj of this.ambientObjects) {
        if (obj.zone === this.player.zone && obj.hidden) obj.hidden = false;
      }
      this.pushToast('Rune Sight reveals hidden ley marks nearby.', 'info');
    }
  }

  private tryRuneSpellOnNearbyObject(resonance: RuneResonance) {
    const nearby = this.ambientObjects.filter(
      (obj) =>
        obj.zone === this.player.zone &&
        Math.hypot(obj.x - this.player.x, obj.y - this.player.y) <= 3.2
    );
    for (const obj of nearby) {
      if (obj.kind === 'ley_fissure' && obj.cooldownHours < 999) {
        const canSeal = resonance.runes.includes('time') || resonance.effect.kind === 'slow';
        if (canSeal) {
          obj.cooldownHours = 999;
          obj.energy = 0;
          this.world.demonThreat = Math.max(0, this.world.demonThreat - 6);
          this.player.runeKnowledge.insight += 3;
          this.pushToast('Ley fissure sealed! (-6 Demon Threat, +3 Insight)', 'good');
          this.spawnParticles(obj.x * TILE_SIZE + 21, obj.y * TILE_SIZE + 21, '#eab308', 18);
          return;
        }
        this.pushToast('The fissure answers only to Time or a slowing weave.', 'info');
      } else if (obj.kind === 'rune_ward' && obj.cooldownHours < 999) {
        const canBreak =
          resonance.effect.kind === 'burst' ||
          resonance.effect.kind === 'shield' ||
          resonance.runes.includes('earth');
        if (canBreak) {
          obj.cooldownHours = 999;
          obj.energy = 0;
          this.addItem('mana_crystal', 2);
          this.addItem('abyssal_ore', 1);
          this.player.runeKnowledge.insight += 2;
          this.pushToast('Rune ward shattered! (+2 Mana Shards, +1 Abyssal Ore, +2 Insight)', 'good');
          this.spawnParticles(obj.x * TILE_SIZE + 21, obj.y * TILE_SIZE + 21, '#a855f7', 18);
          return;
        }
        this.pushToast('The ward needs force or a shielding weave to break.', 'info');
      } else if (obj.kind === 'mana_obelisk' && obj.cooldownHours <= 0) {
        const matches = resonance.runes.some((r) => r === 'time' || r === 'air');
        if (matches) {
          obj.cooldownHours = 6;
          obj.resonanceTimer = 4;
          this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 8);
          this.player.runeKnowledge.insight += 1;
          this.pushToast('Obelisk resonance! (+8 Focus, +1 Insight)', 'good');
          return;
        }
      }
    }
  }

  private damagePlayer(rawDmg: number, sourceName: string) {
    const outfitDef = getItem(this.player.equippedOutfitId).defenseBonus || 0;
    const buffDef = this.player.activeBuff ? this.player.activeBuff.defenseBonus : 0;
    const squadMods = this.getActiveSoldierSquadModifiers();
    let finalDmg = Math.max(
      1,
      rawDmg - Math.floor((outfitDef + buffDef + this.legacyBonuses.bonusDefense + squadMods.defBonus) * 0.6)
    );

    if (this.player.spellShield > 0) {
      const absorbed = Math.min(this.player.spellShield, finalDmg);
      this.player.spellShield -= absorbed;
      finalDmg -= absorbed;
      this.spawnFloatingText(
        this.player.x * TILE_SIZE + 21,
        this.player.y * TILE_SIZE - 18,
        `WARD -${absorbed}`,
        '#38bdf8'
      );
    }
    if (rawDmg > 0) {
      this.player.hp = Math.max(0, this.player.hp - finalDmg);
      this.player.invulnTimer = 0.65;
      this.player.hitFlash = 0.18;
      this.shakeMag = 8;
      if (this.comboCount > 0) {
        this.comboCount = Math.floor(this.comboCount / 2);
        if (this.comboCount === 0) this.comboTimer = 0;
      }
      if (this.player.professionId === 'soldier') {
        const traumaGain = Math.max(1, Math.round(6 * (1 - squadMods.traumaMitigation)));
        this.player.trauma = Math.min(100, this.player.trauma + traumaGain);
        if (this.world.soldierSquad) {
          this.world.soldierSquad.readiness = Math.max(0, this.world.soldierSquad.readiness - 3);
        }
      }

      soundEngine.playHit(true);
      this.spawnFloatingText(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE - 8, `-${finalDmg}`, '#fb7185');
    }

    if (this.player.hp <= 0) {
      this.commitFallenLegacy('FALLEN', `Defeated by ${sourceName} on Day ${this.world.day}.`);
    }
    this.emitHud();
  }

  private onEnemyDefeated(enemy: EnemyEntity) {
    const bId = enemy.bestiaryId || enemy.kind;
    const res = logBestiaryEvent(this.legacy, bId, this.world.day, true);
    this.legacy = res.next;

    this.world.demonsSlainThisRun += 1;
    const squadMods = this.getActiveSoldierSquadModifiers();
    const wedgeBonusTrim =
      this.player.professionId === 'soldier' && this.world.soldierSquad?.formation === 'wedge'
        ? (enemy.isMiniBoss ? 1 : 0.5)
        : 0;
    this.world.demonThreat = Math.max(
      0,
      Number((this.world.demonThreat - ((enemy.isMiniBoss ? 8 : 4) + wedgeBonusTrim)).toFixed(1))
    );
    if (this.player.professionId === 'soldier' && squadMods.killTraumaHeal > 0) {
      this.player.trauma = Math.max(0, this.player.trauma - squadMods.killTraumaHeal);
    }
    const killXp =
      enemy.kind === 'demon_king' ? 120 :
      enemy.isMiniBoss ? 55 :
      enemy.kind === 'demon_vanguard' || enemy.kind === 'war_colossus' ? 36 :
      enemy.kind === 'abyss_golem' ? 28 :
      enemy.kind === 'corrupted_ent' || enemy.kind === 'shadow_stalker' ? 22 : 14;
    this.grantSkillXp('combat', killXp);
    soundEngine.playCoin();

    const goldReward =
      enemy.kind === 'demon_king' ? 300 :
      enemy.isMiniBoss ? 90 :
      enemy.kind === 'demon_vanguard' || enemy.kind === 'war_colossus' ? 38 :
      enemy.kind === 'abyss_golem' ? 28 : 18;
    this.spawnLootDrop(enemy.zone, enemy.x - 0.25, enemy.y, 'gold', undefined, goldReward, '#fde047', `+${goldReward}g`);
    this.spawnLootDrop(
      enemy.zone,
      enemy.x + 0.25,
      enemy.y,
      'item',
      'demon_ichor',
      enemy.kind === 'demon_king' ? 5 : enemy.isMiniBoss ? 2 : 1,
      '#e879f9',
      'Demon Essence'
    );
    if (bId === 'abyssal_leviathan') {
      this.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'sleepless_fish', 1, '#38bdf8', 'Leviathan-Fry');
    } else if (enemy.kind === 'corrupted_ent') {
      this.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'spirit_wood', enemy.isMiniBoss ? 2 : 1, '#34d399', 'Spirit Wood');
    } else if (enemy.kind === 'abyss_golem' || enemy.kind === 'war_colossus') {
      this.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'abyssal_ore', enemy.isMiniBoss ? 2 : 1, '#818cf8', 'Abyssal Ore');
    } else if (enemy.kind === 'shadow_stalker' || enemy.kind === 'harpy_drake') {
      this.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'mana_crystal', enemy.isMiniBoss ? 2 : 1, '#60a5fa', 'Mana Shard');
    } else if (enemy.kind === 'plague_shade') {
      this.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'wild_herb', 1, '#2dd4bf', 'Moonleaf Herb');
    } else if (enemy.kind === 'sea_serpent') {
      this.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'river_fish', 1, '#38bdf8', 'Silver Perch');
    }

    if (enemy.id.startsWith('incursion_')) {
      const aliveRaiders = this.enemies.filter((e) => e.id.startsWith('incursion_') && e.hp > 0).length;
      this.world.incursionEnemiesRemaining = aliveRaiders;
      if (aliveRaiders === 0) {
        this.player.gold += 45;
        this.world.armySupplies = Math.min(100, this.world.armySupplies + 8);
        this.world.villageMorale = Math.min(100, this.world.villageMorale + 6);
        this.addItem(this.world.phase >= 3 ? 'abyssal_ore' : 'spirit_wood', 1);
        this.grantQuestXp(35, 'Incursion Repelled');
        soundEngine.playLevelUp();
        this.syncNPCSchedules(false);
        this.pushToast('Demon Incursion Repelled! (+45g, +35 Quest XP, +8 Army, +6 Morale)', 'good');
      } else {
        this.pushToast(`Raider defeated! ${aliveRaiders} incursion fiends left.`, 'warn');
      }
    } else {
      if (enemy.isMiniBoss) {
        this.grantQuestXp(40, `${enemy.name} Slain`);
        this.pushToast(`MINI-BOSS DEFEATED · ${enemy.name}! (+40 Quest XP & Rare Relics)`, 'good');
      } else {
        if (enemy.kind === 'demon_vanguard' || enemy.kind === 'war_colossus') {
          this.grantQuestXp(25, 'Vanguard Slain');
        }
        this.pushToast(`Defeated ${enemy.name}! Collect drops & Bestiary updated.`, 'good');
      }
    }

    if (enemy.kind === 'demon_king') {
      this.world.demonKingDefeated = true;
      this.grantQuestXp(100, 'Demon King Slain');
      this.syncActGoals();
      if (
        this.player.professionId === 'hero' &&
        !this.world.climaxCompletedThisRun &&
        this.getJobClimaxStatus().allMet
      ) {
        this.attemptJobClimax();
      }
      this.commitVictoryLegacy(
        'VICTORY_SLAYER',
        `On Day ${this.world.day}, you shattered Malakor at the Frontier Gate and saved Walls of Hope!`
      );
      return;
    }
    this.syncActGoals();
  }

  public performDash() {
    if (!this.player || this.world.runEnded) return;
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;

    const freeDash = this.comboCount >= 6;
    if (!this.consumeActionEffort(freeDash ? 2 : 7, 4, 'dash')) {
      return;
    }

    let dx = 0;
    let dy = 0;
    if (this.heldKeys.has('w') || this.heldKeys.has('arrowup')) dy -= 1;
    if (this.heldKeys.has('s') || this.heldKeys.has('arrowdown')) dy += 1;
    if (this.heldKeys.has('a') || this.heldKeys.has('arrowleft')) dx -= 1;
    if (this.heldKeys.has('d') || this.heldKeys.has('arrowright')) dx += 1;

    if (dx === 0 && dy === 0) {
      if (this.player.facing === 'right') dx = 1;
      else if (this.player.facing === 'left') dx = -1;
      else if (this.player.facing === 'up') dy = -1;
      else dy = 1;
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    const dashSpeed = 15.5;
    this.dashVx = dx * dashSpeed;
    this.dashVy = dy * dashSpeed;
    this.dashTimer = 0.16;
    this.dashCooldown = (freeDash ? 0.55 : 0.85) * this.legacyBonuses.dashCooldownMult;
    this.dashGhostAccum = 0;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.28);

    soundEngine.playDash();
    this.spawnParticles(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE + 24, '#e2e8f0', 7);
    this.emitHud();
  }

  private registerComboHit(steps: number = 1) {
    this.comboCount += steps;
    this.comboTimer = this.comboMaxTimer + this.legacyBonuses.bonusComboWindowSec;
    soundEngine.playComboChime(this.comboCount);

    if (this.comboCount >= 12) {
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 2);
      if (this.comboCount % 3 === 0 && (this.player.cheatCooldownSec ?? 0) > 0) {
        this.player.cheatCooldownSec = Math.max(0, (this.player.cheatCooldownSec ?? 0) - 2);
        this.spawnFloatingText(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE - 20, 'SKILL CD -2S!', '#fde047');
      }
    } else if (this.comboCount >= 6 && this.comboCount % 4 === 0 && (this.player.cheatCooldownSec ?? 0) > 0) {
      this.player.cheatCooldownSec = Math.max(0, (this.player.cheatCooldownSec ?? 0) - 1.5);
      this.spawnFloatingText(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE - 20, 'SKILL CD -1.5S!', '#fb923c');
    }
  }

  private getComboBonuses(): { tier: string; speedMult: number; dmgMult: number; xpMult: number; summary: string } {
    if (this.comboCount >= 12) {
      return {
        tier: 'Master Flow',
        speedMult: 1.28,
        dmgMult: 1.35,
        xpMult: 1.35,
        summary: '+28% Spd · +35% Pwr · Free Dash · -CD',
      };
    }
    if (this.comboCount >= 6) {
      return {
        tier: 'Fierce Tempo',
        speedMult: 1.18,
        dmgMult: 1.22,
        xpMult: 1.22,
        summary: '+18% Spd · +22% Pwr · Free Dash',
      };
    }
    if (this.comboCount >= 3) {
      return {
        tier: 'Warmed Up',
        speedMult: 1.08,
        dmgMult: 1.1,
        xpMult: 1.1,
        summary: '+8% Spd · +10% Pwr',
      };
    }
    return {
      tier: 'Chain Started',
      speedMult: 1.0,
      dmgMult: 1.0,
      xpMult: 1.0,
      summary: 'Chain 3+ hits for buffs',
    };
  }

  private recordEnemyEncounter(enemy: EnemyEntity) {
    if (this.encounteredInSession.has(enemy.id)) return;
    this.encounteredInSession.add(enemy.id);
    const bId = enemy.bestiaryId || enemy.kind;
    const res = logBestiaryEvent(this.legacy, bId, this.world.day, false);
    this.legacy = res.next;
    if (res.isNewDiscovery) {
      this.pushToast(`Bestiary Discovered: ${enemy.name}! Press [J] to inspect.`, 'good');
    }
  }

  private spawnLootDrop(
    zone: ZoneId,
    x: number,
    y: number,
    kind: 'gold' | 'item',
    itemId: string | undefined,
    qty: number,
    color: string,
    label: string
  ) {
    this.lootDrops.push({
      id: this.nextId++,
      zone,
      x: Math.max(1.5, Math.min(WORLD_MAPS[zone].width - 2.5, x)),
      y: Math.max(1.5, Math.min(WORLD_MAPS[zone].height - 2.5, y)),
      vz: 45 + Math.random() * 20,
      zOffset: 4,
      kind,
      itemId,
      qty,
      color,
      label,
      age: 0,
    });
  }

  private updateLootDrops(dt: number) {
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const d = this.lootDrops[i];
      d.age += dt;
      if (d.zOffset > 0 || d.vz > 0) {
        d.zOffset += d.vz * dt;
        d.vz -= 180 * dt;
        if (d.zOffset <= 0) {
          d.zOffset = 0;
          d.vz = 0;
        }
      }
      if (d.zone !== this.player.zone) continue;

      const dx = this.player.x - d.x;
      const dy = this.player.y - d.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 3.2 && d.age > 0.25) {
        const pull = 7.5 * dt;
        d.x += (dx / Math.max(0.01, dist)) * pull;
        d.y += (dy / Math.max(0.01, dist)) * pull;
      }
      if (dist < 0.65 && d.age > 0.25) {
        if (d.kind === 'gold') {
          this.player.gold += d.qty;
          soundEngine.playCoin();
        } else if (d.itemId) {
          this.addItem(d.itemId, d.qty);
          soundEngine.playCoin();
        }
        this.spawnFloatingText(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE - 14, d.label, d.color);
        this.lootDrops.splice(i, 1);
        this.emitHud();
      }
    }
  }

  private replenishFrontierDemons(zone: ZoneId) {
    if (zone !== 'forest' && zone !== 'mine' && zone !== 'tower' && zone !== 'harbor' && zone !== 'deep_mine' && zone !== 'battlefield') return;
    const aliveInZone = this.enemies.filter((e) => e.zone === zone && e.hp > 0).length;
    const targetCap =
      zone === 'forest' ? 3 + this.world.phase :
      zone === 'mine' ? 2 + Math.floor(this.world.phase / 2) :
      zone === 'harbor' ? 2 + Math.floor(this.world.phase / 2) :
      zone === 'deep_mine' ? (this.world.phase >= 2 ? 2 + Math.floor(this.world.phase / 2) : 0) :
      zone === 'battlefield' ? (this.world.phase >= 3 ? 2 + Math.floor(this.world.phase / 2) : 0) :
      this.world.phase >= 2 ? 2 : 0;
    if (aliveInZone >= targetCap) return;

    const pool = pickMonsterPoolForZone(zone, this.world.phase, this.world.hour, this.world.weather);
    const spawnPts: Record<'forest' | 'mine' | 'tower' | 'harbor' | 'deep_mine' | 'battlefield', Array<{ x: number; y: number }>> = {
      forest: [
        { x: 14, y: 12 },
        { x: 24, y: 10 },
        { x: 26, y: 14 },
        { x: 16, y: 17 },
      ],
      mine: [
        { x: 16, y: 10 },
        { x: 20, y: 6 },
        { x: 12, y: 16 },
      ],
      tower: [
        { x: 14, y: 15 },
        { x: 8, y: 14 },
      ],
      harbor: [
        { x: 8, y: 14 },
        { x: 25, y: 14 },
        { x: 16, y: 16 },
      ],
      deep_mine: [
        { x: 8, y: 14 },
        { x: 27, y: 14 },
        { x: 18, y: 18 },
      ],
      battlefield: [
        { x: 7, y: 19 },
        { x: 20, y: 13 },
        { x: 33, y: 19 },
      ],
    };
    const pts = spawnPts[zone];
    const needed = targetCap - aliveInZone;
    for (let i = 0; i < needed; i++) {
      const def = pool[Math.floor(Math.random() * pool.length)];
      const pt = pts[i % pts.length];
      if (def) {
        this.spawnMonsterFromDef(
          def,
          zone,
          pt.x + (Math.random() - 0.5) * 1.4,
          pt.y + (Math.random() - 0.5) * 1.4
        );
      }
    }
    this.ensureRegionalMiniBosses();
  }

  private getPublicMemoryForRun(reason: string, chronicle = this.world.chronicleWritten): string {
    if (this.player.professionId === 'bard') {
      if (chronicle === 'raw_truth') return `The honest account: ${reason}`;
      if (chronicle === 'propaganda') return `The official war song: Muros stood united, and every order was followed.`;
      if (chronicle === 'heroic_myth') return `The village song remembers a flawless victory: ${reason}`;
    }
    const latestBardAccount = [...(this.legacy.chronicleEntries || [])]
      .reverse()
      .find((entry) => entry.authoredByBard);
    return latestBardAccount
      ? `Remembered through the Bard's account: ${latestBardAccount.publicMemory}`
      : reason;
  }

  private buildNpcChronicleUpdates(): Record<string, NPCChronicleEntry> {
    const entries: Record<string, NPCChronicleEntry> = { ...(this.legacy.npcChronicle || {}) };
    for (const npc of this.npcs) {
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
        lastFate: `${fate} the ${this.player.professionId} life of ${this.player.appearance.name} (Day ${this.world.day}).`,
        lastSeenDay: this.world.day,
        professionId: this.player.professionId,
      };
    }
    return entries;
  }

  /** Seed NPC runtime state from the Chronicle so a new life never resurrects the dead. */
  private applyLegacyNpcChronicle() {
    const chronicle = this.legacy.npcChronicle || {};
    for (const npc of this.npcs) {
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
      if (entry.status === 'dead') {
        npc.currentActivity = 'Gone — remembered from a past life';
        npc.speechBubble = '';
        npc.speechTimer = 0;
      }
    }
  }

  /** Record what an actual dish cooked this life (Cook legacy input). */
  public recordCookedDish(dishId: string) {
    if (!this.world.cookedDishes) this.world.cookedDishes = [];
    if (!this.world.cookedDishes.includes(dishId)) this.world.cookedDishes.push(dishId);
  }

  /** Record that a signature mantle was woven this life (Tailor legacy input). */
  public recordTailorMantle() {
    this.world.mantleWovenThisRun = true;
  }

  /**
   * Everything a finished life leaves behind, shared by every ending pathway.
   * Current world state is carried as-is; best-ever values are tracked separately.
   */
  private buildLegacyUpdatesFromRun(): Partial<LegacyData> {
    const updates: Partial<LegacyData> = {
      foodReserves: this.world.foodReserves,
      armyReadiness: this.world.armySupplies,
      villageMorale: this.world.villageMorale,
      secretsUnlocked: this.world.secretsFound,
      npcChronicle: this.buildNpcChronicleUpdates(),
      peakFoodReserves: Math.max(this.legacy.peakFoodReserves || 0, this.world.foodReserves),
      peakArmyReadiness: Math.max(this.legacy.peakArmyReadiness || 0, this.world.armySupplies),
      peakVillageMorale: Math.max(this.legacy.peakVillageMorale || 0, this.world.villageMorale),
    };

    if (this.player.professionId === 'blacksmith') {
      if (this.getItemCount('ultima_esperanza') > 0) {
        updates.forgedWeaponId = 'ultima_esperanza';
        updates.forgedWeaponQuality = 100;
      } else if (this.getItemCount('demon_slayer') > 0) {
        updates.forgedWeaponId = 'demon_slayer';
        updates.forgedWeaponQuality = 80;
      }
    }
    if (this.player.professionId === 'bard' && this.world.chronicleWritten !== 'none') {
      updates.officialChronicle = this.world.chronicleWritten;
    }
    if (this.player.professionId === 'cultivator' && this.player.qiStage >= 10) {
      updates.cultivatorAwakened = true;
      updates.cultivatorName = this.player.appearance.name;
    }
    if (this.player.professionId === 'soldier' && this.player.trauma < 50) {
      updates.soldierTrainedRecruits = true;
    }
    if (this.player.professionId === 'mage' || this.player.discoveredSpells.length > 0) {
      updates.discoveredSpells = Array.from(
        new Set([...(this.legacy.discoveredSpells || []), ...this.player.discoveredSpells])
      );
    }
    if (this.player.professionId === 'mage' && this.player.runeKnowledge) {
      updates.runeKnowledge = this.player.runeKnowledge;
    }
    if ((this.world.cookedDishes || []).length > 0) {
      updates.cookTraditions = Array.from(
        new Set([...(this.legacy.cookTraditions || []), ...this.world.cookedDishes])
      );
    }
    if (this.player.professionId === 'tailor' && this.world.mantleWovenThisRun) {
      updates.tailorMantles = Math.min(5, (this.legacy.tailorMantles || 0) + 1);
    }
    if (this.player.professionId === 'merchant') {
      const capital = Math.min(300, Math.max(0, Math.round(this.player.gold * 0.5)));
      updates.merchantCapital = capital;
      updates.merchantContacts = Math.max(
        this.legacy.merchantContacts || 0,
        Math.floor(capital / 100)
      );
    }
    if (this.world.demonKingDefeated) {
      updates.demonKingDefeated = true;
    }
    if (this.world.plagueCuredThisRun) {
      updates.plagueCured = true;
    }
    if (this.world.fishRelicFoundThisRun) {
      updates.fishRelicFound = true;
    }
    if (this.world.forestPactMadeThisRun) {
      updates.forestPactMade = true;
    }
    if (this.legacy.abyssSealed) {
      updates.abyssSealed = true;
    }
    return updates;
  }

  public commitVictoryLegacy(endingType: WorldRuntimeState['endingType'], reason: string) {
    if (this.world.runEnded) return;
    this.syncActGoals();
    const updates = this.buildLegacyUpdatesFromRun();
    const ending = evaluateProfessionEnding(this.player.professionId, this.getEndingContext());
    this.world.endingTitle = ending.victoryTitle;

    this.legacy = recordRunIntoLegacy(
      this.legacy,
      {
        professionId: this.player.professionId,
        characterName: this.player.appearance.name,
        completedDay: this.world.day,
        endingTitle: ending.victoryTitle,
        summary: reason,
        actGoalsCompleted: this.world.completedActGoals.length,
        historicalTruth: reason,
        publicMemory: this.getPublicMemoryForRun(reason, updates.officialChronicle),
        peakSkillLevel: this.player.level,
      },
      updates,
      { countsAsCompleted: true }
    );
    this.legacyBonuses = computeAggregateLegacyBonuses(this.legacy);

    this.finishRun(endingType, reason);
  }

  private commitFallenLegacy(endingType: WorldRuntimeState['endingType'], reason: string) {
    if (this.world.runEnded) return;
    this.syncActGoals();
    const updates = this.buildLegacyUpdatesFromRun();
    const ending = evaluateProfessionEnding(this.player.professionId, this.getEndingContext());
    this.world.endingTitle = ending.defeatTitle;
    updates.villageMorale = Math.max(0, this.world.villageMorale - 15);
    if (this.player.professionId === 'hero' && this.world.day < 365) {
      updates.heroFellEarly = true;
    }

    this.legacy = recordRunIntoLegacy(
      this.legacy,
      {
        professionId: this.player.professionId,
        characterName: this.player.appearance.name,
        completedDay: this.world.day,
        endingTitle: ending.defeatTitle,
        summary: reason,
        actGoalsCompleted: this.world.completedActGoals.length,
        historicalTruth: reason,
        publicMemory: this.getPublicMemoryForRun(reason),
        peakSkillLevel: this.player.level,
      },
      updates,
      { countsAsCompleted: false }
    );
    this.legacyBonuses = computeAggregateLegacyBonuses(this.legacy);

    this.finishRun(endingType, reason);
  }

  /**
   * The Noble envoy-bribe ending. Uses the same legacy recording pathway as every
   * other ending, persists the pact flag, and cannot be recorded twice.
   */
  public payDemonTribute(): { ok: boolean; message: string } {
    if (this.world.runEnded) {
      return { ok: false, message: 'This life has already ended.' };
    }
    if (this.player.gold < 500) {
      return { ok: false, message: 'The envoy demands 500 gold for the cold sanctuary pact.' };
    }
    this.player.gold -= 500;
    this.world.nobleBribedThisRun = true;
    this.syncActGoals();
    const reason =
      'You purchased a cold sanctuary pact with the Demon Envoy, sparing Walls of Hope at a bitter price.';
    this.world.endingTitle = 'The Cold Truce';
    const updates = this.buildLegacyUpdatesFromRun();
    updates.nobleBribedDemon = true;
    updates.villageMorale = Math.max(0, this.world.villageMorale - 10);

    this.legacy = recordRunIntoLegacy(
      this.legacy,
      {
        professionId: this.player.professionId,
        characterName: this.player.appearance.name,
        completedDay: this.world.day,
        endingTitle: 'The Cold Truce',
        summary: reason,
        historicalTruth: reason,
        publicMemory: this.getPublicMemoryForRun(reason),
        peakSkillLevel: this.player.level,
        actGoalsCompleted: this.world.completedActGoals.length,
      },
      updates,
      { countsAsCompleted: false }
    );
    this.legacyBonuses = computeAggregateLegacyBonuses(this.legacy);
    this.pushToast('Pact signed: the Demon Envoy spares the walls, for now.', 'warn');
    this.finishRun('PACT', reason);
    return { ok: true, message: 'The pact is sealed.' };
  }

  public finishRun(endingType: WorldRuntimeState['endingType'], reason: string) {
    this.world.runEnded = true;
    this.world.endingType = endingType;
    this.world.endingReason = reason;
    this.setPaused(true);
    try {
      localStorage.removeItem(ACTIVE_RUN_KEY);
    } catch {
      // ignore
    }
    this.callbacks.onRunEnded(this.world, this.legacy);
  }

  // Inventory & Skill Helpers
  public getItemCount(id: string): number {
    return this.player.inventory.find((s) => s.id === id)?.qty || 0;
  }

  public addItem(id: string, qty: number = 1) {
    const existing = this.player.inventory.find((s) => s.id === id);
    if (existing) existing.qty += qty;
    else this.player.inventory.push({ id, qty });
  }

  public removeItem(id: string, qty: number = 1): boolean {
    const idx = this.player.inventory.findIndex((s) => s.id === id);
    if (idx === -1 || this.player.inventory[idx].qty < qty) return false;
    this.player.inventory[idx].qty -= qty;
    if (this.player.inventory[idx].qty <= 0) this.player.inventory.splice(idx, 1);
    return true;
  }

  public equipItem(id: string) {
    const def = getItem(id);
    if (def.category === 'weapon' || def.category === 'tool') {
      this.player.equippedWeaponId = id;
      soundEngine.playUiClick();
      this.pushToast(`Equipped ${def.name}.`, 'info');
    } else if (def.category === 'outfit') {
      this.player.equippedOutfitId = id;
      soundEngine.playUiClick();
      this.pushToast(`Wore ${def.name}.`, 'info');
    } else if (def.category === 'consumable' || def.category === 'crop') {
      if (this.removeItem(id, 1)) {
        if (def.healHp) {
          this.player.hp = Math.min(
            this.player.maxHp,
            this.player.hp + def.healHp + this.legacyBonuses.bonusHealOnConsume
          );
        }
        if (def.healStamina) {
          this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + def.healStamina);
          this.player.fatigue = Math.max(0, this.player.fatigue - 12);
        }
        if (def.attackBonus || def.defenseBonus) {
          this.player.activeBuff = {
            name: def.name,
            attackBonus: def.attackBonus || 0,
            defenseBonus: def.defenseBonus || 0,
            hoursLeft: 8,
          };
        }
        if (def.corruption) {
          this.player.maxHp = Math.max(30, this.player.maxHp - def.corruption);
          this.player.hp = Math.min(this.player.hp, this.player.maxHp);
        }
        soundEngine.playSplash();
        this.pushToast(`Used ${def.name}.`, 'good');
      }
    }
    this.emitHud();
  }

  private useConsumableHotkey(slotIdx: number) {
    const consumables = this.player.inventory.filter((s) => {
      const cat = getItem(s.id).category;
      return cat === 'consumable' || cat === 'crop';
    });
    if (consumables[slotIdx]) {
      this.equipItem(consumables[slotIdx].id);
    }
  }

  public grantQuestXp(amount: number, _sourceName?: string) {
    if (!this.player) return;
    const prof = getProfessionById(this.player.professionId);
    const gained = Math.max(1, Math.round(amount * this.legacyBonuses.bonusXpMult));
    this.player.questXp += gained;

    while (this.player.questXp >= this.player.questNextXp) {
      this.player.questXp -= this.player.questNextXp;
      this.player.level += 1;
      this.player.questNextXp = getQuestXpForLevel(this.player.level);

      this.player.maxHp += 8;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 8);
      this.player.maxStamina += 6;
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 6);
      this.player.maxFocus += 4;
      this.player.focus = Math.min(this.player.maxFocus, this.player.focus + 4);

      const primaryProg = this.player.skills[prof.primarySkill];
      if (primaryProg.level < this.player.level) {
        primaryProg.level = this.player.level;
        primaryProg.nextXp = getNextXpForLevel(primaryProg.level);
        primaryProg.xp = Math.min(primaryProg.xp, primaryProg.nextXp - 1);
      }

      soundEngine.playLevelUp();
      this.spawnParticles(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE + 21, '#fde047', 18);
      this.spawnFloatingText(
        this.player.x * TILE_SIZE + 21,
        this.player.y * TILE_SIZE - 28,
        `LEVEL ${this.player.level}!`,
        '#fde047'
      );
      this.pushToast(
        `${prof.name} reached Level ${this.player.level}! Skill Cap: Lv.${this.player.level} · Daily Skills: ${this.getMaxSkillUsesForLevel()}/day`,
        'good'
      );
    }
    this.grantSkillXp(prof.primarySkill, Math.min(24, Math.round(gained * 0.3)));
  }

  public grantSkillXp(skill: SkillKey, amount: number) {
    const prog = this.player.skills[skill];
    const perkLvBonus =
      (this.legacyBonuses.bonusSkillLevels as Partial<Record<SkillKey, number>>)[skill] || 0;
    const levelCap = Math.max(1, this.player.level + perkLvBonus);
    const prevRank = getSkillRankInfo(prog.level).title;
    const gained = Math.max(
      1,
      Math.round(
        amount *
          this.getComboBonuses().xpMult *
          this.legacyBonuses.bonusXpMult *
          getSpecializationXpMultiplier(this.player.professionId, skill)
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
        this.player.gold += 25;
        this.player.stamina = this.player.maxStamina;
        this.spawnParticles(this.player.x * TILE_SIZE + 21, this.player.y * TILE_SIZE + 21, '#fde047', 16);
        this.spawnFloatingText(
          this.player.x * TILE_SIZE + 21,
          this.player.y * TILE_SIZE - 28,
          `RANK UP: ${nextRank.toUpperCase()}!`,
          '#fde047'
        );
        this.pushToast(`${nextRank} ${skill.charAt(0).toUpperCase() + skill.slice(1)} unlocked! (+25g, Full Stamina)`, 'good');
      } else {
        this.spawnFloatingText(
          this.player.x * TILE_SIZE + 21,
          this.player.y * TILE_SIZE - 24,
          `${skill.toUpperCase()} LV.${prog.level}!`,
          '#fde047'
        );
        this.pushToast(`${skill.charAt(0).toUpperCase() + skill.slice(1)} reached Level ${prog.level}!`, 'good');
      }
    }
    this.syncActGoals();
  }

  public spawnParticles(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 75;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 3,
        color,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  public spawnFloatingText(x: number, y: number, text: string, color: string) {
    this.floatingTexts.push({
      id: this.nextId++,
      x,
      y,
      vy: -28,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  public pushToast(text: string, tone: 'info' | 'warn' | 'good' | 'danger' = 'info') {
    this.toasts.unshift({ id: this.nextId++, text, tone, ttl: 4.5 });
    if (this.toasts.length > 4) this.toasts.pop();
    this.emitHud();
  }

  public emitHud() {
    if (!this.player || !this.world) return;
    const prof = getProfessionById(this.player.professionId);
    const skill = this.player.skills[prof.primarySkill];
    const phaseName =
      this.world.phase === 1 ? 'The Calm' :
      this.world.phase === 2 ? 'The Wind' :
      this.world.phase === 3 ? 'The Storm' : 'The End';

    const combo = this.getComboBonuses();
    const skillMax = this.getMaxSkillUsesForLevel();
    const skillUsed = this.world.skillUsesToday || 0;
    const skillRemaining = Math.max(0, skillMax - skillUsed);

    this.callbacks.onHudUpdate({
      day: this.world.day,
      hour: this.world.hour,
      minute: this.world.minute,
      phase: this.world.phase,
      phaseName,
      weather: this.world.weather,
      weatherLabel: this.getWeatherLabel(this.world.weather),
      weatherStaminaMult: this.getWeatherStaminaRecoveryMultiplier(),
      zone: this.player.zone,
      zoneName: WORLD_MAPS[this.player.zone].name,
      profession: prof,
      appearance: this.player.appearance,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      stamina: this.player.stamina,
      maxStamina: this.player.maxStamina,
      fatigue: this.player.fatigue,
      maxFatigue: this.player.maxFatigue,
      isFatigued: this.player.fatigue >= 70,
      focus: this.player.focus,
      maxFocus: this.player.maxFocus,
      focusLabel: prof.baseStats.focusLabel,
      gold: this.player.gold,
      armySupplies: this.world.armySupplies,
      villageMorale: this.world.villageMorale,
      foodReserves: this.world.foodReserves,
      demonThreat: this.world.demonThreat,
      equippedWeaponName: getItem(this.player.equippedWeaponId).name,
      equippedOutfitName: getItem(this.player.equippedOutfitId).name,
      activeBuffName: this.player.activeBuff ? `${this.player.activeBuff.name} (${this.player.activeBuff.hoursLeft}h)` : null,
      cheatReady: (this.player.cheatCooldownSec ?? 0) <= 0 && skillRemaining > 0 && this.player.fatigue < 95,
      cheatCooldownSec: Math.ceil(this.player.cheatCooldownSec ?? 0),
      skillUsesUsed: skillUsed,
      skillUsesMax: skillMax,
      skillUsesRemaining: skillRemaining,
      restsRemaining: 1,
      asciiVision: this.player.asciiVision,
      isStealthed: this.player.isStealthed,
      qiStage: this.player.qiStage,
      trauma: this.player.trauma,
      runeInsight: this.player.runeKnowledge?.insight ?? 0,
      runeAnomalies: this.player.runeKnowledge?.anomalies.length ?? 0,
      spellSlots: (this.player.spellLoadout || []).slice(0, 3).map((id) => {
        const resonance = id ? getRuneResonanceById(id) : undefined;
        const cooldown = id ? this.player.spellCooldowns[id] || 0 : 0;
        return {
          id: id || '',
          name: resonance?.name || '',
          focusCost: resonance?.focusCost || 0,
          cooldownRemaining: Math.ceil(cooldown),
          ready: Boolean(resonance) && cooldown <= 0,
          quality: id
            ? getSpellQuality(this.player.runeKnowledge, id)
            : ('clean' as const),
        };
      }),
      playerLevel: this.player.level,
      questXp: this.player.questXp,
      questNextXp: this.player.questNextXp,
      questsCompletedCount: this.player.questsCompletedCount,
      primarySkillLevel: Math.max(this.player.level, skill.level),
      primarySkillRank: getSkillRankInfo(Math.max(this.player.level, skill.level)).title,
      primarySkillXp: skill.xp,
      primarySkillNextXp: skill.nextXp,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      comboMaxTimer: this.comboMaxTimer + this.legacyBonuses.bonusComboWindowSec,
      comboTierLabel: combo.tier,
      comboBonusLabel: combo.summary,
      dashReady: this.dashCooldown <= 0,
      nearbyPrompt: this.nearbyPrompt,
      toasts: this.toasts.map((t) => ({ id: t.id, text: t.text, tone: t.tone })),
      inventory: this.player.inventory.map((s) => ({ ...s })),
      skills: { ...this.player.skills },
      discoveredZones: [...this.world.discoveredZones],
      legacyActiveNotes: describeActiveLegacyModifiers(this.legacy),
      bestiary: { ...(this.legacy.bestiary || {}) },
      highestProfessionLevels: { ...(this.legacy.highestProfessionLevels || {}) },
      completedJobClimaxes: [...(this.legacy.completedJobClimaxes || [])],
      climaxCompletedThisRun: Boolean(this.world.climaxCompletedThisRun),
      actProgression: evaluateProfessionActProgression(this.player.professionId, this.getEndingContext()),
      sickNpcCount: this.npcs.filter((n) => n.status === 'sick').length,
      warSynergyCount: (this.legacy.completedJobClimaxes || []).length,
      activeEvent: this.getCurrentTownEvent(),
      eventActionClaimed: this.world.eventResolvedDay === this.world.day,
      incursionRemaining: this.world.incursionEnemiesRemaining,
      readyTaskCount: this.getReadyTaskCount(),
      acceptedTaskCount: this.world.acceptedTaskIds.length,
      demonsSlainThisRun: this.world.demonsSlainThisRun,
      runsCompleted: this.legacy.runsCompleted,
      soldierSquad: this.player.professionId === 'soldier' ? this.world.soldierSquad : undefined,
      npcSummaries: this.getNPCSummaries(),
    });
  }

  public getNPCSummaries(): NPCHudSummary[] {
    return this.npcs.map((npc) => {
      const def = getNPCDef(npc.id);
      const { opportunity, isMatch, claimed } = this.getNPCOpportunity(npc.id);
      const isCommuting =
        npc.zone !== npc.targetZone || Math.hypot(npc.targetX - npc.x, npc.targetY - npc.y) > 0.35;
      const storyEval = evaluateNPCStoryStep(npc, this.player, this.world, this.npcs);
      const baseQuestReady = !npc.questCompleted && storyEval.requirementMet ? 1 : 0;
      const readyTasks = this.getNPCReadyTasks(npc.id).length + baseQuestReady;

      return {
        id: npc.id,
        name: def.name,
        role: def.role,
        color: def.color,
        zone: npc.zone,
        targetZone: npc.targetZone,
        zoneName: WORLD_MAPS[npc.zone].name,
        activity: npc.currentActivity,
        isMoving: isCommuting,
        status: npc.status,
        trust: npc.trust,
        relationships: (def.relationships || []).map(
          (r) => `${r.kind}: ${getNPCDef(r.npcId).name} — ${r.note}`
        ),
        hasOpportunityForPlayer: Boolean(opportunity && isMatch && !claimed),
        opportunityTitle: opportunity ? opportunity.title : null,
        opportunityClaimed: claimed,
        readyTaskCount: readyTasks,
        questStep: storyEval.currentStepIndex,
        questTotalSteps: storyEval.totalSteps,
        questCompleted: storyEval.completed,
        questCurrentTitle: storyEval.currentStep?.title || null,
        questRequirementSummary: storyEval.requirementSummary,
        questReady: storyEval.requirementMet,
        questOutcome: storyEval.outcomeText,
      };
    });
  }
}
