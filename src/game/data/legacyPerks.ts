import { LegacyData, ProfessionId } from '../types';

export interface LegacyPerkDef {
  professionId: ProfessionId;
  perkName: string;
  tierThresholds: [number, number, number]; // [Lv3 Apprentice, Lv5 Adept, Lv8 Expert]
  tierBonusLabels: [string, string, string];
  summary: string;
}

export const LEGACY_PERKS: LegacyPerkDef[] = [
  {
    professionId: 'hero',
    perkName: 'Vanguard’s Grit',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+10 Max HP', '+20 Max HP', '+32 Max HP & +1 Combat Lv'],
    summary: 'Instills frontier fortitude into every future voice at the start of their life.',
  },
  {
    professionId: 'blacksmith',
    perkName: 'Masterwork Temper',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+2 Base Attack', '+4 Base Attack', '+7 Base Attack'],
    summary: 'Sharpens every swung blade, hammer, and staff with veteran smithing edge.',
  },
  {
    professionId: 'farmer',
    perkName: 'Sun-Warmed Soil',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+12 Max Stamina', '+24 Max Stamina · +2 Carrots', '+38 Max Stamina · +3 Carrots'],
    summary: 'Deep-rooted endurance and fresh cellar provisions carry over to new journeys.',
  },
  {
    professionId: 'mage',
    perkName: 'Leyline Vessel',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+12 Max Focus', '+24 Max Focus · +1 Arcana Lv', '+40 Max Focus · +2 Arcana Lv'],
    summary: 'Widens mental reserves and attunes newborn voices to arcane currents.',
  },
  {
    professionId: 'cultivator',
    perkName: 'Meridian Echo',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+1 Qi Stage Start', '+2 Qi Stages Start', '+3 Qi Stages · +0.6s Combo Window'],
    summary: 'Retains awakened Qi channels and prolongs combat flow states across lifetimes.',
  },
  {
    professionId: 'merchant',
    perkName: 'Guild Charter',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+35 Starting Gold', '+75 Starting Gold', '+140 Starting Gold'],
    summary: 'Unlocks family trade credit so new characters begin well-funded.',
  },
  {
    professionId: 'rogue',
    perkName: 'Phantom Step',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+5% Move Speed', '+10% Move Speed · +1 Stealth Lv', '+15% Move Speed · +2 Stealth Lv'],
    summary: 'Hones agile footwork across grass, cobble, and shadow.',
  },
  {
    professionId: 'alchemist',
    perkName: 'Apothecary Satchel',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+1 Herbal Tonic Start', '+2 Herbal Tonics · +3 HP Heal', '+3 Tonics · +6 Potion Heal'],
    summary: 'Tucks emergency tinctures into every fresh adventurer’s belt.',
  },
  {
    professionId: 'cook',
    perkName: 'Hearty Pantry',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+3 Stamina Rest Bonus', '+6 Stamina Rest · +2 Wheat', '+10 Stamina Rest · +4 Wheat'],
    summary: 'Makes every rest hour restore deeper vitality.',
  },
  {
    professionId: 'tailor',
    perkName: 'Reinforced Weave',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+2 Passive Defense', '+4 Passive Defense', '+6 Passive Defense · +2 Linen'],
    summary: 'Stitches subtle wards into every cloak and tunic.',
  },
  {
    professionId: 'fisher',
    perkName: 'Rivertide Calm',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+1 Fishing Lv', '+2 Fishing Lv · +15 Gold', '+3 Fishing Lv · +35 Gold'],
    summary: 'Carries river patience and lucky shoreline pearls into new lives.',
  },
  {
    professionId: 'lumberjack',
    perkName: 'Ironwood Grip',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+3 Gather Power', '+6 Gather Power · +2 Wood', '+10 Gather Power · +4 Wood'],
    summary: 'Adds heavy timber-cleaving force to all resource harvesting strikes.',
  },
  {
    professionId: 'miner',
    perkName: 'Deepstrike Instinct',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+3 Gather Power', '+6 Gather Power · +2 Iron Ore', '+10 Gather Power · +4 Iron Ore'],
    summary: 'Cracks veins faster and leaves stashed iron ore in starter packs.',
  },
  {
    professionId: 'bard',
    perkName: 'Inspiring Refrain',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+10% All Skill XP', '+20% All Skill XP', '+35% All Skill XP'],
    summary: 'Echoing ballads help future townsfolk master every trade faster.',
  },
  {
    professionId: 'noble',
    perkName: 'Patron’s Seal',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['+5 Morale & Army Start', '+10 Morale & Army · +20g', '+15 Morale & Army · +45g'],
    summary: 'Commands civic respect before a single decree is signed.',
  },
  {
    professionId: 'soldier',
    perkName: 'Drillmaster’s Stance',
    tierThresholds: [3, 5, 8],
    tierBonusLabels: ['-15% Dash Cooldown', '-25% Dash Cooldown · +1 Combat Lv', '-35% Dash Cooldown · +2 Combat Lv'],
    summary: 'Sharpens battlefield reflexes and tightens dodge recovery.',
  },
];

