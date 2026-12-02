import { BESTIARY_DEFS } from '../data/bestiary';
import { getItem } from '../data/itemsAndRecipes';
import { evaluateJobClimax, JOB_CLIMAXES } from '../data/jobClimaxes';
import { computeAggregateLegacyBonuses } from '../data/legacyPerks';
import { getSpecializationXpMultiplier, PROFESSION_IDENTITIES } from '../data/professionIdentity';
import { evaluateProfessionEnding, PROFESSION_ENDINGS } from '../data/professionEndings';
import { evaluateProfessionActGoals, PROFESSION_ACT_GOALS } from '../data/professionActGoals';
import { getNPCStoryArc, NPC_STORY_ARCS } from '../data/npcStoryArcs';
import { WORLD_MAPS } from '../data/maps';
import { getNPCHome, NPCS, resolveNPCScheduleEntry } from '../data/npcs';
import { PROFESSIONS } from '../data/professions';
import { GameEngine } from '../engine/GameEngine';
import { getDefaultLegacy, resetLegacy } from '../systems/legacy';
import { runBalanceSimulationForProfession } from './balanceSim';
import { ActivePanelType, ProfessionId, ZoneId } from '../types';

export interface BotAssertionResult {
  name: string;
  passed: boolean;
  details: string;
}

export interface JobBotReport {
  professionId: ProfessionId;
  professionName: string;
  passed: boolean;
  durationMs: number;
  endDay: number;
  playerLevel: number;
  primarySkill: string;
  primarySkillLevel: number;
  gold: number;
  demonsSlain: number;
  questsCompleted: number;
  bestiaryDiscovered: number;
  zonesVisited: ZoneId[];
  actionsExecuted: string[];
  failures: string[];
}

export interface FullAuditBotSuiteResult {
  passed: boolean;
  worldChecks: BotAssertionResult[];
  jobReports: JobBotReport[];
  legacyCheck: BotAssertionResult;
  legacyContinuity: BotAssertionResult[];
  professionChecks: BotAssertionResult[];
  campaignProgressionChecks: BotAssertionResult[];
  totalDurationMs: number;
}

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

class HeadlessBotDriver {
  public engine: GameEngine;
  public openedPanels: Array<{ panel: ActivePanelType; contextId?: string }> = [];
  public actions: string[] = [];
  public visitedZones = new Set<ZoneId>();

  constructor() {
    installMemoryStorageIfMissing();
    resetLegacy();
    this.engine = new GameEngine({
      onHudUpdate: () => {},
      onOpenPanel: (panel, contextId) => {
        this.openedPanels.push({ panel, contextId });
        this.engine.setPaused(false);
      },
      onRunEnded: () => {},
    });
  }

  public start(professionId: ProfessionId) {
    this.engine.startNewRun(professionId, {
      name: `Bot-${professionId}`,
      skinColor: '#f1c27d',
      hairColor: '#3b2f2f',
      hairStyle: 'short',
      cloakColor: '#2563eb',
    });
    this.visitedZones.add(this.engine.player.zone);
  }

  public step(seconds: number, stepDt = 0.05) {
    const steps = Math.max(1, Math.ceil(seconds / stepDt));
    for (let i = 0; i < steps; i++) {
      this.engine.stepSimulation(stepDt);
      this.visitedZones.add(this.engine.player.zone);
    }
  }

  public stopMovement() {
    this.engine.clearHeldKeys();
  }

  public ensureRestored(minStamina = 25) {
    if (this.engine.player.fatigue >= 80 || this.engine.player.stamina < minStamina) {
      if ((this.engine.world.restsUsedToday || 0) < 2) {
        this.engine.restField();
        this.actions.push('restField');
      } else {
        this.engine.sleepUntilMorning();
        this.actions.push('sleepUntilMorning');
      }
    }
    if (this.engine.player.hp < this.engine.player.maxHp * 0.45) {
      if (this.engine.getItemCount('herbal_tonic') > 0) {
        this.engine.handleKeyDown('1');
        this.engine.clearHeldKeys();
        this.actions.push('healHotkey');
      } else {
        this.engine.sleepUntilMorning();
        this.actions.push('sleepHeal');
      }
    }
  }

  public walkToPoint(targetX: number, targetY: number, maxSeconds = 8, stopRadius = 0.65): boolean {
    const startZone = this.engine.player.zone;
    const path = this.engine.findGridPath(startZone, this.engine.player.x, this.engine.player.y, targetX, targetY);
    let idx = 0;
    const maxSteps = Math.ceil(maxSeconds / 0.05);

    for (let s = 0; s < maxSteps; s++) {
      if (this.engine.player.zone !== startZone) {
        this.stopMovement();
        return true;
      }
      const distGoal = Math.hypot(targetX - this.engine.player.x, targetY - this.engine.player.y);
      if (distGoal <= stopRadius) {
        this.stopMovement();
        return true;
      }

      const wp = path[idx] || { x: targetX, y: targetY };
      const dx = wp.x - this.engine.player.x;
      const dy = wp.y - this.engine.player.y;
      if (Math.hypot(dx, dy) <= 0.4 && idx < path.length - 1) {
        idx += 1;
        continue;
      }

      this.engine.clearHeldKeys();
      if (Math.abs(dx) > 0.16) this.engine.handleKeyDown(dx > 0 ? 'd' : 'a');
      if (Math.abs(dy) > 0.16) this.engine.handleKeyDown(dy > 0 ? 's' : 'w');

      this.step(0.05, 0.05);
    }
    this.stopMovement();
    return Math.hypot(targetX - this.engine.player.x, targetY - this.engine.player.y) <= stopRadius + 0.6;
  }

