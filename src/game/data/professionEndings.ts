import {
  LegacyData,
  PlayerRuntimeState,
  ProfessionId,
  WorldRuntimeState,
} from '../types';

/**
 * Per-profession campaign resolutions (#11).
 *
 * The 365-day clock is shared, but how a life resolves is not: each
 * profession resolves on the milestone of its own loop. Every condition below
 * reads state that existing systems produce, so victory is reachable through
 * normal play (farm food, forge steel, seal the shaft, publish the canon...).
 */
export interface ProfessionEndingContext {
  player: PlayerRuntimeState;
  world: WorldRuntimeState;
  legacy: LegacyData;
  sickNpcCount?: number;
}

export interface ProfessionEndingDef {
  professionId: ProfessionId;
  victoryTitle: string;
  victorySummary: string;
  defeatTitle: string;
  defeatSummary: string;
  /** Human-readable statement of what this life had to achieve. */
  victoryCondition: string;
  evaluate: (ctx: ProfessionEndingContext) => boolean;
}

function hasItem(player: PlayerRuntimeState, id: string, qty = 1): boolean {
  const stack = player.inventory.find((s) => s.id === id);
  return (stack?.qty || 0) >= qty;
}

export const PROFESSION_ENDINGS: Record<ProfessionId, ProfessionEndingDef> = {
  hero: {
    professionId: 'hero',
    victoryTitle: 'The Gatebreaker’s Dawn',
    victorySummary:
      'You carried the fight to Malakor and the frontier remembers a Hero who stood where the walls could not.',
    defeatTitle: 'The Unlit Blade',
    defeatSummary:
      'The Hero’s blade never found its mark; the tide broke over a wall with no champion to meet it.',
    victoryCondition: 'Defeat Malakor, or reach Combat Lv.6 with 10+ demons slain.',
    evaluate: ({ player, world }) =>
      world.demonKingDefeated ||
      (player.skills.combat.level >= 6 && world.demonsSlainThisRun >= 10),
  },
  soldier: {
    professionId: 'soldier',
    victoryTitle: 'The Wall That Held',
    victorySummary:
      'The garrison held formation to the last hour, and Trauma never turned discipline into cruelty.',
    defeatTitle: 'The Line That Broke',
    defeatSummary:
      'The line gave way under the eclipse; exhausted recruits fled a breach nobody had drilled them to hold.',
    victoryCondition: 'Raise Army Supplies to 70%+, keep Trauma under 50 and slay 6+ raiders.',
    evaluate: ({ player, world }) =>
      world.armySupplies >= 70 && player.trauma < 50 && world.demonsSlainThisRun >= 6,
  },
  blacksmith: {
    professionId: 'blacksmith',
    victoryTitle: 'The Last Quench',
    victorySummary:
      'Matademonios or Última Esperanza left your anvil, and its edge outlived your hands.',
    defeatTitle: 'The Cold Forge',
    defeatSummary:
      'The forge cooled before a worthy blade was tempered, and the armory stayed full of ordinary steel.',
    victoryCondition: 'Forge Matademonios or Última Esperanza.',
    evaluate: ({ player, legacy }) =>
      hasItem(player, 'demon_slayer') ||
      hasItem(player, 'ultima_esperanza') ||
      legacy.forgedWeaponId === 'demon_slayer' ||
      legacy.forgedWeaponId === 'ultima_esperanza',
  },
  farmer: {
    professionId: 'farmer',
    victoryTitle: 'The Full Granary',
    victorySummary:
      'The granary stood at war capacity, and no child of Muros learned what famine tastes like.',
    defeatTitle: 'The Empty Ark',
    defeatSummary:
      'The soil gave less than the town ate; the siege winter began with empty storage jars.',
    victoryCondition: 'Hold 80%+ Food Reserves with Farming Lv.4+.',
    evaluate: ({ player, world }) =>
      world.foodReserves >= 80 && player.skills.farming.level >= 4,
  },
  mage: {
    professionId: 'mage',
    victoryTitle: 'The Sealed Grimoire',
    victorySummary:
      'Your rune research warded the leyline rift, and the spells you named kept working after you were gone.',
    defeatTitle: 'Unwritten Spells',
    defeatSummary:
      'The altar stayed cold and the formulas stayed unwritten; the rift widened over an unwarded tower.',
    victoryCondition: 'Document 6+ rune resonances (or 3+ named spells) with Arcana Lv.4+.',
    evaluate: ({ player }) => {
      const documented = Object.values(player.runeKnowledge?.pairs || {}).filter(
        (p) => Boolean(p.spellId)
      ).length;
      return (
        (documented >= 6 || player.discoveredSpells.length >= 3) &&
        player.skills.arcana.level >= 4
      );
    },
  },
  cultivator: {
    professionId: 'cultivator',
    victoryTitle: 'The Awakened Peak',
    victorySummary:
      'You broke past mortal limits on the peaks, and the Sage who descended to the valley was you.',
    defeatTitle: 'The Severed Meridian',
    defeatSummary:
      'The meridians never opened; the mountain kept its silence and the valley faced the eclipse unaided.',
    victoryCondition: 'Reach Qi Condensation Stage 7+.',
    evaluate: ({ player }) => player.qiStage >= 7,
  },
  merchant: {
    professionId: 'merchant',
    victoryTitle: 'The Golden Lifeline',
    victorySummary:
      'Your caravans kept the shelves full through the war, and the house that funded them endured.',
    defeatTitle: 'The Broken Ledger',
    defeatSummary:
      'The ledger closed in the red; routes collapsed and the market answered the siege with empty stalls.',
    victoryCondition: 'Hold 350g+ with Commerce Lv.4+.',
    evaluate: ({ player }) => player.gold >= 350 && player.skills.commerce.level >= 4,
  },
  rogue: {
    professionId: 'rogue',
    victoryTitle: 'The Quiet Victory',
    victorySummary:
      'The vanguard’s patrol codes reached the garrison, and nobody ever sang your name for it.',
    defeatTitle: 'Shadows Without Names',
    defeatSummary:
      'The secrets died with you; the ambush the garrison never saw coming broke the eastern watch.',
    victoryCondition: 'Uncover 3+ villager secrets with Stealth Lv.4+.',
    evaluate: ({ player, world }) =>
      world.secretsFound.length >= 3 && player.skills.stealth.level >= 4,
  },
  alchemist: {
    professionId: 'alchemist',
    victoryTitle: 'The Last Panacea',
    victorySummary:
      'The plague ended in the sickbeds, not in a mass grave, and the formula outlived the outbreak.',
    defeatTitle: 'The Untreated Plague',
    defeatSummary:
      'The wards filled faster than the alembic could answer, and the plague chose the town’s future for it.',
    victoryCondition: 'Cure the plague this run, cure 2+ patients, or inherit the panacea formula.',
    evaluate: ({ world, legacy }) =>
      Boolean(world.plagueCuredThisRun) ||
      legacy.plagueCured ||
      world.patientsHealed >= 2,
  },
  cook: {
    professionId: 'cook',
    victoryTitle: 'The Unbroken Table',
    victorySummary:
      'The Cracked Cup stayed loud on the last night, and your feast tradition fed lives you never met.',
    defeatTitle: 'The Cold Hearth',
    defeatSummary:
      'The hearth went cold before the banquet was served, and the town ate its last meal in silence.',
    victoryCondition: 'Prepare the War Banquet or 3+ Hearthside Stews with Food Reserves 60%+.',
    evaluate: ({ player, world, legacy }) =>
      Boolean((world.cookedDishes || []).includes('war_feast')) ||
      (legacy.cookTraditions || []).includes('war_feast') ||
      hasItem(player, 'war_feast') ||
      (hasItem(player, 'hearth_stew', 3) && world.foodReserves >= 60),
  },
  tailor: {
    professionId: 'tailor',
    victoryTitle: 'The Banner Endures',
    victorySummary:
      'The Unbroken Mantle went onto a Hero’s shoulders, and its weave turned a blow that would have ended a life.',
    defeatTitle: 'Unraveled Thread',
    defeatSummary:
      'The loom stopped at half a banner; the militia fought the eclipse in thin, ordinary cloth.',
    victoryCondition: 'Weave the Unbroken Mantle (this life or an inherited one).',
    evaluate: ({ player, world, legacy }) =>
      Boolean(world.mantleWovenThisRun) ||
      hasItem(player, 'unbroken_mantle') ||
      player.equippedOutfitId === 'unbroken_mantle' ||
      (legacy.tailorMantles || 0) > 0,
  },
  fisher: {
    professionId: 'fisher',
    victoryTitle: 'The Tide Returns',
    victorySummary:
      'The Sleepless Leviathan-Fry came up from the trench, and the harbor wards held through the eclipse.',
    defeatTitle: 'The Empty Net',
    defeatSummary:
      'The pier gave up nothing but weeds; the winter pantries and the harbor ward stayed empty.',
    victoryCondition: 'Haul up the Sleepless Leviathan-Fry.',
    evaluate: ({ player, world, legacy }) =>
      Boolean(world.fishRelicFoundThisRun) ||
      legacy.fishRelicFound ||
      hasItem(player, 'sleepless_fish'),
  },
  lumberjack: {
    professionId: 'lumberjack',
    victoryTitle: 'The Forest Answers',
    victorySummary:
      'Old Forest elders marched beside the walls, and the Heartwood Pact outlived the axe that signed it.',
    defeatTitle: 'The Last Stump',
    defeatSummary:
      'The grove was cut for palisades and nothing answered the summons; the forest remembered only axes.',
    victoryCondition: 'Forge the Heartwood Pact or hold 3+ Spirit Wood.',
    evaluate: ({ player, world, legacy }) =>
      Boolean(world.forestPactMadeThisRun) ||
      legacy.forestPactMade ||
      hasItem(player, 'spirit_wood', 3),
  },
  miner: {
    professionId: 'miner',
    victoryTitle: 'The Sealed Deep',
    victorySummary:
      'The abyssal shaft closed behind you, and the demons lost the road beneath the walls.',
    defeatTitle: 'The Open Abyss',
    defeatSummary:
      'The shaft stayed open; the last quake brought something up that the garrison had no name for.',
    victoryCondition: 'Seal the Abyssal Shaft, or reach Mining Lv.6 with Demon Threat at 25 or less.',
    evaluate: ({ player, world, legacy }) =>
      legacy.abyssSealed ||
      (player.skills.mining.level >= 6 && world.demonThreat <= 25),
  },
  bard: {
    professionId: 'bard',
    victoryTitle: 'The Canon of Sixteen Voices',
    victorySummary:
      'Your Chronicle became the history people quote, and the truth of that year survived with it.',
    defeatTitle: 'A Song Nobody Sang',
    defeatSummary:
      'The stage stayed quiet and the testimonies went unrecorded; the year faded into rumour and blame.',
    victoryCondition: 'Publish an official Chronicle with 2+ collected testimonies.',
    evaluate: ({ world }) =>
      world.chronicleWritten !== 'none' && world.testimoniesCollected.length >= 2,
  },
  noble: {
    professionId: 'noble',
    victoryTitle: 'The Covenant of Walls',
    victorySummary:
      'Merchants, captains and elders signed one wartime accord, and the town entered the eclipse governed.',
    defeatTitle: 'The Signature That Failed',
    defeatSummary:
      'The decrees bought nothing but resentment; the council dissolved before the walls needed it most.',
    victoryCondition: 'Resolve 3+ decrees with village morale at 65%+.',
    evaluate: ({ world }) =>
      world.decreesResolved >= 3 && world.villageMorale >= 65,
  },
};

export interface EvaluatedProfessionEnding {
  professionId: ProfessionId;
  victory: boolean;
  victoryTitle: string;
  defeatTitle: string;
  victorySummary: string;
  defeatSummary: string;
  summary: string;
}

export function evaluateProfessionEnding(
  professionId: ProfessionId,
  ctx: ProfessionEndingContext
): EvaluatedProfessionEnding {
  const def = PROFESSION_ENDINGS[professionId] || PROFESSION_ENDINGS.hero;
  const victory = def.evaluate(ctx);
  return {
    professionId,
    victory,
    victoryTitle: def.victoryTitle,
    defeatTitle: def.defeatTitle,
    victorySummary: def.victorySummary,
    defeatSummary: def.defeatSummary,
    summary: victory ? def.victorySummary : def.defeatSummary,
  };
}
