import { ProfessionId } from '../types';
import { PROFESSIONS } from './professions';

export interface ProfessionActGoal {
  id: string;
  act: 1 | 2 | 3;
  title: string;
  /** Short player-facing explanation of the measurable objective. */
  description: string;
  /** Numeric target shown in the journal. */
  target: number;
  /** Earliest day this act can resolve (campaign pacing). */
  minDay?: number;
  /** Earliest phase this act can resolve. */
  minPhase?: number;
  /** Current numeric progress toward the target. */
  value: (ctx: ActGoalContext) => number;
  /** Optional additional condition for compound objectives. */
  condition?: (ctx: ActGoalContext) => boolean;
}

export interface ActGoalContext {
  player?: {
    skills?: Record<string, { level: number }>;
    gold?: number;
    qiStage?: number;
    trauma?: number;
    discoveredSpells?: string[];
    inventory?: Array<{ id: string; qty: number }>;
    questsCompletedCount?: number;
  };
  world?: {
    day?: number;
    phase?: number;
    foodReserves?: number;
    armySupplies?: number;
    villageMorale?: number;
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
  };
  legacy?: {
    abyssSealed?: boolean;
    forgedWeaponId?: string | null;
    cookTraditions?: string[];
    tailorMantles?: number;
  };
  sickNpcCount?: number;
}

export interface ActGoalProgress {
  id: string;
  act: 1 | 2 | 3;
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
  locked: boolean;
}

export interface ActProgressSummary {
  goals: ActGoalProgress[];
  completed: string[];
  total: number;
  /** Highest act unlocked by completed objectives (1..3). */
  stage: 1 | 2 | 3;
  nextActTitle: string | null;
}

const skill = (key: string, target: number) => (ctx: ActGoalContext) =>
  ctx.player?.skills?.[key]?.level ?? 1;

const itemCount = (id: string) => (ctx: ActGoalContext) =>
  ctx.player?.inventory?.find((s) => s.id === id)?.qty ?? 0;

const day = (ctx: ActGoalContext) => ctx.world?.day ?? 1;
const phase = (ctx: ActGoalContext) => ctx.world?.phase ?? 1;

interface GoalSpec {
  title: string;
  description: string;
  target: number;
  minDay?: number;
  minPhase?: number;
  value: (ctx: ActGoalContext) => number;
  condition?: (ctx: ActGoalContext) => boolean;
}

/**
 * Each profession has one measurable objective per campaign act. Values are
 * read from live run state (skills, inventory, town reserves, story flags), so
 * the journal can show real progress rather than a static checklist.
 */