  public travelToZone(targetZone: ZoneId): boolean {
    if (this.engine.player.zone === targetZone) return true;

    const hop = (from: ZoneId, to: ZoneId): boolean => {
      if (this.engine.player.zone === to) return true;
      const matches = WORLD_MAPS[from].portals.filter((p) => p.targetZone === to);
      if (matches.length === 0) return false;
      const portal = matches[Math.floor(matches.length / 2)];
      this.walkToPoint(portal.x, portal.y, 16, 0.35);
      // Step directly onto portal tile if slightly short
      if (this.engine.player.zone === from && Math.hypot(portal.x - this.engine.player.x, portal.y - this.engine.player.y) < 1.3) {
        const dx = portal.x - this.engine.player.x;
        const dy = portal.y - this.engine.player.y;
        this.engine.clearHeldKeys();
        if (Math.abs(dx) > 0.05) this.engine.handleKeyDown(dx > 0 ? 'd' : 'a');
        if (Math.abs(dy) > 0.05) this.engine.handleKeyDown(dy > 0 ? 's' : 'w');
        this.step(0.45, 0.05);
        this.stopMovement();
      }
      return this.engine.player.zone === to;
    };

    // Follow the real portal graph so nested districts (Plaza → Forest →
    // Battlefield, Mine → Lower Depths) are reachable.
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
    this.visitedZones.add(this.engine.player.zone);
    return this.engine.player.zone === targetZone;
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

  public attackNearestEnemy(maxEnemies = 2): number {
    let slainStart = this.engine.world.demonsSlainThisRun;
    let attempts = 0;
    while (this.engine.world.demonsSlainThisRun - slainStart < maxEnemies && attempts < 24) {
      attempts++;
      const zoneEnemies = this.engine.enemies.filter(
        (e) => e.zone === this.engine.player.zone && e.hp > 0
      );
      if (zoneEnemies.length === 0) break;
      zoneEnemies.sort(
        (a, b) =>
          Math.hypot(a.x - this.engine.player.x, a.y - this.engine.player.y) -
          Math.hypot(b.x - this.engine.player.x, b.y - this.engine.player.y)
      );
      const target = zoneEnemies[0];
      this.walkToPoint(target.x, target.y, 4, 1.15);
      for (let swing = 0; swing < 8 && target.hp > 0; swing++) {
        this.ensureRestored(6);
        this.faceTowards(target.x, target.y);
        this.engine.performPrimaryAction();
        this.step(0.22, 0.05);
      }
    }
    if (this.engine.world.demonsSlainThisRun > slainStart) {
      this.actions.push(`slainEnemies(${this.engine.world.demonsSlainThisRun - slainStart})`);
    }
    return this.engine.world.demonsSlainThisRun - slainStart;
  }

  public harvestDestructibles(kinds: string[], maxNodes = 3): number {
    let harvested = 0;
    for (let k = 0; k < maxNodes; k++) {
      const candidates = this.engine.destructibles.filter(
        (d) =>
          d.zone === this.engine.player.zone &&
          d.respawnDay === 0 &&
          kinds.some((prefix) => d.kind.startsWith(prefix))
      );
      if (candidates.length === 0) break;
      candidates.sort(
        (a, b) =>
          Math.hypot(a.x - this.engine.player.x, a.y - this.engine.player.y) -
          Math.hypot(b.x - this.engine.player.x, b.y - this.engine.player.y)
      );
      const node = candidates[0];
      this.walkToPoint(node.x, node.y, 6, 1.15);
      for (let s = 0; s < 10 && node.respawnDay === 0; s++) {
        this.ensureRestored(6);
        this.faceTowards(node.x, node.y);
        this.engine.performPrimaryAction();
        this.step(0.25, 0.05);
      }
      if (node.respawnDay !== 0) harvested += 1;
    }
    if (harvested > 0) this.actions.push(`harvested(${harvested})`);
    return harvested;
  }

  public claimReadyDailyContractsAndQuests() {
    for (const c of this.engine.getDailyGuildContracts()) {
      if (!c.claimed && c.ready) {
        if (this.engine.completeDailyContract(c.id)) {
          this.actions.push(`dailyContract:${c.id}`);
        }
      }
    }
    for (const npc of this.engine.npcs) {
      if (!npc.questCompleted && this.engine.completeNpcQuest(npc.id)) {
        this.actions.push(`npcQuest:${npc.id}`);
      }
      const opp = this.engine.getNPCOpportunity(npc.id);
      if (opp.opportunity && !opp.claimed) {
        if (this.engine.claimNPCOpportunity(npc.id)) {
          this.actions.push(`npcOpp:${npc.id}`);
        }
      }
    }
    for (const t of this.engine.getBoardTasksForProfession()) {
      if (
        !this.engine.world.completedTaskIds.includes(t.id) &&
        this.engine.world.phase >= t.minPhase &&
        this.engine.isTaskRequirementMet(t)
      ) {
        if (this.engine.completeTask(t.id)) {
          this.actions.push(`task:${t.id}`);
        }
      }
    }
  }
}

function runWorldAndScheduleAssertions(): BotAssertionResult[] {
  const results: BotAssertionResult[] = [];
  installMemoryStorageIfMissing();

  // 1. Maps & Portals Integrity
  const zoneIds = Object.keys(WORLD_MAPS) as ZoneId[];
  let brokenPortals = 0;
  for (const zid of zoneIds) {
    const map = WORLD_MAPS[zid];
    for (const p of map.portals) {
      const dest = WORLD_MAPS[p.targetZone];
      if (!dest) {
        brokenPortals++;
        continue;
      }
      const tile = dest.tiles[Math.round(p.targetY)]?.[Math.round(p.targetX)];
      if (!tile || tile === 'wall_stone' || tile === 'wall_wood' || tile === 'roof' || tile === 'mountain' || tile === 'water') {
        brokenPortals++;
      }
    }
  }
  results.push({
    name: `Maps & Portals Integrity (${zoneIds.length} Zones)`,
    passed: zoneIds.length >= 8 && brokenPortals === 0,
    details: `${zoneIds.length} zones verified, ${brokenPortals} invalid portal targets`,
  });

  // 2. Bestiary Weapon & Entry Validation (>= 50 monsters)
  let missingWeapons = 0;
  let invalidHabitats = 0;
  const miniBosses = BESTIARY_DEFS.filter((b) => b.isMiniBoss);
  const bosses = BESTIARY_DEFS.filter((b) => b.threatRank === 'Boss');
  for (const b of BESTIARY_DEFS) {
    for (const h of b.habitats) {
      if (!WORLD_MAPS[h]) invalidHabitats++;
    }
    for (const wId of b.weaknessWeapons) {
      const item = getItem(wId);
      if (item.id === 'unknown' || item.name === wId) missingWeapons++;
    }
  }
  results.push({
    name: `Bestiary Data Integrity (${BESTIARY_DEFS.length} Monsters, ${miniBosses.length} Mini-Bosses)`,
    passed:
      BESTIARY_DEFS.length >= 50 &&
      miniBosses.length >= 4 &&
      bosses.length >= 1 &&
      missingWeapons === 0 &&
      invalidHabitats === 0,
    details: `${BESTIARY_DEFS.length} species, ${miniBosses.length} Regional Mini-Bosses, ${missingWeapons} unresolved weapons, ${invalidHabitats} invalid habitats`,
  });

  // 3. NPC Routines, Walkability, Events & Weather Reactions (>= 24 Villagers)
  const engine = new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
  engine.startNewRun('hero', {
    name: 'WorldAudit',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#e11d48',
  });

  const morningTargets = NPCS.map((n) => resolveNPCScheduleEntry(n.id, 9, 1, 'clear', 'none', false).entry.zone);
  const nightTargets = NPCS.map((n) => resolveNPCScheduleEntry(n.id, 22, 1, 'clear', 'none', false).entry.zone);
  const rainShelterBob = resolveNPCScheduleEntry('bob', 13, 1, 'rain', 'none', false);
  const marketDayMaria = resolveNPCScheduleEntry('maria', 10, 1, 'clear', 'market_day', false);

  let npcZonesChanged = 0;
  for (let i = 0; i < NPCS.length; i++) {
    if (morningTargets[i] !== nightTargets[i]) npcZonesChanged++;
  }

  let missingHomes = 0;
  let unwalkableHomes = 0;
  let nightSleepers = 0;
  for (const npcDef of NPCS) {
    const home = getNPCHome(npcDef.id);
    if (!home) {
      missingHomes++;
      continue;
    }
    if (!engine.isPositionWalkable(home.zone, home.x, home.y)) unwalkableHomes++;
    if (resolveNPCScheduleEntry(npcDef.id, 23, 1, 'clear', 'none', false).entry.asleep) {
      nightSleepers++;
    }
  }
  // Deliberate night roles must stay awake: the watch and the tavern keeper.
  const nightDutyAwake = ['kael', 'corvus', 'lyra'].every(
    (id) => !resolveNPCScheduleEntry(id, 23, 1, 'clear', 'none', false).entry.asleep
  );
  const earlyBakerAwake = !resolveNPCScheduleEntry('nora', 3, 1, 'clear', 'none', false).entry.asleep;

  let unwalkableScheduleTiles = 0;
  for (const npcDef of NPCS) {
    for (const slot of npcDef.schedule) {
      if (!engine.isPositionWalkable(slot.zone, slot.x, slot.y)) unwalkableScheduleTiles++;
    }
    if (npcDef.calendarSchedules) {
      for (const slots of Object.values(npcDef.calendarSchedules)) {
        if (!slots) continue;
        for (const slot of slots) {
          if (!engine.isPositionWalkable(slot.zone, slot.x, slot.y)) unwalkableScheduleTiles++;
        }
      }
    }
  }

  // Advance simulation 20s at hour 12 to confirm live NPC commuting along BFS grids & banter
  engine.world.hour = 12;
  engine.advanceHours(1, false);
  for (let i = 0; i < 400; i++) engine.stepSimulation(0.05);

  results.push({
    name: `NPC Living World, Homes, Sleep & Schedules (${NPCS.length} Villagers)`,
    passed:
      NPCS.length >= 24 &&
      npcZonesChanged >= 12 &&
      missingHomes === 0 &&
      unwalkableHomes === 0 &&
      nightSleepers >= Math.ceil(NPCS.length * 0.6) &&
      nightDutyAwake &&
      earlyBakerAwake &&
      unwalkableScheduleTiles === 0 &&
      rainShelterBob.sourceLabel === 'Weather Shelter' &&
      marketDayMaria.entry.zone === 'market',
    details: `${NPCS.length} NPCs, ${npcZonesChanged} commute day->night, ${nightSleepers} asleep at 23:00, night watch/tavern awake=${nightDutyAwake}, ${unwalkableHomes} unwalkable homes, ${unwalkableScheduleTiles} unwalkable destinations`,
  });

  // 4. Phase 3 Plague & Phase 4 Crimson Eclipse World States + Mini-Bosses
  engine.world.day = 185;
  engine.sleepUntilMorning(); // Enters Phase 3
  const phase3Reached = engine.world.phase === 3;
  // Trigger plague sample if deterministic day didn't pick victim yet
  if (engine.npcs.every((n) => n.status !== 'sick')) {
    engine.npcs[2].status = 'sick';
    engine.world.plagueActiveCount = 1;
  }
  const sickVictim = engine.npcs.find((n) => n.status === 'sick')!;
  engine.addItem('plague_panacea', 1);
  const cureRes = engine.cureOrTreatNpc(sickVictim.id);

  engine.world.day = 275;
  engine.sleepUntilMorning(); // Enters Phase 4 Crimson Eclipse
  const phase4Reached = engine.world.phase === 4;
  const activeMiniBossCount = engine.enemies.filter((e) => e.isMiniBoss && e.hp > 0).length;

  results.push({
    name: 'Phase 3 Plague/Cure & Phase 4 Crimson Eclipse',
    passed:
      phase3Reached &&
      phase4Reached &&
      cureRes.ok &&
      cureRes.curedPlague &&
      sickVictim.status === 'alive' &&
      activeMiniBossCount >= 4,
    details: `Phase3=${phase3Reached}, PlagueCured=${cureRes.curedPlague}, Phase4=${phase4Reached}, MiniBosses=${activeMiniBossCount}`,
  });

  // 5. All 16 Job Climaxes & United 16 Voices Evaluation
  let climaxEvalOk = 0;
  for (const p of PROFESSIONS) {
    const def = JOB_CLIMAXES[p.id];
    const evalRes = evaluateJobClimax(p.id, {
      player: engine.player,
      world: engine.world,
      legacy: engine.legacy,
      sickNpcCount: 0,
    });
    if (def && evalRes.requirements.length >= 3) climaxEvalOk++;
  }
  // Satisfy Hero Climax conditions and verify persistent United 16 Voices anchoring
  engine.player.skills.combat.level = 5;
  engine.world.demonsSlainThisRun = 10;
  engine.world.demonKingDefeated = true;
  const climaxAttempt = engine.attemptJobClimax();
  const unitedVoicesCount = (engine.legacy.completedJobClimaxes || []).length;

  results.push({
    name: 'All 16 Profession War Climaxes & United Voices Synergy',
    passed: climaxEvalOk === 16 && climaxAttempt.ok && unitedVoicesCount >= 1,
    details: `${climaxEvalOk}/16 climaxes evaluated, attempt=${climaxAttempt.ok}, United Voices=${unitedVoicesCount}/16`,
  });

  return results;
}

function runSingleJobBot(profId: ProfessionId): JobBotReport {
  const startedAt = Date.now();
  const prof = PROFESSIONS.find((p) => p.id === profId)!;
  const driver = new HeadlessBotDriver();
  driver.start(profId);
  const e = driver.engine;
  const failures: string[] = [];

  // Assert spawn walkability
  if (!e.isPositionWalkable(e.player.zone, e.player.x, e.player.y)) {
    failures.push(`Unwalkable spawn in ${e.player.zone} (${e.player.x}, ${e.player.y})`);
  }

  // Guarantee player can use signature skill & complete quests cleanly
  switch (profId) {
    case 'hero':
    case 'soldier': {
      if (profId === 'soldier') {
        e.player.gold += 80;
        const rec = e.recruitSquadMember('shieldbearer');
        const form = e.setSoldierFormation('wedge');
        const ord = e.issueSoldierOrder('hold_perimeter');
        if (!rec.ok || !form.ok || !ord.ok) {
          failures.push(`Soldier tactical squad actions failed: rec=${rec.ok}, form=${form.ok}, ord=${ord.ok}`);
        } else {
          driver.actions.push('soldierSquadCommand');
        }
      }
      driver.travelToZone('forest');
      driver.attackNearestEnemy(2);
      e.activateCheatSkill();
      driver.actions.push('signatureSkill');
      driver.travelToZone('plaza');
      driver.walkToPoint(15, 10, 6, 1.5);
      // The Frontier Gate must stay sealed before the final act (Day 271+).
      driver.travelToZone('battlefield');
      driver.walkToPoint(34.2, 13, 16, 0.55);
      e.performPrimaryAction();
      if (e.enemies.some((x) => x.kind === 'demon_king')) {
        failures.push('Malakor spawned before the Crimson Eclipse (early Demon Gate access)');
      }
      // In Phase 4 the same interaction must release and record the Demon King.
      e.world.day = 271;
      e.world.phase = 4;
      e.performPrimaryAction();
      const malakor = e.enemies.find((x) => x.kind === 'demon_king');
      if (!malakor) {
        failures.push(
          `Malakor failed to spawn at Demon Frontier Gate in Phase 4 (zone=${e.player.zone}, x=${e.player.x.toFixed(2)}, y=${e.player.y.toFixed(2)}, hp=${e.player.hp}, ended=${e.world.runEnded})`
        );
      } else {
        if ((malakor.bossPhase || 0) < 1) failures.push('Malakor missing bossPhase telemetry');
        driver.walkToPoint(malakor.x, malakor.y, 4, 1.25);
        driver.faceTowards(malakor.x, malakor.y);
        e.performPrimaryAction();
        driver.step(0.25);
        if (!e.legacy.bestiary?.demon_king) failures.push('Malakor did not log into Bestiary');
      }
      break;
    }

    case 'rogue': {
      e.activateCheatSkill();
      if (!e.player.isStealthed) failures.push('Rogue Veil of Cracks did not activate stealth');
      driver.actions.push('stealthActivated');
      e.activateCheatSkill(); // Free toggle off
      if (e.player.isStealthed) failures.push('Rogue un-stealth toggle failed');
      driver.travelToZone('plaza');
      driver.harvestDestructibles(['crate'], 1);
      driver.travelToZone('forest');
      driver.attackNearestEnemy(1);
      break;
    }

    case 'lumberjack': {
      driver.harvestDestructibles(['tree'], 2);
      e.activateCheatSkill();
      driver.actions.push('heartwoodStrike');
      driver.walkToPoint(20, 17, 6, 1.5);
      e.performPrimaryAction(); // Commune at Heartwood Shrine
      driver.actions.push('forestShrine');
      driver.travelToZone('plaza');
      break;
    }

    case 'miner': {
      driver.harvestDestructibles(['ore'], 2);
      e.activateCheatSkill();
      driver.actions.push('seismicSense');
      driver.walkToPoint(15, 3, 6, 1.5);
      e.performPrimaryAction(); // Ward Abyssal Seal
      driver.actions.push('abyssSealWard');
      // The Abyssal Mine must be a real dungeon on foot: descend a floor and
      // climb back out through the portal graph, not a fast-travel shortcut.
      if (!e.world.discoveredZones.includes('mine')) driver.travelToZone('mine');
      const beforeDepth = e.getMineDungeonSummary().depth;
      if (!driver.travelToZone('mine_2')) {
        failures.push('Miner could not descend from the Upper Drift into the Collapsed Galleries');
      } else {
        const descended = e.getMineDungeonSummary();
        if (descended.depth !== 2 || descended.maxDepthReached < 2) {
          failures.push(`Dungeon depth not recorded on descent: depth=${descended.depth}`);
        }
        if (!e.destructibles.some((n) => n.zone === 'mine_2' && n.kind.startsWith('ore'))) {
          failures.push('Collapsed Galleries have no ore to mine');
        }
        if (!driver.travelToZone('mine')) {
          failures.push('Miner could not climb back out of the Collapsed Galleries');
        } else if (e.getMineDungeonSummary().depth !== 1) {
          failures.push('Returning to the Upper Drift did not reset expedition depth');
        }
        if (beforeDepth > 2) failures.push('Expedition depth regressed oddly before the descent');
      }
      driver.actions.push('mineDungeonDescent');
      driver.travelToZone('plaza');
      break;
    }

    case 'farmer': {
      // Water existing crops, plant empty plot, accelerate with signature skill, sleep days, harvest!
      const plot = e.crops.find((c) => !c.cropType) || e.crops[0];
      driver.walkToPoint(plot.x, plot.y, 6, 1.0);
      e.performPrimaryAction();
      e.activateCheatSkill();
      driver.actions.push('fertileBlessing');
      for (let d = 0; d < 4; d++) {
        e.sleepUntilMorning();
        e.activateCheatSkill();
      }
      const mature = e.crops.find((c) => c.stage >= 3);
      if (mature) {
        driver.walkToPoint(mature.x, mature.y, 6, 1.0);
        e.performPrimaryAction();
        driver.actions.push('harvestedCrop');
      } else {
        failures.push('No crop reached mature stage after Fertile Blessing + sleep cycle');
      }
      driver.travelToZone('plaza');
      break;
    }

    case 'fisher': {
      driver.walkToPoint(17, 22, 6, 1.5);
      e.activateCheatSkill();
      driver.actions.push('tidalCallAtPier');
      if (e.getItemCount('river_fish') < 2) {
        failures.push('Fisher Tidal Call at pier did not yield 2 Silver Perch');
      }
      driver.travelToZone('forest');
      driver.walkToPoint(16, 18, 8, 1.8);
      break;
    }

    case 'blacksmith': {
      driver.travelToZone('mine');
      driver.harvestDestructibles(['ore'], 2);
      driver.travelToZone('smithy');
      e.activateCheatSkill();
      if (!e.world.forgeOverdriveActive) failures.push('Blacksmith Appraisal Eye failed to activate forgeOverdriveActive');
      driver.actions.push('appraisalEye');
      driver.walkToPoint(11, 10, 6, 1.5);
      e.performPrimaryAction(); // Should open SMITHY_FORGE
      break;
    }

    case 'mage': {
      driver.harvestDestructibles(['crystal'], 2);
      e.activateCheatSkill();
      driver.actions.push('arcaneClarity');
      driver.travelToZone('forest');
      driver.attackNearestEnemy(1);
      driver.travelToZone('tower');
      driver.walkToPoint(22, 9, 6, 1.5);
      e.performPrimaryAction(); // MAGE_GRIMOIRE
      break;
    }

    case 'cultivator': {
      driver.walkToPoint(7, 7, 5, 1.5);
      e.activateCheatSkill();
      driver.actions.push('daoistStillness');
      e.performPrimaryAction(); // CULTIVATOR_SHRINE
      driver.travelToZone('forest');
      driver.attackNearestEnemy(1);
      break;
    }

    case 'alchemist': {
      driver.travelToZone('forest');
      driver.harvestDestructibles(['herb'], 2);
      e.activateCheatSkill(); // Instant Diagnosis (0 STA)
      driver.actions.push('instantDiagnosis');
      driver.travelToZone('market');
      driver.walkToPoint(6, 16, 6, 1.5);
      e.performPrimaryAction(); // ALCHEMY_LAB
      break;
    }

    case 'cook': {
      e.activateCheatSkill(); // Divine Flavor
      driver.actions.push('divineFlavor');
      driver.walkToPoint(24, 15, 5, 1.5);
      e.performPrimaryAction(); // COOKING_HEARTH
      driver.travelToZone('farm');
      const mature = e.crops.find((c) => c.stage >= 2);
      if (mature) driver.walkToPoint(mature.x, mature.y, 5, 1.2);
      driver.travelToZone('plaza');
      break;
    }

    case 'tailor': {
      const defBefore =
        (getItem(e.player.equippedOutfitId).defenseBonus || 0) + (e.player.activeBuff?.defenseBonus || 0);
      e.activateCheatSkill(); // Dancing Needle (+10 DEF)
      driver.actions.push('dancingNeedle');
      const defAfter =
        (getItem(e.player.equippedOutfitId).defenseBonus || 0) + (e.player.activeBuff?.defenseBonus || 0);
      if (defAfter < defBefore + 10) {
        failures.push(`Tailor Dancing Needle expected >= +10 DEF, got ${defAfter - defBefore}`);
      }
      driver.walkToPoint(23, 16, 5, 1.5);
      e.performPrimaryAction(); // TAILOR_LOOM
      driver.travelToZone('plaza');
      driver.harvestDestructibles(['crate'], 1);
      break;
    }

    case 'merchant': {
      e.activateCheatSkill(); // Golden Ledger (+25% Sell)
      driver.actions.push('goldenLedger');
      const { sellMult } = e.getEffectiveMarketMultiplier();
      if (sellMult <= e.world.marketMultiplier) {
        failures.push('Merchant Golden Ledger did not raise effective sell multiplier');
      }
      driver.walkToPoint(14, 7, 5, 1.5);
      e.performPrimaryAction(); // MERCHANT_LEDGER
      driver.travelToZone('plaza');
      break;
    }

    case 'bard': {
      e.activateCheatSkill();
      driver.actions.push('balladOfMemory');
      driver.walkToPoint(5, 15, 5, 1.5);
      e.performPrimaryAction(); // BARD_CHRONICLE
      // Meet two NPCs in Plaza & collect testimonies + opportunities
      driver.travelToZone('plaza');
      for (const npc of e.npcs.slice(0, 3)) {
        if (!npc.testimonyCollected) {
          npc.testimonyCollected = true;
          e.world.testimoniesCollected.push(`${npc.id}: verified testimony`);
          e.grantSkillXp('lore', 20);
        }
      }
      break;
    }

    case 'noble': {
      e.activateCheatSkill();
      driver.actions.push('sovereignDecree');
      driver.walkToPoint(7, 20, 6, 1.5);
      e.performPrimaryAction(); // NOBLE_DECREE
      // Spend focus + gold via Decree rules & also visit Kael banner + Smithy inspection
      driver.walkToPoint(28, 20, 6, 1.5);
      e.performPrimaryAction(); // ARMY_SUPPLY
      driver.travelToZone('smithy');
      break;
    }
  }

  // Common checks for every profession: claim NPC opportunities, Daily Guild Commissions, and Task Board
  driver.claimReadyDailyContractsAndQuests();

  // Grant 1 small exploration reward to verify Quest XP leveling & skill cap alignment if no contract finished yet
  if (e.player.level === 1 && e.player.questXp === 0) {
    e.grantQuestXp(100, 'Bot Guild Calibration');
  } else {
    e.grantQuestXp(50, 'Bot Milestone Check');
  }
  e.grantSkillXp(prof.primarySkill, 55);

  // Verify Rest + Day Cycle + Weather progression
  driver.ensureRestored(30);
  const dayBefore = e.world.day;
  e.sleepUntilMorning();
  if (e.world.day <= dayBefore) {
    failures.push('sleepUntilMorning failed to advance calendar day');
  }

  // Numerical sanity invariants
  const numericFields = [
    e.player.hp,
    e.player.stamina,
    e.player.fatigue,
    e.player.focus,
    e.player.gold,
    e.player.level,
    e.world.demonThreat,
    e.world.villageMorale,
  ];
  if (numericFields.some((v) => !Number.isFinite(v))) {
    failures.push('NaN or non-finite runtime state detected');
  }

  const primarySkillLv = e.player.skills[prof.primarySkill].level;
  const bonusMap = computeAggregateLegacyBonuses(e.legacy).bonusSkillLevels as Partial<Record<string, number>>;
  const maxAllowed = e.player.level + (bonusMap[prof.primarySkill] || 0);
  if (primarySkillLv > maxAllowed) {
    failures.push(`Skill cap violated: ${prof.primarySkill} Lv.${primarySkillLv} > cap ${maxAllowed}`);
  }
  if (driver.visitedZones.size < 2 && profId !== 'cultivator' && profId !== 'miner') {
    failures.push(`Expected portal travel across >=2 zones, visited only: ${Array.from(driver.visitedZones).join(',')}`);
  }

  return {
    professionId: profId,
    professionName: prof.name,
    passed: failures.length === 0,
    durationMs: Date.now() - startedAt,
    endDay: e.world.day,
    playerLevel: e.player.level,
    primarySkill: prof.primarySkill,
    primarySkillLevel: primarySkillLv,
    gold: e.player.gold,
    demonsSlain: e.world.demonsSlainThisRun,
    questsCompleted: e.player.questsCompletedCount,
    bestiaryDiscovered: Object.keys(e.legacy.bestiary || {}).length,
    zonesVisited: Array.from(driver.visitedZones),
    actionsExecuted: driver.actions,
    failures,
  };
}

function runLegacyCrossRunTest(): BotAssertionResult {
  installMemoryStorageIfMissing();
  resetLegacy();

  const engine = new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });

  engine.startNewRun('blacksmith', {
    name: 'LegacyTester',
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#ea580c',
  });
  engine.grantQuestXp(300, 'Master Forge Milestone');
  engine.grantSkillXp('smithing', 300);
  engine.addItem('demon_slayer', 1);
  engine.equipItem('demon_slayer');
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Forged a legacy weapon for the next generation.');

  const legacyBonuses = computeAggregateLegacyBonuses(engine.legacy);
  const nextEngine = new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
  nextEngine.startNewRun('hero', {
    name: 'HeirHero',
    skinColor: '#f1c27d',
    hairColor: '#e11d48',
    hairStyle: 'short',
    cloakColor: '#e11d48',
  });

  const inheritedBlade = nextEngine.getItemCount('demon_slayer') > 0;
  const perkUnlocked = legacyBonuses.bonusAttack >= 2 && legacyBonuses.unlockedCount >= 1;
  const passed =
    engine.legacy.runsCompleted === 1 &&
    inheritedBlade &&
    perkUnlocked &&
    nextEngine.player.equippedWeaponId === 'demon_slayer';

  resetLegacy();
  return {
    name: 'Cross-Run Legacy & Perk Inheritance',
    passed,
    details: passed
      ? `Inherited ${nextEngine.player.equippedWeaponId}, +${legacyBonuses.bonusAttack} ATK perk active on Heir`
      : `Inheritance check failed (runs=${engine.legacy.runsCompleted}, weapon=${nextEngine.player.equippedWeaponId}, atkBonus=${legacyBonuses.bonusAttack})`,
  };
}