export interface ActiveLegacyPerkSummary {
  perk: LegacyPerkDef;
  highestLevel: number;
  unlockedTier: 0 | 1 | 2 | 3; // 0 = locked, 1..3 = unlocked
  activeBonusText: string;
}

export interface AggregateLegacyBonuses {
  bonusMaxHp: number;
  bonusMaxStamina: number;
  bonusMaxFocus: number;
  bonusGold: number;
  bonusAttack: number;
  bonusDefense: number;
  bonusGatherPower: number;
  bonusSpeedMult: number;
  bonusXpMult: number;
  dashCooldownMult: number;
  bonusComboWindowSec: number;
  bonusRestStamina: number;
  bonusHealOnConsume: number;
  bonusQiStage: number;
  bonusMoraleAndArmy: number;
  bonusSkillLevels: Partial<Record<'combat' | 'arcana' | 'stealth' | 'fishing', number>>;
  starterItems: Array<{ id: string; qty: number }>;
  unlockedCount: number;
}

export function getPerkDefForProfession(professionId: ProfessionId): LegacyPerkDef {
  return LEGACY_PERKS.find((p) => p.professionId === professionId) || LEGACY_PERKS[0];
}

export function getPerkTierForLevel(highestLevel: number, thresholds: [number, number, number]): 0 | 1 | 2 | 3 {
  if (highestLevel >= thresholds[2]) return 3;
  if (highestLevel >= thresholds[1]) return 2;
  if (highestLevel >= thresholds[0]) return 1;
  return 0;
}

export function evaluateAllLegacyPerks(legacy: LegacyData): ActiveLegacyPerkSummary[] {
  const levels = legacy.highestProfessionLevels || {};
  return LEGACY_PERKS.map((perk) => {
    const highestLevel = levels[perk.professionId] || 0;
    const unlockedTier = getPerkTierForLevel(highestLevel, perk.tierThresholds);
    const activeBonusText =
      unlockedTier === 0
        ? `Locked · Reach Lv.${perk.tierThresholds[0]} as ${perk.professionId}`
        : perk.tierBonusLabels[unlockedTier - 1];
    return { perk, highestLevel, unlockedTier, activeBonusText };
  });
}