const ACT_GOAL_SPECS: Record<ProfessionId, [GoalSpec, GoalSpec, GoalSpec]> = {
  hero: [
    {
      title: 'Train with the Barracks',
      description: 'Reach Combat Lv.2 and complete 2 village tasks.',
      target: 2,
      value: skill('combat', 2),
      condition: (ctx) => (ctx.player?.questsCompletedCount ?? 0) >= 2,
    },
    {
      title: 'Break the Vanguard',
      description: 'Slay 8 demons in a single life.',
      target: 8,
      minDay: 91,
      value: (ctx) => ctx.world?.demonsSlainThisRun ?? 0,
    },
    {
      title: 'Face Malakor',
      description: 'Defeat the Demon King at the Frontier Gate.',
      target: 1,
      minDay: 271,
      value: (ctx) => (ctx.world?.demonKingDefeated ? 1 : 0),
    },
  ],
  blacksmith: [
    {
      title: 'Master the Anvil',
      description: 'Reach Smithing Lv.2 and stock 4 Iron Ore.',
      target: 2,
      value: skill('smithing', 2),
      condition: (ctx) => itemCount('iron_ore')(ctx) >= 4,
    },
    {
      title: 'Supply the Militia',
      description: 'Forge a steel blade for the garrison.',
      target: 1,
      minDay: 91,
      value: (ctx) =>
        Math.max(itemCount('steel_blade')(ctx), ctx.legacy?.forgedWeaponId ? 1 : 0),
    },
    {
      title: 'Forge a Legend',
      description: 'Forge Matademonios or Última Esperanza.',
      target: 1,
      minDay: 271,
      value: (ctx) =>
        ctx.legacy?.forgedWeaponId === 'ultima_esperanza' ||
        ctx.legacy?.forgedWeaponId === 'demon_slayer' ||
        itemCount('ultima_esperanza')(ctx) > 0 ||
        itemCount('demon_slayer')(ctx) > 0
          ? 1
          : 0,
    },
  ],
  farmer: [
    {
      title: 'Work the Furrows',
      description: 'Reach Farming Lv.2 and harvest 4 Wheat.',
      target: 2,
      value: skill('farming', 2),
      condition: (ctx) => itemCount('wheat')(ctx) >= 4,
    },
    {
      title: 'Fill the Granary',
      description: 'Raise Food Reserves to 70.',
      target: 70,
      minDay: 91,
      value: (ctx) => ctx.world?.foodReserves ?? 0,
    },
    {
      title: 'Store the Last Harvest',
      description: 'Raise Food Reserves to 85 before the eclipse.',
      target: 85,
      minDay: 271,
      value: (ctx) => ctx.world?.foodReserves ?? 0,
    },
  ],
  mage: [
    {
      title: 'Read the Ley Lines',
      description: 'Reach Arcana Lv.2 and hold 3 Mana Shards.',
      target: 2,
      value: skill('arcana', 2),
      condition: (ctx) => itemCount('mana_crystal')(ctx) >= 3,
    },
    {
      title: 'Open the Grimoire',
      description: 'Discover 3 rune spells.',
      target: 3,
      minDay: 91,
      value: (ctx) => ctx.player?.discoveredSpells?.length ?? 0,
    },
    {
      title: 'Seal the Rift',
      description: 'Discover 6 rune spells.',
      target: 6,
      minDay: 271,
      value: (ctx) => ctx.player?.discoveredSpells?.length ?? 0,
    },
  ],
  cultivator: [
    {
      title: 'Breathe the Mountain',
      description: 'Reach Cultivation Lv.2 and Qi Stage 2.',
      target: 2,
      value: skill('cultivation', 2),
      condition: (ctx) => (ctx.player?.qiStage ?? 0) >= 2,
    },
    {
      title: 'Open the Meridian',
      description: 'Reach Qi Stage 5.',
      target: 5,
      minDay: 91,
      value: (ctx) => ctx.player?.qiStage ?? 0,
    },
    {
      title: 'Awaken',
      description: 'Reach Qi Stage 10.',
      target: 10,
      minDay: 271,
      value: (ctx) => ctx.player?.qiStage ?? 0,
    },
  ],
  merchant: [
    {
      title: 'Open the Ledger',
      description: 'Reach Commerce Lv.2 and hold 200 gold.',
      target: 2,
      value: skill('commerce', 2),
      condition: (ctx) => (ctx.player?.gold ?? 0) >= 200,
    },
    {
      title: 'Win the War Contracts',
      description: 'Hold 500 gold in the family purse.',
      target: 500,
      minDay: 91,
      value: (ctx) => ctx.player?.gold ?? 0,
    },
    {
      title: 'Sign the Grand Charter',
      description: 'Hold 1000 gold for the next generation.',
      target: 1000,
      minDay: 271,
      value: (ctx) => ctx.player?.gold ?? 0,
    },
  ],
  rogue: [
    {
      title: 'Learn Quiet Feet',
      description: 'Reach Stealth Lv.2 and uncover 2 secrets.',
      target: 2,
      value: skill('stealth', 2),
      condition: (ctx) => (ctx.world?.secretsFound?.length ?? 0) >= 2,
    },
    {
      title: 'Walk the Long Shadow',
      description: 'Uncover 4 secrets in one life.',
      target: 4,
      minDay: 91,
      value: (ctx) => ctx.world?.secretsFound?.length ?? 0,
    },
    {
      title: 'Become the Unseen Hand',
      description: 'Uncover 6 secrets before the eclipse.',
      target: 6,
      minDay: 271,
      value: (ctx) => ctx.world?.secretsFound?.length ?? 0,
    },
  ],
  alchemist: [
    {
      title: 'Gather Bitter Leaves',
      description: 'Reach Alchemy Lv.2 and gather 5 Moonleaf Herbs.',
      target: 2,
      value: skill('alchemy', 2),
      condition: (ctx) => itemCount('wild_herb')(ctx) >= 5,
    },
    {
      title: 'Staff the Plague Ward',
      description: 'Treat 3 patients.',
      target: 3,
      minDay: 91,
      value: (ctx) => ctx.world?.patientsHealed ?? 0,
    },
    {
      title: 'Brew the Panacea',
      description: 'Cure the Demon Plague.',
      target: 1,
      minDay: 271,
      value: (ctx) => (ctx.world?.plagueCuredThisRun ? 1 : 0),
    },
  ],
  cook: [
    {
      title: 'Keep the Hearth',
      description: 'Reach Cooking Lv.2 and cook a Hearthside Stew.',
      target: 2,
      value: skill('cooking', 2),
      condition: (ctx) => (ctx.world?.cookedDishes?.length ?? 0) >= 1,
    },
    {
      title: 'Cook War Rations',
      description: 'Cook 2 different dishes for the militia.',
      target: 2,
      minDay: 91,
      value: (ctx) => ctx.world?.cookedDishes?.length ?? 0,
    },
    {
      title: 'Prepare the Last Banquet',
      description: 'Cook 3 different dishes, including a war feast.',
      target: 3,
      minDay: 271,
      value: (ctx) => ctx.world?.cookedDishes?.length ?? 0,
      condition: (ctx) =>
        (ctx.world?.cookedDishes || []).some((id) =>
          ['war_feast', 'demon_delicacy'].includes(id)
        ),
    },
  ],
  tailor: [
    {
      title: 'Make a Clean Seam',
      description: 'Reach Tailoring Lv.2 and hold 5 Linen Cloth.',
      target: 2,
      value: skill('tailoring', 2),
      condition: (ctx) => itemCount('linen_cloth')(ctx) >= 5,
    },
    {
      title: 'Clothe the Militia',
      description: 'Sew a Militia Brigandine or Ashen Veil Cloak.',
      target: 1,
      minDay: 91,
      value: (ctx) =>
        Math.max(itemCount('guard_uniform')(ctx), itemCount('demon_disguise')(ctx)) > 0 ? 1 : 0,
    },
    {
      title: 'Weave the Unbroken Mantle',
      description: 'Weave the Unbroken Mantle for the final stand.',
      target: 1,
      minDay: 271,
      value: (ctx) =>
        ctx.world?.mantleWovenThisRun ||
        itemCount('unbroken_mantle')(ctx) > 0 ||
        (ctx.legacy?.tailorMantles ?? 0) > 0
          ? 1
          : 0,
    },
  ],
  fisher: [
    {
      title: 'Learn River Patience',
      description: 'Reach Fishing Lv.2 and catch 5 Silver Perch.',
      target: 2,
      value: skill('fishing', 2),
      condition: (ctx) => itemCount('river_fish')(ctx) >= 5,
    },
    {
      title: 'Follow the Deep Current',
      description: 'Catch 10 Silver Perch in one life.',
      target: 10,
      minDay: 91,
      value: (ctx) => itemCount('river_fish')(ctx),
    },
    {
      title: 'Land the Sleepless Fry',
      description: 'Land the Sleepless Leviathan-Fry.',
      target: 1,
      minDay: 271,
      value: (ctx) =>
        ctx.world?.fishRelicFoundThisRun || itemCount('sleepless_fish')(ctx) > 0 ? 1 : 0,
    },
  ],
  lumberjack: [
    {
      title: 'Take Only What Falls',
      description: 'Reach Woodcutting Lv.2 and hold 8 Common Wood.',
      target: 2,
      value: skill('woodcutting', 2),
      condition: (ctx) => itemCount('wood_common')(ctx) >= 8,
    },
    {
      title: 'Find the Spirit Wood',
      description: 'Hold 2 Spirit Wood.',
      target: 2,
      minDay: 91,
      value: (ctx) => itemCount('spirit_wood')(ctx),
    },
    {
      title: 'Make the Forest Pact',
      description: 'Make the Forest Pact with the old roots.',
      target: 1,
      minDay: 271,
      value: (ctx) => (ctx.world?.forestPactMadeThisRun ? 1 : 0),
    },
  ],
  miner: [
    {
      title: 'Open the Shallow Vein',
      description: 'Reach Mining Lv.2 and hold 6 Iron Ore.',
      target: 2,
      value: skill('mining', 2),
      condition: (ctx) => itemCount('iron_ore')(ctx) >= 6,
    },
    {
      title: 'Descend the Deep Shaft',
      description: 'Hold 2 Abyssal Ore.',
      target: 2,
      minDay: 91,
      value: (ctx) => itemCount('abyssal_ore')(ctx),
    },
    {
      title: 'Seal the Abyss',
      description: 'Seal the Abyssal Shaft beneath the world.',
      target: 1,
      minDay: 271,
      value: (ctx) => (ctx.legacy?.abyssSealed ? 1 : 0),
    },
  ],
  bard: [
    {
      title: 'Sing the First Verse',
      description: 'Reach Lore Lv.2 and perform 2 songs.',
      target: 2,
      value: skill('lore', 2),
      condition: (ctx) => (ctx.world?.songsPerformed ?? 0) >= 2,
    },
    {
      title: 'Carry the Wartime Song',
      description: 'Perform 5 songs.',
      target: 5,
      minDay: 91,
      value: (ctx) => ctx.world?.songsPerformed ?? 0,
    },
    {
      title: 'Publish the Chronicle',
      description: 'Publish an official chronicle of the war.',
      target: 1,
      minDay: 271,
      value: (ctx) => (ctx.world?.chronicleWritten !== 'none' ? 1 : 0),
    },
  ],
  noble: [
    {
      title: 'Learn the Magistrate’s Seal',
      description: 'Reach Politics Lv.2 and resolve 2 decrees.',
      target: 2,
      value: skill('politics', 2),
      condition: (ctx) => (ctx.world?.decreesResolved ?? 0) >= 2,
    },
    {
      title: 'Survive the Hungry Winter',
      description: 'Resolve 5 decrees.',
      target: 5,
      minDay: 91,
      value: (ctx) => ctx.world?.decreesResolved ?? 0,
    },
    {
      title: 'Carry the Weight of the Wall',
      description: 'Raise Village Morale to 85.',
      target: 85,
      minDay: 271,
      value: (ctx) => ctx.world?.villageMorale ?? 0,
    },
  ],
  soldier: [
    {
      title: 'Learn to Hold the Line',
      description: 'Reach Combat Lv.2 and slay 3 demons.',
      target: 2,
      value: skill('combat', 2),
      condition: (ctx) => (ctx.world?.demonsSlainThisRun ?? 0) >= 3,
    },
    {
      title: 'Man the Garrison',
      description: 'Raise Army Supplies to 70.',
      target: 70,
      minDay: 91,
      value: (ctx) => ctx.world?.armySupplies ?? 0,
    },
    {
      title: 'Give the Last Order',
      description: 'Slay 6 demons while keeping Trauma under 50.',
      target: 6,
      minDay: 271,
      value: (ctx) =>
        (ctx.player?.trauma ?? 100) < 50 ? (ctx.world?.demonsSlainThisRun ?? 0) : 0,
    },
  ],
};