/**
 * Multi-life checks for the P0 legacy continuity rules: human fates, negative
 * outcomes, pact/defeat pathways, knowledge/craft/economy legacies and the
 * final-act Demon Gate window.
 */
function runLegacyContinuityChecks(): BotAssertionResult[] {
  const results: BotAssertionResult[] = [];
  const makeEngine = () => {
    installMemoryStorageIfMissing();
    return new GameEngine({
      onHudUpdate: () => {},
      onOpenPanel: () => {},
      onRunEnded: () => {},
    });
  };
  const appearance = (name: string) => ({
    name,
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short' as const,
    cloakColor: '#0ea5e9',
  });

  // 1. NPC fates and relationships survive the next life.
  resetLegacy();
  let engine = makeEngine();
  engine.startNewRun('hero', appearance('FateKeeper'));
  const bob = engine.npcs.find((n) => n.id === 'bob')!;
  bob.status = 'dead';
  bob.trust = 77;
  bob.testimonyCollected = true;
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Saved the town, but Bob never returned.');
  engine = makeEngine();
  engine.startNewRun('farmer', appearance('HeirFarmer'));
  const bobNext = engine.npcs.find((n) => n.id === 'bob')!;
  const npcPassed =
    bobNext.status === 'dead' && bobNext.trust === 77 && bobNext.testimonyCollected;
  results.push({
    name: 'NPC Continuity',
    passed: npcPassed,
    details: npcPassed
      ? 'Bob stayed dead with trust 77 and his recorded testimony after the profession change.'
      : `NPC state reset (status=${bobNext.status}, trust=${bobNext.trust}, testimony=${bobNext.testimonyCollected})`,
  });

  // 1b. An interrupted multi-step NPC quest resumes in the next life and a
  // completed quest never pays its rewards again.
  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('hero', appearance('QuestInterrupted'));
  engine.addItem('coal', 1);
  const questStarted = engine.completeNpcQuest('bob');
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Bob asked for one more delivery.');

  engine = makeEngine();
  engine.startNewRun('farmer', appearance('QuestResumed'));
  const bobResumed = engine.npcs.find((n) => n.id === 'bob')!;
  const questRestored =
    questStarted && bobResumed.questStep === 1 && !bobResumed.questCompleted;
  engine.addItem('herbal_tonic', 1);
  const questFinished = engine.completeNpcQuest('bob');
  const questCompleted = bobResumed.questCompleted && bobResumed.questStep === 2;
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Bob arc finished in the second life.');

  engine = makeEngine();
  engine.startNewRun('cook', appearance('QuestNoDouble'));
  const bobDone = engine.npcs.find((n) => n.id === 'bob')!;
  const goldBefore = engine.player.gold;
  const noReplay =
    engine.completeNpcQuest('bob') === false &&
    engine.player.gold === goldBefore &&
    bobDone.questCompleted &&
    bobDone.questStep === 2;
  const questPassed = questRestored && questFinished && questCompleted && noReplay;
  results.push({
    name: 'NPC Quest Progress Continuity',
    passed: questPassed,
    details: questPassed
      ? 'Bob resumed at step 2 after the profession change, completed once, and paid no duplicate reward.'
      : `restored=${questRestored}, finished=${questFinished}, completed=${questCompleted}, noReplay=${noReplay}`,
  });

  // 2. Negative world outcomes carry forward; best-ever peaks stay separate.
  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('hero', appearance('BoomYears'));
  engine.world.foodReserves = 90;
  engine.world.armySupplies = 80;
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Granaries and garrison overflowed.');
  engine = makeEngine();
  engine.startNewRun('farmer', appearance('LeanYears'));
  engine.world.foodReserves = 0;
  engine.world.armySupplies = 4;
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Survived, but the granaries and garrison were stripped.');
  engine = makeEngine();
  engine.startNewRun('cook', appearance('Aftermath'));
  const negativePassed =
    engine.world.foodReserves === 0 &&
    engine.world.armySupplies < 20 &&
    (engine.legacy.peakFoodReserves || 0) === 90 &&
    (engine.legacy.peakArmyReadiness || 0) === 80;
  results.push({
    name: 'Negative Legacy Outcomes',
    passed: negativePassed,
    details: negativePassed
      ? 'A stripped run left 0 food and low readiness while best-ever 90/80 stayed on record.'
      : `Carried food=${engine.world.foodReserves}, army=${engine.world.armySupplies}, peaks=${engine.legacy.peakFoodReserves}/${engine.legacy.peakArmyReadiness}`,
  });

  // 3. Noble envoy pact records once, persists, and is not a completed arc.
  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('noble', appearance('Pactmaker'));
  engine.player.gold = 600;
  const firstPact = engine.payDemonTribute();
  const secondPact = engine.payDemonTribute();
  const pactPassed =
    firstPact.ok &&
    !secondPact.ok &&
    engine.world.runEnded &&
    engine.world.endingType === 'PACT' &&
    engine.legacy.nobleBribedDemon &&
    engine.legacy.runsCompleted === 1 &&
    engine.legacy.fallenRuns === 1 &&
    !engine.legacy.completedProfessions.includes('noble') &&
    engine.legacy.records.length === 1;
  results.push({
    name: 'Noble Pact Persistence',
    passed: pactPassed,
    details: pactPassed
      ? 'Pact registered exactly once with the flag saved and the run not counted as a completed arc.'
      : `pact ok=${firstPact.ok}, repeat=${secondPact.ok}, runs=${engine.legacy.runsCompleted}, records=${engine.legacy.records.length}, completed=${engine.legacy.completedProfessions.join(',')}`,
  });

  // 4. Mage knowledge reaches a later Hero.
  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('mage', appearance('Spellwright'));
  engine.player.discoveredSpells.push('Chrono Seal');
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Left a grimoire of sealed hours behind.');
  engine = makeEngine();
  engine.startNewRun('hero', appearance('HeirOfHours'));
  const heroBaseFocus = PROFESSIONS.find((p) => p.id === 'hero')!.baseStats.maxFocus;
  const magePassed =
    engine.player.discoveredSpells.includes('Chrono Seal') &&
    engine.player.maxFocus >= heroBaseFocus + 6;
  results.push({
    name: 'Mage Spell Legacy',
    passed: magePassed,
    details: magePassed
      ? `Hero inherited Chrono Seal and +${engine.player.maxFocus - heroBaseFocus} Focus.`
      : `Spells=${engine.player.discoveredSpells.join(',')}, focus=${engine.player.maxFocus}`,
  });

  // 5. Cook traditions, Tailor mantle and Merchant capital reach later lives.
  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('cook', appearance('Feastkeeper'));
  engine.recordCookedDish('war_feast');
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Instituted the War Banquet tradition.');
  engine = makeEngine();
  engine.startNewRun('tailor', appearance('Mantleweaver'));
  engine.recordTailorMantle();
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Wove an Unbroken Mantle.');
  engine = makeEngine();
  engine.startNewRun('merchant', appearance('Coinwright'));
  engine.player.gold = 400;
  engine.commitVictoryLegacy('VICTORY_SURVIVOR', 'Left the house a fortune.');
  const capital = engine.legacy.merchantCapital;
  engine = makeEngine();
  engine.startNewRun('soldier', appearance('FedSoldier'));
  const inheritedFeast = engine.getItemCount('war_feast') > 0;
  engine = makeEngine();
  engine.startNewRun('hero', appearance('MantledHero'));
  const inheritedMantle =
    engine.getItemCount('unbroken_mantle') > 0 &&
    engine.player.equippedOutfitId === 'unbroken_mantle';
  const craftPassed = inheritedFeast && inheritedMantle && capital === 200;
  results.push({
    name: 'Craft & Economy Legacies',
    passed: craftPassed,
    details: craftPassed
      ? 'War Feast reached the Soldier, the Mantle clothed the Hero, and 200g capital was inherited.'
      : `feast=${inheritedFeast}, mantle=${inheritedMantle}, capital=${capital}`,
  });

  // 6. Defeat records its legacy without counting as a completed profession arc.
  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('hero', appearance('FallenOne'));
  engine.world.day = 120;
  engine.world.phase = 2;
  engine.world.foodReserves = 5;
  engine.world.armySupplies = 9;
  engine.endRunInDefeat('Fell holding the eastern wall.');
  const defeatPassed =
    engine.legacy.fallenRuns === 1 &&
    !engine.legacy.completedProfessions.includes('hero') &&
    engine.legacy.foodReserves === 5 &&
    engine.legacy.armyReadiness === 9 &&
    engine.legacy.heroFellEarly;
  results.push({
    name: 'Defeat Legacy',
    passed: defeatPassed,
    details: defeatPassed
      ? 'Defeat carried food/readiness, set the tragic echo, and stayed out of completed professions.'
      : `fallen=${engine.legacy.fallenRuns}, completed=${engine.legacy.completedProfessions.join(',')}, food=${engine.legacy.foodReserves}`,
  });

  // 7. The Demon Gate only opens in the final act.
  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('hero', appearance('Gatewatcher'));
  const sealedEarly = !engine.canConfrontDemonGate().allowed;
  engine.confrontDemonGate();
  const noEarlyBoss = !engine.enemies.some((e) => e.kind === 'demon_king');
  engine.world.day = 271;
  engine.world.phase = 4;
  const openLate = engine.canConfrontDemonGate().allowed;
  engine.confrontDemonGate();
  const lateBoss = engine.enemies.some((e) => e.kind === 'demon_king');
  const gatePassed = sealedEarly && noEarlyBoss && openLate && lateBoss;
  results.push({
    name: 'Demon Gate Gating',
    passed: gatePassed,
    details: gatePassed
      ? 'Gate stayed sealed before Day 271 and released Malakor in Phase 4.'
      : `sealedEarly=${sealedEarly}, earlyBoss=${!noEarlyBoss}, openLate=${openLate}, lateBoss=${lateBoss}`,
  });

  resetLegacy();
  return results;
}

