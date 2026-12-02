import { getTownEventForDay } from '../data/calendarEvents';
import { WORLD_MAPS } from '../data/maps';
import { getNPCDef } from '../data/npcs';
import { evaluateNPCStoryStep } from '../data/npcStoryArcs';
import { PROFESSIONS } from '../data/professions';
import { getMaxSquadSize, SQUAD_ROLE_DEFS } from '../data/soldierSquad';
import { getRunePairKey } from '../data/runes';
import { GameEngine } from '../engine/GameEngine';
import { loadLegacy, resetLegacy } from '../systems/legacy';
import {
  InvasionPhase,
  NPCRuntimeState,
  ProfessionId,
  RuneId,
  SquadRole,
  WorldRuntimeState,
  ZoneId,
} from '../types';

export interface DailyWorldMetric {
  day: number;
  phase: InvasionPhase;
  foodReserves: number;
  villageMorale: number;
  armySupplies: number;
  plagueActiveCount: number;
  demonThreat: number;
  marketMultiplier: number;
  eventType: string;
}

export interface Profession365Report {
  professionId: ProfessionId;
  professionName: string;
  policy: 'profession_loop' | 'idle_baseline' | 'slayer_route' | 'pact_route';
  seed: number;
  finalDay: number;
  endedEarly: boolean;
  endingType: WorldRuntimeState['endingType'];
  endingTitle: string;
  victory: boolean;
  climaxCompleted: boolean;
  playerLevel: number;
  primarySkill: string;
  primarySkillLevel: number;
  gold: number;
  demonsSlain: number;
  questsCompleted: number;
  minFood: number;
  minMorale: number;
  minArmy: number;
  maxThreat: number;
  endThreat: number;
  maxPlague: number;
  plagueDays: number;
  starvationDays: number;
  eventCounts: {
    market_day: number;
    festival: number;
    arcane_night: number;
    demon_incursion: number;
  };
  phaseSnapshots: DailyWorldMetric[];
  dailyMetrics: DailyWorldMetric[];
  softlockIssues: string[];
}

export interface MultiSeedProfessionSummary {
  professionId: ProfessionId;
  seeds: number[];
  reports: Profession365Report[];
  allWon: boolean;
  allClimaxed: boolean;
  maxStarvationDays: number;
  worstMinFood: number;
  worstMinMorale: number;
  worstMinArmy: number;
  worstMaxPlague: number;
  maxPlagueDays: number;
}

export interface FullBalanceSuiteReport {
  seed: number;
  idleBaseline: Profession365Report;
  professionReports: Profession365Report[];
  slayerReport: Profession365Report;
  pactReport: Profession365Report;
  durationMs: number;
}

const ZONE_SAFE_ARRIVAL: Record<ZoneId, { x: number; y: number }> = {
  plaza: { x: 15, y: 13 },
  farm: { x: 15, y: 21 },
  market: { x: 15, y: 20 },
  tavern: { x: 15, y: 19 },
  smithy: { x: 27, y: 13 },
  forest: { x: 2, y: 12 },
  mine: { x: 16, y: 20 },
  tower: { x: 15, y: 21 },
  harbor: { x: 16, y: 2 },
  palace: { x: 16, y: 2 },
  barracks: { x: 15, y: 2 },
  battlefield: { x: 2, y: 13 },
  deep_mine: { x: 17, y: 23 },
  mine_2: { x: 15, y: 20 },
  mine_3: { x: 16, y: 24 },
  mine_4: { x: 15, y: 22 },
  mine_5: { x: 2, y: 4 },
};

