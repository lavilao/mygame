export type ProfessionId =
  | 'hero'
  | 'blacksmith'
  | 'farmer'
  | 'mage'
  | 'cultivator'
  | 'merchant'
  | 'rogue'
  | 'alchemist'
  | 'cook'
  | 'tailor'
  | 'fisher'
  | 'lumberjack'
  | 'miner'
  | 'bard'
  | 'noble'
  | 'soldier';

export type ProfessionCategory = 'Combat' | 'Gathering' | 'Crafting' | 'Power & Lore';

export type ZoneId =
  | 'plaza'
  | 'smithy'
  | 'farm'
  | 'tavern'
  | 'market'
  | 'forest'
  | 'mine'
  | 'tower';

export type InvasionPhase = 1 | 2 | 3 | 4;

export type WeatherType = 'clear' | 'mist' | 'rain' | 'ash_fall';

export type ScreenState =
  | 'TITLE_MENU'
  | 'CHARACTER_SELECT'
  | 'PLAYING'
  | 'PAUSED'
  | 'RUN_SUMMARY';

export type ActivePanelType =
  | null
  | 'NPC_DIALOG'
  | 'SMITHY_FORGE'
  | 'FISHING'
  | 'MAGE_GRIMOIRE'
  | 'ALCHEMY_LAB'
  | 'COOKING_HEARTH'
  | 'TAILOR_LOOM'
  | 'BARD_CHRONICLE'
  | 'NOBLE_DECREE'
  | 'MERCHANT_LEDGER'
  | 'CULTIVATOR_SHRINE'
  | 'ARMY_SUPPLY'
  | 'TASK_BOARD'
  | 'JOURNAL_MAP';

export type TownEventType = 'none' | 'market_day' | 'festival' | 'demon_incursion' | 'arcane_night';

export interface TownEventDef {
  id: string;
  day: number;
  type: TownEventType;
  title: string;
  description: string;
  effectSummary: string;
  actionLabel?: string;
  accentColor: string;
}

export interface TaskBoardQuest {
  id: string;
  professionId: ProfessionId | 'any';
  tier: 1 | 2 | 3;
  minPhase: InvasionPhase;
  issuerNpcId: string;
  title: string;
  summary: string;
  reqType: 'item' | 'demon_kills' | 'skill_level' | 'gold' | 'qi_stage';
  reqItemId?: string;
  reqQty: number;
  rewardSummary: string;
  rewardGold: number;
  rewardItems?: Array<{ id: string; qty: number }>;
  rewardBuff?: { name: string; attackBonus: number; defenseBonus: number; hoursLeft: number };
  rewardTownStats?: { army?: number; morale?: number; food?: number };
  rewardSkillXp?: number;
}

export type TileKind =
  | 'grass'
  | 'path'
  | 'cobble'
  | 'wood_floor'
  | 'stone_floor'
  | 'water'
  | 'deep_water'
  | 'soil'
  | 'wall_stone'
  | 'wall_wood'
  | 'roof'
  | 'mountain'
  | 'bridge'
  | 'abyss_rock'
  | 'portal';

export interface PortalDef {
  x: number;
  y: number;
  targetZone: ZoneId;
  targetX: number;
  targetY: number;
  label: string;
}

export interface InteractiveStation {
  id: string;
  x: number;
  y: number;
  kind:
    | 'anvil'
    | 'furnace'
    | 'bed'
    | 'shipping_bin'
    | 'well'
    | 'bar_counter'
    | 'bard_stage'
    | 'hearth'
    | 'market_ledger'
    | 'tailor_loom'
    | 'alchemy_bench'
    | 'rune_altar'
    | 'meditation_shrine'
    | 'noble_desk'
    | 'army_banner'
    | 'fishing_pier'
    | 'demon_gate'
    | 'abyss_seal'
    | 'forest_shrine'
    | 'notice_board';
  label: string;
}