/**
 * #15 / #11 checks: every profession must have a distinct loop, a specialist
 * efficiency rule, and its own reachable victory and defeat ending.
 */
function runProfessionIdentityAndEndingChecks(): BotAssertionResult[] {
  const results: BotAssertionResult[] = [];
  const makeEngine = () => {
    installMemoryStorageIfMissing();
    return new GameEngine({
      onHudUpdate: () => {},
      onOpenPanel: () => {},
      onRunEnded: () => {},
    });
  };
  const appearance = (name: string) => ({
    name,
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short' as const,
    cloakColor: '#0ea5e9',
  });

  // 1. Identity table is complete and every loop/signature decision is distinct.
  const identities = PROFESSIONS.map((p) => PROFESSION_IDENTITIES[p.id]);
  const loops = new Set(identities.map((i) => i.coreLoop));
  const decisions = new Set(identities.map((i) => i.signatureDecision));
  const identityComplete =
    identities.every((i) => Boolean(i.coreLoop && i.signatureDecision && i.signatureEdge)) &&
    loops.size === PROFESSIONS.length &&
    decisions.size === PROFESSIONS.length;
  results.push({
    name: 'Profession Identity Table',
    passed: identityComplete,
    details: identityComplete
      ? `${identities.length} professions each own a unique core loop, signature decision and implemented edge.`
      : `loops=${loops.size}, decisions=${decisions.size}, entries=${identities.length}`,
  });

  // 2. Specialization: own trade trains faster than cross-training, per profession.
  const specialists: string[] = [];
  for (const p of PROFESSIONS) {
    resetLegacy();
    const e = makeEngine();
    e.startNewRun(p.id, appearance(`Specialist-${p.id}`));
    const primary = p.primarySkill;
    const other = primary === 'fishing' ? 'mining' : 'fishing';
    e.grantSkillXp(primary, 8);
    e.grantSkillXp(other, 8);
    const primaryXp = e.player.skills[primary].xp;
    const otherXp = e.player.skills[other].xp;
    const multiplierOk = getSpecializationXpMultiplier(p.id, primary) === 1.5;
    if (!(primaryXp > otherXp && multiplierOk)) {
      specialists.push(`${p.id}: primary ${primaryXp} vs other ${otherXp}`);
    }
  }
  results.push({
    name: 'Specialist Efficiency',
    passed: specialists.length === 0,
    details:
      specialists.length === 0
        ? 'All 16 professions earn more XP in their own trade than in cross-training.'
        : `Specialization failed for ${specialists.join('; ')}`,
  });

  // 3. Ending table: 16 distinct victory and defeat titles.
  const victoryTitles = new Set(PROFESSIONS.map((p) => PROFESSION_ENDINGS[p.id].victoryTitle));
  const defeatTitles = new Set(PROFESSIONS.map((p) => PROFESSION_ENDINGS[p.id].defeatTitle));
  const endingsComplete =
    victoryTitles.size === PROFESSIONS.length &&
    defeatTitles.size === PROFESSIONS.length &&
    PROFESSIONS.every((p) => PROFESSION_ENDINGS[p.id].victoryTitle !== PROFESSION_ENDINGS[p.id].defeatTitle);
  results.push({
    name: 'Profession Ending Table',
    passed: endingsComplete,
    details: endingsComplete
      ? 'All 16 professions have unique victory and defeat resolutions.'
      : `victoryTitles=${victoryTitles.size}, defeatTitles=${defeatTitles.size}`,
  });

  // 4. Every ending condition is satisfiable by real run state, and false when nothing was done.
  resetLegacy();
  const achieved = makeEngine();
  achieved.startNewRun('hero', appearance('AllAchievements'));
  for (const skill of Object.keys(achieved.player.skills) as (keyof typeof achieved.player.skills)[]) {
    achieved.player.skills[skill].level = 10;
  }
  achieved.player.discoveredSpells = ['Fire Spark', 'Thunderbolt Arc', 'Bastion Heal', 'Chrono Seal'];
  achieved.player.qiStage = 8;
  achieved.player.gold = 900;
  achieved.player.trauma = 10;
  achieved.player.inventory.push(
    { id: 'demon_slayer', qty: 1 },
    { id: 'unbroken_mantle', qty: 1 },
    { id: 'war_feast', qty: 1 },
    { id: 'sleepless_fish', qty: 1 },
    { id: 'spirit_wood', qty: 3 }
  );
  achieved.world.foodReserves = 100;
  achieved.world.armySupplies = 90;
  achieved.world.villageMorale = 90;
  achieved.world.demonsSlainThisRun = 20;
  achieved.world.demonKingDefeated = true;
  achieved.world.secretsFound = ['a', 'b', 'c', 'd'];
  achieved.world.plagueCuredThisRun = true;
  achieved.world.patientsHealed = 3;
  achieved.world.cookedDishes = ['war_feast'];
  achieved.world.mantleWovenThisRun = true;
  achieved.world.fishRelicFoundThisRun = true;
  achieved.world.forestPactMadeThisRun = true;
  achieved.world.chronicleWritten = 'raw_truth';
  achieved.world.testimoniesCollected = ['one', 'two', 'three'];
  achieved.world.decreesResolved = 4;
  achieved.world.demonThreat = 10;
  achieved.legacy.abyssSealed = true;
  achieved.legacy.forgedWeaponId = 'ultima_esperanza';
  achieved.legacy.cookTraditions = ['war_feast'];
  achieved.legacy.tailorMantles = 1;
  achieved.legacy.plagueCured = true;
  achieved.legacy.fishRelicFound = true;
  achieved.legacy.forestPactMade = true;
  achieved.world.day = 365;
  achieved.world.phase = 4;
  const achievedCtx = {
    player: achieved.player,
    world: achieved.world,
    legacy: achieved.legacy,
    sickNpcCount: 0,
  };

  resetLegacy();
  const untouched = makeEngine();
  untouched.startNewRun('hero', appearance('NoAchievements'));
  const untouchedCtx = {
    player: untouched.player,
    world: untouched.world,
    legacy: untouched.legacy,
    sickNpcCount: 0,
  };

  const unreachable = PROFESSIONS.filter((p) => !evaluateProfessionEnding(p.id, achievedCtx).victory).map(
    (p) => p.id
  );
  const falsePositives = PROFESSIONS.filter((p) => evaluateProfessionEnding(p.id, untouchedCtx).victory).map(
    (p) => p.id
  );
  results.push({
    name: 'Ending Conditions Reachable',
    passed: unreachable.length === 0 && falsePositives.length === 0,
    details:
      unreachable.length === 0 && falsePositives.length === 0
        ? 'All 16 victory conditions trigger on real run state and stay closed on an untouched run.'
        : `unreachable=[${unreachable.join(',')}], falsePositives=[${falsePositives.join(',')}]`,
  });

  // 5. The engine wiring selects the profession title for victory and defeat.
  resetLegacy();
  let engine = makeEngine();
  engine.startNewRun('farmer', appearance('HarvestJudge'));
  engine.world.foodReserves = 90;
  engine.world.armySupplies = 80;
  engine.player.skills.farming.level = 4;
  engine.world.day = 365;
  engine.world.phase = 4;
  engine.resolveCampaignEnding();
  const farmerVictory =
    engine.world.endingType === 'VICTORY_SURVIVOR' &&
    engine.world.endingTitle === PROFESSION_ENDINGS.farmer.victoryTitle &&
    engine.legacy.records[0]?.endingTitle === PROFESSION_ENDINGS.farmer.victoryTitle &&
    engine.legacy.completedProfessions.includes('farmer');

  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('farmer', appearance('HungryJudge'));
  engine.world.foodReserves = 10;
  engine.world.armySupplies = 30;
  engine.world.villageMorale = 40;
  engine.player.skills.farming.level = 2;
  engine.world.day = 365;
  engine.world.phase = 4;
  engine.resolveCampaignEnding();
  const farmerDefeat =
    engine.world.endingType === 'FALLEN' &&
    engine.world.endingTitle === PROFESSION_ENDINGS.farmer.defeatTitle &&
    engine.legacy.records[0]?.endingTitle === PROFESSION_ENDINGS.farmer.defeatTitle &&
    !engine.legacy.completedProfessions.includes('farmer');

  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('mage', appearance('RuneJudge'));
  engine.player.discoveredSpells = ['Fire Spark', 'Thunderbolt Arc', 'Chrono Seal'];
  engine.player.skills.arcana.level = 4;
  engine.world.foodReserves = 70;
  engine.world.armySupplies = 60;
  engine.world.villageMorale = 70;
  engine.world.day = 365;
  engine.world.phase = 4;
  engine.resolveCampaignEnding();
  const mageVictory =
    engine.world.endingType === 'VICTORY_SURVIVOR' &&
    engine.legacy.records[0]?.endingTitle === PROFESSION_ENDINGS.mage.victoryTitle;

  const wiringPassed = farmerVictory && farmerDefeat && mageVictory;
  results.push({
    name: 'Engine Ending Wiring',
    passed: wiringPassed,
    details: wiringPassed
      ? 'Day 365 resolved farmers and mages to their own victory and defeat titles.'
      : `farmerVictory=${farmerVictory}, farmerDefeat=${farmerDefeat}, mageVictory=${mageVictory}`,
  });

  resetLegacy();
  return results;
}

