import { soundEngine, SurfaceType, tileToSurfaceType } from '../audio/soundEngine';
import { BestiaryDef } from '../data/bestiary';
import { getItem } from '../data/itemsAndRecipes';
import { computeAggregateLegacyBonuses } from '../data/legacyPerks';
import { WORLD_MAPS } from '../data/maps';
import { getNPCDef } from '../data/npcs';
import { EvaluatedNPCStoryStep, NPCStoryConsequences } from '../data/npcStoryArcs';
import { evaluateProfessionActProgression } from '../data/professionActGoals';
import { getProfessionById } from '../data/professions';
import { getRuneResonanceById } from '../data/runes';
import { EvaluatedJobClimax } from '../data/jobClimaxes';
import { describeActiveLegacyModifiers, loadLegacy } from '../systems/legacy';
import { getSkillRankInfo } from '../systems/ranks';
import { getSpellQuality, type RuneInsightSpend } from '../systems/runeExperimentation';
import {
  AmbientObject,
  CharacterAppearance,
  CropPlot,
  DashGhost,
  DestructibleNode,
  EnemyEntity,
  EnemyKind,
  ExperimentMode,
  FloatingText,
  InvasionPhase,
  LegacyData,
  NPCHudSummary,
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
  SquadFormation,
  SquadOrderId,
  SquadRole,
  TaskBoardQuest,
  TownEventDef,
  WeatherType,
  WorldLootDrop,
  WorldRuntimeState,
  ZoneId,
} from '../types';
import { renderGameWorld, TILE_SIZE } from './worldRenderer';
import { EngineCallbacks, EngineContext, EngineToast } from './systems/EngineContext';
import * as WorldClockSystem from './systems/WorldClockSystem';
import * as NpcScheduleSystem from './systems/NpcScheduleSystem';
import * as DungeonSystem from './systems/DungeonSystem';
import * as QuestStorySystem from './systems/QuestStorySystem';
import * as CombatEnemySystem from './systems/CombatEnemySystem';
import * as ProfessionActionSystem from './systems/ProfessionActionSystem';
import * as MageRuneSystem from './systems/MageRuneSystem';
import * as LegacySaveSystem from './systems/LegacySaveSystem';