/**
 * Builds the per-profession act table from the profession's authored act text
 * so titles stay in sync with the design document.
 */
export const PROFESSION_ACT_GOALS: Record<ProfessionId, ProfessionActGoal[]> = {} as Record<
  ProfessionId,
  ProfessionActGoal[]
>;

for (const p of PROFESSIONS) {
  const specs = ACT_GOAL_SPECS[p.id];
  PROFESSION_ACT_GOALS[p.id] = specs.map((spec, index) => ({
    id: `${p.id}_act${index + 1}`,
    act: (index + 1) as 1 | 2 | 3,
    title: spec.title,
    description: `${spec.description} — ${p.actGoals[index] || ''}`.trim(),
    target: spec.target,
    minDay: spec.minDay,
    minPhase: spec.minPhase,
    value: spec.value,
    condition: spec.condition,
  }));
}

/**
 * Evaluates the campaign sequentially: an act is only unlocked when every
 * previous act is complete. The returned `goals` include numeric progress and
 * lock state for the journal UI.
 */
export function evaluateProfessionActGoals(
  professionId: ProfessionId,
  ctx: ActGoalContext
): ActProgressSummary {
  const goals = PROFESSION_ACT_GOALS[professionId] || [];
  const completed: string[] = [];
  const progress: ActGoalProgress[] = [];
  let stage: 1 | 2 | 3 = 1;

  for (const goal of goals) {
    const locked = goal.act > stage;
    const raw = Math.max(0, goal.value(ctx));
    const current = Math.min(goal.target, raw);
    const dayOk = (ctx.world?.day ?? 1) >= (goal.minDay ?? 0);
    const phaseOk = (ctx.world?.phase ?? 1) >= (goal.minPhase ?? 0);
    const conditionOk = goal.condition ? goal.condition(ctx) : true;
    const met = !locked && current >= goal.target && dayOk && phaseOk && conditionOk;

    if (met) {
      completed.push(goal.id);
      if (goal.act === stage && stage < 3) {
        stage = (goal.act + 1) as 1 | 2 | 3;
      }
    }

    progress.push({
      id: goal.id,
      act: goal.act,
      title: goal.title,
      description: goal.description,
      current,
      target: goal.target,
      completed: met,
      locked,
    });
  }

  const nextGoal = progress.find((g) => g.act === stage && !g.completed);
  return {
    goals: progress,
    completed,
    total: goals.length,
    stage,
    nextActTitle: nextGoal ? nextGoal.title : null,
  };
}