function installMemoryStorageIfMissing() {
  if (typeof globalThis.localStorage !== 'undefined') return;
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withSeededRandom<T>(seed: number, fn: () => T): T {
  const prevRandom = Math.random;
  Math.random = createMulberry32(seed);
  try {
    return fn();
  } finally {
    Math.random = prevRandom;
  }
}

function snapshotMetric(e: GameEngine): DailyWorldMetric {
  const ev = getTownEventForDay(e.world.day, e.world.phase);
  return {
    day: e.world.day,
    phase: e.world.phase,
    foodReserves: Number(e.world.foodReserves.toFixed(1)),
    villageMorale: Number(e.world.villageMorale.toFixed(1)),
    armySupplies: Number(e.world.armySupplies.toFixed(1)),
    plagueActiveCount: e.world.plagueActiveCount ?? 0,
    demonThreat: Number(e.world.demonThreat.toFixed(1)),
    marketMultiplier: e.world.marketMultiplier,
    eventType: ev.type,
  };
}

function defaultAppearance(name: string) {
  return {
    name,
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short' as const,
    cloakColor: '#0ea5e9',
  };
}

/**
 * Headless agent driving GameEngine strictly through public movement,
 * action, station, and market/contract APIs (no state shortcuts).
 */
class SimBotAgent {
  public engine: GameEngine;
  public lastPanel: string | null = null;

  constructor(engine: GameEngine) {
    this.engine = engine;
  }

  public faceTowards(tx: number, ty: number) {
    const dx = tx - this.engine.player.x;
    const dy = ty - this.engine.player.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.engine.player.facing = dx >= 0 ? 'right' : 'left';
    } else {
      this.engine.player.facing = dy >= 0 ? 'down' : 'up';
    }
  }

  public ensureRestored(minStamina = 14) {
    const p = this.engine.player;
    if (p.fatigue >= 80 || p.stamina < minStamina) {
      if ((this.engine.world.restsUsedToday || 0) < 2 && !this.engine.hasNearbyDanger(7.5)) {
        this.engine.restField();
      }
    }
    if (p.hp < p.maxHp * 0.5 && this.engine.getItemCount('herbal_tonic') > 0) {
      this.engine.handleKeyDown('1');
      this.engine.clearHeldKeys();
    }
  }

  public walkToPoint(targetX: number, targetY: number, maxSeconds = 7, stopRadius = 1.0): boolean {
    const startZone = this.engine.player.zone;
    const path = this.engine.findGridPath(startZone, this.engine.player.x, this.engine.player.y, targetX, targetY);
    let idx = 0;
    const dt = 0.08;
    const maxSteps = Math.ceil(maxSeconds / dt);

    for (let s = 0; s < maxSteps; s++) {
      if (this.engine.world.runEnded) {
        this.engine.clearHeldKeys();
        return false;
      }
      if (this.engine.player.zone !== startZone) {
        this.engine.clearHeldKeys();
        return true;
      }
      const distGoal = Math.hypot(targetX - this.engine.player.x, targetY - this.engine.player.y);
      if (distGoal <= stopRadius) {
        this.engine.clearHeldKeys();
        return true;
      }

      const wp = path[idx] || { x: targetX, y: targetY };
      const dx = wp.x - this.engine.player.x;
      const dy = wp.y - this.engine.player.y;
      if (Math.hypot(dx, dy) <= 0.45 && idx < path.length - 1) {
        idx += 1;
        continue;
      }

      this.engine.clearHeldKeys();
      if (Math.abs(dx) > 0.16) this.engine.handleKeyDown(dx > 0 ? 'd' : 'a');
      if (Math.abs(dy) > 0.16) this.engine.handleKeyDown(dy > 0 ? 's' : 'w');
      this.engine.stepSimulation(dt);
    }
    this.engine.clearHeldKeys();
    return Math.hypot(targetX - this.engine.player.x, targetY - this.engine.player.y) <= stopRadius + 0.6;
  }

  public isNearNpc(npcId: string): boolean {
    const npc = this.engine.npcs.find((n) => n.id === npcId && n.status !== 'dead');
    if (!npc || this.engine.player.zone !== npc.zone) return false;
    return Math.hypot(npc.x - this.engine.player.x, npc.y - this.engine.player.y) < 1.85;
  }

  public isNearStation(zone: ZoneId, stationId: string): boolean {
    if (this.engine.player.zone !== zone) return false;
    const st = WORLD_MAPS[zone].stations.find((s) => s.id === stationId);
    if (!st) return false;
    return Math.hypot(st.x - this.engine.player.x, st.y - this.engine.player.y) < 1.85;
  }

  public walkToNpc(npcId: string, maxSeconds = 15): boolean {
    const npc = this.engine.npcs.find((n) => n.id === npcId && n.status !== 'dead');
    if (!npc) return false;
    this.ensureRestored(16);
    if (!this.travelToZone(npc.zone)) return false;

    const slices = Math.max(1, Math.ceil(maxSeconds / 1.5));
    for (let i = 0; i < slices; i++) {
      if (npc.status === 'dead' || this.engine.world.runEnded) return false;
      if (this.engine.player.zone !== npc.zone) {
        this.ensureRestored(16);
        if (!this.travelToZone(npc.zone)) return false;
      }
      if (Math.hypot(npc.x - this.engine.player.x, npc.y - this.engine.player.y) < 1.55) {
        break;
      }
      this.walkToPoint(npc.x, npc.y, 1.5, 1.35);
    }

    if (!this.isNearNpc(npcId)) return false;
    this.faceTowards(npc.x, npc.y);
    return true;
  }

  public walkToStation(zone: ZoneId, stationId: string, maxSeconds = 15): boolean {
    const st = WORLD_MAPS[zone].stations.find((s) => s.id === stationId);
    if (!st) return false;
    this.ensureRestored(16);
    if (!this.travelToZone(zone)) return false;
    if (!this.isNearStation(zone, stationId)) {
      this.walkToPoint(st.x, st.y, maxSeconds, 1.35);
    }
    if (!this.isNearStation(zone, stationId)) return false;
    this.faceTowards(st.x, st.y);
    return true;
  }

  public travelToZone(targetZone: ZoneId): boolean {
    if (this.engine.player.zone === targetZone) return true;

    // Use real Journal Fast Travel once the district has been discovered on foot (while keeping daylight hours)
    if (
      this.engine.world.discoveredZones.includes(targetZone) &&
      this.engine.world.hour < 19 &&
      !this.engine.hasNearbyDanger(7.5) &&
      this.engine.player.stamina >= 14 &&
      this.engine.player.fatigue < 80
    ) {
      const arrival = ZONE_SAFE_ARRIVAL[targetZone];
      if (this.engine.fastTravelToZone(targetZone, arrival.x, arrival.y)) {
        return true;
      }
    }

    const hop = (from: ZoneId, to: ZoneId): boolean => {
      if (this.engine.player.zone === to) return true;
      const matches = WORLD_MAPS[from].portals.filter((p) => p.targetZone === to);
      if (matches.length === 0) return false;
      const portal = matches[Math.floor(matches.length / 2)];
      this.walkToPoint(portal.x, portal.y, 16, 0.35);
      if (
        this.engine.player.zone === from &&
        Math.hypot(portal.x - this.engine.player.x, portal.y - this.engine.player.y) < 1.5
      ) {
        const dx = portal.x - this.engine.player.x;
        const dy = portal.y - this.engine.player.y;
        this.engine.clearHeldKeys();
        if (Math.abs(dx) > 0.05) this.engine.handleKeyDown(dx > 0 ? 'd' : 'a');
        if (Math.abs(dy) > 0.05) this.engine.handleKeyDown(dy > 0 ? 's' : 'w');
        for (let i = 0; i < 6 && this.engine.player.zone === from; i++) {
          this.engine.stepSimulation(0.08);
        }
        this.engine.clearHeldKeys();
      }
      return this.engine.player.zone === to;
    };

    // Follow the real portal graph (supports nested routes such as
    // Plaza → Forest → Battlefield and Mine → Lower Depths).
    const route = (from: ZoneId, to: ZoneId): ZoneId[] => {
      const queue: ZoneId[] = [from];
      const prev = new Map<ZoneId, ZoneId>();
      const seen = new Set<ZoneId>([from]);
      while (queue.length > 0) {
        const zone = queue.shift()!;
        if (zone === to) {
          const path: ZoneId[] = [zone];
          let cur = zone;
          while (cur !== from) {
            cur = prev.get(cur)!;
            path.unshift(cur);
          }
          return path;
        }
        for (const portal of WORLD_MAPS[zone].portals) {
          if (seen.has(portal.targetZone)) continue;
          seen.add(portal.targetZone);
          prev.set(portal.targetZone, zone);
          queue.push(portal.targetZone);
        }
      }
      return [];
    };

    const path = route(this.engine.player.zone, targetZone);
    if (path.length < 2) return false;
    for (let i = 1; i < path.length; i++) {
      if (!hop(path[i - 1], path[i])) return false;
    }
    return this.engine.player.zone === targetZone;
  }

  public recoverAtTavernOrWell() {
    if (this.engine.player.gold >= 15) {
      if (this.travelToZone('tavern')) {
        this.walkToPoint(15, 6, 6, 1.35);
        this.faceTowards(15, 5);
        this.engine.performPrimaryAction();
      }
    } else if (this.travelToZone('farm')) {
      this.walkToPoint(12, 15, 6, 1.35);
      this.faceTowards(12, 16);
      this.engine.performPrimaryAction();
    }
  }

  public harvestRealNodes(zone: ZoneId, prefixes: string[], count: number) {
    if (!this.travelToZone(zone)) return;
    let done = 0;
    for (let attempt = 0; attempt < count * 2 && done < count; attempt++) {
      const candidates = this.engine.destructibles.filter(
        (d) => d.zone === zone && d.respawnDay === 0 && prefixes.some((p) => d.kind.startsWith(p))
      );
      if (candidates.length === 0) break;
      candidates.sort(
        (a, b) =>
          Math.hypot(a.x - this.engine.player.x, a.y - this.engine.player.y) -
          Math.hypot(b.x - this.engine.player.x, b.y - this.engine.player.y)
      );
      const node = candidates[0];
      this.walkToPoint(node.x, node.y, 6, 1.15);

      for (let swing = 0; swing < 12 && node.respawnDay === 0 && !this.engine.world.runEnded; swing++) {
        this.ensureRestored(6);
        if (this.engine.player.stamina < 4 || this.engine.player.fatigue >= 88) break;
        this.faceTowards(node.x, node.y);
        this.lastPanel = null;
        this.engine.performPrimaryAction();
        // If an NPC stepped adjacent and intercepted E/Space, close panel & sidestep slightly closer to node
        if (this.lastPanel === 'NPC_DIALOG') {
          this.walkToPoint(node.x, node.y, 1.2, 0.7);
          this.faceTowards(node.x, node.y);
          this.engine.performPrimaryAction();
        }
        this.engine.stepSimulation(0.18);
      }
      if (node.respawnDay !== 0) done++;
      else break;
    }
  }

  public fightRealEnemies(zone: ZoneId, maxKills: number, allowMalakor = false) {
    if (!this.travelToZone(zone)) return;
    let killed = 0;
    for (let round = 0; round < maxKills + 1 && killed < maxKills && !this.engine.world.runEnded; round++) {
      const targets = this.engine.enemies.filter(
        (x) => x.zone === zone && x.hp > 0 && (allowMalakor || x.kind !== 'demon_king')
      );
      if (targets.length === 0) break;
      targets.sort(
        (a, b) =>
          Math.hypot(a.x - this.engine.player.x, a.y - this.engine.player.y) -
          Math.hypot(b.x - this.engine.player.x, b.y - this.engine.player.y)
      );
      const enemy = targets[0];
      if (this.engine.player.hp < this.engine.player.maxHp * 0.45) {
        this.ensureRestored(12);
        if (this.engine.player.hp < this.engine.player.maxHp * 0.45) break;
      }

      this.walkToPoint(enemy.x, enemy.y, 5, 1.15);
      for (let swing = 0; swing < 24 && enemy.hp > 0 && !this.engine.world.runEnded; swing++) {
        this.ensureRestored(6);
        if (this.engine.player.hp < this.engine.player.maxHp * 0.28) break;
        if (this.engine.player.stamina < 6 || this.engine.player.fatigue >= 86) break;

        if (Math.hypot(enemy.x - this.engine.player.x, enemy.y - this.engine.player.y) > 1.35) {
          this.walkToPoint(enemy.x, enemy.y, 1.2, 1.1);
        }
        this.faceTowards(enemy.x, enemy.y);
        this.engine.performPrimaryAction();
        this.engine.stepSimulation(0.18);
      }

      if (enemy.hp <= 0) {
        killed++;
        // Let real loot-drop magnet pull spawned gold & items in naturally
        for (let t = 0; t < 4 && !this.engine.world.runEnded; t++) {
          this.engine.stepSimulation(0.15);
        }
      } else {
        break;
      }
    }
  }

  public tendRealFarmPlots(maxPlots = 6) {
    if (!this.travelToZone('farm')) return;
    // Prioritize harvestable -> unwatered -> empty plots
    const ordered = [...this.engine.crops].sort((a, b) => {
      const score = (p: typeof a) => (p.stage >= 3 ? 0 : p.cropType && !p.wateredToday ? 1 : !p.cropType ? 2 : 3);
      return score(a) - score(b);
    });

    let tended = 0;
    for (const plot of ordered) {
      if (tended >= maxPlots) break;
      if (plot.cropType && plot.stage < 3 && plot.wateredToday) continue;
      this.ensureRestored(8);
      if (this.engine.player.stamina < 5 || this.engine.player.fatigue >= 86) break;
      this.walkToPoint(plot.x, plot.y, 4, 1.0);
      this.faceTowards(plot.x, plot.y);
      this.engine.performPrimaryAction();
      tended++;
    }
  }
}