export type AmbientObjectKind =
  | 'street_lamp'
  | 'swaying_tree'
  | 'wind_chime'
  | 'forge_brazier'
  | 'prayer_banner'
  | 'mana_obelisk'
  | 'flower_patch';

export interface AmbientObject {
  id: string;
  zone: ZoneId;
  kind: AmbientObjectKind;
  x: number;
  y: number;
  label: string;
  lit: boolean;
  energy: number;
  resonanceTimer: number;
  resonanceTone: string;
  cooldownHours: number;
}

export interface ZoneMap {
  id: ZoneId;
  name: string;
  width: number;
  height: number;
  isIndoor: boolean;
  tiles: TileKind[][];
  portals: PortalDef[];
  stations: InteractiveStation[];
}

export interface ProfessionDef {
  id: ProfessionId;
  name: string;
  spanishName: string;
  category: ProfessionCategory;
  color: string;
  accentColor: string;
  asciiChar: string;
  startZone: ZoneId;
  startX: number;
  startY: number;
  startingToolId: string;
  primarySkill: SkillKey;
  cheatSkillName: string;
  cheatSkillDesc: string;
  intention: string;
  summary: string;
  actGoals: [string, string, string];
  legacyEffectDesc: string;
  baseStats: {
    maxHp: number;
    maxStamina: number;
    maxFocus: number; // Mana / Qi / Sanity depending on class
    focusLabel: string;
    str: number;
    int: number;
    mastery: number;
  };
}

export type SkillKey =
  | 'combat'
  | 'smithing'
  | 'farming'
  | 'arcana'
  | 'cultivation'
  | 'commerce'
  | 'stealth'
  | 'alchemy'
  | 'cooking'
  | 'tailoring'
  | 'fishing'
  | 'woodcutting'
  | 'mining'
  | 'lore'
  | 'politics';

export interface SkillProgress {
  level: number;
  xp: number;
  nextXp: number;
}

export interface CharacterAppearance {
  name: string;
  hairStyle: 'short' | 'long' | 'hood' | 'crown' | 'ponytail';
  hairColor: string;
  cloakColor: string;
  skinColor: string;
}

export interface ItemStack {
  id: string;
  qty: number;
}

export interface ItemDef {
  id: string;
  name: string;
  category: 'tool' | 'material' | 'crop' | 'consumable' | 'weapon' | 'outfit' | 'relic';
  basePrice: number;
  description: string;
  color: string;
  healHp?: number;
  healStamina?: number;
  attackBonus?: number;
  defenseBonus?: number;
  corruption?: number;
  buffText?: string;
}

export interface DestructibleNode {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  kind:
    | 'tree_young'
    | 'tree_mature'
    | 'tree_ancient'
    | 'ore_iron'
    | 'ore_coal'
    | 'ore_abyssal'
    | 'herb_wild'
    | 'crystal_mana'
    | 'barricade'
    | 'crate';
  hp: number;
  maxHp: number;
  sweetSpotAngle: number; // 0..1 normalized progress or directional sweet spot
  respawnDay: number; // 0 if alive, >0 day to respawn, -1 if permanent
  hitFlash: number;
}

export interface CropPlot {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  cropType: null | 'wheat' | 'carrot' | 'potato' | 'demon_root';
  stage: number; // 0..3
  daysGrown: number;
  daysRequired: number;
  wateredToday: boolean;
}

export interface NPCOpportunityDef {
  id: string;
  title: string;
  description: string;
  professions: ProfessionId[] | 'all';
  actionLabel: string;
  rewardSummary: string;
  rewardGold?: number;
  rewardItems?: Array<{ id: string; qty: number }>;
  rewardBuff?: { name: string; attackBonus: number; defenseBonus: number; hoursLeft: number };
  rewardSkillXp?: { skill: SkillKey; amount: number };
  rewardTownStats?: { army?: number; morale?: number; food?: number };
  rewardHeal?: { hp?: number; stamina?: number; focus?: number };
  rewardQiStage?: number;
}

