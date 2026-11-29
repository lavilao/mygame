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
import {
  BestiaryDef,
  getBestiaryDef,
  isWeaknessHit,
  pickMonsterPoolForZone,
} from '../data/bestiary';
import { getTownEventForDay } from '../data/calendarEvents';
import { TASK_BOARD_QUESTS } from '../data/taskBoard';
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
  FloatingText,
  HUDSnapshot,
  InvasionPhase,
  LegacyData,
  NPCHudSummary,
  NPCNarrativePersistedState,
  NPCOpportunityDef,
  NPCRuntimeState,
  Particle,
  PlayerRuntimeState,
  ProfessionId,
  ProjectileEntity,
  SkillKey,
  SkillProgress,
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
    const equippedOutfitId = 'peasant_tunic';
    let startGold =
      (professionId === 'merchant' ? 140 : professionId === 'noble' ? 120 : 45) +
      this.legacyBonuses.bonusGold;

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
    if (this.legacy.fishRelicFound) {
      inventory.push({ id: 'river_fish', qty: 1 });
    }

    const pactShame = this.legacy.nobleBribedDemon ? 8 : 0;
    const baseMorale = Math.min(
      100,
      Math.max(10, this.legacy.villageMorale - pactShame) + this.legacyBonuses.bonusMoraleAndArmy
    );

    const baseSupplies = Math.min(
      100,
      Math.max(this.legacy.soldierTrainedRecruits ? 65 : 20, this.legacy.armyReadiness) +
        this.legacyBonuses.bonusMoraleAndArmy
    );
    const marketMult = this.legacy.foodReserves < 30 ? 1.5 : this.legacy.foodReserves >= 75 ? 0.85 : 1.0;

    const startMaxHp = prof.baseStats.maxHp + this.legacyBonuses.bonusMaxHp;
    const startMaxStamina = prof.baseStats.maxStamina + this.legacyBonuses.bonusMaxStamina;
    const startMaxFocus = prof.baseStats.maxFocus + this.legacyBonuses.bonusMaxFocus;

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
      qiStage: Math.min(
        10,
        this.legacyBonuses.bonusQiStage +
          (professionId === 'cultivator' && this.legacy.heroFellEarly ? 1 : 0)
      ),
      equippedWeaponId,
      equippedOutfitId,
      inventory,
      skills,
      discoveredSpells: professionId === 'mage' ? ['Fire Spark'] : [],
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
      foodReserves: Math.max(10, this.legacy.foodReserves),
      demonThreat: this.legacy.nobleBribedDemon ? 5 : this.legacy.demonKingDefeated ? 6 : 10,
      marketMultiplier: marketMult,
      marketEventLabel: marketMult > 1.1 ? 'Famine Legacy (+50% food cost)' : 'Stable Spring Markets',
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
      claimedOpportunityKeys: [],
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
      runEnded: false,
      endingType: null,
      endingReason: '',
    };

    this.npcPathCache.clear();
    this.npcs = createInitialNPCRuntimeStates();
    this.applyPersistedNPCNarrativeStates();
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

    this.saveActiveRun();
    this.emitHud();
  }