function canProgressNpcQuest(e: GameEngine, npc: NPCRuntimeState): boolean {
  if (npc.status === 'dead' || npc.questCompleted) return false;
  const evalState = evaluateNPCStoryStep(npc, e.player, e.world, e.npcs);
  if (evalState.totalSteps > 0) {
    return evalState.requirementMet;
  }
  const def = getNPCDef(npc.id);
  return e.getItemCount(def.questItemRequired) >= 1;
}

/**
 * Realistic town & crisis upkeep routine: physically travels to Plaza Notice Board,
 * Garrison Supply Banner, Morning Market, and individual NPCs (< 1.85 tiles in the same zone)
 * before triggering tasks, contracts, opportunities, quests, cures, or supply contributions.
 */
function performRealisticCommunityActions(bot: SimBotAgent, profId: ProfessionId) {
  const e = bot.engine;
  if (e.world.runEnded) return;

  const ev = e.getCurrentTownEvent();
  const wantsEvent =
    e.world.eventResolvedDay !== e.world.day &&
    (ev.type === 'festival' ||
      (ev.type === 'market_day' && e.player.gold >= 30) ||
      (ev.type === 'arcane_night' && e.player.stamina >= 15) ||
      (ev.type === 'demon_incursion' && e.world.incursionEnemiesRemaining > 0 && e.player.gold >= 45));

  const readyBoardTasks = e
    .getBoardTasksForProfession()
    .filter((t) => !e.world.completedTaskIds.includes(t.id) && e.world.phase >= t.minPhase && e.isTaskRequirementMet(t));
  const readyContracts = e.getDailyGuildContracts().filter((c) => !c.claimed && c.ready);

  // Visit Plaza Notice Board physically before claiming Town Event / Board Tasks / Daily Contracts
  if ((wantsEvent || readyBoardTasks.length > 0 || readyContracts.length > 0) && bot.walkToStation('plaza', 'plaza_notice')) {
    if (wantsEvent) {
      e.triggerTownEventAction();
    }
    for (const t of readyBoardTasks) {
      if (e.isTaskRequirementMet(t)) {
        e.completeTask(t.id);
      }
    }
    for (const c of readyContracts) {
      if (e.getItemCount(c.reqItemId) >= c.reqQty) {
        e.completeDailyContract(c.id);
      }
    }
  }

  // Claim at most 1 matching NPC opportunity per day by physically walking up to the NPC (< 1.85 tiles)
  const oppCandidates = e.npcs
    .filter((npc) => {
      if (npc.status === 'dead') return false;
      if (!e.world.discoveredZones.includes(npc.zone)) return false;
      const opp = e.getNPCOpportunity(npc.id);
      return Boolean(opp.opportunity && opp.isMatch && !opp.claimed);
    })
    .sort((a, b) => {
      const rank = (n: NPCRuntimeState) => (n.zone === e.player.zone ? 0 : n.zone === 'plaza' ? 1 : 2);
      return rank(a) - rank(b);
    });
  for (const npc of oppCandidates) {
    if (bot.walkToNpc(npc.id) && bot.isNearNpc(npc.id)) {
      if (e.claimNPCOpportunity(npc.id)) break;
    }
  }

  // Treat sick villagers by physically walking to Market Ledger for tonics (if needed) and then to each sick NPC
  const sickNpcs = e.npcs
    .filter((npc) => npc.status === 'sick')
    .sort((a, b) => {
      const rank = (n: NPCRuntimeState) => (n.zone === e.player.zone ? 0 : n.zone === 'plaza' ? 1 : 2);
      return rank(a) - rank(b);
    });
  if (sickNpcs.length > 0) {
    const ownedCures = e.getItemCount('plague_panacea') + e.getItemCount('herbal_tonic');
    const desired = Math.min(2, sickNpcs.length);
    if (ownedCures < desired && profId !== 'alchemist') {
      const tonicCost = e.getMarketTradeQuote('herbal_tonic').buyPrice;
      if (e.player.gold >= tonicCost + 35 && bot.walkToStation('market', 'market_ledger')) {
        for (let b = ownedCures; b < desired; b++) {
          if (e.player.gold < tonicCost + 35) break;
          if (!e.buyMarketItem('herbal_tonic', 1)) break;
        }
      }
    }
    let curedToday = 0;
    for (const sick of sickNpcs) {
      if (curedToday >= 2) break;
      if (e.getItemCount('plague_panacea') === 0 && e.getItemCount('herbal_tonic') === 0) break;
      if (bot.walkToNpc(sick.id) && bot.isNearNpc(sick.id)) {
        if (e.cureOrTreatNpc(sick.id).ok) curedToday++;
      }
    }
  }

  // Advance at most 1 ready NPC story step per day by physically walking to that NPC (< 1.85 tiles)
  const readyQuestNpcs = e.npcs
    .filter((npc) => e.world.discoveredZones.includes(npc.zone) && canProgressNpcQuest(e, npc))
    .sort((a, b) => {
      const rank = (n: NPCRuntimeState) => (n.zone === e.player.zone ? 0 : n.zone === 'plaza' ? 1 : 2);
      return rank(a) - rank(b);
    });
  for (const npc of readyQuestNpcs) {
    if (bot.walkToNpc(npc.id) && bot.isNearNpc(npc.id)) {
      if (e.completeNpcQuest(npc.id)) break;
    }
  }

}

