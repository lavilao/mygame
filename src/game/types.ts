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
  | 'mine_2'
  | 'mine_3'
  | 'mine_4'
  | 'mine_5'
  | 'tower'
  | 'deep_mine'
  | 'palace'
  | 'barracks'
  | 'battlefield'
  | 'harbor';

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
  | 'SOLDIER_SQUAD'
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
  /** Optional discovery gate for contracts tied to a specific region. */
  requiresZone?: ZoneId;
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
    | 'notice_board'
    | 'training_yard'
    | 'dungeon_lift'
    | 'dungeon_camp';
  label: string;
}

export type AmbientObjectKind =
  | 'street_lamp'
  | 'swaying_tree'
  | 'wind_chime'
  | 'forge_brazier'
  | 'prayer_banner'
  | 'mana_obelisk'
  | 'flower_patch'
  | 'ley_fissure'
  | 'rune_ward';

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
  hidden?: boolean;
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

export type RuneId =
  | 'fire'
  | 'water'
  | 'earth'
  | 'air'
  | 'life'
  | 'death'
  | 'time'
  | 'spirit';

export type RuneAspect =
  | 'heat'
  | 'force'
  | 'flow'
  | 'cold'
  | 'mass'
  | 'stability'
  | 'motion'
  | 'storm'
  | 'growth'
  | 'mending'
  | 'decay'
  | 'soul'
  | 'order'
  | 'echo'
  | 'memory'
  | 'will';

export type RuneFamily =
  | 'attunement'
  | 'elemental'
  | 'existential'
  | 'catalyst'
  | 'discordant'
  | 'harmonic';

export type SpellEffectKind =
  | 'bolt'
  | 'burst'
  | 'chain'
  | 'heal'
  | 'shield'
  | 'drain'
  | 'burn'
  | 'slow'
  | 'blink'
  | 'reveal';

export interface SpellEffect {
  kind: SpellEffectKind;
  power: number;
  radius?: number;
  duration?: number;
  status?: 'burn' | 'slow' | 'vulnerable';
}

export interface RuneDef {
  id: RuneId;
  name: string;
  aspects: [RuneAspect, RuneAspect];
  color: string;
  description: string;
}

export interface RuneResonance {
  id: string;
  name: string;
  runes: [RuneId, RuneId];
  effect: SpellEffect;
  focusCost: number;
  cooldownSec: number;
  stability: number;
  description: string;
  drawback?: string;
  breakthroughRune?: RuneId;
}

export type ExperimentMode = 'careful' | 'standard' | 'push';
export type ExperimentOutcome = 'clean' | 'imperfect' | 'backfire' | 'breakthrough';

export interface RuneExperimentResult {
  outcome: ExperimentOutcome;
  resonance: RuneResonance;
  spellName: string;
  insightGained: number;
  arcanaXp: number;
  consequences: {
    hp?: number;
    focus?: number;
    fatigue?: number;
    demonThreat?: number;
    armySupplies?: number;
    morale?: number;
    spawnAnomaly?: boolean;
  };
  unlockedRune?: RuneId;
  message: string;
}

export interface RunePairKnowledge {
  pairKey: string;
  state: 'unknown' | 'tested' | 'mastered';
  bestOutcome: ExperimentOutcome | null;
  mastery: number; // 0..3
  lastTestedDay: number;
  notes: string[];
  spellId: string | null;
  stabilized?: boolean;
}

export interface RuneKnowledge {
  pairs: Record<string, RunePairKnowledge>;
  unlockedRunes: RuneId[];
  insight: number;
  anomalies: string[];
  thirdRuneUnlocked: boolean;
  loadoutSlots: number; // 1..3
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
  /** True when the villager is home in bed and cannot be talked to normally. */
  asleep?: boolean;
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
  questStep: number;
  questArcId: string | null;
  questChoices: Record<string, string>;
  questOutcome: string | null;
  secretDiscovered: boolean;
  testimonyCollected: boolean;
  currentActivity: string;
  speechBubble: string;
  speechTimer: number;
  lastBanterDay?: number;
  /** Runtime-only: the villager is home in bed for the night. */
  asleep?: boolean;
  /** Runtime-only: last day the player knocked a sleeping villager awake. */
  sleepDisturbDay?: number;
  /** Runtime combat health while a threat is in the street. */
  hp?: number;
  maxHp?: number;
  /** Lasting wound carried into the next life (0..100). */
  injury?: number;
  /** What this villager is doing about a nearby hostile. */
  reaction?: NPCReaction;
  reactionTimer?: number;
  attackCooldown?: number;
  healTimer?: number;
}