export function computeAggregateLegacyBonuses(legacy: LegacyData): AggregateLegacyBonuses {
  const evaluated = evaluateAllLegacyPerks(legacy);
  const res: AggregateLegacyBonuses = {
    bonusMaxHp: 0,
    bonusMaxStamina: 0,
    bonusMaxFocus: 0,
    bonusGold: 0,
    bonusAttack: 0,
    bonusDefense: 0,
    bonusGatherPower: 0,
    bonusSpeedMult: 1,
    bonusXpMult: 1,
    dashCooldownMult: 1,
    bonusComboWindowSec: 0,
    bonusRestStamina: 0,
    bonusHealOnConsume: 0,
    bonusQiStage: 0,
    bonusMoraleAndArmy: 0,
    bonusSkillLevels: {},
    starterItems: [],
    unlockedCount: 0,
  };

  for (const { perk, unlockedTier } of evaluated) {
    if (unlockedTier === 0) continue;
    res.unlockedCount += 1;

    switch (perk.professionId) {
      case 'hero':
        res.bonusMaxHp += unlockedTier === 1 ? 10 : unlockedTier === 2 ? 20 : 32;
        if (unlockedTier === 3) res.bonusSkillLevels.combat = (res.bonusSkillLevels.combat || 0) + 1;
        break;
      case 'blacksmith':
        res.bonusAttack += unlockedTier === 1 ? 2 : unlockedTier === 2 ? 4 : 7;
        break;
      case 'farmer':
        res.bonusMaxStamina += unlockedTier === 1 ? 12 : unlockedTier === 2 ? 24 : 38;
        if (unlockedTier >= 2) res.starterItems.push({ id: 'carrot', qty: unlockedTier === 2 ? 2 : 3 });
        break;
      case 'mage':
        res.bonusMaxFocus += unlockedTier === 1 ? 12 : unlockedTier === 2 ? 24 : 40;
        if (unlockedTier >= 2) res.bonusSkillLevels.arcana = (res.bonusSkillLevels.arcana || 0) + (unlockedTier - 1);
        break;
      case 'cultivator':
        res.bonusQiStage += unlockedTier;
        if (unlockedTier === 3) res.bonusComboWindowSec += 0.6;
        break;
      case 'merchant':
        res.bonusGold += unlockedTier === 1 ? 35 : unlockedTier === 2 ? 75 : 140;
        break;
      case 'rogue':
        res.bonusSpeedMult += unlockedTier === 1 ? 0.05 : unlockedTier === 2 ? 0.1 : 0.15;
        if (unlockedTier >= 2) res.bonusSkillLevels.stealth = (res.bonusSkillLevels.stealth || 0) + (unlockedTier - 1);
        break;
      case 'alchemist':
        res.starterItems.push({ id: 'herbal_tonic', qty: unlockedTier });
        if (unlockedTier >= 2) res.bonusHealOnConsume += unlockedTier === 2 ? 3 : 6;
        break;
      case 'cook':
        res.bonusRestStamina += unlockedTier === 1 ? 3 : unlockedTier === 2 ? 6 : 10;
        if (unlockedTier >= 2) res.starterItems.push({ id: 'wheat', qty: unlockedTier === 2 ? 2 : 4 });
        break;
      case 'tailor':
        res.bonusDefense += unlockedTier === 1 ? 2 : unlockedTier === 2 ? 4 : 6;
        if (unlockedTier === 3) res.starterItems.push({ id: 'linen_cloth', qty: 2 });
        break;
      case 'fisher':
        res.bonusSkillLevels.fishing = (res.bonusSkillLevels.fishing || 0) + unlockedTier;
        if (unlockedTier >= 2) res.bonusGold += unlockedTier === 2 ? 15 : 35;
        break;
      case 'lumberjack':
        res.bonusGatherPower += unlockedTier === 1 ? 3 : unlockedTier === 2 ? 6 : 10;
        if (unlockedTier >= 2) res.starterItems.push({ id: 'wood_common', qty: unlockedTier === 2 ? 2 : 4 });
        break;
      case 'miner':
        res.bonusGatherPower += unlockedTier === 1 ? 3 : unlockedTier === 2 ? 6 : 10;
        if (unlockedTier >= 2) res.starterItems.push({ id: 'iron_ore', qty: unlockedTier === 2 ? 2 : 4 });
        break;
      case 'bard':
        res.bonusXpMult += unlockedTier === 1 ? 0.1 : unlockedTier === 2 ? 0.2 : 0.35;
        break;
      case 'noble':
        res.bonusMoraleAndArmy += unlockedTier === 1 ? 5 : unlockedTier === 2 ? 10 : 15;
        if (unlockedTier >= 2) res.bonusGold += unlockedTier === 2 ? 20 : 45;
        break;
      case 'soldier':
        res.dashCooldownMult *= unlockedTier === 1 ? 0.85 : unlockedTier === 2 ? 0.75 : 0.65;
        if (unlockedTier >= 2) res.bonusSkillLevels.combat = (res.bonusSkillLevels.combat || 0) + (unlockedTier - 1);
        break;
    }
  }

  return res;
}
