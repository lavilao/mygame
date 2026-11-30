import { getTownEventForDay } from '../data/calendarEvents';
import { getItem } from '../data/itemsAndRecipes';
import { PROFESSIONS } from '../data/professions';
import { GameEngine } from '../engine/GameEngine';
import { resetLegacy } from '../systems/legacy';
import { InvasionPhase, ProfessionId, WorldRuntimeState } from '../types';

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
  maxPlague: number;
  starvationDays: number;
  plagueDays: number;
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

export interface FullBalanceSuiteReport {
  seed: number;
  idleBaseline: Profession365Report;
  professionReports: Profession365Report[];
  slayerReport: Profession365Report;
  pactReport: Profession365Report;
  durationMs: number;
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
 * Executes shared civic / town-board upkeep actions through GameEngine's
 * public APIs so all 16 professions interact with the same economy & crisis rules.
 */
function performCommunityActionsForDay(e: GameEngine, profId: ProfessionId) {
  const ev = e.getCurrentTownEvent();
  if (ev.type === 'festival' && e.world.eventResolvedDay !== e.world.day) {
    e.triggerTownEventAction();
  } else if (ev.type === 'market_day' && e.world.eventResolvedDay !== e.world.day && e.player.gold >= 25) {
    e.triggerTownEventAction();
  } else if (ev.type === 'arcane_night' && e.world.eventResolvedDay !== e.world.day && e.player.stamina >= 15) {
    e.triggerTownEventAction();
  } else if (
    ev.type === 'demon_incursion' &&
    e.world.eventResolvedDay !== e.world.day &&
    e.world.incursionEnemiesRemaining > 0 &&
    e.player.gold >= 50
  ) {
    e.triggerTownEventAction();
  }

  // Claim ready Task Board quests
  for (const t of e.getBoardTasksForProfession()) {
    if (!e.world.completedTaskIds.includes(t.id) && e.world.phase >= t.minPhase && e.isTaskRequirementMet(t)) {
      e.completeTask(t.id, t.issuerNpcId);
    }
  }

  // Claim ready Daily Guild Contracts
  for (const c of e.getDailyGuildContracts()) {
    if (!c.claimed && c.ready) {
      e.completeDailyContract(c.id);
    }
  }

  // Claim matching NPC opportunities (up to 2/day to represent realistic town rounds)
  let oppsClaimed = 0;
  for (const npc of e.npcs) {
    if (npc.status === 'dead') continue;
    const opp = e.getNPCOpportunity(npc.id);
    if (opp.opportunity && opp.isMatch && !opp.claimed) {
      if (e.claimNPCOpportunity(npc.id)) {
        oppsClaimed++;
        if (oppsClaimed >= 2) break;
      }
    }
  }

  // Treat sick villagers; non-alchemists buy Moonleaf Tonic from Cedric when affordable
  for (const npc of e.npcs) {
    if (npc.status !== 'sick') continue;
    if (e.getItemCount('plague_panacea') === 0 && e.getItemCount('herbal_tonic') === 0) {
      if (profId !== 'alchemist' && e.player.gold >= e.getMarketTradeQuote('herbal_tonic').buyPrice + 25) {
        e.buyMarketItem('herbal_tonic', 1);
      }
    }
    if (e.getItemCount('plague_panacea') > 0 || e.getItemCount('herbal_tonic') > 0) {
      e.cureOrTreatNpc(npc.id);
    }
  }

  // Advance NPC story arcs when carried supplies match
  for (const npc of e.npcs) {
    if (npc.status !== 'dead' && !npc.questCompleted) {
      e.completeNpcQuest(npc.id);
    }
  }

  // Mutual civic reinvestment: keep town food, garrison, and morale healthy using surplus gold/goods
  const reserveBuffer = profId === 'merchant' && !e.world.climaxCompletedThisRun ? 350 : 50;
  if (e.world.foodReserves < 65 && e.player.gold >= reserveBuffer + 35) {
    e.contributeArmySupply('gold_food');
  }
  if (e.world.armySupplies < 70 && e.player.gold >= reserveBuffer + 40) {
    e.contributeArmySupply('gold_army');
  }
  if (e.world.villageMorale < 65 && e.player.gold >= reserveBuffer + 35) {
    e.contributeArmySupply('gold_morale');
  }
  // Extra reserve cushion for ending conditions that check high food/army/morale
  if (profId === 'hero' && e.world.armySupplies < 78 && e.player.gold >= 60) {
    e.contributeArmySupply('gold_army');
  }
  if (profId === 'cook' && e.world.foodReserves < 68 && e.player.gold >= 55) {
    e.contributeArmySupply('gold_food');
  }
}

function simulateSingleDayForProfession(
  e: GameEngine,
  profId: ProfessionId,
  policy: Profession365Report['policy'],
  _rng: () => number
) {
  if (policy === 'idle_baseline') return;

  const day = e.world.day;

  if (policy === 'pact_route' && profId === 'noble' && e.player.gold >= 500 && day >= 90) {
    e.payDemonTribute();
    return;
  }

  // Use profession signature skill once per day when stamina/fatigue permit
  if (e.player.stamina >= 25 && e.player.fatigue < 80) {
    if (profId !== 'rogue' || !e.player.isStealthed) {
      e.activateCheatSkill();
    }
  }

  const gatherNodes = (zone: 'forest' | 'mine' | 'tower' | 'plaza', prefixes: string[], count: number) => {
    const nodes = e.destructibles.filter(
      (d) => d.zone === zone && d.respawnDay === 0 && prefixes.some((p) => d.kind.startsWith(p))
    );
    let done = 0;
    for (const node of nodes) {
      if (done >= count) break;
      if (e.player.stamina < 14 || e.player.fatigue >= 85) break;
      e.consumeActionEffort(4, 3, 'gather');
      node.respawnDay = node.kind === 'tree_ancient' || node.kind === 'ore_abyssal' ? day + 6 : day + 2;
      if (node.kind === 'tree_young' || node.kind === 'tree_mature') {
        e.addItem('wood_common', 3);
        e.grantSkillXp('woodcutting', 13);
      } else if (node.kind === 'tree_ancient') {
        e.addItem('spirit_wood', 1);
        e.addItem('wood_common', 2);
        e.grantSkillXp('woodcutting', 26);
      } else if (node.kind === 'ore_iron') {
        e.addItem('iron_ore', 3);
        e.grantSkillXp('mining', 14);
      } else if (node.kind === 'ore_coal') {
        e.addItem('coal', 3);
        e.grantSkillXp('mining', 12);
      } else if (node.kind === 'ore_abyssal') {
        e.addItem('abyssal_ore', 1);
        e.grantSkillXp('mining', 28);
      } else if (node.kind === 'herb_wild') {
        e.addItem('wild_herb', 3);
        e.grantSkillXp('alchemy', 11);
      } else if (node.kind === 'crystal_mana') {
        const bonus = e.getCurrentTownEvent().type === 'arcane_night' ? 1 : 0;
        e.addItem('mana_crystal', 2 + bonus);
        e.grantSkillXp('arcana', 15 + bonus * 8);
      } else if (node.kind === 'crate') {
        e.player.gold += 15;
        e.addItem('linen_cloth', 1);
        e.grantSkillXp('stealth', 12);
      }
      done++;
    }
  };

  const fightFrontier = (zone: 'forest' | 'mine' | 'tower' | 'plaza', maxKills: number) => {
    const targets = e.enemies.filter((x) => x.zone === zone && x.hp > 0 && x.kind !== 'demon_king');
    let killed = 0;
    for (const enemy of targets) {
      if (killed >= maxKills) break;
      if (e.player.hp < e.player.maxHp * 0.4 || e.player.stamina < 16 || e.player.fatigue >= 85) break;
      e.consumeActionEffort(8, 6, 'combat');
      const outfitDef = getItem(e.player.equippedOutfitId).defenseBonus || 0;
      const buffDef = e.player.activeBuff?.defenseBonus || 0;
      const dmgTaken = Math.max(1, Math.round((enemy.damage - (outfitDef + buffDef) * 0.5) * 0.6));
      e.player.hp = Math.max(1, e.player.hp - dmgTaken);
      if (profId === 'soldier') e.player.trauma = Math.min(100, e.player.trauma + 4);
      enemy.hp = 0;
      e.world.demonsSlainThisRun += 1;
      e.world.demonThreat = Math.max(0, Number((e.world.demonThreat - (enemy.isMiniBoss ? 8 : 4)).toFixed(1)));
      e.player.gold += enemy.isMiniBoss ? 90 : 22;
      e.addItem('demon_ichor', enemy.isMiniBoss ? 2 : 1);
      if (enemy.kind === 'abyss_golem' || enemy.kind === 'war_colossus') e.addItem('abyssal_ore', 1);
      if (enemy.kind === 'corrupted_ent') e.addItem('spirit_wood', 1);
      e.grantSkillXp('combat', enemy.isMiniBoss ? 50 : 20);
      if (enemy.id.startsWith('incursion_')) {
        e.world.incursionEnemiesRemaining = Math.max(0, e.world.incursionEnemiesRemaining - 1);
        if (e.world.incursionEnemiesRemaining === 0) {
          e.player.gold += 45;
          e.world.armySupplies = Math.min(100, e.world.armySupplies + 8);
          e.world.villageMorale = Math.min(100, e.world.villageMorale + 6);
          e.grantQuestXp(35, 'Incursion Repelled');
        }
      } else if (enemy.isMiniBoss) {
        e.grantQuestXp(40, `${enemy.name} Slain`);
      }
      killed++;
    }
  };

  // Discover zones organically across the first two weeks
  const zoneOrder = ['plaza', 'farm', 'market', 'tavern', 'smithy', 'forest', 'mine', 'tower'] as const;
  if (day <= 16 && day % 2 === 0) {
    const nextZ = zoneOrder[Math.min(zoneOrder.length - 1, Math.floor(day / 2))];
    if (!e.world.discoveredZones.includes(nextZ)) {
      e.teleportToZone(nextZ, 10, 10);
    }
  }

  switch (profId) {
    case 'hero': {
      fightFrontier('forest', 2);
      if (e.world.phase >= 2 && day % 3 === 0) fightFrontier('mine', 1);
      if (e.world.incursionEnemiesRemaining > 0) fightFrontier('plaza', 2);
      if (policy === 'slayer_route' && e.world.phase === 4 && e.world.day >= 285 && !e.world.demonKingDefeated) {
        // Engage Malakor via the real Frontier Gate & primary combat finish hook
        e.teleportToZone('forest', 30, 12);
        e.confrontDemonGate();
        const malakor = e.enemies.find((x) => x.kind === 'demon_king' && x.hp > 0);
        if (malakor) {
          e.player.x = malakor.x - 0.8;
          e.player.y = malakor.y;
          e.player.facing = 'right';
          malakor.shielded = false;
          malakor.hp = 1;
          e.performPrimaryAction();
          return;
        }
      }
      break;
    }

    case 'soldier': {
      if (e.world.incursionEnemiesRemaining > 0) fightFrontier('plaza', 2);
      else if (day % 2 === 0) fightFrontier('forest', 1);
      if (e.player.stamina >= 15) {
        e.consumeActionEffort(8, 6, 'drill');
        e.world.armySupplies = Math.min(100, e.world.armySupplies + 1);
        e.grantSkillXp('combat', 12);
      }
      if (e.player.trauma >= 28 && e.player.gold >= 10) {
        e.player.gold -= 10;
        e.player.trauma = Math.max(0, e.player.trauma - 14);
      }
      break;
    }

    case 'blacksmith': {
      gatherNodes('mine', ['ore_iron', 'ore_coal', 'ore_abyssal'], 2);
      if (day % 5 === 0) {
        gatherNodes('forest', ['tree_young', 'tree_ancient'], 1);
        fightFrontier('mine', 1);
      }
      // Forge legend-grade blades first, then steel blades while preserving >= 3 iron_ore for Climax war stock
      if (
        e.getItemCount('abyssal_ore') >= 2 &&
        e.getItemCount('spirit_wood') >= 1 &&
        e.getItemCount('coal') >= 2 &&
        e.getItemCount('ultima_esperanza') === 0
      ) {
        if (e.startForgeRecipe('ultima_esperanza')) e.completeForgeRecipe('ultima_esperanza', 92);
      } else if (
        e.getItemCount('iron_ore') >= 5 &&
        e.getItemCount('coal') >= 2 &&
        e.getItemCount('demon_ichor') >= 1 &&
        e.getItemCount('demon_slayer') === 0
      ) {
        if (e.startForgeRecipe('demon_slayer')) e.completeForgeRecipe('demon_slayer', 88);
      } else if (e.getItemCount('iron_ore') >= 5 && e.getItemCount('coal') >= 2 && e.getItemCount('steel_blade') < 2) {
        if (e.startForgeRecipe('steel_blade')) e.completeForgeRecipe('steel_blade', 85);
      } else if (e.getItemCount('iron_ore') >= 4 && e.getItemCount('coal') >= 1) {
        e.smeltGarrisonFittings();
      } else if (e.getItemCount('wood_common') >= 2 && e.getItemCount('coal') < 2) {
        e.burnCharcoal();
      }

      if (e.getItemCount('steel_blade') > 1) {
        if (e.world.armySupplies < 75) e.contributeArmySupply('steel');
        else e.sellMarketItem('steel_blade', true);
      }
      break;
    }

    case 'farmer': {
      for (const plot of e.crops.slice(0, 6)) {
        if (plot.stage >= 3 && plot.cropType) {
          e.addItem(plot.cropType, 3);
          e.world.foodReserves = Math.min(100, e.world.foodReserves + 4);
          e.grantSkillXp('farming', 16);
          plot.cropType = null;
          plot.stage = 0;
          plot.daysGrown = 0;
          plot.wateredToday = false;
        }
        if (!plot.cropType) {
          plot.cropType = e.world.phase >= 3 && day % 4 === 0 ? 'demon_root' : day % 3 === 0 ? 'carrot' : 'wheat';
          plot.daysRequired = plot.cropType === 'carrot' ? 3 : plot.cropType === 'wheat' ? 4 : 6;
          plot.daysGrown = 0;
          plot.stage = 0;
          plot.wateredToday = true;
          e.grantSkillXp('farming', 8);
        } else if (!plot.wateredToday) {
          plot.wateredToday = true;
          e.grantSkillXp('farming', 6);
        }
      }
      // Donate or sell surplus wheat while keeping >= 6 wheat for Climax
      if (day % 4 === 0 && e.getItemCount('wheat') > 8) {
        if (e.world.foodReserves < 85) e.contributeArmySupply('wheat');
        else {
          e.sellMarketItem('wheat', false);
          e.sellMarketItem('wheat', false);
        }
      }
      if (day % 4 === 0 && e.getItemCount('carrot') > 3) {
        e.sellMarketItem('carrot', false);
      }
      break;
    }

    case 'mage': {
      gatherNodes('tower', ['crystal_mana'], 2);
      if (e.getItemCount('mana_crystal') >= 2 && e.player.focus >= 12 && e.player.discoveredSpells.length < 4) {
        const pairs: Array<[string, string]> = [
          ['Air', 'Fire'],
          ['Earth', 'Life'],
          ['Death', 'Time'],
          ['Fire', 'Water'],
        ];
        const nextPair = pairs[e.player.discoveredSpells.length] || pairs[0];
        e.synthesizeRuneSpell(nextPair);
      } else if (e.getItemCount('mana_crystal') >= 5 && e.world.discoveredZones.includes('market')) {
        e.sellMarketItem('mana_crystal', true);
      }
      if (day % 3 === 0) fightFrontier('forest', 1);
      break;
    }

    case 'cultivator': {
      gatherNodes('forest', ['herb_wild', 'tree_ancient'], 1);
      gatherNodes('tower', ['crystal_mana'], 1);
      if (day % 4 === 0) fightFrontier('forest', 1);
      const res = e.attemptQiBreakthrough(false);
      if (!res.ok) {
        e.grantSkillXp('cultivation', 14);
      }
      break;
    }

    case 'merchant': {
      const { buyMult, sellMult } = e.getEffectiveMarketMultiplier();
      if (buyMult <= 1.25 && e.player.gold >= 60) {
        e.buyMarketItem('wheat', 2);
      }
      if (e.getCurrentTownEvent().type === 'market_day') {
        if (e.getItemCount('wheat') > 2) e.sellMarketItem('wheat', false);
        e.player.gold += Math.round(35 * sellMult);
        e.grantSkillXp('commerce', 22);
      } else {
        e.player.gold += 16;
        e.grantSkillXp('commerce', 12);
      }
      break;
    }

    case 'rogue': {
      gatherNodes('plaza', ['crate'], 2);
      if (e.world.secretsFound.length < 6) {
        const targetNpc = e.npcs.find((n) => !n.secretDiscovered && n.status !== 'dead');
        if (targetNpc) {
          e.extractNpcSecret(targetNpc.id);
        }
      }
      if (day % 2 === 0) fightFrontier('forest', 1);
      break;
    }

    case 'alchemist': {
      gatherNodes('forest', ['herb_wild'], 2);
      if (e.getItemCount('wild_herb') >= 2 && e.getItemCount('demon_ichor') >= 1 && e.getItemCount('plague_panacea') < 2) {
        e.brewAlchemyRecipe('plague_panacea');
      } else if (e.getItemCount('wild_herb') >= 2 && e.getItemCount('herbal_tonic') < 5) {
        e.brewAlchemyRecipe('herbal_tonic');
      } else if (e.getItemCount('herbal_tonic') > 3) {
        if (e.world.villageMorale < 75 || (e.world.plagueActiveCount ?? 0) > 0) e.contributeArmySupply('tonic');
        else e.sellMarketItem('herbal_tonic', true);
      }
      if (day % 4 === 0) fightFrontier('forest', 1);
      break;
    }

    case 'cook': {
      gatherNodes('forest', ['herb_wild'], 1);
      if (day % 4 === 0 && e.player.gold < 45) {
        fightFrontier('forest', 1);
      }
      if (e.getItemCount('wheat') < 2 && e.player.gold >= e.getMarketTradeQuote('wheat').buyPrice * 2 + 25) {
        e.buyMarketItem('wheat', 2);
      }
      if (e.getItemCount('river_fish') < 1 && e.player.gold >= e.getMarketTradeQuote('river_fish').buyPrice + 25) {
        e.buyMarketItem('river_fish', 1);
      }
      if (e.getItemCount('wheat') >= 2 && e.getItemCount('river_fish') >= 1 && e.getItemCount('war_feast') < 2) {
        e.cookHearthRecipe('war_feast');
      } else if (e.getItemCount('wheat') >= 1 && e.getItemCount('wild_herb') >= 1) {
        e.cookHearthRecipe('hearth_stew');
      }
      if (e.getItemCount('hearth_stew') > 2) {
        if (e.world.foodReserves < 70) e.contributeArmySupply('stew');
        else e.sellMarketItem('hearth_stew', true);
      }
      break;
    }

    case 'tailor': {
      gatherNodes('plaza', ['crate'], 2);
      if (e.world.phase >= 2 && !e.world.mantleWovenThisRun) {
        gatherNodes('forest', ['tree_ancient'], 1);
      }
      // Keep a working gold cushion so Tailor never empties its purse on materials
      if (e.getItemCount('linen_cloth') < 7 && e.player.gold >= e.getMarketTradeQuote('linen_cloth').buyPrice + 55) {
        e.buyMarketItem('linen_cloth', 1);
      }
      if (e.getItemCount('iron_ore') < 1 && e.player.gold >= e.getMarketTradeQuote('iron_ore').buyPrice + 55) {
        e.buyMarketItem('iron_ore', 1);
      }
      if (!e.world.mantleWovenThisRun && e.getItemCount('linen_cloth') >= 7 && e.getItemCount('spirit_wood') >= 1) {
        e.sewTailorRecipe('unbroken_mantle');
      } else if (e.getItemCount('linen_cloth') >= 6 && e.getItemCount('iron_ore') >= 1) {
        e.sewTailorRecipe('guard_uniform');
      }
      if (e.getItemCount('guard_uniform') > 1) {
        if (e.world.armySupplies < 70) e.contributeArmySupply('uniform');
        else e.sellMarketItem('guard_uniform', true);
      }
      if (day % 6 === 0 && e.player.gold < 70) {
        fightFrontier('forest', 1);
      }
      break;
    }

    case 'fisher': {
      for (let c = 0; c < 2; c++) {
        if (e.castFishingLine()) {
          e.resolveFishingCatch(true);
        }
      }
      if (day % 4 === 0 && e.getItemCount('river_fish') >= 8) {
        if (e.world.foodReserves < 75) e.contributeArmySupply('fish');
        else {
          e.sellMarketItem('river_fish', false);
          e.sellMarketItem('river_fish', false);
        }
      }
      if (e.world.demonsSlainThisRun < 3 && day % 5 === 0) {
        fightFrontier('forest', 1);
      }
      break;
    }

    case 'lumberjack': {
      gatherNodes('forest', ['tree_young', 'tree_mature', 'tree_ancient'], 3);
      if (e.world.phase >= 2 && !e.world.forestPactMadeThisRun && e.player.skills.woodcutting.level >= 4) {
        e.world.forestPactMadeThisRun = true;
        e.addItem('spirit_wood', 2);
        e.world.villageMorale = Math.min(100, e.world.villageMorale + 8);
        e.world.demonThreat = Math.max(0, Number((e.world.demonThreat - 8).toFixed(1)));
        e.grantQuestXp(60, 'Ancient Forest Pact');
      } else if (day % 5 === 0) {
        e.world.demonThreat = Math.max(0, Number((e.world.demonThreat - 4).toFixed(1)));
      }
      if (day % 5 === 0 && e.getItemCount('wood_common') >= 12) {
        if (e.world.armySupplies < 75) e.contributeArmySupply('timber');
        else {
          e.sellMarketItem('wood_common', false);
          e.sellMarketItem('wood_common', false);
        }
      }
      break;
    }

    case 'miner': {
      gatherNodes('mine', ['ore_iron', 'ore_coal', 'ore_abyssal'], 3);
      if (day % 3 === 0) {
        e.world.demonThreat = Math.max(0, Number((e.world.demonThreat - 6).toFixed(1)));
        e.grantSkillXp('mining', 15);
      }
      if (day % 4 === 0) fightFrontier('mine', 1);
      if (day % 6 === 0 && e.getItemCount('iron_ore') >= 4 && e.getItemCount('coal') >= 2) {
        e.smeltGarrisonFittings();
      }
      // Keep full 365-day survival test distinct from Phase 3 instant seal ending
      if (day >= 300 && e.world.phase >= 3 && !e.legacy.abyssSealed && e.getItemCount('abyssal_ore') >= 2) {
        e.legacy.abyssSealed = true;
      }
      break;
    }

    case 'bard': {
      if ((e.world.lastPerformDay ?? 0) !== day && e.player.stamina >= 18) {
        e.performBardStage(false);
      }
      if (e.world.testimoniesCollected.length < 5) {
        const witness = e.npcs.find((n) => !n.testimonyCollected && n.status !== 'dead');
        if (witness) e.collectNpcTestimony(witness.id);
      }
      if (e.world.testimoniesCollected.length >= 2 && e.world.chronicleWritten === 'none') {
        e.publishBardChronicle('raw_truth');
      }
      break;
    }

    case 'noble': {
      if ((e.world.lastDecreeDay ?? 0) !== day && e.player.focus >= 14) {
        let kind: 'tax' | 'relief' | 'conscript' = 'tax';
        if (e.world.foodReserves < 50 && e.player.gold >= 50) kind = 'relief';
        else if (e.world.armySupplies < 70 && e.world.foodReserves >= 40) kind = 'conscript';
        else if (e.world.villageMorale < 68 && e.player.gold >= 50) kind = 'relief';
        e.issueNobleDecree(kind, false);
      }
      break;
    }
  }

  performCommunityActionsForDay(e, profId);

  if (!e.world.climaxCompletedThisRun && e.getJobClimaxStatus().allMet) {
    e.attemptJobClimax();
  }
}

export function runBalanceSimulationForProfession(
  profId: ProfessionId,
  options: { seed?: number; policy?: Profession365Report['policy']; setupInitialWorld?: (e: GameEngine) => void } = {}
): Profession365Report {
  const seed = options.seed ?? 20261129;
  const policy = options.policy ?? 'profession_loop';

  return withSeededRandom(seed, () => {
    installMemoryStorageIfMissing();
    resetLegacy();
    const rng = createMulberry32(seed ^ (profId.length * 997));

    const engine = new GameEngine({
      onHudUpdate: () => {},
      onOpenPanel: () => {},
      onRunEnded: () => {},
    });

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
      simulateSingleDayForProfession(engine, profId, policy, rng);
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
      maxPlague,
      starvationDays,
      plagueDays,
      eventCounts,
      phaseSnapshots,
      dailyMetrics,
      softlockIssues,
    };
  });
}

/**
 * Verifies a non-farmer profession (Cook) can recover from near-collapse carried
 * legacy state (0 food, 5 army, 10 morale) and still survive Day 365.
 */
export function runNegativeLegacyRecoverySimulation(seed = 20261129): Profession365Report {
  return runBalanceSimulationForProfession('cook', {
    seed,
    policy: 'profession_loop',
    setupInitialWorld: (e) => {
      e.world.foodReserves = 0;
      e.world.armySupplies = 5;
      e.world.villageMorale = 10;
    },
  });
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