export interface NPCScheduleEntry {
  startHour: number;
  endHour: number;
  zone: ZoneId;
  x: number;
  y: number;
  activity: string;
  opportunity?: NPCOpportunityDef;
}

export interface NPCRelationshipDef {
  npcId: string;
  kind: string;
  note: string;
}

export interface NPCDef {
  id: string;
  name: string;
  role: string;
  color: string;
  hairColor: string;
  secret: string;
  testimony: string;
  relationships?: NPCRelationshipDef[];
  schedule: NPCScheduleEntry[];
  calendarSchedules?: Partial<Record<TownEventType, NPCScheduleEntry[]>>;
  dialogsByPhase: Record<InvasionPhase, string[]>;
  questTitle: string;
  questItemRequired: string;
  questRewardGold: number;
}

export interface NPCRuntimeState {
  id: string;
  zone: ZoneId;
  targetZone: ZoneId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: 'down' | 'up' | 'left' | 'right';
  walkFrame: number;
  talkCount: number;
  trust: number; // 0..100
  respect: number; // 0..100
  status: 'alive' | 'enlisted' | 'sick' | 'dead';
  questCompleted: boolean;
  secretDiscovered: boolean;
  testimonyCollected: boolean;
  currentActivity: string;
  speechBubble: string;
  speechTimer: number;
  lastBanterDay?: number;
}

export type EnemyKind =
  | 'imp'
  | 'shadow_stalker'
  | 'corrupted_ent'
  | 'abyss_golem'
  | 'demon_vanguard'
  | 'demon_king'
  | 'slime_wisp'
  | 'bone_hound'
  | 'harpy_drake'
  | 'sea_serpent'
  | 'plague_shade'
  | 'war_colossus';

export type EnemyAbilityKind = 'lunge' | 'bolt' | 'slam' | 'dash' | 'aura' | 'summon';