export type NPCReaction = 'calm' | 'guard' | 'flee' | 'hide' | 'heal';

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
  burnTimer?: number;
  burnTickTimer?: number;
  slowTimer?: number;
  vulnerableTimer?: number;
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
    | 'squad_bolt'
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
  spellId?: string;
  status?: 'burn' | 'slow' | 'vulnerable';
  statusDuration?: number;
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
  actGoalsCompleted?: number;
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
 * Canon NPC fate/relationship carried between lives (Human legacy).
 *
 * Persistence rules:
 * - `status`, `trust`, `respect`, `secretDiscovered`, `testimonyCollected` are canon.
 * - A completed quest is canon and must never pay its rewards again.
 * - An in-progress quest keeps its `questStep`/`questArcId` so the next life
 *   resumes the arc instead of restarting it. Abandoning a run is simply
 *   leaving an unfinished arc; it stays unfinished until completed.
 * - Position, schedule, speech bubbles, `talkCount` and banter timers are
 *   run-local and are rebuilt from the NPC definition on every run.
 */
export interface NPCChronicleEntry {
  status: 'alive' | 'enlisted' | 'sick' | 'dead';
  trust: number;
  respect: number;
  questCompleted: boolean;
  /** Next arc step to complete: 0 = not started, arc length = completed. */
  questStep: number;
  /** Arc identifier for the interrupted/completed quest (currently the NPC id). */
  questArcId: string | null;
  /** Recorded choice IDs per step number ('1', '2', ...). */
  questChoices?: Record<string, string>;
  /** Lasting narrative consequence recorded from the NPC's arc. */
  questOutcome?: string | null;
  secretDiscovered: boolean;
  testimonyCollected: boolean;
  lastFate: string;
  lastSeenDay: number;
  professionId?: ProfessionId;
  /** Wound carried out of the life; healers in a later life can mend it. */
  injury?: number;
}

export interface LegacyData {
  runsCompleted: number;
  /** Lives that ended in defeat. Tracked separately from completed arcs. */
  fallenRuns: number;
  completedProfessions: ProfessionId[];
  completedJobClimaxes: ProfessionId[];
  highestProfessionLevels: Partial<Record<ProfessionId, number>>;
  records: LegacyProfessionRecord[];
  /** Parallel record of what happened and what the village believes happened. */
  chronicleEntries: ChronicleMemoryEntry[];
  bestiary: Record<string, BestiaryRecord>;
  forgedWeaponId: string | null; // e.g., 'ultima_esperanza' | 'broken_sword' | 'demon_slayer'
  forgedWeaponQuality: number; // 0..100
  foodReserves: number; // 0..100
  armyReadiness: number; // 0..100
  villageMorale: number; // 0..100
  officialChronicle: 'none' | 'heroic_myth' | 'raw_truth' | 'propaganda';
  cultivatorAwakened: boolean;
  cultivatorName: string | null;
  heroFellEarly: boolean;
  plagueCured: boolean;
  secretsUnlocked: string[];
  nobleBribedDemon: boolean;
  fishRelicFound: boolean;
  forestPactMade: boolean;
  abyssSealed: boolean;
  soldierTrainedRecruits: boolean;
  demonKingDefeated: boolean;
  /** NPC fates and relationships that are canon for every future life. */
  npcChronicle: Record<string, NPCChronicleEntry>;
  /** Best-ever records, kept separate from the carried current state. */
  peakFoodReserves: number;
  peakArmyReadiness: number;
  peakVillageMorale: number;
  /** Knowledge legacy: spells discovered in past lives. */
  discoveredSpells: string[];
  /** Mage legacy: rune pairs, mastery, insight and persistent anomalies. */
  runeKnowledge: RuneKnowledge;
  /** Cook legacy: feast/stew traditions remembered by the village. */
  cookTraditions: string[];
  /** Tailor legacy: signature Unbroken Mantles woven in past lives. */
  tailorMantles: number;
  /** Merchant legacy: inherited house capital and trade contacts. */
  merchantCapital: number;
  merchantContacts: number;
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
  runeKnowledge: RuneKnowledge;
  spellLoadout: string[];
  spellCooldowns: Record<string, number>;
  spellShield: number;
  revealTimer: number;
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
  completedActGoals: string[];
  claimedOpportunityKeys: string[];
  /** Dishes actually cooked this life (feeds the Cook legacy). */
  cookedDishes: string[];
  /** Whether a signature mantle was woven this life (feeds the Tailor legacy). */
  mantleWovenThisRun: boolean;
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
  forgedItemsThisRun?: string[];
  cropsHarvestedThisRun?: number;
  goodsShippedThisRun?: number;
  harvestedDemonRootThisRun?: boolean;
  marketTradesThisRun?: number;
  potionsBrewedThisRun?: string[];
  outfitsSewnThisRun?: string[];
  fishCaughtThisRun?: number;
  treesFelledThisRun?: number;
  oresMinedThisRun?: number;
  nobleBribedThisRun?: boolean;
  soldierSquad?: SoldierSquadState;
  /** Abyssal Mine expedition progress (see data/dungeons.ts). */
  dungeonMine?: MineDungeonState;
  runEnded: boolean;
  endingType: 'VICTORY_SLAYER' | 'VICTORY_SURVIVOR' | 'SACRIFICE' | 'PACT' | 'FALLEN' | null;
  endingReason: string;
  /** Profession-specific ending headline chosen when the life resolved. */
  endingTitle?: string;
}

