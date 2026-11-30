import {
  ActGoalRequirement,
  EvaluatedActGoal,
  EvaluatedActProgression,
  InvasionPhase,
  ItemStack,
  ProfessionId,
  SkillKey,
} from '../types';
import { getProfessionById } from './professions';

export interface ActGoalEvalContext {
  player?: {
    skills?: Partial<Record<SkillKey, { level: number }>>;
    gold?: number;
    qiStage?: number;
    trauma?: number;
    discoveredSpells?: string[];
    inventory?: ItemStack[];
    equippedWeaponId?: string;
    equippedOutfitId?: string;
    questsCompletedCount?: number;
  };
  world?: {
    day?: number;
    phase?: InvasionPhase | number;
    foodReserves?: number;
    armySupplies?: number;
    villageMorale?: number;
    demonThreat?: number;
    discoveredZones?: string[];
    demonsSlainThisRun?: number;
    demonKingDefeated?: boolean;
    chronicleWritten?: string;
    testimoniesCollected?: string[];
    decreesResolved?: number;
    patientsHealed?: number;
    songsPerformed?: number;
    plagueCuredThisRun?: boolean;
    cookedDishes?: string[];
    mantleWovenThisRun?: boolean;
    fishRelicFoundThisRun?: boolean;
    forestPactMadeThisRun?: boolean;
    secretsFound?: string[];
    completedTaskIds?: string[];
    completedActGoals?: string[];
    climaxCompletedThisRun?: boolean;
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
  };
  legacy?: {
    abyssSealed?: boolean;
    forgedWeaponId?: string | null;
    cookTraditions?: string[];
    tailorMantles?: number;
    plagueCured?: boolean;
    fishRelicFound?: boolean;
    forestPactMade?: boolean;
    demonKingDefeated?: boolean;
    nobleBribedDemon?: boolean;
  };
  sickNpcCount?: number;
  npcTrusts?: Record<string, number>;
}

export interface ProfessionActGoal {
  id: string;
  act: 1 | 2 | 3;
  title: string;
  requiresGoalId?: string;
  minPhase: InvasionPhase;
  evaluate: (ctx: ActGoalEvalContext) => {
    met: boolean;
    requirements: ActGoalRequirement[];
  };
  condition: (ctx: ActGoalEvalContext) => boolean;
}

const PHASE_OPEN_DAYS: Record<InvasionPhase, number> = {
  1: 1,
  2: 91,
  3: 181,
  4: 271,
};

function itemCount(ctx: ActGoalEvalContext, id: string): number {
  const inv = ctx.player?.inventory || [];
  return inv.find((s) => s.id === id)?.qty || 0;
}

function skillLv(ctx: ActGoalEvalContext, key: SkillKey): number {
  return ctx.player?.skills?.[key]?.level ?? 1;
}

function hasZone(ctx: ActGoalEvalContext, zone: string): boolean {
  return (ctx.world?.discoveredZones || []).includes(zone);
}

function makeGoal(
  id: string,
  act: 1 | 2 | 3,
  title: string,
  minPhase: InvasionPhase,
  requiresGoalId: string | undefined,
  buildReqs: (ctx: ActGoalEvalContext) => ActGoalRequirement[]
): ProfessionActGoal {
  const evaluate = (ctx: ActGoalEvalContext) => {
    const requirements = buildReqs(ctx);
    return {
      met: requirements.every((r) => r.met),
      requirements,
    };
  };
  return {
    id,
    act,
    title,
    requiresGoalId,
    minPhase,
    evaluate,
    condition: (ctx) => evaluate(ctx).met,
  };
}

function stripActPrefix(rawTitle: string): string {
  return rawTitle.replace(/^Act\s+[I]+\s*\([^)]+\):\s*/i, '');
}

const titlesFor = (id: ProfessionId): [string, string, string] => {
  const raw = getProfessionById(id).actGoals;
  return [stripActPrefix(raw[0]), stripActPrefix(raw[1]), stripActPrefix(raw[2])];
};