function runCampaignProgressionChecks(): BotAssertionResult[] {
  const results: BotAssertionResult[] = [];
  const makeEngine = () => {
    installMemoryStorageIfMissing();
    return new GameEngine({
      onHudUpdate: () => {},
      onOpenPanel: () => {},
      onRunEnded: () => {},
    });
  };
  const appearance = (name: string) => ({
    name,
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short' as const,
    cloakColor: '#0ea5e9',
  });

  // 1. Act-goal table: 16 professions x 3 goals, distinct ids, false on untouched, all true on full state.
  const allIds = PROFESSIONS.flatMap((p) => (PROFESSION_ACT_GOALS[p.id] || []).map((g) => g.id));
  const distinct = new Set(allIds).size === allIds.length;
  const countOk = PROFESSIONS.every((p) => (PROFESSION_ACT_GOALS[p.id] || []).length === 3);

  resetLegacy();
  const achieved = makeEngine();
  achieved.startNewRun('hero', appearance('AllAchievements'));
  for (const skill of Object.keys(achieved.player.skills) as (keyof typeof achieved.player.skills)[]) {
    achieved.player.skills[skill].level = 10;
  }
  achieved.player.discoveredSpells = ['Fire Spark', 'Thunderbolt Arc', 'Bastion Heal', 'Chrono Seal'];
  achieved.player.qiStage = 8;
  achieved.player.gold = 1200;
  achieved.player.trauma = 10;
  achieved.world.foodReserves = 100;
  achieved.world.armySupplies = 90;
  achieved.world.villageMorale = 90;
  achieved.world.discoveredZones = ['plaza', 'forest', 'mine', 'farm', 'tower', 'market', 'smithy', 'tavern'];
  achieved.world.demonsSlainThisRun = 20;
  achieved.world.demonKingDefeated = true;
  achieved.world.secretsFound = ['a', 'b', 'c', 'd'];
  achieved.world.plagueCuredThisRun = true;
  achieved.world.patientsHealed = 3;
  achieved.world.cookedDishes = ['war_feast'];
  achieved.world.mantleWovenThisRun = true;
  achieved.world.fishRelicFoundThisRun = true;
  achieved.world.forestPactMadeThisRun = true;
  achieved.world.chronicleWritten = 'raw_truth';
  achieved.world.testimoniesCollected = ['one', 'two', 'three'];
  achieved.world.decreesResolved = 4;
  achieved.world.songsPerformed = 4;
  achieved.world.forgedItemsThisRun = ['steel_blade', 'ultima_esperanza'];
  achieved.world.cropsHarvestedThisRun = 4;
  achieved.world.goodsShippedThisRun = 2;
  achieved.world.harvestedDemonRootThisRun = true;
  achieved.world.marketTradesThisRun = 6;
  achieved.world.potionsBrewedThisRun = ['herbal_tonic', 'plague_panacea'];
  achieved.world.outfitsSewnThisRun = ['guard_uniform', 'unbroken_mantle'];
  achieved.world.fishCaughtThisRun = 10;
  achieved.world.treesFelledThisRun = 5;
  achieved.world.oresMinedThisRun = 5;
  achieved.world.demonThreat = 10;
  achieved.legacy.abyssSealed = true;
  achieved.legacy.forgedWeaponId = 'ultima_esperanza';
  achieved.world.day = 365;
  achieved.world.phase = 4;
  const achievedCtx = {
    player: achieved.player,
    world: achieved.world,
    legacy: achieved.legacy,
    sickNpcCount: 0,
    npcTrusts: { bob: 50, kael: 50, orin: 50, cedric: 50, mara: 50, elara: 50 },
  };

  resetLegacy();
  const untouched = makeEngine();
  untouched.startNewRun('hero', appearance('NoAchievements'));
  const untouchedCtx = {
    player: untouched.player,
    world: untouched.world,
    legacy: untouched.legacy,
    sickNpcCount: 0,
  };

  const allAchieved = PROFESSIONS.every((p) => {
    const { completed, total } = evaluateProfessionActGoals(p.id, achievedCtx);
    return completed.length === total && total === 3;
  });
  const noneUntouched = PROFESSIONS.every((p) => {
    const { completed } = evaluateProfessionActGoals(p.id, untouchedCtx);
    return completed.length === 0;
  });
  results.push({
    name: 'Act-Goal Progression Table',
    passed: distinct && countOk && allAchieved && noneUntouched,
    details:
      distinct && countOk && allAchieved && noneUntouched
        ? 'All 16 professions expose 3 distinct act goals that resolve on real run state and stay closed on an untouched run.'
        : `distinct=${distinct}, countOk=${countOk}, allAchieved=${allAchieved}, noneUntouched=${noneUntouched}`,
  });

  // 2. NPC story arcs: every NPC has a distinct multi-step arc with varied mechanics & choices.
  const npcIds = Object.keys(NPC_STORY_ARCS);
  const arcsMulti = npcIds.every((id) => (NPC_STORY_ARCS[id] || []).length >= 2);
  const reqTypeSet = new Set(
    npcIds.flatMap((id) => (NPC_STORY_ARCS[id] || []).map((s) => s.reqType))
  );
  const hasChoices = npcIds.every((id) =>
    (NPC_STORY_ARCS[id] || []).some((s) => (s.choices?.length || 0) >= 2)
  );
  const arcsVaried =
    arcsMulti &&
    hasChoices &&
    reqTypeSet.has('item') &&
    reqTypeSet.has('secret') &&
    reqTypeSet.has('testimony') &&
    reqTypeSet.has('talk_npc') &&
    reqTypeSet.has('event') &&
    reqTypeSet.has('choice');
  results.push({
    name: 'NPC Multi-Step Story Arcs',
    passed: npcIds.length >= 24 && arcsVaried,
    details: arcsVaried
      ? `${npcIds.length} NPCs carry varied multi-step arcs with branching choices and ${reqTypeSet.size} mechanic types.`
      : `npcs=${npcIds.length}, multi=${arcsMulti}, hasChoices=${hasChoices}, reqTypes=${Array.from(reqTypeSet).join(',')}`,
  });

  // 3. Engine wiring: day/phase alone must NOT complete unmet goals; real Act progression advances step-by-step.
  resetLegacy();
  let engine = makeEngine();
  engine.startNewRun('hero', appearance('ActSync'));
  engine.world.day = 271;
  engine.world.phase = 4;
  engine.player.skills.combat.level = 5;
  engine.syncActGoals();
  const phaseAloneBlocked = (engine.world.completedActGoals || []).length === 0;
  engine.world.discoveredZones.push('forest');
  engine.world.demonsSlainThisRun = 3;
  engine.syncActGoals();
  const act1Synced = (engine.world.completedActGoals || []).includes('hero_act1');
  const syncOk = phaseAloneBlocked && act1Synced;

  resetLegacy();
  engine = makeEngine();
  engine.startNewRun('hero', appearance('ArcAdvance'));
  engine.addItem('coal', 2);
  engine.addItem('herbal_tonic', 2);
  const first = engine.completeNpcQuest('bob');
  const midStep = engine.npcs.find((n) => n.id === 'bob')!.questStep;
  const notDone = !engine.npcs.find((n) => n.id === 'bob')!.questCompleted;
  const second = engine.completeNpcQuest('bob');
  const done = engine.npcs.find((n) => n.id === 'bob')!.questCompleted;
  const arcOk = first && second && midStep === 1 && notDone && done;
  results.push({
    name: 'Campaign Progression Engine Wiring',
    passed: syncOk && arcOk,
    details:
      syncOk && arcOk
        ? 'Day/phase gates do not bypass unmet act goals, act progression syncs on real milestones, and NPC arcs advance step-by-step.'
        : `syncOk=${syncOk} (phaseAloneBlocked=${phaseAloneBlocked}, act1Synced=${act1Synced}), arcOk=${arcOk} (midStep=${midStep})`,
  });

  // 4. Representative 365-day simulation balance: idle collapses while distinct professions survive & climax.
  const idle365 = runBalanceSimulationForProfession('hero', { seed: 20261129, policy: 'idle_baseline' });
  const activeSlice = (['hero', 'farmer', 'tailor', 'cook'] as const).map((pid) =>
    runBalanceSimulationForProfession(pid, { seed: 20261129, policy: 'profession_loop' })
  );
  const balanceOk =
    !idle365.victory &&
    idle365.endingType === 'FALLEN' &&
    activeSlice.every((r) => r.victory && r.climaxCompleted && r.starvationDays === 0 && r.softlockIssues.length === 0);
  results.push({
    name: '365-Day World Simulation Balance Slice',
    passed: balanceOk,
    details: balanceOk
      ? 'Idle baseline collapsed while Hero, Farmer, Tailor, and Cook completed Day 365 with Climaxes.'
      : `idle=${idle365.endingType}, activeWins=${activeSlice.filter((r) => r.victory).length}/4`,
  });

  // 5. Soldier Tactical Squad: recruitment, formations, daily orders, and Hero separation.
  resetLegacy();
  const heroCheck = makeEngine();
  heroCheck.startNewRun('hero', appearance('HeroNoSquad'));
  const heroExcluded =
    heroCheck.world.soldierSquad === undefined && !heroCheck.recruitSquadMember('pikeman').ok;

  const soldierCheck = makeEngine();
  soldierCheck.startNewRun('soldier', appearance('SquadLeader'));
  soldierCheck.player.gold = 120;
  const recruited = soldierCheck.recruitSquadMember('scout');
  const formed = soldierCheck.setSoldierFormation('skirmish');
  const ordered = soldierCheck.issueSoldierOrder('hold_perimeter');
  const blockedRepeat = !soldierCheck.issueSoldierOrder('supply_convoy').ok;
  const squadOk =
    heroExcluded &&
    recruited.ok &&
    formed.ok &&
    ordered.ok &&
    blockedRepeat &&
    (soldierCheck.world.soldierSquad?.members.length || 0) === 2 &&
    soldierCheck.world.soldierSquad?.formation === 'skirmish';

  results.push({
    name: 'Soldier Tactical Squad',
    passed: squadOk,
    details: squadOk
      ? 'Soldier recruited Scout, formed Skirmish, issued Hold Perimeter (1/day), while Hero stayed solo.'
      : `heroExcluded=${heroExcluded}, rec=${recruited.ok}, form=${formed.ok}, ord=${ordered.ok}, repeatBlocked=${blockedRepeat}`,
  });

  resetLegacy();
  return results;
}

export function runAllJobBots(): FullAuditBotSuiteResult {
  const start = Date.now();
  const worldChecks = runWorldAndScheduleAssertions();
  const jobReports = PROFESSIONS.map((p) => runSingleJobBot(p.id));
  const legacyCheck = runLegacyCrossRunTest();
  const legacyContinuity = runLegacyContinuityChecks();
  const professionChecks = runProfessionIdentityAndEndingChecks();
  const campaignProgressionChecks = runCampaignProgressionChecks();

  const passed =
    worldChecks.every((w) => w.passed) &&
    jobReports.every((r) => r.passed) &&
    legacyCheck.passed &&
    legacyContinuity.every((r) => r.passed) &&
    professionChecks.every((r) => r.passed) &&
    campaignProgressionChecks.every((r) => r.passed);

  return {
    passed,
    worldChecks,
    jobReports,
    legacyCheck,
    legacyContinuity,
    professionChecks,
    campaignProgressionChecks,
    totalDurationMs: Date.now() - start,
  };
}

export { getDefaultLegacy };