function tryCrisisSupply(bot: SimBotAgent, profId: ProfessionId) {
  const e = bot.engine;
  if (e.world.runEnded) return;
  // Crisis triage at the Garrison Supply Banner: only walk & donate when reserves dip.
  const goldReserve = profId === 'merchant' && !e.world.climaxCompletedThisRun ? 350 : 45;
  const needFoodSupply =
    (e.world.foodReserves < 55 && e.player.gold >= goldReserve + 35) ||
    (profId === 'cook' && e.world.foodReserves < 65 && e.player.gold >= 55);
  const needArmySupply =
    (e.world.armySupplies < 60 && e.player.gold >= goldReserve + 40) ||
    (profId === 'hero' && e.world.armySupplies < 78 && e.player.gold >= 60);
  const needMoraleSupply =
    (e.world.villageMorale < 55 && e.player.gold >= goldReserve + 35) ||
    (profId === 'noble' && e.world.villageMorale < 75 && e.player.gold >= 50);

  if (
    (needFoodSupply || needArmySupply || needMoraleSupply) &&
    bot.walkToStation('barracks', 'barracks_supply', 30)
  ) {
    if (e.world.foodReserves < 55 && e.player.gold >= goldReserve + 35) {
      e.contributeArmySupply('gold_food');
    }
    if (e.world.armySupplies < 60 && e.player.gold >= goldReserve + 40) {
      e.contributeArmySupply('gold_army');
    }
    if (e.world.villageMorale < 55 && e.player.gold >= goldReserve + 35) {
      e.contributeArmySupply('gold_morale');
    }
    if (profId === 'hero' && e.world.armySupplies < 78 && e.player.gold >= 60) {
      e.contributeArmySupply('gold_army');
    }
    if (profId === 'cook' && e.world.foodReserves < 65 && e.player.gold >= 55) {
      e.contributeArmySupply('gold_food');
    }
    if (profId === 'noble' && e.world.villageMorale < 75 && e.player.gold >= 50) {
      e.contributeArmySupply('gold_morale');
    }
  }
}