export const PROFESSION_ACT_GOALS: Record<ProfessionId, ProfessionActGoal[]> = {
  hero: (() => {
    const [t1, t2, t3] = titlesFor('hero');
    return [
      makeGoal('hero_act1', 1, t1, 1, undefined, (ctx) => {
        const zonesOk = hasZone(ctx, 'plaza') && hasZone(ctx, 'forest');
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const lv = skillLv(ctx, 'combat');
        return [
          {
            label: 'Scout Plaza Barracks and Old Forest',
            met: zonesOk,
            progress: `${[hasZone(ctx, 'plaza'), hasZone(ctx, 'forest')].filter(Boolean).length}/2 zones`,
          },
          {
            label: 'Slay 3+ demons & reach Combat Lv.2+',
            met: kills >= 3 && lv >= 2,
            progress: `${Math.min(3, kills)}/3 slain · Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('hero_act2', 2, t2, 2, 'hero_act1', (ctx) => {
        const kaelTrust = ctx.npcTrusts?.kael ?? 0;
        const army = Math.round(ctx.world?.armySupplies ?? 0);
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const combatLv = skillLv(ctx, 'combat');
        const weapon = ctx.player?.equippedWeaponId || 'rusty_sword';
        const hasSteel =
          weapon !== 'rusty_sword' ||
          itemCount(ctx, 'steel_blade') >= 1 ||
          itemCount(ctx, 'demon_slayer') >= 1 ||
          itemCount(ctx, 'ultima_esperanza') >= 1 ||
          combatLv >= 4;
        return [
          {
            label: 'Rally Sgt. Kael (Trust 24+) or raise Army Supplies to 70%+',
            met: kaelTrust >= 24 || army >= 70,
            progress: `Kael ${kaelTrust}% · Army ${army}%`,
          },
          {
            label: 'Wield upgraded steel or prove Combat Lv.4+',
            met: hasSteel,
            progress: `Lv.${combatLv}/4`,
          },
          {
            label: 'Clear 10+ demons along the frontier',
            met: kills >= 10,
            progress: `${Math.min(10, kills)}/10 slain`,
          },
        ];
      }),
      makeGoal('hero_act3', 3, t3, 4, 'hero_act2', (ctx) => {
        const kingDown = Boolean(ctx.world?.demonKingDefeated);
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const army = Math.round(ctx.world?.armySupplies ?? 0);
        const combatLv = skillLv(ctx, 'combat');
        const lineHeld = kills >= 20 && army >= 75 && combatLv >= 6;
        return [
          {
            label: 'Defeat Malakor at the Demon Gate (or slay 20+ demons with 75%+ Army & Combat Lv.6+)',
            met: kingDown || lineHeld,
            progress: kingDown ? 'Malakor defeated' : `${Math.min(20, kills)}/20 slain · Army ${army}% · Lv.${combatLv}/6`,
          },
        ];
      }),
    ];
  })(),

  blacksmith: (() => {
    const [t1, t2, t3] = titlesFor('blacksmith');
    return [
      makeGoal('blacksmith_act1', 1, t1, 1, undefined, (ctx) => {
        const forgedList = ctx.world?.forgedItemsThisRun || [];
        const forgedCount = forgedList.length;
        const hasWorked =
          forgedCount >= 1 ||
          itemCount(ctx, 'steel_blade') >= 1 ||
          itemCount(ctx, 'demon_slayer') >= 1 ||
          itemCount(ctx, 'ultima_esperanza') >= 1 ||
          Boolean(ctx.legacy?.forgedWeaponId);
        const bobTrust = ctx.npcTrusts?.bob ?? 0;
        const tasksDone = ctx.world?.completedTaskIds?.length ?? 0;
        const lv = skillLv(ctx, 'smithing');
        return [
          {
            label: 'Forge steel or smelt garrison fittings at the Smithy',
            met: hasWorked,
            progress: `${forgedCount} smithy works`,
          },
          {
            label: 'Build rapport with Bob (Trust 24+), finish a contract, or complete 2+ smithing works at Lv.2+',
            met: lv >= 2 && (bobTrust >= 24 || tasksDone >= 1 || forgedCount >= 2 || Boolean(ctx.legacy?.forgedWeaponId)),
            progress: `Smithing Lv.${lv}/2 · Bob ${bobTrust}%`,
          },
        ];
      }),
      makeGoal('blacksmith_act2', 2, t2, 2, 'blacksmith_act1', (ctx) => {
        const lv = skillLv(ctx, 'smithing');
        const forgedList = ctx.world?.forgedItemsThisRun || [];
        const hasBlade =
          forgedList.some((id) => id === 'steel_blade' || id === 'demon_slayer' || id === 'ultima_esperanza') ||
          itemCount(ctx, 'steel_blade') >= 1 ||
          itemCount(ctx, 'demon_slayer') >= 1 ||
          itemCount(ctx, 'ultima_esperanza') >= 1 ||
          Boolean(ctx.legacy?.forgedWeaponId);
        const shipped = ctx.world?.goodsShippedThisRun ?? 0;
        const army = Math.round(ctx.world?.armySupplies ?? 0);
        return [
          {
            label: 'Reach Smithing Lv.3+ & forge a war blade',
            met: lv >= 3 && hasBlade,
            progress: `Lv.${lv}/3 · Blade ${hasBlade ? 'ready' : 'pending'}`,
          },
          {
            label: 'Supply garrison steel or bolster Army Supplies to 65%+',
            met: shipped >= 1 || forgedList.includes('garrison_fittings') || army >= 65,
            progress: `${shipped} shipped · ${forgedList.filter((x) => x === 'garrison_fittings').length} fittings · Army ${army}%`,
          },
        ];
      }),
      makeGoal('blacksmith_act3', 3, t3, 4, 'blacksmith_act2', (ctx) => {
        const forgedList = ctx.world?.forgedItemsThisRun || [];
        const legacyWeapon = ctx.legacy?.forgedWeaponId;
        const legendary =
          forgedList.some((id) => id === 'ultima_esperanza' || id === 'demon_slayer') ||
          itemCount(ctx, 'ultima_esperanza') >= 1 ||
          itemCount(ctx, 'demon_slayer') >= 1 ||
          legacyWeapon === 'ultima_esperanza' ||
          legacyWeapon === 'demon_slayer';
        const lv = skillLv(ctx, 'smithing');
        return [
          {
            label: 'Forge "Última Esperanza" or "Matademonios"',
            met: legendary,
            progress: legendary ? 'Legend blade tempered' : 'Not forged yet',
          },
          {
            label: 'Reach Smithing Lv.4+',
            met: lv >= 4,
            progress: `Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  farmer: (() => {
    const [t1, t2, t3] = titlesFor('farmer');
    return [
      makeGoal('farmer_act1', 1, t1, 1, undefined, (ctx) => {
        const harvested = ctx.world?.cropsHarvestedThisRun ?? 0;
        const cropStock = itemCount(ctx, 'wheat') + itemCount(ctx, 'carrot') + itemCount(ctx, 'potato');
        const shipped = ctx.world?.goodsShippedThisRun ?? 0;
        return [
          {
            label: 'Harvest 2+ crops from the Farmstead plots',
            met: harvested >= 2 || cropStock >= 3,
            progress: `${Math.min(2, harvested)}/2 harvests`,
          },
          {
            label: 'Deliver produce via Shipping Bin or Garrison Supply',
            met: shipped >= 1,
            progress: `${shipped}/1 shipments`,
          },
        ];
      }),
      makeGoal('farmer_act2', 2, t2, 2, 'farmer_act1', (ctx) => {
        const lv = skillLv(ctx, 'farming');
        const food = Math.round(ctx.world?.foodReserves ?? 0);
        return [
          {
            label: 'Reach Farming Lv.3+',
            met: lv >= 3,
            progress: `Lv.${lv}/3`,
          },
          {
            label: 'Stockpile war rations to 75%+ Food Reserves',
            met: food >= 75,
            progress: `${food}%/75%`,
          },
        ];
      }),
      makeGoal('farmer_act3', 3, t3, 4, 'farmer_act2', (ctx) => {
        const rootHarvested = Boolean(ctx.world?.harvestedDemonRootThisRun) || itemCount(ctx, 'demon_root') >= 1;
        const food = Math.round(ctx.world?.foodReserves ?? 0);
        const lv = skillLv(ctx, 'farming');
        return [
          {
            label: 'Grow & harvest Ashen Demon-Resistant Roots',
            met: rootHarvested,
            progress: rootHarvested ? 'Demon-Root harvested' : '0/1 root',
          },
          {
            label: 'Sustain 80%+ Food Reserves at Farming Lv.4+',
            met: food >= 80 && lv >= 4,
            progress: `Food ${food}%/80% · Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  mage: (() => {
    const [t1, t2, t3] = titlesFor('mage');
    return [
      makeGoal('mage_act1', 1, t1, 1, undefined, (ctx) => {
        const spells = ctx.player?.discoveredSpells || [];
        const orinTrust = ctx.npcTrusts?.orin ?? 0;
        const lv = skillLv(ctx, 'arcana');
        return [
          {
            label: 'Synthesize a rune spell at the Tower Grimoire',
            met: spells.length >= 2,
            progress: `${spells.length}/2 spells`,
          },
          {
            label: 'Study with Archmage Orin (Trust 24+) or reach Arcana Lv.2+',
            met: orinTrust >= 24 || lv >= 2,
            progress: `Orin ${orinTrust}% · Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('mage_act2', 2, t2, 2, 'mage_act1', (ctx) => {
        const spells = ctx.player?.discoveredSpells || [];
        const lv = skillLv(ctx, 'arcana');
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        return [
          {
            label: 'Discover 3+ Grimoire spells at Arcana Lv.3+',
            met: spells.length >= 3 && lv >= 3,
            progress: `${spells.length}/3 spells · Lv.${lv}/3`,
          },
          {
            label: 'Field-test spells on 3+ demonic scouts',
            met: kills >= 3,
            progress: `${Math.min(3, kills)}/3 slain`,
          },
        ];
      }),
      makeGoal('mage_act3', 3, t3, 4, 'mage_act2', (ctx) => {
        const spells = ctx.player?.discoveredSpells || [];
        const hasChrono = spells.includes('Chrono Seal');
        const lv = skillLv(ctx, 'arcana');
        return [
          {
            label: 'Unlock the Time + Death rune spell (Chrono Seal)',
            met: hasChrono,
            progress: hasChrono ? 'Chrono Seal unlocked' : 'Missing Time + Death',
          },
          {
            label: 'Reach Arcana Lv.4+',
            met: lv >= 4,
            progress: `Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  cultivator: (() => {
    const [t1, t2, t3] = titlesFor('cultivator');
    return [
      makeGoal('cultivator_act1', 1, t1, 1, undefined, (ctx) => {
        const qi = ctx.player?.qiStage ?? 0;
        const lv = skillLv(ctx, 'cultivation');
        return [
          {
            label: 'Condense Qi to Stage 2+ at the Mountain Shrine',
            met: qi >= 2,
            progress: `Qi ${qi}/2`,
          },
          {
            label: 'Reach Cultivation Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('cultivator_act2', 2, t2, 2, 'cultivator_act1', (ctx) => {
        const qi = ctx.player?.qiStage ?? 0;
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        return [
          {
            label: 'Break through to Core Formation (Qi Stage 4+)',
            met: qi >= 4,
            progress: `Qi ${qi}/4`,
          },
          {
            label: 'Repel 3+ spirits or demons encroaching on the peaks',
            met: kills >= 3,
            progress: `${Math.min(3, kills)}/3 slain`,
          },
        ];
      }),
      makeGoal('cultivator_act3', 3, t3, 4, 'cultivator_act2', (ctx) => {
        const qi = ctx.player?.qiStage ?? 0;
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const climax = Boolean(ctx.world?.climaxCompletedThisRun);
        return [
          {
            label: 'Reach Peak Awakening (Qi Stage 7+)',
            met: qi >= 7,
            progress: `Qi ${qi}/7`,
          },
          {
            label: 'Descend to aid the valley (5+ demons slain or Climax anchored)',
            met: kills >= 5 || climax,
            progress: `${Math.min(5, kills)}/5 slain`,
          },
        ];
      }),
    ];
  })(),

  merchant: (() => {
    const [t1, t2, t3] = titlesFor('merchant');
    return [
      makeGoal('merchant_act1', 1, t1, 1, undefined, (ctx) => {
        const trades = ctx.world?.marketTradesThisRun ?? 0;
        const gold = Math.round(ctx.player?.gold ?? 0);
        const lv = skillLv(ctx, 'commerce');
        return [
          {
            label: 'Execute 2+ Morning Market trades (or amass 150g+ capital)',
            met: trades >= 2 || gold >= 150,
            progress: `${trades}/2 trades · ${gold}g`,
          },
          {
            label: 'Reach Commerce Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('merchant_act2', 2, t2, 2, 'merchant_act1', (ctx) => {
        const lv = skillLv(ctx, 'commerce');
        const gold = Math.round(ctx.player?.gold ?? 0);
        const trades = ctx.world?.marketTradesThisRun ?? 0;
        const tasksDone = ctx.world?.completedTaskIds?.length ?? 0;
        return [
          {
            label: 'Reach Commerce Lv.3+ & hold 250g+ Guild Capital',
            met: lv >= 3 && gold >= 250,
            progress: `Lv.${lv}/3 · ${gold}g/250g`,
          },
          {
            label: 'Complete 4+ market trades or 1+ Guild Task under shortages',
            met: trades >= 4 || tasksDone >= 1,
            progress: `${trades}/4 trades · ${tasksDone} tasks`,
          },
        ];
      }),
      makeGoal('merchant_act3', 3, t3, 4, 'merchant_act2', (ctx) => {
        const gold = Math.round(ctx.player?.gold ?? 0);
        const army = Math.round(ctx.world?.armySupplies ?? 0);
        const morale = Math.round(ctx.world?.villageMorale ?? 0);
        const lv = skillLv(ctx, 'commerce');
        const richOrFunded = gold >= 1000 || (gold >= 500 && army >= 70 && morale >= 70);
        return [
          {
            label: 'Amass 1,000g+ Treasury (or fund 70%+ Army & Morale with 500g+ capital)',
            met: richOrFunded,
            progress: `${gold}g/1,000g · Army ${army}% · Morale ${morale}%`,
          },
          {
            label: 'Reach Commerce Lv.4+',
            met: lv >= 4,
            progress: `Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  rogue: (() => {
    const [t1, t2, t3] = titlesFor('rogue');
    return [
      makeGoal('rogue_act1', 1, t1, 1, undefined, (ctx) => {
        const secrets = ctx.world?.secretsFound?.length ?? 0;
        const lv = skillLv(ctx, 'stealth');
        return [
          {
            label: 'Uncover 3+ villager secrets',
            met: secrets >= 3,
            progress: `${Math.min(3, secrets)}/3 secrets`,
          },
          {
            label: 'Reach Stealth Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('rogue_act2', 2, t2, 2, 'rogue_act1', (ctx) => {
        const frontier = hasZone(ctx, 'forest') || hasZone(ctx, 'mine');
        const lv = skillLv(ctx, 'stealth');
        const secrets = ctx.world?.secretsFound?.length ?? 0;
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        return [
          {
            label: 'Infiltrate Old Forest or Abyssal Mine at Stealth Lv.3+',
            met: frontier && lv >= 3,
            progress: `${frontier ? 'Zone charted' : 'Uncharted'} · Lv.${lv}/3`,
          },
          {
            label: 'Hold 4+ secrets & ambush 2+ shadow targets',
            met: secrets >= 4 && kills >= 2,
            progress: `${secrets}/4 secrets · ${kills}/2 slain`,
          },
        ];
      }),
      makeGoal('rogue_act3', 3, t3, 4, 'rogue_act2', (ctx) => {
        const secrets = ctx.world?.secretsFound?.length ?? 0;
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const lv = skillLv(ctx, 'stealth');
        return [
          {
            label: 'Sabotage Vanguard forces (4+ secrets, 4+ slain & Stealth Lv.4+)',
            met: secrets >= 4 && kills >= 4 && lv >= 4,
            progress: `${secrets}/4 secrets · ${kills}/4 slain · Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  alchemist: (() => {
    const [t1, t2, t3] = titlesFor('alchemist');
    return [
      makeGoal('alchemist_act1', 1, t1, 1, undefined, (ctx) => {
        const brewed = ctx.world?.potionsBrewedThisRun || [];
        const hasTonic =
          brewed.length >= 1 ||
          itemCount(ctx, 'herbal_tonic') >= 1 ||
          itemCount(ctx, 'plague_panacea') >= 1 ||
          Boolean(ctx.world?.plagueCuredThisRun);
        const lv = skillLv(ctx, 'alchemy');
        return [
          {
            label: 'Brew Moonleaf Tonic or Panacea at the Apothecary Lab',
            met: hasTonic,
            progress: `${brewed.length} formulas brewed`,
          },
          {
            label: 'Reach Alchemy Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('alchemist_act2', 2, t2, 2, 'alchemist_act1', (ctx) => {
        const lv = skillLv(ctx, 'alchemy');
        const healed = ctx.world?.patientsHealed ?? 0;
        const sick = ctx.sickNpcCount ?? 0;
        const cured = Boolean(ctx.world?.plagueCuredThisRun);
        const prevented = sick === 0 && itemCount(ctx, 'herbal_tonic') >= 2;
        return [
          {
            label: 'Reach Alchemy Lv.3+',
            met: lv >= 3,
            progress: `Lv.${lv}/3`,
          },
          {
            label: 'Treat villagers or hold 2+ preventative tonics with 0 active plague cases',
            met: healed >= 1 || cured || prevented,
            progress: `${healed} healed · ${sick} sick`,
          },
        ];
      }),
      makeGoal('alchemist_act3', 3, t3, 4, 'alchemist_act2', (ctx) => {
        const brewed = ctx.world?.potionsBrewedThisRun || [];
        const panaceaReady =
          brewed.includes('plague_panacea') ||
          itemCount(ctx, 'plague_panacea') >= 1 ||
          Boolean(ctx.world?.plagueCuredThisRun);
        const sick = ctx.sickNpcCount ?? 0;
        const healed = ctx.world?.patientsHealed ?? 0;
        const lv = skillLv(ctx, 'alchemy');
        return [
          {
            label: 'Distill the Sanctified Panacea',
            met: panaceaReady,
            progress: panaceaReady ? 'Panacea distilled' : '0/1 Panacea',
          },
          {
            label: 'Suppress Plague to 0 active cases (or cure 2+ patients) at Alchemy Lv.4+',
            met: (sick === 0 || healed >= 2) && lv >= 4,
            progress: `${sick} sick · ${healed} healed · Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  cook: (() => {
    const [t1, t2, t3] = titlesFor('cook');
    return [
      makeGoal('cook_act1', 1, t1, 1, undefined, (ctx) => {
        const cooked = ctx.world?.cookedDishes || [];
        const hasDish =
          cooked.length >= 1 ||
          itemCount(ctx, 'hearth_stew') >= 1 ||
          itemCount(ctx, 'war_feast') >= 1;
        const lv = skillLv(ctx, 'cooking');
        return [
          {
            label: 'Cook a Hearthside Stew or dish at the Tavern Hearth',
            met: hasDish,
            progress: `${cooked.length}/1 cooked`,
          },
          {
            label: 'Reach Cooking Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('cook_act2', 2, t2, 2, 'cook_act1', (ctx) => {
        const lv = skillLv(ctx, 'cooking');
        const cookedCount = ctx.world?.cookedDishes?.length ?? 0;
        const food = Math.round(ctx.world?.foodReserves ?? 0);
        const morale = Math.round(ctx.world?.villageMorale ?? 0);
        const shipped = ctx.world?.goodsShippedThisRun ?? 0;
        return [
          {
            label: 'Reach Cooking Lv.3+ & prepare 2+ dishes or rations',
            met: lv >= 3 && (cookedCount >= 2 || itemCount(ctx, 'hearth_stew') >= 2 || shipped >= 1 || itemCount(ctx, 'war_feast') >= 1),
            progress: `Lv.${lv}/3 · ${cookedCount} dishes`,
          },
          {
            label: 'Keep Food Reserves & Village Morale at 60%+',
            met: food >= 60 && morale >= 60,
            progress: `Food ${food}% · Morale ${morale}%`,
          },
        ];
      }),
      makeGoal('cook_act3', 3, t3, 4, 'cook_act2', (ctx) => {
        const cooked = ctx.world?.cookedDishes || [];
        const hasBanquet = cooked.includes('war_feast') || itemCount(ctx, 'war_feast') >= 1;
        const lv = skillLv(ctx, 'cooking');
        return [
          {
            label: 'Prepare the Vanguard War Banquet',
            met: hasBanquet,
            progress: hasBanquet ? 'War Banquet ready' : '0/1 Banquet',
          },
          {
            label: 'Reach Cooking Lv.4+',
            met: lv >= 4,
            progress: `Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  tailor: (() => {
    const [t1, t2, t3] = titlesFor('tailor');
    return [
      makeGoal('tailor_act1', 1, t1, 1, undefined, (ctx) => {
        const sewn = ctx.world?.outfitsSewnThisRun || [];
        const hasGarment =
          sewn.length >= 1 ||
          itemCount(ctx, 'guard_uniform') >= 1 ||
          itemCount(ctx, 'demon_disguise') >= 1 ||
          itemCount(ctx, 'unbroken_mantle') >= 1 ||
          Boolean(ctx.world?.mantleWovenThisRun);
        const lv = skillLv(ctx, 'tailoring');
        return [
          {
            label: 'Sew a cloak or Militia Brigandine at the Tailor Loom',
            met: hasGarment,
            progress: `${sewn.length}/1 garments`,
          },
          {
            label: 'Reach Tailoring Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('tailor_act2', 2, t2, 2, 'tailor_act1', (ctx) => {
        const lv = skillLv(ctx, 'tailoring');
        const sewn = ctx.world?.outfitsSewnThisRun || [];
        const army = Math.round(ctx.world?.armySupplies ?? 0);
        const shipped = ctx.world?.goodsShippedThisRun ?? 0;
        const clothed =
          sewn.length >= 2 ||
          shipped >= 1 ||
          Boolean(ctx.world?.mantleWovenThisRun) ||
          itemCount(ctx, 'guard_uniform') >= 2;
        return [
          {
            label: 'Reach Tailoring Lv.3+',
            met: lv >= 3,
            progress: `Lv.${lv}/3`,
          },
          {
            label: 'Clothe the militia (2+ pieces or garrison delivery) & hold 60%+ Army Supplies',
            met: clothed && army >= 60,
            progress: `${sewn.length} sewn · Army ${army}%`,
          },
        ];
      }),
      makeGoal('tailor_act3', 3, t3, 4, 'tailor_act2', (ctx) => {
        const mantleDone =
          Boolean(ctx.world?.mantleWovenThisRun) ||
          itemCount(ctx, 'unbroken_mantle') >= 1 ||
          ctx.player?.equippedOutfitId === 'unbroken_mantle';
        const lv = skillLv(ctx, 'tailoring');
        return [
          {
            label: 'Weave The Unbroken Mantle',
            met: mantleDone,
            progress: mantleDone ? 'Mantle woven' : '0/1 Mantle',
          },
          {
            label: 'Reach Tailoring Lv.4+',
            met: lv >= 4,
            progress: `Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  fisher: (() => {
    const [t1, t2, t3] = titlesFor('fisher');
    return [
      makeGoal('fisher_act1', 1, t1, 1, undefined, (ctx) => {
        const caught = ctx.world?.fishCaughtThisRun ?? 0;
        const fishOwned = itemCount(ctx, 'river_fish');
        const lv = skillLv(ctx, 'fishing');
        return [
          {
            label: 'Reel in 3+ catches at the Harbor Pier',
            met: caught >= 3 || fishOwned >= 3 || Boolean(ctx.world?.fishRelicFoundThisRun),
            progress: `${Math.min(3, Math.max(caught, fishOwned))}/3 catches`,
          },
          {
            label: 'Reach Fishing Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('fisher_act2', 2, t2, 2, 'fisher_act1', (ctx) => {
        const caught = ctx.world?.fishCaughtThisRun ?? 0;
        const fishOwned = itemCount(ctx, 'river_fish');
        const lv = skillLv(ctx, 'fishing');
        return [
          {
            label: 'Reach Fishing Lv.3+',
            met: lv >= 3,
            progress: `Lv.${lv}/3`,
          },
          {
            label: 'Haul 8+ total catches from rising abyssal tides',
            met: caught >= 8 || fishOwned >= 6 || Boolean(ctx.world?.fishRelicFoundThisRun),
            progress: `${Math.min(8, Math.max(caught, fishOwned))}/8 catches`,
          },
        ];
      }),
      makeGoal('fisher_act3', 3, t3, 4, 'fisher_act2', (ctx) => {
        const relic =
          Boolean(ctx.world?.fishRelicFoundThisRun) ||
          itemCount(ctx, 'sleepless_fish') >= 1 ||
          Boolean(ctx.legacy?.fishRelicFound);
        return [
          {
            label: 'Catch "The Sleepless Leviathan-Fry"',
            met: relic,
            progress: relic ? 'Leviathan-Fry caught' : '0/1 Abyssal catch',
          },
        ];
      }),
    ];
  })(),

  lumberjack: (() => {
    const [t1, t2, t3] = titlesFor('lumberjack');
    return [
      makeGoal('lumberjack_act1', 1, t1, 1, undefined, (ctx) => {
        const felled = ctx.world?.treesFelledThisRun ?? 0;
        const wood = itemCount(ctx, 'wood_common');
        const lv = skillLv(ctx, 'woodcutting');
        return [
          {
            label: 'Fell 3+ trees in Old Forest',
            met: felled >= 3 || wood >= 5 || Boolean(ctx.world?.forestPactMadeThisRun),
            progress: `${Math.min(3, felled)}/3 trees`,
          },
          {
            label: 'Reach Woodcutting Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('lumberjack_act2', 2, t2, 2, 'lumberjack_act1', (ctx) => {
        const lv = skillLv(ctx, 'woodcutting');
        const spirit = itemCount(ctx, 'spirit_wood');
        const pact = Boolean(ctx.world?.forestPactMadeThisRun);
        const army = Math.round(ctx.world?.armySupplies ?? 0);
        return [
          {
            label: 'Reach Woodcutting Lv.3+',
            met: lv >= 3,
            progress: `Lv.${lv}/3`,
          },
          {
            label: 'Harvest Spirit Wood or bolster town palisades (60%+ Army)',
            met: spirit >= 1 || pact || army >= 60,
            progress: `${spirit} Spirit Wood · Army ${army}%`,
          },
        ];
      }),
      makeGoal('lumberjack_act3', 3, t3, 4, 'lumberjack_act2', (ctx) => {
        const pact = Boolean(ctx.world?.forestPactMadeThisRun);
        const spirit = itemCount(ctx, 'spirit_wood');
        const lv = skillLv(ctx, 'woodcutting');
        return [
          {
            label: 'Forge the Ancient Forest Pact or stockpile 3+ Spirit Wood',
            met: pact || spirit >= 3,
            progress: pact ? 'Forest Pact forged' : `${spirit}/3 Spirit Wood`,
          },
          {
            label: 'Reach Woodcutting Lv.4+',
            met: lv >= 4,
            progress: `Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  miner: (() => {
    const [t1, t2, t3] = titlesFor('miner');
    return [
      makeGoal('miner_act1', 1, t1, 1, undefined, (ctx) => {
        const mined = ctx.world?.oresMinedThisRun ?? 0;
        const oreStock = itemCount(ctx, 'iron_ore') >= 2 && itemCount(ctx, 'coal') >= 1;
        const lv = skillLv(ctx, 'mining');
        return [
          {
            label: 'Excavate 3+ iron & coal veins in the Abyssal Mine',
            met: mined >= 3 || oreStock || Boolean(ctx.legacy?.abyssSealed),
            progress: `${Math.min(3, mined)}/3 veins`,
          },
          {
            label: 'Reach Mining Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('miner_act2', 2, t2, 2, 'miner_act1', (ctx) => {
        const lv = skillLv(ctx, 'mining');
        const abyssal = itemCount(ctx, 'abyssal_ore');
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const sealed = Boolean(ctx.legacy?.abyssSealed);
        return [
          {
            label: 'Reach Mining Lv.3+',
            met: lv >= 3,
            progress: `Lv.${lv}/3`,
          },
          {
            label: 'Extract Abyssal Ore or defeat 3+ subterranean threats',
            met: abyssal >= 1 || kills >= 3 || sealed,
            progress: `${abyssal} Abyssal Ore · ${kills}/3 slain`,
          },
        ];
      }),
      makeGoal('miner_act3', 3, t3, 3, 'miner_act2', (ctx) => {
        const sealed = Boolean(ctx.legacy?.abyssSealed);
        const abyssal = itemCount(ctx, 'abyssal_ore');
        const lv = skillLv(ctx, 'mining');
        return [
          {
            label: 'Seal the Abyssal Shaft or extract 3+ Abyssal Ore',
            met: sealed || abyssal >= 3,
            progress: sealed ? 'Shaft sealed' : `${abyssal}/3 Abyssal Ore`,
          },
          {
            label: 'Reach Mining Lv.4+',
            met: lv >= 4,
            progress: `Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  bard: (() => {
    const [t1, t2, t3] = titlesFor('bard');
    return [
      makeGoal('bard_act1', 1, t1, 1, undefined, (ctx) => {
        const songs = ctx.world?.songsPerformed ?? 0;
        const testimonies = ctx.world?.testimoniesCollected?.length ?? 0;
        return [
          {
            label: 'Perform on stage at The Cracked Cup Tavern',
            met: songs >= 1,
            progress: `${songs}/1 ballads`,
          },
          {
            label: 'Collect 3+ villager testimonies',
            met: testimonies >= 3,
            progress: `${Math.min(3, testimonies)}/3 testimonies`,
          },
        ];
      }),
      makeGoal('bard_act2', 2, t2, 2, 'bard_act1', (ctx) => {
        const lv = skillLv(ctx, 'lore');
        const songs = ctx.world?.songsPerformed ?? 0;
        const testimonies = ctx.world?.testimoniesCollected?.length ?? 0;
        return [
          {
            label: 'Reach Lore Lv.3+',
            met: lv >= 3,
            progress: `Lv.${lv}/3`,
          },
          {
            label: 'Perform 3+ ballads & preserve 3+ eyewitness testimonies',
            met: songs >= 3 && testimonies >= 3,
            progress: `${songs}/3 ballads · ${testimonies}/3 testimonies`,
          },
        ];
      }),
      makeGoal('bard_act3', 3, t3, 4, 'bard_act2', (ctx) => {
        const chron = ctx.world?.chronicleWritten ?? 'none';
        const lv = skillLv(ctx, 'lore');
        return [
          {
            label: 'Publish the Official Chronicle on the Tavern Stage',
            met: chron !== 'none',
            progress: chron !== 'none' ? chron.replace('_', ' ') : 'Unpublished',
          },
          {
            label: 'Reach Lore Lv.4+',
            met: lv >= 4,
            progress: `Lv.${lv}/4`,
          },
        ];
      }),
    ];
  })(),

  noble: (() => {
    const [t1, t2, t3] = titlesFor('noble');
    return [
      makeGoal('noble_act1', 1, t1, 1, undefined, (ctx) => {
        const decrees = ctx.world?.decreesResolved ?? 0;
        const morale = Math.round(ctx.world?.villageMorale ?? 0);
        const lv = skillLv(ctx, 'politics');
        return [
          {
            label: 'Sign 1+ Town Hall decree',
            met: decrees >= 1,
            progress: `${decrees}/1 decrees`,
          },
          {
            label: 'Hold Village Morale at 55%+ & reach Politics Lv.2+',
            met: morale >= 55 && lv >= 2,
            progress: `Morale ${morale}%/55% · Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('noble_act2', 2, t2, 2, 'noble_act1', (ctx) => {
        const decrees = ctx.world?.decreesResolved ?? 0;
        const lv = skillLv(ctx, 'politics');
        return [
          {
            label: 'Sign 3+ Town Hall wartime decrees',
            met: decrees >= 3,
            progress: `${Math.min(3, decrees)}/3 decrees`,
          },
          {
            label: 'Reach Politics Lv.3+',
            met: lv >= 3,
            progress: `Lv.${lv}/3`,
          },
        ];
      }),
      makeGoal('noble_act3', 3, t3, 4, 'noble_act2', (ctx) => {
        const morale = Math.round(ctx.world?.villageMorale ?? 0);
        const army = Math.round(ctx.world?.armySupplies ?? 0);
        const pact = Boolean(ctx.world?.nobleBribedThisRun) || Boolean(ctx.legacy?.nobleBribedDemon);
        return [
          {
            label: 'Hold 65%+ Morale & Army Supplies (or seal the Demon Envoy Pact)',
            met: (morale >= 65 && army >= 65) || pact,
            progress: pact ? 'Envoy Pact sealed' : `Morale ${morale}%/65% · Army ${army}%/65%`,
          },
        ];
      }),
    ];
  })(),

  soldier: (() => {
    const [t1, t2, t3] = titlesFor('soldier');
    return [
      makeGoal('soldier_act1', 1, t1, 1, undefined, (ctx) => {
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const lv = skillLv(ctx, 'combat');
        return [
          {
            label: 'Clear 2+ forest or border raiders',
            met: kills >= 2,
            progress: `${Math.min(2, kills)}/2 slain`,
          },
          {
            label: 'Reach Combat Lv.2+',
            met: lv >= 2,
            progress: `Lv.${lv}/2`,
          },
        ];
      }),
      makeGoal('soldier_act2', 2, t2, 2, 'soldier_act1', (ctx) => {
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const lv = skillLv(ctx, 'combat');
        const trauma = Math.round(ctx.player?.trauma ?? 0);
        return [
          {
            label: 'Defeat 4+ raiders & reach Combat Lv.3+',
            met: kills >= 4 && lv >= 3,
            progress: `${Math.min(4, kills)}/4 slain · Lv.${lv}/3`,
          },
          {
            label: 'Keep battle Trauma below breaking (<50%)',
            met: trauma < 50,
            progress: `Trauma ${trauma}%`,
          },
        ];
      }),
      makeGoal('soldier_act3', 3, t3, 4, 'soldier_act2', (ctx) => {
        const army = Math.round(ctx.world?.armySupplies ?? 0);
        const kills = ctx.world?.demonsSlainThisRun ?? 0;
        const trauma = Math.round(ctx.player?.trauma ?? 0);
        const lv = skillLv(ctx, 'combat');
        return [
          {
            label: 'Hold the East Breach (Army 70%+, 6+ slain, Combat Lv.4+, Trauma <50%)',
            met: army >= 70 && kills >= 6 && lv >= 4 && trauma < 50,
            progress: `Army ${army}% · ${kills}/6 slain · Lv.${lv}/4 · Trauma ${trauma}%`,
          },
        ];
      }),
    ];
  })(),
};

export function evaluateProfessionActProgression(
  professionId: ProfessionId,
  ctx: ActGoalEvalContext
): EvaluatedActProgression {
  const goals = PROFESSION_ACT_GOALS[professionId] || [];
  const currentPhase = Math.max(1, Math.min(4, Number(ctx.world?.phase ?? 1))) as InvasionPhase;
  const previouslyCompleted = new Set(ctx.world?.completedActGoals || []);
  const completedIds: string[] = [];
  const evaluatedGoals: EvaluatedActGoal[] = [];

  for (const goal of goals) {
    const { met: goalMet, requirements } = goal.evaluate(ctx);
    const prerequisiteMet = !goal.requiresGoalId || completedIds.includes(goal.requiresGoalId);
    const timingMet = currentPhase >= goal.minPhase;
    const unlocked = prerequisiteMet && timingMet;
    const alreadyDone = previouslyCompleted.has(goal.id);
    const completed = alreadyDone || (unlocked && goalMet);

    if (completed) {
      completedIds.push(goal.id);
    }

    const missingReasons: string[] = [];
    if (!completed) {
      if (!prerequisiteMet) {
        const prevAct = goal.act === 2 ? 'I' : 'II';
        missingReasons.push(`Complete Act ${prevAct} first`);
      }
      if (!timingMet) {
        missingReasons.push(`Unlocks in Phase ${goal.minPhase} (Day ${PHASE_OPEN_DAYS[goal.minPhase]}+)`);
      }
      for (const req of requirements) {
        if (!req.met) {
          missingReasons.push(req.label);
        }
      }
    }

    const status: EvaluatedActGoal['status'] = completed
      ? 'completed'
      : !prerequisiteMet
        ? 'locked'
        : !timingMet
          ? 'awaiting_phase'
          : 'active';

    evaluatedGoals.push({
      id: goal.id,
      act: goal.act,
      title: goal.title,
      requiresGoalId: goal.requiresGoalId,
      minPhase: goal.minPhase,
      prerequisiteMet,
      timingMet,
      goalMet,
      unlocked,
      completed,
      status,
      requirements,
      missingReasons,
    });
  }

  const nextGoal = evaluatedGoals.find((g) => !g.completed);
  const currentAct: 1 | 2 | 3 = nextGoal ? nextGoal.act : 3;
  const nextObjectiveSummary = nextGoal
    ? nextGoal.missingReasons[0] || nextGoal.title
    : 'All 3 Acts complete — prepared for the Final Climax.';

  return {
    professionId,
    currentAct,
    completedCount: completedIds.length,
    total: goals.length,
    completedIds,
    goals: evaluatedGoals,
    nextObjectiveSummary,
  };
}

export function evaluateProfessionActGoals(
  professionId: ProfessionId,
  ctx: ActGoalEvalContext
): { completed: string[]; total: number } {
  const res = evaluateProfessionActProgression(professionId, ctx);
  return { completed: res.completedIds, total: res.total };
}

export function getNpcActGuidance(
  professionId: ProfessionId,
  progression: EvaluatedActProgression,
  npcId: string
): string | null {
  const prof = getProfessionById(professionId);
  const active = progression.goals.find((g) => !g.completed);
  const mentorMap: Partial<Record<ProfessionId, string>> = {
    hero: 'kael',
    soldier: 'kael',
    blacksmith: 'bob',
    farmer: 'mara',
    mage: 'orin',
    cultivator: 'orin',
    merchant: 'cedric',
    rogue: 'lyra',
    alchemist: 'elena',
    cook: 'lyra',
    tailor: 'aria',
    fisher: 'cora',
    lumberjack: 'tomas',
    miner: 'garrick',
    bard: 'lyra',
    noble: 'aldous',
  };

  const isMentor = mentorMap[professionId] === npcId;
  if (!active) {
    return isMentor
      ? `"Every Act of your ${prof.name} path stands fulfilled. Anchor your War Climax whenever you are ready."`
      : null;
  }

  if (active.status === 'awaiting_phase') {
    return isMentor
      ? `"You have already met the craft for Act ${active.act}—bide your strength until Phase ${active.minPhase} (Day ${PHASE_OPEN_DAYS[active.minPhase]}+)."`
      : null;
  }

  if (isMentor) {
    const nextStep = active.requirements.find((r) => !r.met)?.label || active.title;
    return `"Your Act ${active.act} focus: ${nextStep}."`;
  }

  if (progression.completedCount >= 2) {
    return `"Word around Plaza Mayor says you've carried your ${prof.name} work into Act III—keep holding the line."`;
  }
  return null;
}
