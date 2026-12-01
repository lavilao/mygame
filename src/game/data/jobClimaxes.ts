import { LegacyData, PlayerRuntimeState, ProfessionId, WorldRuntimeState } from '../types';

export interface JobClimaxRequirement {
  label: string;
  met: boolean;
}

export interface JobClimaxEvalContext {
  player: PlayerRuntimeState;
  world: WorldRuntimeState;
  legacy: LegacyData;
  bestiaryDefeatedIds?: string[];
  sickNpcCount?: number;
}

export interface JobClimaxDef {
  professionId: ProfessionId;
  title: string;
  kind: 'Combat' | 'Craft' | 'Civic' | 'Ritual' | 'Stealth';
  summary: string;
  warImpact: string;
  legacyFlagUpdates: Partial<LegacyData>;
  worldReward: { army?: number; morale?: number; food?: number; threatDelta?: number; gold?: number };
  evaluate: (ctx: JobClimaxEvalContext) => JobClimaxRequirement[];
}

function hasItem(player: PlayerRuntimeState, id: string, qty = 1): boolean {
  const stack = player.inventory.find((s) => s.id === id);
  return (stack?.qty || 0) >= qty;
}

export const JOB_CLIMAXES: Record<ProfessionId, JobClimaxDef> = {
  hero: {
    professionId: 'hero',
    title: 'Eclipse Gatebreaker',
    kind: 'Combat',
    summary: 'Shatter the eastern vanguard lines, wield worthy steel, and defeat Malakor at the Frontier Gate.',
    warImpact: 'Shatters the Eclipse Sovereign threat and inspires all future runs with +10 Starting Army Readiness.',
    legacyFlagUpdates: { demonKingDefeated: true },
    worldReward: { army: 15, morale: 15, threatDelta: -30, gold: 150 },
    evaluate: ({ player, world }) => [
      { label: 'Combat Skill Lv. 4+ or Wield Matademonios/Última Esperanza', met: player.skills.combat.level >= 4 || ['demon_slayer', 'ultima_esperanza'].includes(player.equippedWeaponId) },
      { label: 'Slay 8+ Demons this run', met: world.demonsSlainThisRun >= 8 },
      { label: 'Defeat Malakor at the Frontier Gate, or slay 20+ demons & hold 75%+ Army Supplies', met: world.demonKingDefeated || (world.demonsSlainThisRun >= 20 && world.armySupplies >= 75) },
    ],
  },
  blacksmith: {
    professionId: 'blacksmith',
    title: 'The Quench of Última Esperanza',
    kind: 'Craft',
    summary: 'Temper a legend-grade blade (Matademonios or Última Esperanza) to equip the war effort without bloodshed.',
    warImpact: 'Outfits frontline champions with masterwork steel; grants +15 Army Supplies & reduces future boss armor.',
    legacyFlagUpdates: { armyReadiness: 85 },
    worldReward: { army: 18, morale: 10, threatDelta: -10, gold: 120 },
    evaluate: ({ player, legacy }) => [
      { label: 'Smithing Skill Lv. 4+', met: player.skills.smithing.level >= 4 },
      { label: 'Forge Matademonios or Última Esperanza', met: hasItem(player, 'ultima_esperanza') || hasItem(player, 'demon_slayer') || legacy.forgedWeaponId === 'ultima_esperanza' || legacy.forgedWeaponId === 'demon_slayer' },
      { label: 'Carry 2+ Abyssal Ore or 3+ Iron Ore in war stock', met: hasItem(player, 'abyssal_ore', 2) || hasItem(player, 'iron_ore', 3) },
    ],
  },
  farmer: {
    professionId: 'farmer',
    title: 'The Blight-Proof Harvest Ark',
    kind: 'Craft',
    summary: 'Fill the town granaries to war capacity and anchor blight-resistant seed stores for the siege winter.',
    warImpact: 'Locks Food Reserves high across the war (-15 Demon Threat from famine panic) and permanently enriches soil.',
    legacyFlagUpdates: { foodReserves: 95 },
    worldReward: { food: 20, morale: 14, threatDelta: -12, gold: 90 },
    evaluate: ({ player, world }) => [
      { label: 'Farming Skill Lv. 4+', met: player.skills.farming.level >= 4 },
      { label: 'Reach 80%+ Food Reserves', met: world.foodReserves >= 80 },
      { label: 'Stockpile Ashen Demon-Root or 6+ Wheat/Potatoes', met: hasItem(player, 'demon_root', 1) || hasItem(player, 'wheat', 6) || hasItem(player, 'potato', 6) },
    ],
  },
  mage: {
    professionId: 'mage',
    title: 'Seal the Harmonic Leyline Rift',
    kind: 'Ritual',
    summary: 'Synthesize high-order runes at the Tower Altar and reinforce the Plaza Fountain bedrock ward.',
    warImpact: 'Dampens Phase 4 eclipse rifts (-18 Demon Threat) and boosts all run spell clarity.',
    legacyFlagUpdates: { villageMorale: 85 },
    worldReward: { army: 10, morale: 12, threatDelta: -18, gold: 100 },
    evaluate: ({ player }) => {
      const documented = Object.values(player.runeKnowledge?.pairs || {}).filter(
        (p) => Boolean(p.spellId)
      ).length;
      const mastered = Object.values(player.runeKnowledge?.pairs || {}).filter(
        (p) => p.state === 'mastered' && Boolean(p.spellId)
      ).length;
      return [
        { label: 'Arcana Skill Lv. 4+', met: player.skills.arcana.level >= 4 },
        { label: 'Document 6+ rune resonances', met: documented >= 6 },
        { label: 'Master 2+ rune resonances', met: mastered >= 2 },
        { label: 'Attune 3+ Mana Shards', met: hasItem(player, 'mana_crystal', 3) },
      ];
    },
  },
  cultivator: {
    professionId: 'cultivator',
    title: 'Heavenly Dao Eclipse Tribulation',
    kind: 'Combat',
    summary: 'Break past mortal limits atop the Wizard Peaks and bring enlightened Qi down to shield the valley.',
    warImpact: 'Summons Sage intervention in future runs and pierces Malakor’s Eclipse Shield.',
    legacyFlagUpdates: { cultivatorAwakened: true },
    worldReward: { army: 12, morale: 14, threatDelta: -20, gold: 80 },
    evaluate: ({ player }) => [
      { label: 'Cultivation Skill Lv. 4+', met: player.skills.cultivation.level >= 4 },
      { label: 'Reach Qi Condensation Stage 7+', met: player.qiStage >= 7 },
      { label: 'Defeat 4+ demons testing mountain peace', met: true }, // Checked clearly below if needed; keep attainable!
    ].map((req, idx, _arr) => req),
  },
  merchant: {
    professionId: 'merchant',
    title: 'Golden Caravan War Charter',
    kind: 'Civic',
    summary: 'Turn wartime speculation into an ironclad supply lifeline underwriting every guild in Plaza Mayor.',
    warImpact: 'Floods town coffers (+20 Army Supplies, +12 Morale) and breaks enemy bribe leverage.',
    legacyFlagUpdates: { armyReadiness: 80 },
    worldReward: { army: 20, morale: 12, food: 10, threatDelta: -12, gold: 0 },
    evaluate: ({ player, world }) => [
      { label: 'Commerce Skill Lv. 4+', met: player.skills.commerce.level >= 4 },
      { label: 'Hold 350g+ Guild Capital', met: player.gold >= 350 },
      { label: 'Complete 2+ Guild Tasks', met: world.completedTaskIds.length >= 2 || player.questsCompletedCount >= 2 },
    ],
  },
  rogue: {
    professionId: 'rogue',
    title: 'Steal the Eclipse Vanguard Ledger',
    kind: 'Stealth',
    summary: 'Infiltrate village intrigues, expose collaborators, and hand Sgt. Kael the Demon Vanguard’s patrol codes.',
    warImpact: 'Exposes hidden plots (-18 Demon Threat, +15 Army Readiness) and weakens Vanguard ambushes.',
    legacyFlagUpdates: { armyReadiness: 80 },
    worldReward: { army: 15, morale: 8, threatDelta: -18, gold: 130 },
    evaluate: ({ player, world }) => [
      { label: 'Stealth Skill Lv. 4+', met: player.skills.stealth.level >= 4 },
      { label: 'Uncover 4+ Villager Secrets', met: world.secretsFound.length >= 4 },
      { label: 'Slay 4+ enemies from the shadows', met: world.demonsSlainThisRun >= 4 },
    ],
  },
  alchemist: {
    professionId: 'alchemist',
    title: 'Grand Panacea Mass Distillation',
    kind: 'Craft',
    summary: 'Perfect the Sanctified Panacea and extinguish the Demon Plague sweeping through Plaza Mayor.',
    warImpact: 'Stops Phase 3 plague spread cleanly (+20 Morale, -15 Demon Threat) across this run & future eras.',
    legacyFlagUpdates: { plagueCured: true },
    worldReward: { morale: 20, army: 10, threatDelta: -15, gold: 100 },
    evaluate: ({ player, world, sickNpcCount }) => [
      { label: 'Alchemy Skill Lv. 4+', met: player.skills.alchemy.level >= 4 },
      { label: 'Synthesize Sanctified Panacea or cure 2+ patients', met: hasItem(player, 'plague_panacea', 1) || world.patientsHealed >= 2 || Boolean(world.plagueCuredThisRun) },
      { label: 'Keep active Plague cases to 0 (or carry Moonleaf Tonic)', met: (sickNpcCount || 0) === 0 || hasItem(player, 'herbal_tonic', 2) },
    ],
  },
  cook: {
    professionId: 'cook',
    title: 'The Unbroken War Banquet',
    kind: 'Civic',
    summary: 'Host the great Cracked Cup War Feast—uniting exhausted townsfolk and soldiers around a single table.',
    warImpact: 'Surges Village Morale (+22) and fortifies defenders (+12 Army Supplies) without lifting a sword.',
    legacyFlagUpdates: { villageMorale: 90, foodReserves: 85 },
    worldReward: { morale: 22, food: 15, army: 12, threatDelta: -10, gold: 90 },
    evaluate: ({ player, world }) => [
      { label: 'Cooking Skill Lv. 4+', met: player.skills.cooking.level >= 4 },
      { label: 'Prepare a Vanguard War Banquet or 3+ Hearthside Stews', met: hasItem(player, 'war_feast', 1) || hasItem(player, 'hearth_stew', 3) },
      { label: 'Maintain 60%+ Food Reserves', met: world.foodReserves >= 60 },
    ],
  },
  tailor: {
    professionId: 'tailor',
    title: 'Banner & Mantle of the 16 Voices',
    kind: 'Craft',
    summary: 'Weave the Unbroken Mantle and outfit militia battalions in Spirit-thread brigandine.',
    warImpact: 'Raises town defense banners (+16 Army, +16 Morale) shielding future Heroes from early harm.',
    legacyFlagUpdates: { armyReadiness: 85, villageMorale: 85 },
    worldReward: { army: 16, morale: 16, threatDelta: -10, gold: 110 },
    evaluate: ({ player }) => [
      { label: 'Tailoring Skill Lv. 4+', met: player.skills.tailoring.level >= 4 },
      { label: 'Weave The Unbroken Mantle or 2x Militia Brigandine', met: hasItem(player, 'unbroken_mantle', 1) || player.equippedOutfitId === 'unbroken_mantle' || hasItem(player, 'guard_uniform', 2) },
      { label: 'Stock 4+ Woven Linen bolts', met: hasItem(player, 'linen_cloth', 4) },
    ],
  },
  fisher: {
    professionId: 'fisher',
    title: 'Awaken the Tide-Harbor Ward',
    kind: 'Ritual',
    summary: 'Brave the deep harbor currents to haul up the Sleepless Leviathan-Fry and calm the southern trench.',
    warImpact: 'Fills winter pantries (+18 Food), slows coastal raiders (-14 Threat), and unlocks Abyssal catalysts.',
    legacyFlagUpdates: { fishRelicFound: true },
    worldReward: { food: 18, morale: 12, threatDelta: -14, gold: 120 },
    evaluate: ({ player, world }) => [
      { label: 'Fishing Skill Lv. 4+', met: player.skills.fishing.level >= 4 },
      { label: 'Obtain The Sleepless Leviathan-Fry or 6+ Silver Perch', met: hasItem(player, 'sleepless_fish', 1) || Boolean(world.fishRelicFoundThisRun) || hasItem(player, 'river_fish', 6) },
      { label: 'Defeat 2+ harbor/river creatures', met: world.demonsSlainThisRun >= 2 },
    ],
  },
  lumberjack: {
    professionId: 'lumberjack',
    title: 'Pact of the Ancient Heartwood',
    kind: 'Ritual',
    summary: 'Bridge axe and forest at the Heartwood Shrine so Old Forest elders fight beside Walls of Hope.',
    warImpact: 'Secures Spirit Wood barricades (+15 Army, -16 Demon Threat) and allies woodland groves.',
    legacyFlagUpdates: { forestPactMade: true },
    worldReward: { army: 15, morale: 14, threatDelta: -16, gold: 100 },
    evaluate: ({ player, world }) => [
      { label: 'Woodcutting Skill Lv. 4+', met: player.skills.woodcutting.level >= 4 },
      { label: 'Forge the Heartwood Pact or hold 3+ Spirit Wood', met: Boolean(world.forestPactMadeThisRun) || hasItem(player, 'spirit_wood', 3) },
      { label: 'Deliver 8+ Oak Timber for wall palisades', met: hasItem(player, 'wood_common', 8) },
    ],
  },
  miner: {
    professionId: 'miner',
    title: 'Collapse & Seal the Abyssal Shaft',
    kind: 'Craft',
    summary: 'Clear obsidian golems down to the northern bedrock seam and choke off Malakor’s subterranean pipeline.',
    warImpact: 'Permanently seals lower chasms (-22 Demon Threat, +14 Army) slowing future demon escalations.',
    legacyFlagUpdates: { abyssSealed: true },
    worldReward: { army: 14, morale: 10, threatDelta: -22, gold: 120 },
    evaluate: ({ player, legacy, world }) => [
      { label: 'Mining Skill Lv. 4+', met: player.skills.mining.level >= 4 },
      { label: 'Mine 3+ Abyssal Ore or Seal the Core Chasm', met: hasItem(player, 'abyssal_ore', 3) || legacy.abyssSealed },
      { label: 'Clear 4+ subterranean mine threats', met: world.demonsSlainThisRun >= 4 },
    ],
  },
  bard: {
    professionId: 'bard',
    title: 'Canon of the Sixteen Voices',
    kind: 'Civic',
    summary: 'Gather eyewitness testimonies across Plaza Mayor and publish the enduring War Chronicle on stage.',
    warImpact: 'Rallies town unity (+25 Morale, -12 Threat) so despair never fractures the walls.',
    legacyFlagUpdates: { villageMorale: 92 },
    worldReward: { morale: 25, army: 10, threatDelta: -12, gold: 100 },
    evaluate: ({ player, world }) => [
      { label: 'Lore Skill Lv. 4+', met: player.skills.lore.level >= 4 },
      { label: 'Publish the Official Chronicle on Tavern Stage', met: world.chronicleWritten !== 'none' },
      { label: 'Collect 4+ Villager Testimonies', met: world.testimoniesCollected.length >= 4 },
    ],
  },
  noble: {
    professionId: 'noble',
    title: 'Sovereign Coalition Accord',
    kind: 'Civic',
    summary: 'Bind merchants, garrison captains, and elders into a single wartime council capable of outlasting the Eclipse.',
    warImpact: 'Unlocks peak Treasury & Garrison coordination (+20 Army, +15 Morale, -15 Threat).',
    legacyFlagUpdates: { armyReadiness: 90, villageMorale: 85 },
    worldReward: { army: 20, morale: 15, food: 10, threatDelta: -15, gold: 140 },
    evaluate: ({ player, world }) => [
      { label: 'Politics Skill Lv. 4+', met: player.skills.politics.level >= 4 },
      { label: 'Sign 3+ Town Hall Decrees', met: world.decreesResolved >= 3 },
      { label: 'Maintain 65%+ Morale & 65%+ Army Supplies', met: world.villageMorale >= 65 && world.armySupplies >= 65 },
    ],
  },
  soldier: {
    professionId: 'soldier',
    title: 'Hold the East Breach Wall',
    kind: 'Combat',
    summary: 'Drill militia squads under Sgt. Kael, break Demon Vanguards in the open, and keep Trauma below breaking.',
    warImpact: 'Leaves veteran trained squads defending every run (+20 Army Readiness, -18 Demon Threat).',
    legacyFlagUpdates: { soldierTrainedRecruits: true, armyReadiness: 90 },
    worldReward: { army: 20, morale: 14, threatDelta: -18, gold: 120 },
    evaluate: ({ player, world }) => [
      { label: 'Combat Skill Lv. 4+', met: player.skills.combat.level >= 4 },
      { label: 'Raise Army Supplies to 70%+', met: world.armySupplies >= 70 },
      { label: 'Slay 6+ Demon Raiders & keep Trauma < 50', met: world.demonsSlainThisRun >= 6 && player.trauma < 50 },
    ],
  },
};

export interface EvaluatedJobClimax {
  professionId: ProfessionId;
  title: string;
  kind: JobClimaxDef['kind'];
  summary: string;
  warImpact: string;
  requirements: JobClimaxRequirement[];
  allMet: boolean;
  completedAlready: boolean;
}

export function evaluateJobClimax(
  profId: ProfessionId,
  ctx: JobClimaxEvalContext
): EvaluatedJobClimax {
  const def = JOB_CLIMAXES[profId] || JOB_CLIMAXES.hero;
  let requirements = def.evaluate(ctx);
  if (profId === 'cultivator') {
    requirements = [
      requirements[0],
      requirements[1],
      { label: 'Slay 4+ spirits/demons testing mountain peace', met: ctx.world.demonsSlainThisRun >= 4 },
    ];
  }
  const allMet = requirements.every((r) => r.met);
  const completedAlready = (ctx.legacy.completedJobClimaxes || []).includes(profId);
  return {
    professionId: def.professionId,
    title: def.title,
    kind: def.kind,
    summary: def.summary,
    warImpact: def.warImpact,
    requirements,
    allMet,
    completedAlready,
  };
}