export type { EngineCallbacks };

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
  private toasts: EngineToast[] = [];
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

  private readonly sysCtx: EngineContext;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.legacy = loadLegacy();
    this.legacyBonuses = computeAggregateLegacyBonuses(this.legacy);
    this.sysCtx = this.createEngineContext();
  }

  private createEngineContext(): EngineContext {
    const engine = this;
    return {
      get player() {
        return engine.player;
      },
      set player(val) {
        engine.player = val;
      },
      get world() {
        return engine.world;
      },
      set world(val) {
        engine.world = val;
      },
      get npcs() {
        return engine.npcs;
      },
      set npcs(val) {
        engine.npcs = val;
      },
      get destructibles() {
        return engine.destructibles;
      },
      set destructibles(val) {
        engine.destructibles = val;
      },
      get crops() {
        return engine.crops;
      },
      set crops(val) {
        engine.crops = val;
      },
      get ambientObjects() {
        return engine.ambientObjects;
      },
      set ambientObjects(val) {
        engine.ambientObjects = val;
      },
      get enemies() {
        return engine.enemies;
      },
      set enemies(val) {
        engine.enemies = val;
      },
      get particles() {
        return engine.particles;
      },
      set particles(val) {
        engine.particles = val;
      },
      get projectiles() {
        return engine.projectiles;
      },
      set projectiles(val) {
        engine.projectiles = val;
      },
      get lootDrops() {
        return engine.lootDrops;
      },
      set lootDrops(val) {
        engine.lootDrops = val;
      },
      get dashGhosts() {
        return engine.dashGhosts;
      },
      set dashGhosts(val) {
        engine.dashGhosts = val;
      },
      get floatingTexts() {
        return engine.floatingTexts;
      },
      set floatingTexts(val) {
        engine.floatingTexts = val;
      },
      get toasts() {
        return engine.toasts;
      },
      set toasts(val) {
        engine.toasts = val;
      },
      get legacy() {
        return engine.legacy;
      },
      set legacy(val) {
        engine.legacy = val;
      },
      get legacyBonuses() {
        return engine.legacyBonuses;
      },
      set legacyBonuses(val) {
        engine.legacyBonuses = val;
      },
      get heldKeys() {
        return engine.heldKeys;
      },
      get npcPathCache() {
        return engine.npcPathCache;
      },
      get encounteredInSession() {
        return engine.encounteredInSession;
      },
      get callbacks() {
        return engine.callbacks;
      },
      get elapsedSec() {
        return engine.elapsedSec;
      },
      set elapsedSec(val) {
        engine.elapsedSec = val;
      },
      get visualHour() {
        return engine.visualHour;
      },
      set visualHour(val) {
        engine.visualHour = val;
      },
      get camX() {
        return engine.camX;
      },
      set camX(val) {
        engine.camX = val;
      },
      get camY() {
        return engine.camY;
      },
      set camY(val) {
        engine.camY = val;
      },
      get shakeMag() {
        return engine.shakeMag;
      },
      set shakeMag(val) {
        engine.shakeMag = val;
      },
      get hitstopTimer() {
        return engine.hitstopTimer;
      },
      set hitstopTimer(val) {
        engine.hitstopTimer = val;
      },
      get minuteAccumulator() {
        return engine.minuteAccumulator;
      },
      set minuteAccumulator(val) {
        engine.minuteAccumulator = val;
      },
      get dashTimer() {
        return engine.dashTimer;
      },
      set dashTimer(val) {
        engine.dashTimer = val;
      },
      get dashCooldown() {
        return engine.dashCooldown;
      },
      set dashCooldown(val) {
        engine.dashCooldown = val;
      },
      get dashVx() {
        return engine.dashVx;
      },
      set dashVx(val) {
        engine.dashVx = val;
      },
      get dashVy() {
        return engine.dashVy;
      },
      set dashVy(val) {
        engine.dashVy = val;
      },
      get dashGhostAccum() {
        return engine.dashGhostAccum;
      },
      set dashGhostAccum(val) {
        engine.dashGhostAccum = val;
      },
      get comboCount() {
        return engine.comboCount;
      },
      set comboCount(val) {
        engine.comboCount = val;
      },
      get comboTimer() {
        return engine.comboTimer;
      },
      set comboTimer(val) {
        engine.comboTimer = val;
      },
      get comboMaxTimer() {
        return engine.comboMaxTimer;
      },
      get squadSupportTimer() {
        return engine.squadSupportTimer;
      },
      set squadSupportTimer(val) {
        engine.squadSupportTimer = val;
      },
      get syncingActGoals() {
        return engine.syncingActGoals;
      },
      set syncingActGoals(val) {
        engine.syncingActGoals = val;
      },
      get paused() {
        return engine.paused;
      },
      set paused(val) {
        engine.paused = val;
      },

      allocateId: () => engine.nextId++,
      setPaused: (val) => engine.setPaused(val),
      emitHud: () => engine.emitHud(),
      saveActiveRun: () => engine.saveActiveRun(),
      pushToast: (text, tone) => engine.pushToast(text, tone),
      spawnParticles: (x, y, color, count) => engine.spawnParticles(x, y, color, count),
      spawnFloatingText: (x, y, text, color) => engine.spawnFloatingText(x, y, text, color),

      getItemCount: (id) => engine.getItemCount(id),
      addItem: (id, qty) => engine.addItem(id, qty),
      removeItem: (id, qty) => engine.removeItem(id, qty),
      equipItem: (id) => engine.equipItem(id),
      grantQuestXp: (amount, sourceName) => engine.grantQuestXp(amount, sourceName),
      grantSkillXp: (skill, amount) => engine.grantSkillXp(skill, amount),

      isPositionWalkable: (zone, tx, ty) => engine.isPositionWalkable(zone, tx, ty),
      hasNearbyDanger: (radius) => engine.hasNearbyDanger(radius),
      getMaxSkillUsesForLevel: () => engine.getMaxSkillUsesForLevel(),
      consumeActionEffort: (staminaCost, fatigueGain, actionLabel) =>
        engine.consumeActionEffort(staminaCost, fatigueGain, actionLabel),
      getWeatherLabel: (weather) => engine.getWeatherLabel(weather),
      computeWeatherForTime: (day, hour, phase) => engine.computeWeatherForTime(day, hour, phase),
      getWeatherStaminaRecoveryMultiplier: () => engine.getWeatherStaminaRecoveryMultiplier(),
      getWeatherSpeedMultiplier: () => engine.getWeatherSpeedMultiplier(),
      advanceMinutes: (mins) => engine.advanceMinutes(mins),
      advanceHours: (hours, recoverStamina) => engine.advanceHours(hours, recoverStamina),
      sleepUntilMorning: () => engine.sleepUntilMorning(),
      teleportToZone: (zone, x, y) => engine.teleportToZone(zone, x, y),
      getCurrentTownEvent: () => engine.getCurrentTownEvent(),
      getEffectiveMarketMultiplier: () => engine.getEffectiveMarketMultiplier(),

      syncNPCSchedules: (instant) => engine.syncNPCSchedules(instant),
      getNPCOpportunity: (npcId) => engine.getNPCOpportunity(npcId),
      getNPCReadyTasks: (npcId) => engine.getNPCReadyTasks(npcId),
      getReadyTaskCount: () => engine.getReadyTaskCount(),

      getComboBonuses: () => engine.getComboBonuses(),
      registerComboHit: (steps) => engine.registerComboHit(steps),
      getActiveSoldierSquadModifiers: () => engine.getActiveSoldierSquadModifiers(),
      recordEnemyEncounter: (enemy) => engine.recordEnemyEncounter(enemy),
      damagePlayer: (rawDmg, sourceName) => engine.damagePlayer(rawDmg, sourceName),
      onEnemyDefeated: (enemy) => engine.onEnemyDefeated(enemy),
      spawnMonsterFromDef: (def, zone, x, y, idPrefix) =>
        engine.spawnMonsterFromDef(def, zone, x, y, idPrefix),
      spawnEnemyNear: (kind, zone, x, y) => engine.spawnEnemyNear(kind, zone, x, y),
      fireEnemyProjectile: (enemy, angle, kind, speed, dmgScale) =>
        engine.fireEnemyProjectile(enemy, angle, kind, speed, dmgScale),
      spawnLootDrop: (zone, x, y, kind, itemId, qty, color, label) =>
        engine.spawnLootDrop(zone, x, y, kind, itemId, qty, color, label),
      replenishFrontierDemons: (zone) => engine.replenishFrontierDemons(zone),
      spawnEnemiesForPhase: (phase) => engine.spawnEnemiesForPhase(phase),

      getAmbientActionLabel: (obj) => engine.getAmbientActionLabel(obj),
      reactAmbientObject: (obj, mode) => engine.reactAmbientObject(obj, mode),
      tryRuneSpellOnNearbyObject: (resonance) => engine.tryRuneSpellOnNearbyObject(resonance),
      triggerStation: (kind, id) => engine.triggerStation(kind, id),
      interactCropPlot: (plot) => engine.interactCropPlot(plot),
      strikeDestructible: (node) => engine.strikeDestructible(node),
      rewardDestructibleDrops: (node, sweet) => engine.rewardDestructibleDrops(node, sweet),
      deliverFarmAndForgeGoods: () => engine.deliverFarmAndForgeGoods(),
      interactAbyssSeal: (stationId) => engine.interactAbyssSeal(stationId),
      interactForestShrine: () => engine.interactForestShrine(),
      canConfrontDemonGate: () => engine.canConfrontDemonGate(),
      confrontDemonGate: () => engine.confrontDemonGate(),

      syncActGoals: (silent) => engine.syncActGoals(silent),
      getEndingContext: () => engine.getEndingContext(),
      resolveDay365Climax: () => engine.resolveDay365Climax(),
      getJobClimaxStatus: () => engine.getJobClimaxStatus(),
      attemptJobClimax: () => engine.attemptJobClimax(),
      applyStoryConsequences: (npc, def, consequences) =>
        engine.applyStoryConsequences(npc, def, consequences),
      getNPCStoryState: (npcId) => engine.getNPCStoryState(npcId),
      recordCookedDish: (dishId) => engine.recordCookedDish(dishId),
      recordTailorMantle: () => engine.recordTailorMantle(),
      applyLegacyNpcChronicle: () => engine.applyLegacyNpcChronicle(),
      commitVictoryLegacy: (endingType, reason) => engine.commitVictoryLegacy(endingType, reason),
      commitFallenLegacy: (endingType, reason) => engine.commitFallenLegacy(endingType, reason),
      finishRun: (endingType, reason) => engine.finishRun(endingType, reason),
    };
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

  // ---- Lifecycle & Persistence ----

  public hasSavedRun(): boolean {
    return LegacySaveSystem.hasSavedRunInStorage();
  }

  public startNewRun(professionId: ProfessionId, appearance: CharacterAppearance) {
    LegacySaveSystem.initializeNewRunState(this.sysCtx, professionId, appearance);
  }

  public loadSavedRun(): boolean {
    return LegacySaveSystem.loadSavedRunState(this.sysCtx);
  }

  public saveActiveRun() {
    LegacySaveSystem.saveActiveRunState(this.sysCtx);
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
      WorldClockSystem.checkPortals(this.sysCtx);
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

          if (!this.player.isStealthed && surface !== 'stone' && surface !== 'wood') {
            const stepCol =
              surface === 'wet_soil' || surface === 'water'
                ? '#38bdf8'
                : surface === 'abyss'
                  ? '#c084fc'
                  : surface === 'grass'
                    ? '#4ade80'
                    : surface === 'soil'
                      ? '#78350f'
                      : '#d6b68c';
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

        WorldClockSystem.checkPortals(this.sysCtx);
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

    // Smooth visual day-night hour interpolation
    const targetHour = (this.world.hour + (this.world.minute + this.minuteAccumulator) / 60) % 24;
    const forwardDelta = (targetHour - this.visualHour + 24) % 24;
    if (forwardDelta > 0.0005) {
      const step =
        forwardDelta > 18
          ? Math.min(forwardDelta, dt * 20)
          : Math.min(forwardDelta, Math.max(forwardDelta * dt * 4.5, dt * 0.25));
      this.visualHour = (this.visualHour + step) % 24;
    }

    // Smooth weather intensity interpolation
    const targetWeatherIntensity = WorldClockSystem.getTargetWeatherIntensity(this.sysCtx);
    this.world.weatherIntensity +=
      (targetWeatherIntensity - this.world.weatherIntensity) * Math.min(1, dt * 1.4);

    // Passive stamina recovery scaled by weather & current day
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
    NpcScheduleSystem.updateNPCMovement(this.sysCtx, dt);

    // 4b. Villagers reacting to violence in front of them
    NpcScheduleSystem.updateNPCThreatReactions(this.sysCtx, dt);

    // 4c. Abyssal Mine floor hazards (depth-gated chip damage)
    DungeonSystem.updateDungeonHazards(this.sysCtx, dt);

    // 5. Enemies, Squad support, Projectiles, Ambient Objects
    CombatEnemySystem.updateEnemies(this.sysCtx, dt);
    CombatEnemySystem.updateSoldierSquadSupport(this.sysCtx, dt);
    CombatEnemySystem.updateProjectiles(this.sysCtx, dt);
    ProfessionActionSystem.updateAmbientObjects(this.sysCtx, dt);

    // 6. Destructible hit flash decay & Magnetic Loot Drops
    for (const d of this.destructibles) {
      if (d.hitFlash > 0) d.hitFlash -= dt;
    }
    CombatEnemySystem.updateLootDrops(this.sysCtx, dt);

    for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
      this.dashGhosts[i].life -= dt;
      if (this.dashGhosts[i].life <= 0) this.dashGhosts.splice(i, 1);
    }

    // 7. Particles, Floating Texts, Toasts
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

    // 8. Ambient atmosphere particles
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
          return ready > 0 ? `[Space/E] ${st.label} · ${ready} Ready` : `[Space/E] ${st.label}`;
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

  // ---- World Clock, Weather & Travel Delegations ----

  public isPositionWalkable(zone: ZoneId, tx: number, ty: number): boolean {
    return WorldClockSystem.isPositionWalkable(zone, tx, ty);
  }

  private computeWeatherForTime(day: number, hour: number, phase: InvasionPhase): WeatherType {
    return WorldClockSystem.computeWeatherForTime(day, hour, phase);
  }

  private getWeatherLabel(weather: WeatherType): string {
    return WorldClockSystem.getWeatherLabel(weather);
  }

  public getWeatherStaminaRecoveryMultiplier(): number {
    return WorldClockSystem.getWeatherStaminaRecoveryMultiplier(this.sysCtx);
  }

  private getWeatherSpeedMultiplier(): number {
    return WorldClockSystem.getWeatherSpeedMultiplier(this.sysCtx);
  }

  public hasNearbyDanger(radius = 7.0): boolean {
    return WorldClockSystem.hasNearbyDanger(this.sysCtx, radius);
  }

  public getMaxSkillUsesForLevel(): number {
    return WorldClockSystem.getMaxSkillUsesForLevel(this.sysCtx);
  }

  public consumeActionEffort(
    staminaCost: number,
    fatigueGain: number,
    actionLabel: string = 'act'
  ): boolean {
    return WorldClockSystem.consumeActionEffort(this.sysCtx, staminaCost, fatigueGain, actionLabel);
  }

  public fastTravelToZone(zone: ZoneId, x: number, y: number): boolean {
    return WorldClockSystem.fastTravelToZone(this.sysCtx, zone, x, y);
  }

  public restField() {
    WorldClockSystem.restField(this.sysCtx);
  }

  public teleportToZone(zone: ZoneId, x: number, y: number) {
    WorldClockSystem.teleportToZone(this.sysCtx, zone, x, y);
  }

  public sleepUntilMorning() {
    WorldClockSystem.sleepUntilMorning(this.sysCtx);
  }

  public advanceMinutes(mins: number) {
    WorldClockSystem.advanceMinutes(this.sysCtx, mins);
  }

  public advanceHours(hours: number, recoverStamina: boolean) {
    WorldClockSystem.advanceHours(this.sysCtx, hours, recoverStamina);
  }

  public getCurrentTownEvent(): TownEventDef {
    return WorldClockSystem.getCurrentTownEvent(this.sysCtx);
  }

  public getEffectiveMarketMultiplier(): { buyMult: number; sellMult: number } {
    return WorldClockSystem.getEffectiveMarketMultiplier(this.sysCtx);
  }

  public triggerTownEventAction(): string | null {
    return WorldClockSystem.triggerTownEventAction(this.sysCtx);
  }

  // ---- NPC Schedule & Pathfinding Delegations ----

  private syncNPCSchedules(instant: boolean) {
    NpcScheduleSystem.syncNPCSchedules(this.sysCtx, instant);
  }

  public findGridPath(
    zone: ZoneId,
    startX: number,
    startY: number,
    goalX: number,
    goalY: number
  ): Array<{ x: number; y: number }> {
    return NpcScheduleSystem.computeGridPath(zone, startX, startY, goalX, goalY);
  }

  // ---- Combat, Enemies & Soldier Squad Delegations ----

  public performPrimaryAction() {
    CombatEnemySystem.performPrimaryAction(this.sysCtx);
  }

  public performDash() {
    CombatEnemySystem.performDash(this.sysCtx);
  }

  private getActiveSoldierSquadModifiers() {
    return CombatEnemySystem.getActiveSoldierSquadModifiers(this.sysCtx);
  }

  public recruitSquadMember(role: SquadRole, sourceNpcId?: string): { ok: boolean; message: string } {
    return CombatEnemySystem.recruitSquadMember(this.sysCtx, role, sourceNpcId);
  }

  public setSoldierFormation(formation: SquadFormation): { ok: boolean; message: string } {
    return CombatEnemySystem.setSoldierFormation(this.sysCtx, formation);
  }

  public issueSoldierOrder(orderId: SquadOrderId): { ok: boolean; message: string } {
    return CombatEnemySystem.issueSoldierOrder(this.sysCtx, orderId);
  }

  public spawnMonsterFromDef(
    def: BestiaryDef,
    zone: ZoneId,
    x: number,
    y: number,
    idPrefix = 'enemy'
  ) {
    CombatEnemySystem.spawnMonsterFromDef(this.sysCtx, def, zone, x, y, idPrefix);
  }

  private spawnEnemiesForPhase(phase: InvasionPhase) {
    CombatEnemySystem.spawnEnemiesForPhase(this.sysCtx, phase);
  }

  private spawnEnemyNear(kind: EnemyKind, zone: ZoneId, x: number, y: number) {
    CombatEnemySystem.spawnEnemyNear(this.sysCtx, kind, zone, x, y);
  }

  private fireEnemyProjectile(
    enemy: EnemyEntity,
    angle: number,
    kind: ProjectileEntity['kind'],
    speed = 8.5,
    dmgScale = 1
  ) {
    CombatEnemySystem.fireEnemyProjectile(this.sysCtx, enemy, angle, kind, speed, dmgScale);
  }

  private damagePlayer(rawDmg: number, sourceName: string) {
    CombatEnemySystem.damagePlayer(this.sysCtx, rawDmg, sourceName);
  }

  private onEnemyDefeated(enemy: EnemyEntity) {
    CombatEnemySystem.onEnemyDefeated(this.sysCtx, enemy);
  }

  private registerComboHit(steps: number = 1) {
    CombatEnemySystem.registerComboHit(this.sysCtx, steps);
  }

  private getComboBonuses() {
    return CombatEnemySystem.getComboBonuses(this.comboCount);
  }

  private recordEnemyEncounter(enemy: EnemyEntity) {
    CombatEnemySystem.recordEnemyEncounter(this.sysCtx, enemy);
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
    CombatEnemySystem.spawnLootDrop(this.sysCtx, zone, x, y, kind, itemId, qty, color, label);
  }

  private replenishFrontierDemons(zone: ZoneId) {
    CombatEnemySystem.replenishFrontierDemons(this.sysCtx, zone);
  }

  // ---- Profession Actions, Gathering, Crafting & Ambient Objects Delegations ----

  private strikeDestructible(node: DestructibleNode) {
    ProfessionActionSystem.strikeDestructible(this.sysCtx, node);
  }

  private rewardDestructibleDrops(node: DestructibleNode, sweet: boolean) {
    ProfessionActionSystem.rewardDestructibleDrops(this.sysCtx, node, sweet);
  }

  private interactCropPlot(plot: CropPlot) {
    ProfessionActionSystem.interactCropPlot(this.sysCtx, plot);
  }

  private triggerStation(kind: string, id: string) {
    ProfessionActionSystem.triggerStation(this.sysCtx, kind, id);
  }

  public deliverFarmAndForgeGoods(): { delivered: number; earned: number } {
    return ProfessionActionSystem.deliverFarmAndForgeGoods(this.sysCtx);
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
    return ProfessionActionSystem.contributeArmySupply(this.sysCtx, kind);
  }

  public burnCharcoal(): { ok: boolean; message: string } {
    return ProfessionActionSystem.burnCharcoal(this.sysCtx);
  }

  public smeltGarrisonFittings(): { ok: boolean; message: string } {
    return ProfessionActionSystem.smeltGarrisonFittings(this.sysCtx);
  }

  public startForgeRecipe(recipe: 'steel_blade' | 'demon_slayer' | 'ultima_esperanza'): boolean {
    return ProfessionActionSystem.startForgeRecipe(this.sysCtx, recipe);
  }

  public completeForgeRecipe(
    recipe: 'steel_blade' | 'demon_slayer' | 'ultima_esperanza',
    avgQuality: number
  ): { outId: string; message: string } {
    return ProfessionActionSystem.completeForgeRecipe(this.sysCtx, recipe, avgQuality);
  }

  public castFishingLine(): boolean {
    return ProfessionActionSystem.castFishingLine(this.sysCtx);
  }

  public resolveFishingCatch(goodCatch: boolean): { caughtId: string | null; rare: boolean; message: string } {
    return ProfessionActionSystem.resolveFishingCatch(this.sysCtx, goodCatch);
  }

  public brewAlchemyRecipe(
    outId: 'herbal_tonic' | 'plague_panacea' | 'ashen_tonic' | 'leviathan_elixir'
  ): { ok: boolean; message: string } {
    return ProfessionActionSystem.brewAlchemyRecipe(this.sysCtx, outId);
  }

  public cookHearthRecipe(
    id: 'hearth_stew' | 'root_stew' | 'war_feast' | 'demon_delicacy'
  ): { ok: boolean; message: string } {
    return ProfessionActionSystem.cookHearthRecipe(this.sysCtx, id);
  }

  public sewTailorRecipe(
    id: 'guard_uniform' | 'demon_disguise' | 'unbroken_mantle'
  ): { ok: boolean; message: string } {
    return ProfessionActionSystem.sewTailorRecipe(this.sysCtx, id);
  }

  public performBardStage(advanceTime = true): { ok: boolean; message: string } {
    return ProfessionActionSystem.performBardStage(this.sysCtx, advanceTime);
  }

  public publishBardChronicle(
    canon: 'heroic_myth' | 'raw_truth' | 'propaganda'
  ): { ok: boolean; message: string } {
    return ProfessionActionSystem.publishBardChronicle(this.sysCtx, canon);
  }

  public issueNobleDecree(
    kind: 'tax' | 'relief' | 'conscript',
    advanceTime = true
  ): { ok: boolean; message: string } {
    return ProfessionActionSystem.issueNobleDecree(this.sysCtx, kind, advanceTime);
  }

  public getMarketTradeIds(): string[] {
    return ProfessionActionSystem.getMarketTradeIds();
  }

  public getMarketTradeQuote(id: string): { buyPrice: number; sellPrice: number; craftedSellPrice: number } {
    return ProfessionActionSystem.getMarketTradeQuote(this.sysCtx, id);
  }

  public buyMarketItem(id: string, qty = 1): boolean {
    return ProfessionActionSystem.buyMarketItem(this.sysCtx, id, qty);
  }

  public sellMarketItem(id: string, isCraftedOrRare = false): { ok: boolean; earned: number } {
    return ProfessionActionSystem.sellMarketItem(this.sysCtx, id, isCraftedOrRare);
  }

  public attemptQiBreakthrough(advanceTime = true): { ok: boolean; message: string } {
    return ProfessionActionSystem.attemptQiBreakthrough(this.sysCtx, advanceTime);
  }

  public extractNpcSecret(npcId: string): boolean {
    return ProfessionActionSystem.extractNpcSecret(this.sysCtx, npcId);
  }

  public collectNpcTestimony(npcId: string): boolean {
    return ProfessionActionSystem.collectNpcTestimony(this.sysCtx, npcId);
  }

  public interactAbyssSeal(stationId?: string) {
    ProfessionActionSystem.interactAbyssSeal(this.sysCtx, stationId);
  }

  private interactForestShrine() {
    ProfessionActionSystem.interactForestShrine(this.sysCtx);
  }

  public canConfrontDemonGate(): { allowed: boolean; reason: string } {
    return ProfessionActionSystem.canConfrontDemonGate(this.sysCtx);
  }

  public confrontDemonGate() {
    ProfessionActionSystem.confrontDemonGate(this.sysCtx);
  }

  public activateCheatSkill() {
    ProfessionActionSystem.activateCheatSkill(this.sysCtx);
  }

  private getAmbientActionLabel(obj: AmbientObject): string {
    return ProfessionActionSystem.getAmbientActionLabel(this.sysCtx, obj);
  }

  private reactAmbientObject(obj: AmbientObject, mode: 'direct' | 'skill' | 'cheat') {
    ProfessionActionSystem.reactAmbientObject(this.sysCtx, obj, mode);
  }

  // ---- Mage Runes & Spellcraft Delegations ----

  public synthesizeRuneSpell(runes: [string, string]): { ok: boolean; spell?: string; message: string } {
    return MageRuneSystem.synthesizeRuneSpell(this.sysCtx, runes);
  }

  public getRuneKnowledge(): RuneKnowledge {
    return this.player.runeKnowledge;
  }

  public getRunePairPreview(a: RuneId, b: RuneId) {
    return MageRuneSystem.getRunePairPreview(this.sysCtx, a, b);
  }

  public experimentRunes(
    runes: [RuneId, RuneId],
    mode: ExperimentMode,
    anchor?: RuneId
  ): RuneExperimentResult | null {
    return MageRuneSystem.experimentRunes(this.sysCtx, runes, mode, anchor);
  }

  public equipSpell(slot: number, spellId: string | null): boolean {
    return MageRuneSystem.equipSpell(this.sysCtx, slot, spellId);
  }

  public castSpellSlot(slot: number): boolean {
    return MageRuneSystem.castSpellSlot(this.sysCtx, slot);
  }

  public spendRuneInsight(kind: RuneInsightSpend, pairKey?: string): { ok: boolean; message: string } {
    return MageRuneSystem.spendRuneInsight(this.sysCtx, kind, pairKey);
  }

  private tryRuneSpellOnNearbyObject(resonance: RuneResonance) {
    MageRuneSystem.tryRuneSpellOnNearbyObject(this.sysCtx, resonance);
  }

  // ---- Quests, Stories, Act Goals & Climax Delegations ----

  public getBoardTasksForProfession(): TaskBoardQuest[] {
    return QuestStorySystem.getBoardTasksForProfession(this.sysCtx);
  }

  public isTaskRequirementMet(task: TaskBoardQuest): boolean {
    return QuestStorySystem.isTaskRequirementMet(this.sysCtx, task);
  }

  public getTaskProgressLabel(task: TaskBoardQuest): string {
    return QuestStorySystem.getTaskProgressLabel(this.sysCtx, task);
  }

  public getDailyGuildContracts() {
    return QuestStorySystem.getDailyGuildContracts(this.sysCtx);
  }

  public completeDailyContract(contractId: string): boolean {
    return QuestStorySystem.completeDailyContract(this.sysCtx, contractId);
  }

  public getReadyTaskCount(): number {
    return QuestStorySystem.getReadyTaskCount(this.sysCtx);
  }

  public acceptTask(taskId: string) {
    QuestStorySystem.acceptTask(this.sysCtx, taskId);
  }

  public recordNpcTalk(npcId: string): { lineIdx: number } {
    return QuestStorySystem.recordNpcTalk(this.sysCtx, npcId);
  }

  public getNPCStoryState(npcId: string): EvaluatedNPCStoryStep | null {
    return QuestStorySystem.getNPCStoryState(this.sysCtx, npcId);
  }

  private applyStoryConsequences(
    npc: NPCRuntimeState,
    def: { name: string; secret: string; testimony: string },
    consequences?: NPCStoryConsequences
  ) {
    QuestStorySystem.applyStoryConsequences(this.sysCtx, npc, def, consequences);
  }

  public completeNpcQuest(npcId: string, choiceId?: string): boolean {
    return QuestStorySystem.completeNpcQuest(this.sysCtx, npcId, choiceId);
  }

  public cureOrTreatNpc(npcId: string): { ok: boolean; curedPlague: boolean; message: string } {
    return QuestStorySystem.cureOrTreatNpc(this.sysCtx, npcId);
  }

  public completeTask(taskId: string, inPersonNpcId?: string): boolean {
    return QuestStorySystem.completeTask(this.sysCtx, taskId, inPersonNpcId);
  }

  public getNPCReadyTasks(npcId: string): TaskBoardQuest[] {
    return QuestStorySystem.getNPCReadyTasks(this.sysCtx, npcId);
  }

  public getNPCOpportunity(npcId: string) {
    return QuestStorySystem.getNPCOpportunity(this.sysCtx, npcId);
  }

  public getNPCSleepInfo(npcId: string) {
    return NpcScheduleSystem.getNPCSleepInfo(this.sysCtx, npcId);
  }

  public getMineDungeonSummary() {
    return DungeonSystem.getMineDungeonSummary(this.sysCtx);
  }

  public restAtMineCamp() {
    DungeonSystem.restAtMineCamp(this.sysCtx);
  }

  public useMineLift() {
    DungeonSystem.useMineLift(this.sysCtx);
  }

  public knockOnSleepingNpc(npcId: string) {
    return NpcScheduleSystem.knockOnSleepingNpc(this.sysCtx, npcId);
  }

  public claimNPCOpportunity(npcId: string): boolean {
    return QuestStorySystem.claimNPCOpportunity(this.sysCtx, npcId);
  }

  public syncActGoals(silent = false) {
    QuestStorySystem.syncActGoals(this.sysCtx, silent);
  }

  public getActProgression() {
    return QuestStorySystem.getActProgression(this.sysCtx);
  }

  private getEndingContext() {
    return QuestStorySystem.getEndingContext(this.sysCtx);
  }

  public resolveCampaignEnding() {
    QuestStorySystem.resolveCampaignEnding(this.sysCtx);
  }

  private resolveDay365Climax() {
    QuestStorySystem.resolveDay365Climax(this.sysCtx);
  }

  public getJobClimaxStatus(): EvaluatedJobClimax {
    return QuestStorySystem.getJobClimaxStatus(this.sysCtx);
  }

  public attemptJobClimax(): { ok: boolean; message: string } {
    return QuestStorySystem.attemptJobClimax(this.sysCtx);
  }

  public getNPCSummaries(): NPCHudSummary[] {
    return QuestStorySystem.getNPCSummaries(this.sysCtx);
  }

  // ---- Legacy, Inventory, XP & Endings Delegations ----

  public endRunInDefeat(reason: string) {
    this.commitFallenLegacy('FALLEN', reason);
  }

  private applyLegacyNpcChronicle() {
    LegacySaveSystem.applyLegacyNpcChronicle(this.sysCtx);
  }

  public recordCookedDish(dishId: string) {
    LegacySaveSystem.recordCookedDish(this.sysCtx, dishId);
  }

  public recordTailorMantle() {
    LegacySaveSystem.recordTailorMantle(this.sysCtx);
  }

  public commitVictoryLegacy(endingType: WorldRuntimeState['endingType'], reason: string) {
    LegacySaveSystem.commitVictoryLegacy(this.sysCtx, endingType, reason);
  }

  private commitFallenLegacy(endingType: WorldRuntimeState['endingType'], reason: string) {
    LegacySaveSystem.commitFallenLegacy(this.sysCtx, endingType, reason);
  }

  public payDemonTribute(): { ok: boolean; message: string } {
    return LegacySaveSystem.payDemonTribute(this.sysCtx);
  }

  public finishRun(endingType: WorldRuntimeState['endingType'], reason: string) {
    LegacySaveSystem.finishRun(this.sysCtx, endingType, reason);
  }

  public getItemCount(id: string): number {
    return LegacySaveSystem.getItemCount(this.sysCtx, id);
  }

  public addItem(id: string, qty: number = 1) {
    LegacySaveSystem.addItem(this.sysCtx, id, qty);
  }

  public removeItem(id: string, qty: number = 1): boolean {
    return LegacySaveSystem.removeItem(this.sysCtx, id, qty);
  }

  public equipItem(id: string) {
    LegacySaveSystem.equipItem(this.sysCtx, id);
  }

  private useConsumableHotkey(slotIdx: number) {
    LegacySaveSystem.useConsumableHotkey(this.sysCtx, slotIdx);
  }

  public grantQuestXp(amount: number, sourceName?: string) {
    LegacySaveSystem.grantQuestXp(this.sysCtx, amount, sourceName);
  }

  public grantSkillXp(skill: SkillKey, amount: number) {
    LegacySaveSystem.grantSkillXp(this.sysCtx, skill, amount);
  }

  // ---- Feedback & HUD Snapshot ----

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
      this.world.phase === 1
        ? 'The Calm'
        : this.world.phase === 2
          ? 'The Wind'
          : this.world.phase === 3
            ? 'The Storm'
            : 'The End';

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
      activeBuffName: this.player.activeBuff
        ? `${this.player.activeBuff.name} (${this.player.activeBuff.hoursLeft}h)`
        : null,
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
          quality: id ? getSpellQuality(this.player.runeKnowledge, id) : ('clean' as const),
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
}
