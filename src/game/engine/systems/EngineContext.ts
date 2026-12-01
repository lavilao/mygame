import { BestiaryDef } from '../../data/bestiary';
import { EvaluatedNPCStoryStep, NPCStoryConsequences } from '../../data/npcStoryArcs';
import { EvaluatedJobClimax } from '../../data/jobClimaxes';
import { computeAggregateLegacyBonuses } from '../../data/legacyPerks';
import { SquadCombatModifiers } from '../../data/soldierSquad';
import {
  ActivePanelType,
  AmbientObject,
  CropPlot,
  DashGhost,
  DestructibleNode,
  EnemyEntity,
  EnemyKind,
  FloatingText,
  HUDSnapshot,
  InvasionPhase,
  LegacyData,
  NPCOpportunityDef,
  NPCRuntimeState,
  Particle,
  PlayerRuntimeState,
  ProjectileEntity,
  RuneResonance,
  SkillKey,
  TaskBoardQuest,
  TownEventDef,
  WeatherType,
  WorldLootDrop,
  WorldRuntimeState,
  ZoneId,
} from '../../types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HUDSnapshot) => void;
  onOpenPanel: (panel: ActivePanelType, contextId?: string) => void;
  onRunEnded: (world: WorldRuntimeState, legacy: LegacyData) => void;
}

export interface EngineToast {
  id: number;
  text: string;
  tone: 'info' | 'warn' | 'good' | 'danger';
  ttl: number;
}

export interface EndingContextSnapshot {
  player: PlayerRuntimeState;
  world: WorldRuntimeState;
  legacy: LegacyData;
  sickNpcCount: number;
  npcTrusts: Record<string, number>;
}

export interface ComboBonuses {
  tier: string;
  speedMult: number;
  dmgMult: number;
  xpMult: number;
  summary: string;
}

/**
 * Narrow coordination context implemented by GameEngine and passed into
 * single-responsibility engine subsystems. Keeps modules decoupled from the
 * GameEngine class and directly unit-testable.
 */
export interface EngineContext {
  player: PlayerRuntimeState;
  world: WorldRuntimeState;
  npcs: NPCRuntimeState[];
  destructibles: DestructibleNode[];
  crops: CropPlot[];
  ambientObjects: AmbientObject[];
  enemies: EnemyEntity[];
  particles: Particle[];
  projectiles: ProjectileEntity[];
  lootDrops: WorldLootDrop[];
  dashGhosts: DashGhost[];
  floatingTexts: FloatingText[];
  toasts: EngineToast[];
  legacy: LegacyData;
  legacyBonuses: ReturnType<typeof computeAggregateLegacyBonuses>;
  heldKeys: Set<string>;
  npcPathCache: Map<string, { sig: string; steps: Array<{ x: number; y: number }> }>;
  encounteredInSession: Set<string>;
  callbacks: EngineCallbacks;

  elapsedSec: number;
  visualHour: number;
  camX: number;
  camY: number;
  shakeMag: number;
  hitstopTimer: number;
  minuteAccumulator: number;
  dashTimer: number;
  dashCooldown: number;
  dashVx: number;
  dashVy: number;
  dashGhostAccum: number;
  comboCount: number;
  comboTimer: number;
  readonly comboMaxTimer: number;
  squadSupportTimer: number;
  syncingActGoals: boolean;
  paused: boolean;

  allocateId(): number;
  setPaused(val: boolean): void;
  emitHud(): void;
  saveActiveRun(): void;
  pushToast(text: string, tone?: 'info' | 'warn' | 'good' | 'danger'): void;
  spawnParticles(x: number, y: number, color: string, count: number): void;
  spawnFloatingText(x: number, y: number, text: string, color: string): void;

  // Inventory & XP
  getItemCount(id: string): number;
  addItem(id: string, qty?: number): void;
  removeItem(id: string, qty?: number): boolean;
  equipItem(id: string): void;
  grantQuestXp(amount: number, sourceName?: string): void;
  grantSkillXp(skill: SkillKey, amount: number): void;