export type SquadRole = 'pikeman' | 'shieldbearer' | 'scout' | 'medic';
export type SquadFormation = 'phalanx' | 'wedge' | 'skirmish';
export type SquadOrderId = 'hold_perimeter' | 'sortie_sweep' | 'supply_convoy' | 'rest_rotate';

export interface SoldierSquadMember {
  id: string;
  name: string;
  role: SquadRole;
  recruitedDay: number;
  sourceNpcId?: string;
}

export interface MineDungeonState {
  /** Deepest floor currently occupied (1..6). */
  depth: number;
  maxDepthReached: number;
  /** Floors whose first-arrival encounter has already been triggered. */
  visitedFloors: number[];
  bossDefeated: boolean;
  /** Lift shortcut opens once the expedition has reached the mid-depths. */
  shortcutUnlocked: boolean;
  campsRested: number;
  /** Hazard clock, so floor damage is deterministic and save-safe. */
  hazardTimer: number;
}

export interface SoldierSquadState {
  formation: SquadFormation;
  members: SoldierSquadMember[];
  readiness: number; // 0..100
  lastOrderId: SquadOrderId | null;
  lastOrderDay: number;
  ordersIssuedCount: number;
}

export interface ActGoalRequirement {
  label: string;
  met: boolean;
  progress?: string;
}

export interface EvaluatedActGoal {
  id: string;
  act: 1 | 2 | 3;
  title: string;
  requiresGoalId?: string;
  minPhase: InvasionPhase;
  prerequisiteMet: boolean;
  timingMet: boolean;
  goalMet: boolean;
  unlocked: boolean;
  completed: boolean;
  status: 'completed' | 'active' | 'awaiting_phase' | 'locked';
  requirements: ActGoalRequirement[];
  missingReasons: string[];
}

export interface EvaluatedActProgression {
  professionId: ProfessionId;
  currentAct: 1 | 2 | 3;
  completedCount: number;
  total: number;
  completedIds: string[];
  goals: EvaluatedActGoal[];
  nextObjectiveSummary: string;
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
  questStep: number;
  questTotalSteps: number;
  questCompleted: boolean;
  questCurrentTitle: string | null;
  questRequirementSummary: string | null;
  questReady: boolean;
  questOutcome: string | null;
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
  runeInsight: number;
  runeAnomalies: number;
  spellSlots: Array<{
    id: string;
    name: string;
    focusCost: number;
    cooldownRemaining: number;
    ready: boolean;
    quality: 'clean' | 'imperfect' | 'mastered';
  }>;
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
  actProgression: EvaluatedActProgression;
  sickNpcCount: number;
  warSynergyCount: number;
  activeEvent: TownEventDef;
  eventActionClaimed: boolean;
  incursionRemaining: number;
  readyTaskCount: number;
  acceptedTaskCount: number;
  demonsSlainThisRun: number;
  runsCompleted: number;
  soldierSquad?: SoldierSquadState;
  npcSummaries: NPCHudSummary[];
}