function simulateSingleDayForProfession(
  bot: SimBotAgent,
  profId: ProfessionId,
  policy: Profession365Report['policy'],
  rng: () => number
) {
  if (policy === 'idle_baseline') return;

  const e = bot.engine;
  const day = e.world.day;

  tryCrisisSupply(bot, profId);

  if (policy === 'pact_route' && profId === 'noble' && e.player.gold >= 500 && day >= 90) {
    if (bot.walkToStation('palace', 'palace_decrees')) {
      e.payDemonTribute();
      return;
    }
  }

  // Discover all districts organically through real portal travel in the first 16 days
  const zoneOrder: ZoneId[] = [
    'plaza',
    'farm',
    'market',
    'tavern',
    'smithy',
    'forest',
    'mine',
    'tower',
    'palace',
    'barracks',
    'harbor',
    'battlefield',
  ];
  // deep_mine is no longer an adjacent district: it sits behind the five-floor
  // Abyssal Mine expedition, so a day-loop bot does not wander in. The seal
  // route is exercised directly by the Miner Abyssal Seal simulation.
  //
  // This route change is why tests/worldBalance.test.ts carries an audited
  // plague-days widening: re-applying the old one-portal mine→deep_mine hop in
  // a throwaway run restored mage to 127/124 plague days (seeds 20261129 /
  // 133742) and farmer to 15 — inside the pre-dungeon band — with infection
  // onset on Day 181 in both configurations. Do not change this list without
  // re-running that audit and updating the threshold comment.
  if (day <= 16 && day % 2 === 0) {
    const nextZ = zoneOrder[Math.min(zoneOrder.length - 1, Math.floor(day / 2))];
    if (!e.world.discoveredZones.includes(nextZ)) {
      bot.travelToZone(nextZ);
    }
  }

  // Use signature skill once per day when stamina/fatigue allow
  if (e.player.stamina >= 25 && e.player.fatigue < 80) {
    if (profId !== 'rogue' || !e.player.isStealthed) {
      e.activateCheatSkill();
    }
  }

  switch (profId) {
    case 'hero': {
      if (policy === 'slayer_route' && e.world.phase === 4 && e.world.day >= 285 && !e.world.demonKingDefeated) {
        if (e.getItemCount('herbal_tonic') < 5 && bot.walkToStation('market', 'market_ledger')) {
          while (e.getItemCount('herbal_tonic') < 5 && e.player.gold >= e.getMarketTradeQuote('herbal_tonic').buyPrice) {
            if (!e.buyMarketItem('herbal_tonic', 1)) break;
          }
        }
        bot.recoverAtTavernOrWell();
        bot.ensureRestored(35);
        if (bot.travelToZone('battlefield')) {
          bot.walkToStation('battlefield', 'battlefield_gate', 20);
          bot.faceTowards(35, 13);
          e.performPrimaryAction();
          const boss = e.enemies.find((x) => x.zone === 'battlefield' && x.kind === 'demon_king' && x.hp > 0);
          if (!boss) e.confrontDemonGate();
          const malakor = e.enemies.find((x) => x.zone === 'battlefield' && x.kind === 'demon_king' && x.hp > 0);
          if (malakor) {
            bot.walkToPoint(malakor.x, malakor.y, 6, 1.15);
            for (let swing = 0; swing < 50 && malakor.hp > 0 && !e.world.runEnded; swing++) {
              if (e.player.hp < e.player.maxHp * 0.5 && e.getItemCount('herbal_tonic') > 0) {
                e.handleKeyDown('1');
                e.clearHeldKeys();
              }
              if (e.player.stamina < 6 || e.player.fatigue >= 86) break;
              if (Math.hypot(malakor.x - e.player.x, malakor.y - e.player.y) > 1.35) {
                bot.walkToPoint(malakor.x, malakor.y, 1.2, 1.1);
              }
              bot.faceTowards(malakor.x, malakor.y);
              e.performPrimaryAction();
              e.stepSimulation(0.18);
            }
          }
          if (e.world.runEnded) return;
        }
      }

      bot.fightRealEnemies('forest', 2);
      if (e.world.phase >= 2 && day % 3 === 0) bot.fightRealEnemies('mine', 1);
      if (e.world.incursionEnemiesRemaining > 0) bot.fightRealEnemies('plaza', 2);
      if (e.player.hp < e.player.maxHp * 0.5) bot.recoverAtTavernOrWell();
      break;
    }

    case 'soldier': {
      const squad = e.world.soldierSquad;
      if (squad) {
        const maxSlots = getMaxSquadSize(e.player.skills.combat.level);
        if (squad.members.length < maxSlots) {
          const desiredRoles: SquadRole[] = ['shieldbearer', 'scout', 'medic'];
          const nextRole = desiredRoles[Math.max(0, squad.members.length - 1)] || 'pikeman';
          if (e.player.gold >= SQUAD_ROLE_DEFS[nextRole].costGold + 20) {
            e.recruitSquadMember(nextRole);
          }
        }
        const targetFormation =
          e.world.phase >= 3 || e.player.trauma >= 20 ? 'phalanx' : 'wedge';
        if (squad.formation !== targetFormation) {
          e.setSoldierFormation(targetFormation);
        }
        if (squad.lastOrderDay !== day) {
          if ((e.player.trauma >= 25 || squad.readiness < 45) && e.world.armySupplies >= 20) {
            e.issueSoldierOrder('rest_rotate');
          } else if (e.world.armySupplies < 78 && e.world.foodReserves >= 14 && e.player.stamina >= 12) {
            e.issueSoldierOrder('hold_perimeter');
          } else if (
            e.world.demonThreat >= 35 &&
            e.world.armySupplies >= 38 &&
            squad.members.length >= 2 &&
            e.player.stamina >= 16
          ) {
            e.issueSoldierOrder('sortie_sweep');
          } else if (e.world.foodReserves < 55 && e.player.gold >= 30 && e.player.stamina >= 14) {
            e.issueSoldierOrder('supply_convoy');
          }
        }
      }
      if (e.world.incursionEnemiesRemaining > 0) bot.fightRealEnemies('plaza', 2);
      else if (day % 2 === 0) bot.fightRealEnemies('forest', 1);
      if (e.player.trauma >= 25 || e.player.hp < e.player.maxHp * 0.55) {
        bot.recoverAtTavernOrWell();
      }
      break;
    }

    case 'blacksmith': {
      bot.harvestRealNodes('mine', ['ore_iron', 'ore_coal', 'ore_abyssal'], 2);
      if (day % 5 === 0) {
        bot.harvestRealNodes('forest', ['tree_young', 'tree_ancient'], 1);
        bot.fightRealEnemies('mine', 1);
      }
      if (
        e.getItemCount('abyssal_ore') >= 2 &&
        e.getItemCount('spirit_wood') >= 1 &&
        e.getItemCount('coal') >= 2 &&
        e.getItemCount('ultima_esperanza') === 0
      ) {
        if (bot.walkToStation('smithy', 'smithy_anvil') && e.startForgeRecipe('ultima_esperanza')) {
          e.completeForgeRecipe('ultima_esperanza', 78 + Math.floor(rng() * 18));
        }
      } else if (
        e.getItemCount('iron_ore') >= 5 &&
        e.getItemCount('coal') >= 2 &&
        e.getItemCount('demon_ichor') >= 1 &&
        e.getItemCount('demon_slayer') === 0
      ) {
        if (bot.walkToStation('smithy', 'smithy_anvil') && e.startForgeRecipe('demon_slayer')) {
          e.completeForgeRecipe('demon_slayer', 76 + Math.floor(rng() * 18));
        }
      } else if (e.getItemCount('iron_ore') >= 5 && e.getItemCount('coal') >= 2 && e.getItemCount('steel_blade') < 2) {
        if (bot.walkToStation('smithy', 'smithy_anvil') && e.startForgeRecipe('steel_blade')) {
          e.completeForgeRecipe('steel_blade', 74 + Math.floor(rng() * 20));
        }
      } else if (e.getItemCount('iron_ore') >= 4 && e.getItemCount('coal') >= 1) {
        if (bot.walkToStation('smithy', 'smithy_furnace')) e.smeltGarrisonFittings();
      } else if (e.getItemCount('wood_common') >= 2 && e.getItemCount('coal') < 2) {
        if (bot.walkToStation('smithy', 'smithy_furnace')) e.burnCharcoal();
      }

      if (e.getItemCount('steel_blade') > 1) {
        if (e.world.armySupplies < 70) {
          if (bot.walkToStation('plaza', 'plaza_army')) e.contributeArmySupply('steel');
        } else if (bot.walkToStation('market', 'market_ledger')) {
          e.sellMarketItem('steel_blade', true);
        }
      }
      break;
    }

    case 'farmer': {
      bot.tendRealFarmPlots(6);
      if (day % 4 === 0 && e.getItemCount('wheat') > 8) {
        if (e.world.foodReserves < 85) {
          if (bot.walkToStation('plaza', 'plaza_army')) e.contributeArmySupply('wheat');
        } else if (bot.walkToStation('market', 'market_ledger')) {
          e.sellMarketItem('wheat', false);
          e.sellMarketItem('wheat', false);
        }
      }
      if (day % 4 === 0 && (e.getItemCount('carrot') > 3 || e.getItemCount('potato') > 3)) {
        if (bot.walkToStation('market', 'market_ledger')) {
          if (e.getItemCount('carrot') > 3) e.sellMarketItem('carrot', false);
          if (e.getItemCount('potato') > 3) e.sellMarketItem('potato', false);
        }
      }
      break;
    }

    case 'mage': {
      bot.harvestRealNodes('tower', ['crystal_mana'], 2);
      if (
        e.getItemCount('mana_crystal') >= 1 &&
        e.player.focus >= 12 &&
        e.player.stamina >= 4 &&
        e.player.fatigue < 92
      ) {
        // Cycle through the base resonance pairs so knowledge is documented and
        // eventually mastered, which is what the rune-era Mage climax requires.
        const pairs: Array<[RuneId, RuneId]> = [
          ['fire', 'water'],
          ['earth', 'air'],
          ['life', 'death'],
          ['fire', 'earth'],
          ['water', 'air'],
          ['life', 'time'],
          ['death', 'time'],
          ['fire', 'air'],
          ['water', 'earth'],
          ['fire', 'life'],
          ['water', 'life'],
          ['earth', 'life'],
          ['air', 'death'],
          ['fire', 'death'],
          ['water', 'death'],
          ['earth', 'death'],
          ['air', 'life'],
          ['fire', 'time'],
          ['water', 'time'],
          ['earth', 'time'],
          ['air', 'time'],
        ];
        const knowledge = e.player.runeKnowledge;
        const masteryOf = (pr: [RuneId, RuneId]) =>
          knowledge.pairs[getRunePairKey(pr[0], pr[1])]?.mastery ?? 0;
        const unknownPair = pairs.find((pr) => masteryOf(pr) === 0 && !knowledge.pairs[getRunePairKey(pr[0], pr[1])]);
        const pair =
          unknownPair ||
          [...pairs].sort((a, b) => masteryOf(a) - masteryOf(b))[0];
        if (bot.walkToStation('tower', 'tower_rune')) {
          e.experimentRunes(pair, 'careful');
        }
      } else if (e.getItemCount('mana_crystal') >= 5 && bot.walkToStation('market', 'market_ledger')) {
        e.sellMarketItem('mana_crystal', true);
      }
      if (day % 3 === 0) bot.fightRealEnemies('forest', 1);
      break;
    }

    case 'cultivator': {
      bot.harvestRealNodes('forest', ['herb_wild', 'tree_ancient'], 1);
      bot.harvestRealNodes('tower', ['crystal_mana'], 1);
      if (day % 3 === 0) bot.fightRealEnemies('forest', 1);
      if (e.player.focus < 25) {
        bot.recoverAtTavernOrWell();
      }
      if (e.player.focus >= 25 && e.player.qiStage < 10 && bot.walkToStation('tower', 'tower_shrine')) {
        e.attemptQiBreakthrough(false);
      }
      break;
    }

    case 'merchant': {
      bot.harvestRealNodes('plaza', ['crate'], 2);
      const { buyMult, sellMult } = e.getEffectiveMarketMultiplier();
      const wantsBuy = buyMult <= 1.15 && e.player.gold >= 60 && e.getItemCount(day % 2 === 0 ? 'wheat' : 'iron_ore') < 12;
      const wantsSurgeSell =
        (e.getCurrentTownEvent().type === 'market_day' || sellMult >= 1.8) &&
        (['linen_cloth', 'iron_ore', 'wheat'] as const).some((id) => {
          const keep = id === 'wheat' && e.world.phase === 1 ? 2 : 0;
          return e.getItemCount(id) > keep;
        });
      const wantsLinenTrim = day % 6 === 0 && e.getItemCount('linen_cloth') > 2;

      if ((wantsBuy || wantsSurgeSell || wantsLinenTrim) && bot.walkToStation('market', 'market_ledger')) {
        if (wantsBuy) {
          const pick = day % 2 === 0 ? 'wheat' : 'iron_ore';
          if (e.getItemCount(pick) < 12) {
            e.buyMarketItem(pick, 2);
          }
        }
        if (e.getCurrentTownEvent().type === 'market_day' || sellMult >= 1.8) {
          for (const id of ['linen_cloth', 'iron_ore', 'wheat'] as const) {
            const keep = id === 'wheat' && e.world.phase === 1 ? 2 : 0;
            if (e.getItemCount(id) > keep) {
              e.sellMarketItem(id, false);
            }
          }
        }
        if (day % 6 === 0 && e.getItemCount('linen_cloth') > 2) {
          e.sellMarketItem('linen_cloth', false);
        }
      }
      break;
    }

    case 'rogue': {
      bot.harvestRealNodes('plaza', ['crate'], 2);
      if (e.world.secretsFound.length < 6) {
        const targetNpc = e.npcs.find((n) => !n.secretDiscovered && n.status !== 'dead');
        if (targetNpc && bot.walkToNpc(targetNpc.id) && bot.isNearNpc(targetNpc.id)) {
          e.extractNpcSecret(targetNpc.id);
        }
      }
      if (day % 2 === 0) bot.fightRealEnemies('forest', 1);
      break;
    }

    case 'alchemist': {
      bot.harvestRealNodes('forest', ['herb_wild'], 2);
      const canBrewPanacea =
        e.getItemCount('wild_herb') >= 2 && e.getItemCount('demon_ichor') >= 1 && e.getItemCount('plague_panacea') < 2;
      const canBrewTonic = e.getItemCount('wild_herb') >= 2 && e.getItemCount('herbal_tonic') < 5;
      if ((canBrewPanacea || canBrewTonic) && bot.walkToStation('market', 'market_alchemy')) {
        if (canBrewPanacea) e.brewAlchemyRecipe('plague_panacea');
        else if (canBrewTonic) e.brewAlchemyRecipe('herbal_tonic');
      } else if (e.getItemCount('herbal_tonic') > 3) {
        if (e.world.villageMorale < 70 || (e.world.plagueActiveCount ?? 0) > 0) {
          if (bot.walkToStation('plaza', 'plaza_army')) e.contributeArmySupply('tonic');
        } else if (bot.walkToStation('market', 'market_ledger')) {
          e.sellMarketItem('herbal_tonic', true);
        }
      }
      if (day % 4 === 0) bot.fightRealEnemies('forest', 1);
      break;
    }

    case 'cook': {
      bot.harvestRealNodes('forest', ['herb_wild'], 1);
      if (day % 5 === 0 && e.player.gold < 45) {
        bot.fightRealEnemies('forest', 1);
      }
      const needWheat = e.getItemCount('wheat') < 2 && e.player.gold >= e.getMarketTradeQuote('wheat').buyPrice * 2 + 25;
      const needFish = e.getItemCount('river_fish') < 1 && e.player.gold >= e.getMarketTradeQuote('river_fish').buyPrice + 25;
      if ((needWheat || needFish) && bot.walkToStation('market', 'market_ledger')) {
        if (e.getItemCount('wheat') < 2 && e.player.gold >= e.getMarketTradeQuote('wheat').buyPrice * 2 + 25) {
          e.buyMarketItem('wheat', 2);
        }
        if (e.getItemCount('river_fish') < 1 && e.player.gold >= e.getMarketTradeQuote('river_fish').buyPrice + 25) {
          e.buyMarketItem('river_fish', 1);
        }
      }
      const canCookFeast = e.getItemCount('wheat') >= 2 && e.getItemCount('river_fish') >= 1 && e.getItemCount('war_feast') < 2;
      const canCookStew = e.getItemCount('wheat') >= 1 && e.getItemCount('wild_herb') >= 1;
      if ((canCookFeast || canCookStew) && bot.walkToStation('tavern', 'tavern_hearth')) {
        if (canCookFeast) e.cookHearthRecipe('war_feast');
        else if (canCookStew) e.cookHearthRecipe('hearth_stew');
      }
      if (e.getItemCount('hearth_stew') > 2) {
        if (e.world.foodReserves < 65) {
          if (bot.walkToStation('plaza', 'plaza_army')) e.contributeArmySupply('stew');
        } else if (bot.walkToStation('market', 'market_ledger')) {
          e.sellMarketItem('hearth_stew', true);
        }
      }
      break;
    }

    case 'tailor': {
      bot.harvestRealNodes('plaza', ['crate'], 2);
      if (e.world.phase >= 2 && !e.world.mantleWovenThisRun) {
        bot.harvestRealNodes('forest', ['tree_ancient'], 1);
      }
      const needLinen = e.getItemCount('linen_cloth') < 7 && e.player.gold >= e.getMarketTradeQuote('linen_cloth').buyPrice + 55;
      const needIron = e.getItemCount('iron_ore') < 1 && e.player.gold >= e.getMarketTradeQuote('iron_ore').buyPrice + 55;
      if ((needLinen || needIron) && bot.walkToStation('market', 'market_ledger')) {
        if (e.getItemCount('linen_cloth') < 7 && e.player.gold >= e.getMarketTradeQuote('linen_cloth').buyPrice + 55) {
          e.buyMarketItem('linen_cloth', 1);
        }
        if (e.getItemCount('iron_ore') < 1 && e.player.gold >= e.getMarketTradeQuote('iron_ore').buyPrice + 55) {
          e.buyMarketItem('iron_ore', 1);
        }
      }
      const canSewMantle = !e.world.mantleWovenThisRun && e.getItemCount('linen_cloth') >= 7 && e.getItemCount('spirit_wood') >= 1;
      const canSewUniform = e.getItemCount('linen_cloth') >= 6 && e.getItemCount('iron_ore') >= 1;
      if ((canSewMantle || canSewUniform) && bot.walkToStation('market', 'market_tailor')) {
        if (canSewMantle) e.sewTailorRecipe('unbroken_mantle');
        else if (canSewUniform) e.sewTailorRecipe('guard_uniform');
      }
      if (e.getItemCount('guard_uniform') > 1) {
        if (e.world.armySupplies < 65) {
          if (bot.walkToStation('plaza', 'plaza_army')) e.contributeArmySupply('uniform');
        } else if (bot.walkToStation('market', 'market_ledger')) {
          e.sellMarketItem('guard_uniform', true);
        }
      }
      if (day % 6 === 0 && e.player.gold < 70) {
        bot.fightRealEnemies('forest', 1);
      }
      break;
    }

    case 'fisher': {
      if (bot.walkToStation('plaza', 'plaza_pier')) {
        for (let c = 0; c < 2; c++) {
          if (e.castFishingLine()) {
            e.resolveFishingCatch(rng() < 0.8);
          }
        }
      }
      if (day % 4 === 0 && e.getItemCount('river_fish') >= 8) {
        if (e.world.foodReserves < 70) {
          if (bot.walkToStation('plaza', 'plaza_army')) e.contributeArmySupply('fish');
        } else if (bot.walkToStation('market', 'market_ledger')) {
          e.sellMarketItem('river_fish', false);
          e.sellMarketItem('river_fish', false);
        }
      }
      if (e.world.demonsSlainThisRun < 3 && day % 5 === 0) {
        bot.fightRealEnemies('forest', 1);
      }
      break;
    }

    case 'lumberjack': {
      bot.harvestRealNodes('forest', ['tree_young', 'tree_mature', 'tree_ancient'], 3);
      if (e.world.phase >= 2 && !e.world.forestPactMadeThisRun && e.player.skills.woodcutting.level >= 4) {
        if (bot.walkToStation('forest', 'forest_heart')) {
          e.performPrimaryAction(); // Triggers real interactForestShrine()
        }
      } else if (day % 6 === 0 && bot.walkToStation('forest', 'forest_heart')) {
        e.performPrimaryAction(); // Heartwood communion (-4% threat)
      }
      if (day % 5 === 0 && e.getItemCount('wood_common') >= 12) {
        if (e.world.armySupplies < 70) {
          if (bot.walkToStation('plaza', 'plaza_army')) e.contributeArmySupply('timber');
        } else if (bot.walkToStation('market', 'market_ledger')) {
          e.sellMarketItem('wood_common', false);
          e.sellMarketItem('wood_common', false);
        }
      }
      break;
    }

    case 'miner': {
      bot.harvestRealNodes('mine', ['ore_iron', 'ore_coal', 'ore_abyssal'], 3);
      // Ward Abyssal Seal in Phase 1-2 via real mine_shrine interaction (-6% threat/day)
      if (e.world.phase < 3 && day % 3 === 0 && bot.walkToStation('mine', 'mine_shrine')) {
        e.performPrimaryAction();
      }
      if (day % 3 === 0) bot.fightRealEnemies('mine', 1);
      if (day % 6 === 0 && e.getItemCount('iron_ore') >= 4 && e.getItemCount('coal') >= 2) {
        if (bot.walkToStation('smithy', 'smithy_furnace')) e.smeltGarrisonFittings();
      }
      break;
    }

    case 'bard': {
      if ((e.world.lastPerformDay ?? 0) !== day && e.player.stamina >= 18) {
        if (bot.walkToStation('tavern', 'tavern_stage')) e.performBardStage(false);
      }
      if (e.world.testimoniesCollected.length < 5) {
        const witness = e.npcs.find((n) => !n.testimonyCollected && n.status !== 'dead');
        if (witness && bot.walkToNpc(witness.id) && bot.isNearNpc(witness.id)) {
          e.collectNpcTestimony(witness.id);
        }
      }
      if (e.world.testimoniesCollected.length >= 2 && e.world.chronicleWritten === 'none') {
        if (bot.walkToStation('tavern', 'tavern_stage')) e.publishBardChronicle('raw_truth');
      }
      break;
    }

    case 'noble': {
      if ((e.world.lastDecreeDay ?? 0) !== day && e.player.focus >= 14) {
        let kind: 'tax' | 'relief' | 'conscript' = 'tax';
        if (e.world.foodReserves < 50 && e.player.gold >= 50) kind = 'relief';
        else if (e.world.armySupplies < 68 && e.world.foodReserves >= 40) kind = 'conscript';
        else if (e.world.villageMorale < 75 && e.player.gold >= 50) kind = 'relief';
        if (bot.walkToStation('palace', 'palace_decrees')) {
          e.issueNobleDecree(kind, false);
        }
      }
      break;
    }
  }

  performRealisticCommunityActions(bot, profId);

  if (!e.world.climaxCompletedThisRun && e.getJobClimaxStatus().allMet) {
    e.attemptJobClimax();
  }
}

