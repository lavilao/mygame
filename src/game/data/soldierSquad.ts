import {
  SoldierSquadMember,
  SoldierSquadState,
  SquadFormation,
  SquadOrderId,
  SquadRole,
} from '../types';

export interface SquadRoleDef {
  role: SquadRole;
  label: string;
  costGold: number;
  summary: string;
  rosterNames: string[];
}

export interface SquadFormationDef {
  id: SquadFormation;
  label: string;
  stance: string;
  summary: string;
}

export interface SquadOrderDef {
  id: SquadOrderId;
  label: string;
  costSummary: string;
  effectSummary: string;
  staminaCost: number;
  goldCost?: number;
  foodCost?: number;
  minArmy?: number;
  armyCost?: number;
  minMembers?: number;
}

export const SQUAD_ROLE_DEFS: Record<SquadRole, SquadRoleDef> = {
  pikeman: {
    role: 'pikeman',
    label: 'Pike Guard',
    costGold: 45,
    summary: '+2 ATK, +1 DEF · anchors the spear line',
    rosterNames: ['Corp. Hal', 'Pikeman Rowan', 'Pikeman Ives', 'Pikeman Toren'],
  },
  shieldbearer: {
    role: 'shieldbearer',
    label: 'Shieldbearer',
    costGold: 50,
    summary: '+3 DEF, -12% Trauma per hit · absorbs shock',
    rosterNames: ['Vanguard Brann', 'Shielder Mare', 'Shielder Cole', 'Shielder Jory'],
  },
  scout: {
    role: 'scout',
    label: 'Crossbow Scout',
    costGold: 48,
    summary: '+1 ATK, +3% Move Speed, fires support bolts in combat',
    rosterNames: ['Scout Lyss', 'Boltman Fenn', 'Scout Kira', 'Boltman Taro'],
  },
  medic: {
    role: 'medic',
    label: 'Field Medic',
    costGold: 52,
    summary: '+1 DEF, -1 Trauma per kill, +10 overnight squad recovery',
    rosterNames: ['Medic Sera', 'Chirurgeon Oren', 'Medic Vera', 'Medic Talia'],
  },
};

export const SQUAD_FORMATIONS: Record<SquadFormation, SquadFormationDef> = {
  phalanx: {
    id: 'phalanx',
    label: 'Phalanx',
    stance: 'Shield Wall',
    summary: '+4 DEF, -35% Trauma taken, lowers overnight garrison attrition (96% move speed)',
  },
  wedge: {
    id: 'wedge',
    label: 'Wedge',
    stance: 'Breach Spearhead',
    summary: '+5 ATK, +20% damage vs Bosses & Shielded fiends, +4% move speed',
  },
  skirmish: {
    id: 'skirmish',
    label: 'Skirmish',
    stance: 'Patrol & Screen',
    summary: '+2 ATK, +1 DEF, +10% move speed, faster support bolts & -1 Trauma per kill',
  },
};

export const SQUAD_ORDERS: SquadOrderDef[] = [
  {
    id: 'hold_perimeter',
    label: 'Hold Perimeter',
    costSummary: '10 STA · 2 Food',
    effectSummary: '+5% Army, +3% Morale, -2% Threat, -6 Trauma, +15 Readiness',
    staminaCost: 10,
    foodCost: 2,
  },
  {
    id: 'sortie_sweep',
    label: 'Frontier Sortie',
    costSummary: '15 STA · 4% Army (2+ Squad)',
    effectSummary: '-6% Threat, +18g, +18 Combat XP, +5 Trauma, repels 1 raider',
    staminaCost: 15,
    minArmy: 25,
    armyCost: 4,
    minMembers: 2,
  },
  {
    id: 'supply_convoy',
    label: 'Escort Convoy',
    costSummary: '12 STA · 18g',
    effectSummary: '+7% Food Reserves, +4% Army Supplies, +18 Combat XP',
    staminaCost: 12,
    goldCost: 18,
  },
  {
    id: 'rest_rotate',
    label: 'Drill & Stand-Down',
    costSummary: '3% Army (15%+ Army)',
    effectSummary: '-14 Trauma, +18 HP, +25 STA, +5% Morale, 100% Readiness',
    staminaCost: 0,
    minArmy: 15,
    armyCost: 3,
  },
];