export interface EnemyEntity {
  id: string;
  bestiaryId?: string;
  zone: ZoneId;
  kind: EnemyKind;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  color: string;
  accentColor?: string;
  state: 'patrol' | 'chase' | 'windup' | 'recover';
  stateTimer: number;
  hitFlash: number;
  attackAngle: number;
  bossPhase?: number;
  bossActionTimer?: number;
  shielded?: boolean;
  shieldHitsRemaining?: number;
  isMiniBoss?: boolean;
  abilityKind?: EnemyAbilityKind;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ProjectileEntity {
  id: number;
  zone: ZoneId;
  kind:
    | 'arcane_bolt'
    | 'qi_crescent'
    | 'alchemy_flask'
    | 'throwing_knife'
    | 'sonic_note'
    | 'enemy_fireball'
    | 'enemy_spore'
    | 'enemy_voidbolt'
    | 'enemy_tidal';
  isEnemy?: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface WorldLootDrop {
  id: number;
  zone: ZoneId;
  x: number;
  y: number;
  vz: number;
  zOffset: number;
  kind: 'gold' | 'item';
  itemId?: string;
  qty: number;
  color: string;
  label: string;
  age: number;
}

export interface DashGhost {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface LegacyProfessionRecord {
  professionId: ProfessionId;
  characterName: string;
  completedDay: number;
  endingTitle: string;
  summary: string;
  /** What actually happened, retained even when public accounts differ. */
  historicalTruth?: string;
  /** What people in Muros believe happened. */
  publicMemory?: string;
  peakSkillLevel?: number;
}

export interface BestiaryRecord {
  encountered: number;
  defeated: number;
  firstSeenDay: number;
}

export interface ChronicleMemoryEntry {
  professionId: ProfessionId;
  characterName: string;
  day: number;
  historicalTruth: string;
  publicMemory: string;
  authoredByBard: boolean;
}

/**
 * Persistent per-NPC snapshot of the parts of an NPC's story that are canon
 * (issue #1). Recorded when a run ends and re-applied on every new run.
 *
 * Persistence rules (explicit, tested in scripts/testLegacyPersistence.ts):
 * - `status: 'dead'`    -> canon. A dead villager stays dead in every later run.
 * - `status: 'enlisted'` -> canon. Garrison enlistments survive the run.
 * - `status: 'sick'`    -> temporal. Resets to 'alive' when the run ends.
 * - `trust` / `respect` -> persistent social memory, clamped to 0..100.
 * - `questCompleted`, `secretDiscovered`, `testimonyCollected` -> persistent.
 * - Positional fields (zone/x/y/schedule) are NOT persisted; every run
 *   rebuilds them from the NPC schedule definitions.
 */
export interface LegacyNpcRuntime {
  status: NPCRuntimeState['status'];
  trust: number; // 0..100
  respect: number; // 0..100
  questCompleted: boolean;
  secretDiscovered: boolean;
  testimonyCollected: boolean;
  /** World day on which this snapshot was taken. */
  recordedAtDay: number;
  /** runsCompleted value of the run that produced this snapshot. */
  recordedAtRun: number;
}

/**
 * The cross-run "Keeper's Loom" state.
 *
 * Field classification (issue #2 audit) — every field is one of:
 *  - [GAMEPLAY]  read by the engine at run start / during runs.
 *  - [NARRATIVE] read by chronicle/memory systems and HUD notes.
 *  - [STATS]     historical records only, intentionally not gameplay-active.
 */
export interface LegacyData {
  /** [STATS] Total finished runs recorded (victories, pacts and defeats). */
  runsCompleted: number;
  /** [STATS] How many of those runs ended in defeat ('FALLEN'). */
  runsFallen: number;
  /** [STATS] Professions whose run ended in a completed outcome (victory/pact). */
  completedProfessions: ProfessionId[];
  /** [STATS] Professions that anchored their Guild War Climax at least once. */
  completedJobClimaxes: ProfessionId[];
  /** [STATS] Best-ever profession level per run (historical record, never decreases). */
  highestProfessionLevels: Partial<Record<ProfessionId, number>>;
  /** [NARRATIVE] Run records kept for the journal (newest first). */
  records: LegacyProfessionRecord[];
  /** [NARRATIVE] Parallel record of what happened and what the village believes happened. */
  chronicleEntries: ChronicleMemoryEntry[];
  /** [GAMEPLAY] Bestiary knowledge; drives the journal and weakness bonuses. */
  bestiary: Record<string, BestiaryRecord>;
  /** [GAMEPLAY] Blacksmith legacy weapon stocked for Heroes ('ultima_esperanza' | 'broken_sword' | 'demon_slayer'). */
  forgedWeaponId: string | null;
  /** [GAMEPLAY] Quality 0..100 of the legacy weapon above. */
  forgedWeaponQuality: number;
  /** [GAMEPLAY] Persistent granary state 0..100; replaced by each finished run (can decrease). */
  foodReserves: number;
  /** [GAMEPLAY] Persistent garrison readiness 0..100; replaced by each finished run (can decrease). */
  armyReadiness: number;
  /** [GAMEPLAY] Persistent morale baseline 0..100; replaced by each finished run (can decrease). */
  villageMorale: number;
  /** [NARRATIVE] Official Bard chronicle canon ('none' | 'heroic_myth' | 'raw_truth' | 'propaganda'). */
  officialChronicle: 'none' | 'heroic_myth' | 'raw_truth' | 'propaganda';
  /** [GAMEPLAY] Cultivator reached Qi Stage 10 in a past life. */
  cultivatorAwakened: boolean;
  /** [NARRATIVE] Name of the awakened cultivator sage. */
  cultivatorName: string | null;
  /** [NARRATIVE] A prior Hero fell before Day 365. */
  heroFellEarly: boolean;
  /** [GAMEPLAY] Panacea formula knowledge curbs Phase 4 plague pressure. */
  plagueCured: boolean;
  /** [GAMEPLAY] Village secrets revealed in any run, kept forever. */
  secretsUnlocked: string[];
  /** [GAMEPLAY] Noble bribed Malakor in a past run: slower threat growth, weaker gate boss. */
  nobleBribedDemon: boolean;
  /** [GAMEPLAY] The Sleepless Leviathan-Fry relic was caught: Fisher runs start with renown gold. */
  fishRelicFound: boolean;
  /** [GAMEPLAY] Ancient Forest Pact forged: Old Forest spirits stand allied, threat slower. */
  forestPactMade: boolean;
  /** [GAMEPLAY] Abyssal Shaft sealed: slower Demon Threat rise. */
  abyssSealed: boolean;
  /** [GAMEPLAY] Soldier trained recruits: garrison readiness floor raised. */
  soldierTrainedRecruits: boolean;
  /** [GAMEPLAY] A prior Hero slew Malakor: gate boss weaker, threat growth slower. */
  demonKingDefeated: boolean;
  /** [GAMEPLAY] Canon NPC states carried across runs (see LegacyNpcRuntime rules). Issue #1. */
  npcRuntime: Record<string, LegacyNpcRuntime>;
  /** [GAMEPLAY] Arcane spells discovered by Mages, inscribed forever (issue #6). Heroes attune +2 Focus per spell (max +10). */
  discoveredSpells: string[];
  /** [GAMEPLAY] Feast mastery 0..100 earned by Cooks (issue #7): Cook runs start skilled & stocked. */
  cookFeastMastery: number;
  /** [GAMEPLAY] The Tailor's permanent Woven Mantle of Hope (issue #8): passive DEF for every later life. */
  tailorMantle: { defenseBonus: number; weaveLevel: number } | null;
  /** [GAMEPLAY] Merchant family capital 0..500 banked at run end (issue #9): added to next Merchant's start gold. */
  merchantCapital: number;
}

export interface PlayerRuntimeState {
  appearance: CharacterAppearance;
  professionId: ProfessionId;
  level: number;
  questXp: number;
  questNextXp: number;
  questsCompletedCount: number;
  zone: ZoneId;
  x: number;
  y: number;
  facing: 'down' | 'up' | 'left' | 'right';
  walkFrame: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  fatigue: number;
  maxFatigue: number;
  focus: number;
  maxFocus: number;
  gold: number;
  trauma: number; // Soldier & dark events
  qiStage: number; // 0..10 Cultivator
  equippedWeaponId: string;
  equippedOutfitId: string;
  inventory: ItemStack[];
  skills: Record<SkillKey, SkillProgress>;
  discoveredSpells: string[];
  activeBuff: { name: string; attackBonus: number; defenseBonus: number; hoursLeft: number } | null;
  cheatCooldownHours: number;
  cheatCooldownSec?: number;
  attackSwingTimer: number;
  attackAngle: number;
  invulnTimer: number;
  hitFlash: number;
  isStealthed: boolean;
  asciiVision: boolean;
}

export interface WorldRuntimeState {
  day: number; // 1..365
  hour: number; // 0..23
  minute: number; // 0..59
  phase: InvasionPhase;
  weather: WeatherType;
  weatherIntensity: number; // 0..1
  armySupplies: number; // 0..100
  villageMorale: number; // 0..100
  foodReserves: number; // 0..100
  demonThreat: number; // 0..100
  marketMultiplier: number;
  marketEventLabel: string;
  discoveredZones: ZoneId[];
  testimoniesCollected: string[];
  secretsFound: string[];
  decreesResolved: number;
  patientsHealed: number;
  songsPerformed: number;
  chronicleWritten: 'none' | 'heroic_myth' | 'raw_truth' | 'propaganda';
  demonKingDefeated: boolean;
  demonsSlainThisRun: number;
  acceptedTaskIds: string[];
  completedTaskIds: string[];
  claimedOpportunityKeys: string[];
  eventResolvedDay: number;
  incursionEnemiesRemaining: number;
  restsUsedToday?: number;
  skillUsesToday?: number;
  lastDecreeDay?: number;
  lastPerformDay?: number;
  dailyTradeXp?: number;
  dailyContractsClaimedToday?: string[];
  lastWellHourStamp?: number;
  zoneLastEnemyDay?: Partial<Record<ZoneId, number>>;
  plagueCuredThisRun?: boolean;
  fishRelicFoundThisRun?: boolean;
  forestPactMadeThisRun?: boolean;
  forgeOverdriveActive?: boolean;
  climaxCompletedThisRun?: boolean;
  plagueActiveCount?: number;
  eclipseFissuresSealed?: number;
  runEnded: boolean;
  endingType: 'VICTORY_SLAYER' | 'VICTORY_SURVIVOR' | 'SACRIFICE' | 'PACT' | 'FALLEN' | null;
  endingReason: string;
}

export interface NPCHudSummary {
  id: string;
  name: string;
  role: string;
  color: string;
  zone: ZoneId;
  targetZone: ZoneId;
  zoneName: string;
  activity: string;
  isMoving: boolean;
  status: NPCRuntimeState['status'];
  trust: number;
  relationships: string[];
  hasOpportunityForPlayer: boolean;
  opportunityTitle: string | null;
  opportunityClaimed: boolean;
  readyTaskCount: number;
}

export interface HUDSnapshot {
  day: number;
  hour: number;
  minute: number;
  phase: InvasionPhase;
  phaseName: string;
  weather: WeatherType;
  weatherLabel: string;
  weatherStaminaMult: number;
  zone: ZoneId;
  zoneName: string;
  profession: ProfessionDef;
  appearance: CharacterAppearance;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  fatigue: number;
  maxFatigue: number;
  isFatigued: boolean;
  focus: number;
  maxFocus: number;
  focusLabel: string;
  gold: number;
  armySupplies: number;
  villageMorale: number;
  foodReserves: number;
  demonThreat: number;
  equippedWeaponName: string;
  equippedOutfitName: string;
  activeBuffName: string | null;
  cheatReady: boolean;
  cheatCooldownSec: number;
  skillUsesUsed: number;
  skillUsesMax: number;
  skillUsesRemaining: number;
  restsRemaining: number;
  asciiVision: boolean;
  isStealthed: boolean;
  qiStage: number;
  trauma: number;
  playerLevel: number;
  questXp: number;
  questNextXp: number;
  questsCompletedCount: number;
  primarySkillLevel: number;
  primarySkillRank: string;
  primarySkillXp: number;
  primarySkillNextXp: number;
  comboCount: number;
  comboTimer: number;
  comboMaxTimer: number;
  comboTierLabel: string;
  comboBonusLabel: string;
  dashReady: boolean;
  nearbyPrompt: string | null;
  toasts: { id: number; text: string; tone: 'info' | 'warn' | 'good' | 'danger' }[];
  inventory: ItemStack[];
  skills: Record<SkillKey, SkillProgress>;
  discoveredZones: ZoneId[];
  legacyActiveNotes: string[];
  bestiary: Record<string, BestiaryRecord>;
  highestProfessionLevels: Partial<Record<ProfessionId, number>>;
  completedJobClimaxes: ProfessionId[];
  climaxCompletedThisRun: boolean;
  sickNpcCount: number;
  warSynergyCount: number;
  activeEvent: TownEventDef;
  eventActionClaimed: boolean;
  incursionRemaining: number;
  readyTaskCount: number;
  acceptedTaskCount: number;
  demonsSlainThisRun: number;
  runsCompleted: number;
  npcSummaries: NPCHudSummary[];
}
