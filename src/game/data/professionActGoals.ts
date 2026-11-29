import { ProfessionId } from '../types';
import { PROFESSIONS } from './professions';

export interface ProfessionActGoal {
  id: string;
  act: 1 | 2 | 3;
  title: string;
  condition: (ctx: {
    player?: { skills?: Record<string, { level: number }>; gold?: number; qiStage?: number; trauma?: number; discoveredSpells?: string[] };
    world?: { day?: number; phase?: number; foodReserves?: number; armySupplies?: number; villageMorale?: number; demonsSlainThisRun?: number; demonKingDefeated?: boolean; chronicleWritten?: string; testimoniesCollected?: string[]; decreesResolved?: number; plagueCuredThisRun?: boolean; cookedDishes?: string[]; mantleWovenThisRun?: boolean; fishRelicFoundThisRun?: boolean; forestPactMadeThisRun?: boolean; secretsFound?: string[] };
    legacy?: { abyssSealed?: boolean; forgedWeaponId?: string | null; cookTraditions?: string[]; tailorMantles?: number };
    sickNpcCount?: number;
  }) => boolean;
}

export const PROFESSION_ACT_GOALS: Record<ProfessionId, ProfessionActGoal[]> = {} as Record<
  ProfessionId,
  ProfessionActGoal[]
>;

for (const p of PROFESSIONS) {
  const primary = p.primarySkill;
  PROFESSION_ACT_GOALS[p.id] = [
    {
      id: `${p.id}_act1`,
      act: 1,
      title: p.actGoals[0],
      condition: (ctx) => (ctx.player?.skills?.[primary]?.level ?? 1) >= 2,
    },
    {
      id: `${p.id}_act2`,
      act: 2,
      title: p.actGoals[1],
      condition: (ctx) => (ctx.world?.phase ?? 1) >= 2 || (ctx.world?.day ?? 1) >= 91,
    },
    {
      id: `${p.id}_act3`,
      act: 3,
      title: p.actGoals[2],
      condition: (ctx) => (ctx.world?.phase ?? 1) >= 4 || (ctx.world?.day ?? 1) >= 271,
    },
  ];
}

export function evaluateProfessionActGoals(
  professionId: ProfessionId,
  ctx: Parameters<ProfessionActGoal['condition']>[0]
): { completed: string[]; total: number } {
  const goals = PROFESSION_ACT_GOALS[professionId] || [];
  const completed = goals.filter((g) => g.condition(ctx)).map((g) => g.id);
  return { completed, total: goals.length };
}