export function runBalanceSimulationForProfession(
  profId: ProfessionId,
  options: {
    seed?: number;
    policy?: Profession365Report['policy'];
    preserveLegacy?: boolean;
    setupInitialWorld?: (e: GameEngine) => void;
  } = {}
): Profession365Report {
  const seed = options.seed ?? 20261129;
  const policy = options.policy ?? 'profession_loop';

  return withSeededRandom(seed, () => {
    installMemoryStorageIfMissing();
    if (!options.preserveLegacy) {
      resetLegacy();
    }
    const rng = createMulberry32(seed ^ (profId.length * 997));

    let bot!: SimBotAgent;
    const engine = new GameEngine({
      onHudUpdate: () => {},
      onOpenPanel: (panel) => {
        if (bot) bot.lastPanel = panel;
        engine.setPaused(false);
      },
      onRunEnded: () => {},
    });
    bot = new SimBotAgent(engine);

    engine.startNewRun(profId, defaultAppearance(`Sim-${profId}`));
    if (options.setupInitialWorld) {
      options.setupInitialWorld(engine);
    }

    const dailyMetrics: DailyWorldMetric[] = [snapshotMetric(engine)];
    const phaseSnapshots: DailyWorldMetric[] = [snapshotMetric(engine)];
    const eventCounts = {
      market_day: 0,
      festival: 0,
      arcane_night: 0,
      demon_incursion: 0,
    };

    let minFood = engine.world.foodReserves;
    let minMorale = engine.world.villageMorale;
    let minArmy = engine.world.armySupplies;
    let maxThreat = engine.world.demonThreat;
    let maxPlague = engine.world.plagueActiveCount ?? 0;
    let starvationDays = 0;
    let plagueDays = 0;
    const softlockIssues: string[] = [];

    for (let step = 0; step < 365 && !engine.world.runEnded; step++) {
      simulateSingleDayForProfession(bot, profId, policy, rng);
      if (engine.world.runEnded) break;

      if (engine.world.day >= 365) {
        engine.resolveCampaignEnding();
        break;
      }

      engine.sleepUntilMorning();

      const snap = snapshotMetric(engine);
      dailyMetrics.push(snap);

      if (snap.foodReserves < minFood) minFood = snap.foodReserves;
      if (snap.villageMorale < minMorale) minMorale = snap.villageMorale;
      if (snap.armySupplies < minArmy) minArmy = snap.armySupplies;
      if (snap.demonThreat > maxThreat) maxThreat = snap.demonThreat;
      if (snap.plagueActiveCount > maxPlague) maxPlague = snap.plagueActiveCount;
      if (snap.foodReserves <= 0) starvationDays++;
      if (snap.plagueActiveCount > 0) plagueDays++;

      if (snap.eventType === 'market_day') eventCounts.market_day++;
      else if (snap.eventType === 'festival') eventCounts.festival++;
      else if (snap.eventType === 'arcane_night') eventCounts.arcane_night++;
      else if (snap.eventType === 'demon_incursion') eventCounts.demon_incursion++;

      if (snap.day === 90 || snap.day === 180 || snap.day === 270 || snap.day === 365) {
        phaseSnapshots.push(snap);
      }

      if (
        !Number.isFinite(engine.world.foodReserves) ||
        !Number.isFinite(engine.world.villageMorale) ||
        !Number.isFinite(engine.world.armySupplies) ||
        !Number.isFinite(engine.world.demonThreat) ||
        !Number.isFinite(engine.player.gold)
      ) {
        softlockIssues.push(`Non-finite metric detected on Day ${engine.world.day}`);
        break;
      }
    }

    if (!engine.world.runEnded && engine.world.day >= 365) {
      engine.resolveCampaignEnding();
    }

    if (policy === 'profession_loop' && !engine.world.runEnded) {
      softlockIssues.push(`Run failed to terminate cleanly by Day ${engine.world.day}`);
    }

    const prof = PROFESSIONS.find((p) => p.id === profId)!;
    const victory =
      engine.world.endingType === 'VICTORY_SLAYER' ||
      engine.world.endingType === 'VICTORY_SURVIVOR';

    return {
      professionId: profId,
      professionName: prof.name,
      policy,
      seed,
      finalDay: engine.world.day,
      endedEarly: engine.world.day < 365,
      endingType: engine.world.endingType,
      endingTitle: engine.world.endingTitle || '',
      victory,
      climaxCompleted: Boolean(engine.world.climaxCompletedThisRun),
      playerLevel: engine.player.level,
      primarySkill: prof.primarySkill,
      primarySkillLevel: engine.player.skills[prof.primarySkill].level,
      gold: engine.player.gold,
      demonsSlain: engine.world.demonsSlainThisRun,
      questsCompleted: engine.player.questsCompletedCount,
      minFood,
      minMorale,
      minArmy,
      maxThreat,
      endThreat: Number(engine.world.demonThreat.toFixed(1)),
      maxPlague,
      plagueDays,
      starvationDays,
      eventCounts,
      phaseSnapshots,
      dailyMetrics,
      softlockIssues,
    };
  });
}