export function getMaxSquadSize(combatLevel: number): number {
  if (combatLevel >= 3) return 4;
  if (combatLevel >= 2) return 3;
  return 2;
}

export function createInitialSoldierSquad(): SoldierSquadState {
  const starter: SoldierSquadMember = {
    id: 'sq_hal',
    name: 'Corp. Hal',
    role: 'pikeman',
    recruitedDay: 1,
  };
  return {
    formation: 'phalanx',
    members: [starter],
    readiness: 100,
    lastOrderId: null,
    lastOrderDay: 0,
    ordersIssuedCount: 0,
  };
}

export interface SquadCombatModifiers {
  atkBonus: number;
  defBonus: number;
  speedMult: number;
  traumaMitigation: number; // 0..0.7
  bossDmgMult: number;
  supportIntervalSec: number;
  supportBoltDmg: number;
  killTraumaHeal: number;
  overnightAttritionSave: number;
  incursionLossScale: number;
  overnightReadinessGain: number;
}

export function computeSquadCombatModifiers(
  squad: SoldierSquadState | undefined,
  combatLevel: number
): SquadCombatModifiers {
  if (!squad || squad.members.length === 0) {
    return {
      atkBonus: 0,
      defBonus: 0,
      speedMult: 1,
      traumaMitigation: 0,
      bossDmgMult: 1,
      supportIntervalSec: 0,
      supportBoltDmg: 0,
      killTraumaHeal: 0,
      overnightAttritionSave: 0,
      incursionLossScale: 1,
      overnightReadinessGain: 15,
    };
  }

  const readinessScale = squad.readiness >= 30 ? 1 : 0.5;
  let atkBonus = 0;
  let defBonus = 0;
  let speedMult = 1;
  let traumaMitigation = 0;
  let scoutCount = 0;
  let medicCount = 0;

  for (const m of squad.members) {
    if (m.role === 'pikeman') {
      atkBonus += 2;
      defBonus += 1;
    } else if (m.role === 'shieldbearer') {
      defBonus += 3;
      traumaMitigation += 0.12;
    } else if (m.role === 'scout') {
      atkBonus += 1;
      speedMult += 0.03;
      scoutCount += 1;
    } else if (m.role === 'medic') {
      defBonus += 1;
      medicCount += 1;
    }
  }

  let bossDmgMult = 1;
  let supportIntervalSec = scoutCount > 0 || squad.formation === 'skirmish' ? 3.2 : 4.4;
  let killTraumaHeal = medicCount;
  let overnightAttritionSave = 0;
  let incursionLossScale = 1;

  if (squad.formation === 'phalanx') {
    defBonus += 4;
    traumaMitigation += 0.35;
    speedMult *= 0.96;
    overnightAttritionSave = 1;
  } else if (squad.formation === 'wedge') {
    atkBonus += 5;
    bossDmgMult = 1.2;
    speedMult *= 1.04;
  } else if (squad.formation === 'skirmish') {
    atkBonus += 2;
    defBonus += 1;
    speedMult *= 1.1;
    supportIntervalSec = scoutCount > 0 ? 2.1 : 2.9;
    killTraumaHeal += 1;
    incursionLossScale = 0.5;
  }

  atkBonus = Math.round(atkBonus * readinessScale);
  defBonus = Math.round(defBonus * readinessScale);
  const supportBoltDmg =
    squad.readiness >= 15
      ? Math.max(6, Math.round((8 + squad.members.length * 2 + scoutCount * 4 + combatLevel * 1.2) * readinessScale))
      : 0;

  return {
    atkBonus,
    defBonus,
    speedMult: Number(speedMult.toFixed(3)),
    traumaMitigation: Math.min(0.7, Number((traumaMitigation * readinessScale).toFixed(2))),
    bossDmgMult,
    supportIntervalSec,
    supportBoltDmg,
    killTraumaHeal,
    overnightAttritionSave,
    incursionLossScale,
    overnightReadinessGain: 15 + medicCount * 10,
  };
}