  // World & Time
  isPositionWalkable(zone: ZoneId, tx: number, ty: number): boolean;
  hasNearbyDanger(radius?: number): boolean;
  getMaxSkillUsesForLevel(): number;
  consumeActionEffort(staminaCost: number, fatigueGain: number, actionLabel?: string): boolean;
  getWeatherLabel(weather: WeatherType): string;
  computeWeatherForTime(day: number, hour: number, phase: InvasionPhase): WeatherType;
  getWeatherStaminaRecoveryMultiplier(): number;
  getWeatherSpeedMultiplier(): number;
  advanceMinutes(mins: number): void;
  advanceHours(hours: number, recoverStamina: boolean): void;
  sleepUntilMorning(): void;
  teleportToZone(zone: ZoneId, x: number, y: number): void;
  getCurrentTownEvent(): TownEventDef;
  getEffectiveMarketMultiplier(): { buyMult: number; sellMult: number };

  // NPCs
  syncNPCSchedules(instant: boolean): void;
  getNPCOpportunity(npcId: string): {
    opportunity: NPCOpportunityDef | null;
    isMatch: boolean;
    claimed: boolean;
    sourceLabel: string;
  };
  getNPCReadyTasks(npcId: string): TaskBoardQuest[];
  getReadyTaskCount(): number;

  // Combat & Enemies
  getComboBonuses(): ComboBonuses;
  registerComboHit(steps?: number): void;
  getActiveSoldierSquadModifiers(): SquadCombatModifiers;
  recordEnemyEncounter(enemy: EnemyEntity): void;
  damagePlayer(rawDmg: number, sourceName: string): void;
  onEnemyDefeated(enemy: EnemyEntity): void;
  spawnMonsterFromDef(def: BestiaryDef, zone: ZoneId, x: number, y: number, idPrefix?: string): void;
  spawnEnemyNear(kind: EnemyKind, zone: ZoneId, x: number, y: number): void;
  fireEnemyProjectile(
    enemy: EnemyEntity,
    angle: number,
    kind: ProjectileEntity['kind'],
    speed?: number,
    dmgScale?: number
  ): void;
  spawnLootDrop(
    zone: ZoneId,
    x: number,
    y: number,
    kind: 'gold' | 'item',
    itemId: string | undefined,
    qty: number,
    color: string,
    label: string
  ): void;
  replenishFrontierDemons(zone: ZoneId): void;
  spawnEnemiesForPhase(phase: InvasionPhase): void;

  // Stations, Ambient, Runes
  getAmbientActionLabel(obj: AmbientObject): string;
  reactAmbientObject(obj: AmbientObject, mode: 'direct' | 'skill' | 'cheat'): void;
  tryRuneSpellOnNearbyObject(resonance: RuneResonance): void;
  triggerStation(kind: string, id: string): void;
  interactCropPlot(plot: CropPlot): void;
  strikeDestructible(node: DestructibleNode): void;
  rewardDestructibleDrops(node: DestructibleNode, sweet: boolean): void;
  deliverFarmAndForgeGoods(): { delivered: number; earned: number };
  interactAbyssSeal(stationId?: string): void;
  interactForestShrine(): void;
  canConfrontDemonGate(): { allowed: boolean; reason: string };
  confrontDemonGate(): void;

  // Quests, Progression, Legacy & Endings
  syncActGoals(silent?: boolean): void;
  getEndingContext(): EndingContextSnapshot;
  resolveDay365Climax(): void;
  getJobClimaxStatus(): EvaluatedJobClimax;
  attemptJobClimax(): { ok: boolean; message: string };
  applyStoryConsequences(
    npc: NPCRuntimeState,
    def: { name: string; secret: string; testimony: string },
    consequences?: NPCStoryConsequences
  ): void;
  getNPCStoryState(npcId: string): EvaluatedNPCStoryStep | null;
  recordCookedDish(dishId: string): void;
  recordTailorMantle(): void;
  applyLegacyNpcChronicle(): void;
  commitVictoryLegacy(endingType: WorldRuntimeState['endingType'], reason: string): void;
  commitFallenLegacy(endingType: WorldRuntimeState['endingType'], reason: string): void;
  finishRun(endingType: WorldRuntimeState['endingType'], reason: string): void;
}