/**
 * Multi-seed matrix across all 16 professions to verify stability across
 * different RNG sequences rather than a single lucky seed.
 */
export function runMultiSeedBalanceMatrix(
  seeds: number[] = [20261129, 133742, 900107]
): MultiSeedProfessionSummary[] {
  return PROFESSIONS.map((prof) => {
    const reports = seeds.map((seed) =>
      runBalanceSimulationForProfession(prof.id, { seed, policy: 'profession_loop' })
    );
    resetLegacy();
    return {
      professionId: prof.id,
      seeds,
      reports,
      allWon: reports.every((r) => r.victory && r.finalDay === 365),
      allClimaxed: reports.every((r) => r.climaxCompleted),
      maxStarvationDays: Math.max(...reports.map((r) => r.starvationDays)),
      worstMinFood: Math.min(...reports.map((r) => r.minFood)),
      worstMinMorale: Math.min(...reports.map((r) => r.minMorale)),
      worstMinArmy: Math.min(...reports.map((r) => r.minArmy)),
      worstMaxPlague: Math.max(...reports.map((r) => r.maxPlague)),
      maxPlagueDays: Math.max(...reports.map((r) => r.plagueDays)),
    };
  });
}

/**
 * Verifies genuine cross-life negative legacy inheritance & recovery:
 * Life 1 (Farmer) collapses and commits a real 0 Food / 5 Army / 10 Morale
 * legacy via commitVictoryLegacy/endRunInDefeat, then Life 2 (Cook) starts from
 * that genuinely inherited 0/5/10 state without manual world edits and survives Day 365.
 */
