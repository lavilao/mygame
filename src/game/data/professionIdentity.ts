import { ProfessionId, SkillKey } from '../types';

/**
 * Distinct gameplay identity per profession (#15).
 *
 * Every life shares the village, the calendar and the stations, but a
 * profession's own loop is the one that pays off: its primary skill trains
 * faster (specialist efficiency), its climax and legacy feed its own ending
 * (#11 in professionEndings.ts), and its signature decision is a different
 * kind of choice. Shared stations stay available as secondary play.
 */
export interface ProfessionIdentityDef {
  professionId: ProfessionId;
  /** The repeatable core loop the profession is built around. */
  coreLoop: string;
  /** The decision that only this life really has to make. */
  signatureDecision: string;
  /** The implemented mechanic that makes the loop distinct today. */
  signatureEdge: string;
  primarySkill: SkillKey;
}

/** A life earns more from practicing its own trade than from dabbling. */
export const SPECIALIST_XP_MULTIPLIER = 1.5;
export const CROSS_TRAINING_XP_MULTIPLIER = 1;

export const PROFESSION_IDENTITIES: Record<ProfessionId, ProfessionIdentityDef> = {
  hero: {
    professionId: 'hero',
    coreLoop: 'Hunt demons in the frontier zones and take the fight to named bosses.',
    signatureDecision: 'Spend the last days preparing the walls or walk through the Demon Gate alone.',
    signatureEdge: 'Vanguard cheat skill, boss shields and the Eclipse Gatebreaker climax.',
    primarySkill: 'combat',
  },
  soldier: {
    professionId: 'soldier',
    coreLoop: 'Recruit a garrison squad, switch Phalanx/Wedge/Skirmish formations, and issue daily tactical orders.',
    signatureDecision: 'Trade supplies, gold, or personal Trauma for squad readiness, sortie sweeps, and perimeter defense.',
    signatureEdge: 'Tactical squad escorts, autonomous support fire, Hold the Line, and the East Breach climax.',
    primarySkill: 'combat',
  },
  blacksmith: {
    professionId: 'blacksmith',
    coreLoop: 'Mine, smelt and forge ever better weapons at the anvil.',
    signatureDecision: 'Quench a legend blade for future Heroes or keep the steel for this life.',
    signatureEdge: 'Forge sweet-spot minigame, weapon quality and inherited forged gear.',
    primarySkill: 'smithing',
  },
  farmer: {
    professionId: 'farmer',
    coreLoop: 'Water, grow and harvest crops to keep the granary full.',
    signatureDecision: 'Feed the town now or store blight-resistant seed for the siege winter.',
    signatureEdge: 'Crop plots, soil growth stages and carried Food Reserves.',
    primarySkill: 'farming',
  },
  mage: {
    professionId: 'mage',
    coreLoop: 'Gather Mana Shards, experiment with unknown rune pairs, and equip what you discover.',
    signatureDecision: 'Push for a breakthrough or stabilize a safer formula before the war arrives.',
    signatureEdge: 'Rune grammar, discovery journal, spell loadout, insight unlocks and persistent rune scars.',
    primarySkill: 'arcana',
  },
  cultivator: {
    professionId: 'cultivator',
    coreLoop: 'Meditate at the mountain shrine to raise Qi stages.',
    signatureDecision: 'Break through alone at the peaks or bring the awakening back to the valley.',
    signatureEdge: 'Qi stage progression, combo window and the Sage intervention legacy.',
    primarySkill: 'cultivation',
  },
  merchant: {
    professionId: 'merchant',
    coreLoop: 'Buy low, sell high and keep the supply routes moving.',
    signatureDecision: 'Corner wartime prices or underwrite the town’s supply lifeline.',
    signatureEdge: 'Market multiplier trading, Golden Ledger and inherited house capital.',
    primarySkill: 'commerce',
  },
  rogue: {
    professionId: 'rogue',
    coreLoop: 'Move unseen and trade on villager secrets and hidden intelligence.',
    signatureDecision: 'Sell what you learn or hand the ledger to the garrison.',
    signatureEdge: 'Stealth toggling, aggro avoidance and secret intel carried as legacy.',
    primarySkill: 'stealth',
  },
  alchemist: {
    professionId: 'alchemist',
    coreLoop: 'Brew tonics and panaceas from herbs, ichor and rare catalysts.',
    signatureDecision: 'Treat the plague ward by ward or distill a single grand cure.',
    signatureEdge: 'Alembic recipes, patient treatment and the plague-cured legacy.',
    primarySkill: 'alchemy',
  },
  cook: {
    professionId: 'cook',
    coreLoop: 'Cook stews and feasts that feed the town and the militia.',
    signatureDecision: 'Host the great war banquet or keep the hearth quiet and stocked.',
    signatureEdge: 'Hearth recipes, cooked-dish traditions and feast legacy for future lives.',
    primarySkill: 'cooking',
  },
  tailor: {
    professionId: 'tailor',
    coreLoop: 'Weave linen and spirit thread into protective garments.',
    signatureDecision: 'Outfit the militia in uniform or weave one Unbroken Mantle for a future Hero.',
    signatureEdge: 'Loom recipes, outfit defense and the inherited Unbroken Mantle.',
    primarySkill: 'tailoring',
  },
  fisher: {
    professionId: 'fisher',
    coreLoop: 'Cast lines at the pier and reel in river catches and deep relics.',
    signatureDecision: 'Sell the catch or brave the trench for the Sleepless Leviathan-Fry.',
    signatureEdge: 'Timed reel minigame, aquatic relic and cooking/alchemy catalysts.',
    primarySkill: 'fishing',
  },
  lumberjack: {
    professionId: 'lumberjack',
    coreLoop: 'Fell trees at their sweet spots and stock timber for the walls.',
    signatureDecision: 'Clear-cut for quick timber or forge the Heartwood Pact with the old forest.',
    signatureEdge: 'Sweet-spot chopping, Spirit Wood and the allied-forest legacy.',
    primarySkill: 'woodcutting',
  },
  miner: {
    professionId: 'miner',
    coreLoop: 'Break ore seams and push deeper into the abyssal mine.',
    signatureDecision: 'Extract Abyssal Ore for cursed steel or seal the shaft for good.',
    signatureEdge: 'Ore sweet spots, abyssal depth and the sealed-abyss legacy.',
    primarySkill: 'mining',
  },
  bard: {
    professionId: 'bard',
    coreLoop: 'Perform at the tavern and collect villager testimonies.',
    signatureDecision: 'Publish the raw truth, a heroic myth or wartime propaganda.',
    signatureEdge: 'Performance morale, testimony gathering and the official Chronicle canon.',
    primarySkill: 'lore',
  },
  noble: {
    professionId: 'noble',
    coreLoop: 'Issue decrees at the town hall to move morale, food and the army.',
    signatureDecision: 'Govern by consent, by levy or by the Demon Envoy’s cold pact.',
    signatureEdge: 'Daily decree costs, civic tradeoffs and the persisted bribe ending.',
    primarySkill: 'politics',
  },
};

export function getProfessionIdentity(professionId: ProfessionId): ProfessionIdentityDef {
  return PROFESSION_IDENTITIES[professionId] || PROFESSION_IDENTITIES.hero;
}

/** Specialist skills train faster than cross-profession dabbling. */
export function getSpecializationXpMultiplier(
  professionId: ProfessionId,
  skill: SkillKey
): number {
  return getProfessionIdentity(professionId).primarySkill === skill
    ? SPECIALIST_XP_MULTIPLIER
    : CROSS_TRAINING_XP_MULTIPLIER;
}