export function runNegativeLegacyRecoverySimulation(seed = 20261129): {
  inheritedLegacy: { foodReserves: number; armyReadiness: number; villageMorale: number };
  day1InheritedWorld: { foodReserves: number; armySupplies: number; villageMorale: number };
  recoveryReport: Profession365Report;
} {
  installMemoryStorageIfMissing();
  resetLegacy();

  const seedEngine = new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
  seedEngine.startNewRun('farmer', defaultAppearance('StrippedForebear'));
  seedEngine.world.day = 180;
  seedEngine.world.phase = 2;
  seedEngine.world.foodReserves = 0;
  seedEngine.world.armySupplies = 5;
  seedEngine.world.villageMorale = 25; // commitFallenLegacy applies -15 morale -> 10 carried morale
  seedEngine.endRunInDefeat('Granaries emptied and militia scattered in winter famine.');

  const saved = loadLegacy();
  const inheritedLegacy = {
    foodReserves: saved.foodReserves,
    armyReadiness: saved.armyReadiness,
    villageMorale: saved.villageMorale,
  };

  let day1InheritedWorld = { foodReserves: -1, armySupplies: -1, villageMorale: -1 };
  const recoveryReport = runBalanceSimulationForProfession('cook', {
    seed,
    policy: 'profession_loop',
    preserveLegacy: true,
    setupInitialWorld: (e) => {
      day1InheritedWorld = {
        foodReserves: e.world.foodReserves,
        armySupplies: e.world.armySupplies,
        villageMorale: e.world.villageMorale,
      };
    },
  });
  resetLegacy();
  return { inheritedLegacy, day1InheritedWorld, recoveryReport };
}

/**
 * Verifies Miner Abyssal Shaft gating: Phase 1 only wards threat (-6%), whereas
 * Phase 3+ with Mining Lv.4+ permanently collapses the shaft into VICTORY_SURVIVOR.
 */
export function runMinerPhase3AbyssSealSimulation(): {
  phase1Ended: boolean;
  phase3Ended: boolean;
  endingType: WorldRuntimeState['endingType'];
  abyssSealed: boolean;
  chronicleCount: number;
} {
  installMemoryStorageIfMissing();
  resetLegacy();
  const engine = new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
  engine.startNewRun('miner', defaultAppearance('DeepSealer'));
  engine.grantQuestXp(300, 'Mine Survey');
  engine.grantSkillXp('mining', 300);

  engine.interactAbyssSeal();
  const phase1Ended = engine.world.runEnded;

  engine.world.day = 185;
  engine.world.phase = 3;
  engine.interactAbyssSeal();
  const result = {
    phase1Ended,
    phase3Ended: engine.world.runEnded,
    endingType: engine.world.endingType,
    abyssSealed: Boolean(engine.legacy.abyssSealed),
    chronicleCount: (engine.legacy.chronicleEntries || []).length,
  };
  resetLegacy();
  return result;
}

export function runFull365BalanceSuite(seed = 20261129): FullBalanceSuiteReport {
  const started = Date.now();
  const idleBaseline = runBalanceSimulationForProfession('hero', { seed, policy: 'idle_baseline' });
  const professionReports = PROFESSIONS.map((p) =>
    runBalanceSimulationForProfession(p.id, { seed, policy: 'profession_loop' })
  );
  const slayerReport = runBalanceSimulationForProfession('hero', { seed, policy: 'slayer_route' });
  const pactReport = runBalanceSimulationForProfession('noble', { seed, policy: 'pact_route' });
  resetLegacy();
  return {
    seed,
    idleBaseline,
    professionReports,
    slayerReport,
    pactReport,
    durationMs: Date.now() - started,
  };
}
