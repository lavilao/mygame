import {
  InvasionPhase,
  NPCDef,
  NPCOpportunityDef,
  NPCRuntimeState,
  NPCScheduleEntry,
  ProfessionId,
  TownEventType,
  WeatherType,
  ZoneId,
} from '../types';
import { WORLD_MAPS } from './maps';

export const NPCS: NPCDef[] = [
  // =========================================================================
  // 1-8: CORE VILLAGE PILLARS (Retained with expanded Relationships)
  // =========================================================================
  {
    id: 'bob',
    name: 'Master Bob',
    role: 'Veteran Blacksmith',
    color: '#c2410c',
    hairColor: '#78716c',
    secret: 'Bob secretly melted down his own family crest years ago to repay a war debt to Elder Vance.',
    testimony: 'The garrison demanded 200 blades in ten days. We tempered them too fast—half will snap against true demon bone.',
    questTitle: 'Stoke the Old Hearth',
    questItemRequired: 'coal',
    questRewardGold: 45,
    relationships: [
      { npcId: 'bram', kind: 'Supplier', note: 'Relies on Bram’s quarry ore carts for high-carbon steel.' },
      { npcId: 'kael', kind: 'Tension', note: 'Clashes with Sgt. Kael over rushed militia blades vs true craft.' },
      { npcId: 'garrick', kind: 'Mentor', note: 'Shares scrap springs with Tinker Garrick beside the smithy hearth.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'smithy', x: 9, y: 7, activity: 'Resting at the smithy quarters' },
      {
        startHour: 6,
        endHour: 12,
        zone: 'smithy',
        x: 13,
        y: 11,
        activity: 'Hammering tools at the anvil',
        opportunity: {
          id: 'bob_morning_anvil',
          title: 'Morning Anvil Temper',
          description: 'Master Bob opens the morning quench trough for fellow smiths, miners, and frontline blades.',
          professions: ['blacksmith', 'miner', 'soldier', 'hero'],
          actionLabel: 'Study Forge Sparks',
          rewardSummary: '+1 Iron Ore, +1 Black Coal, +28 Smithing XP',
          rewardItems: [{ id: 'iron_ore', qty: 1 }, { id: 'coal', qty: 1 }],
          rewardSkillXp: { skill: 'smithing', amount: 28 },
        },
      },
      { startHour: 12, endHour: 14, zone: 'plaza', x: 14, y: 14, activity: 'Lunch break near the Plaza fountain' },
      {
        startHour: 14,
        endHour: 19,
        zone: 'smithy',
        x: 10,
        y: 12,
        activity: 'Inspecting forge steel',
        opportunity: {
          id: 'bob_steel_audit',
          title: 'Weapon Edge Hone',
          description: 'Catch Bob during afternoon steel inspection to whet your blade before nightfall.',
          professions: ['blacksmith', 'hero', 'soldier', 'lumberjack'],
          actionLabel: 'Whet Edge on Anvil',
          rewardSummary: '+6 Attack Edge Buff (8h), +24 Combat XP',
          rewardBuff: { name: 'Master-Honed Edge', attackBonus: 6, defenseBonus: 2, hoursLeft: 8 },
          rewardSkillXp: { skill: 'combat', amount: 24 },
        },
      },
      { startHour: 19, endHour: 24, zone: 'tavern', x: 12, y: 9, activity: 'Unwinding at The Cracked Cup' },
    ],
    calendarSchedules: {
      market_day: [
        { startHour: 0, endHour: 8, zone: 'smithy', x: 9, y: 7, activity: 'Packing sample blades for Market Day' },
        {
          startHour: 8,
          endHour: 17,
          zone: 'market',
          x: 19,
          y: 10,
          activity: 'Running a Whetstone Booth at Grand Market',
          opportunity: {
            id: 'bob_market_booth',
            title: 'Grand Market Whetstone Showcase',
            description: 'Bob trades spare furnace charcoal and shares tempering secrets with passing artisans.',
            professions: ['blacksmith', 'miner', 'merchant', 'soldier'],
            actionLabel: 'Collect Trade Scrap',
            rewardSummary: '+2 Black Coal, +18g, +25 Smithing XP',
            rewardGold: 18,
            rewardItems: [{ id: 'coal', qty: 2 }],
            rewardSkillXp: { skill: 'smithing', amount: 25 },
          },
        },
        { startHour: 17, endHour: 24, zone: 'tavern', x: 12, y: 9, activity: 'Celebrating Market Day sales' },
      ],
      festival: [
        { startHour: 0, endHour: 10, zone: 'smithy', x: 11, y: 11, activity: 'Banking the forge for the Festival' },
        {
          startHour: 10,
          endHour: 20,
          zone: 'plaza',
          x: 14,
          y: 12,
          activity: 'Tossing horseshoe charms at Plaza Festival',
          opportunity: {
            id: 'bob_festival_toast',
            title: 'Festival Hearth Blessing',
            description: 'Bob gifts festival-forged iron charms to town defenders and crafters.',
            professions: 'all',
            actionLabel: 'Accept Forge Charm',
            rewardSummary: '+4 ATK / +4 DEF (10h), +15g',
            rewardGold: 15,
            rewardBuff: { name: 'Festival Iron Charm', attackBonus: 4, defenseBonus: 4, hoursLeft: 10 },
          },
        },
        { startHour: 20, endHour: 24, zone: 'tavern', x: 12, y: 9, activity: 'Raising mugs at the Tavern Festival' },
      ],
      demon_incursion: [
        { startHour: 0, endHour: 6, zone: 'smithy', x: 11, y: 11, activity: 'Forging emergency spearheads' },
        {
          startHour: 6,
          endHour: 22,
          zone: 'plaza',
          x: 24,
          y: 12,
          activity: 'Reinforcing the East Gate barricade',
          opportunity: {
            id: 'bob_incursion_armory',
            title: 'Emergency Barricade Temper',
            description: 'While raiders threaten the walls, Bob issues quick iron plating and blade oil.',
            professions: ['soldier', 'hero', 'blacksmith', 'lumberjack'],
            actionLabel: 'Draw Emergency Gear',
            rewardSummary: '+8 ATK / +5 DEF (8h), +5 Army Supplies',
            rewardBuff: { name: 'Breachbreaker Oil', attackBonus: 8, defenseBonus: 5, hoursLeft: 8 },
            rewardTownStats: { army: 5 },
          },
        },
        { startHour: 22, endHour: 24, zone: 'smithy', x: 10, y: 12, activity: 'Mending dented shields' },
      ],
    },
    dialogsByPhase: {
      1: [
        'Good iron takes patience. Listen to the ring before you strike again.',
        'The world outside murmurs of dark omens, yet the plowshares still need mending.',
        'Bring me Black Coal when you can—good heat keeps hope alive in the metal.',
      ],
      2: [
        'Sgt. Kael keeps pressing for quantity over craft. My hands ache from rushed iron.',
        'If you forge a true blade, do not skip the quench—lives hang on the edge.',
      ],
      3: [
        'Smoke rises over the eastern ridge. Every hammer blow feels like a heartbeat.',
        'Remember: even if I fall, the anvil belongs to whoever keeps creating.',
      ],
      4: ['This is the final fire. Put everything you have into steel before the gate breaks.'],
    },
  },
  {
    id: 'maria',
    name: 'Maria',
    role: 'Village Grower',
    color: '#15803d',
    hairColor: '#92400e',
    secret: 'Maria has been hiding heirloom Spirit Seeds beneath the barn floorboards in case the town burns.',
    testimony: 'Soldiers trampled the northern rows during drills, then blamed the soil when rations ran thin.',
    questTitle: 'Harvest Assistance',
    questItemRequired: 'wheat',
    questRewardGold: 35,
    relationships: [
      { npcId: 'nora', kind: 'Partner', note: 'Supplies freshly threshed grain straight to Nora’s Bakery oven.' },
      { npcId: 'barnaby', kind: 'Helper', note: 'Trusts Barnaby to haul compost & harness plow oxen at dawn.' },
      { npcId: 'ivy', kind: 'Close Friend', note: 'Swaps drought-hardy root cuttings with Botanist Ivy.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'farm', x: 23, y: 17, activity: 'Sleeping in the farmhouse' },
      {
        startHour: 6,
        endHour: 13,
        zone: 'farm',
        x: 14,
        y: 12,
        activity: 'Tending the family fields',
        opportunity: {
          id: 'maria_morning_fields',
          title: 'Early Dawn Furrow Swap',
          description: 'Catch Maria tending morning soil to share cuttings, herbs, and soil wisdom.',
          professions: ['farmer', 'alchemist', 'cook', 'lumberjack'],
          actionLabel: 'Help Tend Morning Rows',
          rewardSummary: '+2 Golden Wheat, +1 Moonleaf Herb, +26 Farming XP',
          rewardItems: [{ id: 'wheat', qty: 2 }, { id: 'wild_herb', qty: 1 }],
          rewardSkillXp: { skill: 'farming', amount: 26 },
        },
      },
      {
        startHour: 13,
        endHour: 17,
        zone: 'market',
        x: 8,
        y: 9,
        activity: 'Selling fresh produce at the Market',
        opportunity: {
          id: 'maria_market_basket',
          title: 'Afternoon Produce Surplus',
          description: 'Maria hands out unsold crisp carrots and pantry grains to workers and cooks.',
          professions: ['cook', 'farmer', 'merchant', 'tailor'],
          actionLabel: 'Collect Surplus Produce',
          rewardSummary: '+2 Sweet Carrot, +2 Food Reserves, +20 Cooking XP',
          rewardItems: [{ id: 'carrot', qty: 2 }],
          rewardTownStats: { food: 2 },
          rewardSkillXp: { skill: 'cooking', amount: 20 },
        },
      },
      { startHour: 17, endHour: 21, zone: 'plaza', x: 19, y: 14, activity: 'Drawing water at the Plaza' },
      { startHour: 21, endHour: 24, zone: 'farm', x: 23, y: 16, activity: 'Preparing evening broth' },
    ],
    calendarSchedules: {
      market_day: [
        { startHour: 0, endHour: 7, zone: 'farm', x: 23, y: 16, activity: 'Loading harvest baskets onto carts' },
        {
          startHour: 7,
          endHour: 17,
          zone: 'market',
          x: 8,
          y: 9,
          activity: 'Hosting the Grand Harvest Stall',
          opportunity: {
            id: 'maria_grand_stall',
            title: 'Grand Market Seed Crate',
            description: 'On Grand Market Days, Maria stocks extra grain, herbs, and hearty soup roots.',
            professions: ['farmer', 'cook', 'alchemist', 'merchant'],
            actionLabel: 'Claim Harvest Bundle',
            rewardSummary: '+2 Hearty Potato, +1 Moonleaf Herb, +4 Food',
            rewardItems: [{ id: 'potato', qty: 2 }, { id: 'wild_herb', qty: 1 }],
            rewardTownStats: { food: 4 },
          },
        },
        { startHour: 17, endHour: 24, zone: 'tavern', x: 14, y: 12, activity: 'Supper with neighbors at the Tavern' },
      ],
      festival: [
        { startHour: 0, endHour: 9, zone: 'farm', x: 14, y: 12, activity: 'Picking festival wildflowers' },
        {
          startHour: 9,
          endHour: 20,
          zone: 'plaza',
          x: 19,
          y: 11,
          activity: 'Serving honeycakes by Plaza Fountain',
          opportunity: {
            id: 'maria_festival_cake',
            title: 'Festival Honeycake Basket',
            description: 'Maria passes fresh warm loaves to everyone celebrating in Plaza Mayor.',
            professions: 'all',
            actionLabel: 'Take Honeycake Basket',
            rewardSummary: '+30 HP, +40 Stamina, +1 Hearthside Stew',
            rewardHeal: { hp: 30, stamina: 40 },
            rewardItems: [{ id: 'hearth_stew', qty: 1 }],
          },
        },
        { startHour: 20, endHour: 24, zone: 'tavern', x: 13, y: 11, activity: 'Sharing songs at The Cracked Cup' },
      ],
      demon_incursion: [
        { startHour: 0, endHour: 6, zone: 'farm', x: 23, y: 16, activity: 'Barring farmhouse shutters' },
        { startHour: 6, endHour: 21, zone: 'tavern', x: 22, y: 15, activity: 'Guarding town grain sacks in Tavern shelter' },
        { startHour: 21, endHour: 24, zone: 'farm', x: 23, y: 17, activity: 'Checking on family stores' },
      ],
    },
    dialogsByPhase: {
      1: [
        'Morning air feels crisp! The wheat is coming up tall and golden this season.',
        'As long as the granary stays stocked, nobody in Walls of Hope goes hungry.',
      ],
      2: [
        'Refugees keep arriving on the south road. We stretched yesterday’s soup for twelve extra bowls.',
        'If you harvest spare wheat, toss it in the Granary Bin or trade with me.',
      ],
      3: [
        'Ash fell on the carrots last night. Only the deep-rooted Demon-Root refuses to die.',
        'Please tell the garrison to leave enough hands for the autumn sowing!',
      ],
      4: ['I sealed seeds in wax jars. Even if everything burns, someone will plant again.'],
    },
  },
  {
    id: 'elara',
    name: 'Elara',
    role: 'Master Tailor',
    color: '#9333ea',
    hairColor: '#1e1b4b',
    secret: 'Elara secretly trades demon-silk patterns with a courier from the frontier to keep her loom running.',
    testimony: 'The nobles ordered ceremonial banners while scouts froze without lined cloaks.',
    questTitle: 'Fresh Linen Bolt',
    questItemRequired: 'linen_cloth',
    questRewardGold: 40,
    relationships: [
      { npcId: 'lin', kind: 'Apprentice', note: 'Lin mixes botanical indigo & crimson dyes for Elara’s finest cloaks.' },
      { npcId: 'vance', kind: 'Friction', note: 'Resents Elder Vance’s gilded civic banner orders during war.' },
      { npcId: 'pip', kind: 'Secret Courier', note: 'Passes wrapped frontier bolts quietly via Courier Pip.' },
    ],
    schedule: [
      { startHour: 0, endHour: 7, zone: 'plaza', x: 7, y: 8, activity: 'Resting near the Tavern steps' },
      {
        startHour: 7,
        endHour: 16,
        zone: 'market',
        x: 21,
        y: 15,
        activity: 'Weaving cloaks at the Tailor Loom',
        opportunity: {
          id: 'elara_loom_hours',
          title: 'Workshop Loom Pattern Swap',
          description: 'Meet Elara at the Tailor Loom to claim off-cut linen and compare stitchcraft.',
          professions: ['tailor', 'noble', 'bard', 'rogue'],
          actionLabel: 'Trade Stitch Patterns',
          rewardSummary: '+2 Woven Linen, +28 Tailoring XP',
          rewardItems: [{ id: 'linen_cloth', qty: 2 }],
          rewardSkillXp: { skill: 'tailoring', amount: 28 },
        },
      },
      {
        startHour: 16,
        endHour: 19,
        zone: 'smithy',
        x: 16,
        y: 12,
        activity: 'Comparing rivet fittings at the Smithy',
        opportunity: {
          id: 'elara_brigandine_fit',
          title: 'Reinforced Brigandine Fitting',
          description: 'Elara tests iron-backed cloak linings with Bob—catch her here for armored weave.',
          professions: ['tailor', 'blacksmith', 'rogue', 'soldier'],
          actionLabel: 'Fit Armored Lining',
          rewardSummary: '+6 Defense Buff (10h), +15g',
          rewardGold: 15,
          rewardBuff: { name: 'Brigandine Weave', attackBonus: 2, defenseBonus: 6, hoursLeft: 10 },
        },
      },
      { startHour: 19, endHour: 24, zone: 'tavern', x: 18, y: 10, activity: 'Sketching designs at the Tavern' },
    ],
    calendarSchedules: {
      market_day: [
        { startHour: 0, endHour: 7, zone: 'plaza', x: 7, y: 8, activity: 'Preparing display bolts' },
        {
          startHour: 7,
          endHour: 18,
          zone: 'market',
          x: 21,
          y: 12,
          activity: 'Presenting Guild Silk at Grand Market',
          opportunity: {
            id: 'elara_market_silk',
            title: 'Grand Market Bolt Remnants',
            description: 'Elara clears trimmed cloth bolts and dye notes during peak trade hours.',
            professions: ['tailor', 'merchant', 'noble', 'bard'],
            actionLabel: 'Claim Tailoring Remnants',
            rewardSummary: '+2 Woven Linen, +20g, +25 Tailoring XP',
            rewardGold: 20,
            rewardItems: [{ id: 'linen_cloth', qty: 2 }],
            rewardSkillXp: { skill: 'tailoring', amount: 25 },
          },
        },
        { startHour: 18, endHour: 24, zone: 'tavern', x: 18, y: 10, activity: 'Reviewing fashion commissions' },
      ],
      festival: [
        { startHour: 0, endHour: 10, zone: 'market', x: 21, y: 15, activity: 'Finishing festival ribbons' },
        { startHour: 10, endHour: 20, zone: 'plaza', x: 13, y: 13, activity: 'Admiring festival banners in Plaza' },
        { startHour: 20, endHour: 24, zone: 'tavern', x: 18, y: 10, activity: 'Toasting at The Cracked Cup' },
      ],
      demon_incursion: [
        { startHour: 0, endHour: 6, zone: 'plaza', x: 7, y: 8, activity: 'Checking bar locks' },
        { startHour: 6, endHour: 24, zone: 'tavern', x: 18, y: 10, activity: 'Stitching field bandages at Tavern shelter' },
      ],
    },
    dialogsByPhase: {
      1: [
        'Don’t mistake linen for vanity. What you wear decides whether guards salute or thieves stare.',
        'Show me real craftsmanship and maybe I’ll share my pattern book.',
      ],
      2: [
        'Every militia recruit needs brigandine stitching before the eastern road closes.',
        'Your skill is sharpening. Perhaps rivalry makes both of us better.',
      ],
      3: ['Cloth is stained with soot now, yet people stand taller when wearing clean colors.'],
      4: ['Wear something worthy of memory when you walk to the gate.'],
    },
  },
  {
    id: 'kael',
    name: 'Sgt. Kael',
    role: 'Garrison Commander',
    color: '#b91c1c',
    hairColor: '#334155',
    secret: 'Kael lost half his former squad in an ambush Elder Vance covered up as a training accident.',
    testimony: 'We held the bridge at dawn, yes—but we lost six good spears because supply wagons arrived empty.',
    questTitle: 'Iron for the Line',
    questItemRequired: 'iron_ore',
    questRewardGold: 50,
    relationships: [
      { npcId: 'dorn', kind: 'Second-in-Command', note: 'Trusts Sentinel Dorn to keep East Gate spears standing straight.' },
      { npcId: 'corvus', kind: 'Night Watch', note: 'Briefs Corvus before midnight curfew patrols.' },
      { npcId: 'bob', kind: 'Tension', note: 'Argues weekly with Master Bob over forge quotas.' },
    ],
    schedule: [
      { startHour: 0, endHour: 5, zone: 'barracks', x: 15, y: 12, activity: 'Inspecting night watch in the Garrison' },
      {
        startHour: 5,
        endHour: 12,
        zone: 'barracks',
        x: 15,
        y: 12,
        activity: 'Drilling militia in the Garrison',
        opportunity: {
          id: 'kael_plaza_drill',
          title: 'Dawn Militia Sparring Drill',
          description: 'Join Sgt. Kael’s morning formation at the Barracks to sharpen footwork and spear timing.',
          professions: ['soldier', 'hero', 'noble', 'blacksmith'],
          actionLabel: 'Run Spear Formation',
          rewardSummary: '+5 ATK / +4 DEF Drill Buff (8h), +30 Combat XP, +3 Army',
          rewardBuff: { name: 'Garrison Drill Stance', attackBonus: 5, defenseBonus: 4, hoursLeft: 8 },
          rewardSkillXp: { skill: 'combat', amount: 30 },
          rewardTownStats: { army: 3 },
        },
      },
      {
        startHour: 12,
        endHour: 17,
        zone: 'battlefield',
        x: 8,
        y: 13,
        activity: 'Reconnoitering the forward battlefield trenches',
        opportunity: {
          id: 'kael_forest_recon',
          title: 'Frontier Recon Brief',
          description: 'Intercept Sgt. Kael on the forward battlefield for scout intel and field rations.',
          professions: ['rogue', 'soldier', 'hero', 'lumberjack'],
          actionLabel: 'Exchange Patrol Intel',
          rewardSummary: '+25g Bounty, +1 Hearthside Stew, +26 Combat XP',
          rewardGold: 25,
          rewardItems: [{ id: 'hearth_stew', qty: 1 }],
          rewardSkillXp: { skill: 'combat', amount: 26 },
        },
      },
      { startHour: 17, endHour: 21, zone: 'barracks', x: 15, y: 12, activity: 'Reviewing garrison supply ledgers' },
      { startHour: 21, endHour: 24, zone: 'tavern', x: 8, y: 10, activity: 'Drinking quietly in the corner' },
    ],
    calendarSchedules: {
      festival: [
        { startHour: 0, endHour: 10, zone: 'plaza', x: 24, y: 15, activity: 'Posting ceremonial gate sentries' },
        { startHour: 10, endHour: 20, zone: 'plaza', x: 22, y: 14, activity: 'Watching the Festival from the Plaza square' },
        { startHour: 20, endHour: 24, zone: 'tavern', x: 8, y: 10, activity: 'Sharing a rare quiet mug at the Tavern' },
      ],
      demon_incursion: [
        { startHour: 0, endHour: 6, zone: 'plaza', x: 25, y: 15, activity: 'Sounding alarm bells' },
        {
          startHour: 6,
          endHour: 22,
          zone: 'plaza',
          x: 26,
          y: 13,
          activity: 'Commanding East Breach defense line',
          opportunity: {
            id: 'kael_incursion_stand',
            title: 'Counter-Assault Orders',
            description: 'Sgt. Kael rallies fighters on the Plaza east gate line against active raiders.',
            professions: ['soldier', 'hero', 'rogue', 'mage', 'cultivator'],
            actionLabel: 'Accept Breach Orders',
            rewardSummary: '+9 ATK / +6 DEF Buff (8h), +30 Combat XP, +4 Army',
            rewardBuff: { name: 'Vanguard Counter-Charge', attackBonus: 9, defenseBonus: 6, hoursLeft: 8 },
            rewardSkillXp: { skill: 'combat', amount: 30 },
            rewardTownStats: { army: 4 },
          },
        },
        { startHour: 22, endHour: 24, zone: 'plaza', x: 26, y: 21, activity: 'Logging casualty & wall reports' },
      ],
    },
    dialogsByPhase: {
      1: [
        'Keep your eyes open past the east gate. Imps are testing the treeline earlier than last year.',
        'A sword without rations behind it breaks faster than rust.',
      ],
      2: ['Half the recruits are farm boys holding spears upside down. Donate supplies at the Barracks banner when you can.'],
      3: ['Sleep is a luxury. Every patrol returns with fewer boots.'],
      4: ['No speeches left. Hold the walls until breath runs out.'],
    },
  },
  {
    id: 'orin',
    name: 'Archmage Orin',
    role: 'Tower Scholar',
    color: '#1d4ed8',
    hairColor: '#e2e8f0',
    secret: 'Orin discovered the Demon King’s seal is tethered to the village fountain’s bedrock.',
    testimony: 'The sky-crack began months before the nobles admitted anything was wrong in the mines.',
    questTitle: 'Resonant Shards',
    questItemRequired: 'mana_crystal',
    questRewardGold: 60,
    relationships: [
      { npcId: 'tomas', kind: 'Colleague', note: 'Debates forgotten First-Era texts nightly with Archivist Tomas.' },
      { npcId: 'seraphina', kind: 'Respect', note: 'Monitors peak summit Qi resonance alongside Shrine Maiden Seraphina.' },
      { npcId: 'finn', kind: 'Client', note: 'Purchases distilled clarity tonics from Finn during long cipher shifts.' },
    ],
    schedule: [
      { startHour: 0, endHour: 15, zone: 'tower', x: 20, y: 10, activity: 'Translating ancient runes in the Tower' },
      {
        startHour: 15,
        endHour: 18,
        zone: 'tower',
        x: 10,
        y: 9,
        activity: 'Observing mountain Qi currents',
        opportunity: {
          id: 'orin_peak_qi',
          title: 'Mountain Qi & Rune Alignment',
          description: 'Catch Archmage Orin outside the Tower during golden hour Qi currents.',
          professions: ['cultivator', 'mage', 'alchemist'],
          actionLabel: 'Harmonize Summit Currents',
          rewardSummary: '+35 Focus, +1 Qi Stage (Cultivator), +28 Arcana XP',
          rewardHeal: { focus: 35 },
          rewardQiStage: 1,
          rewardSkillXp: { skill: 'arcana', amount: 28 },
        },
      },
      {
        startHour: 18,
        endHour: 22,
        zone: 'market',
        x: 7,
        y: 14,
        activity: 'Consulting the Apothecary shelves',
        opportunity: {
          id: 'orin_apothecary_notes',
          title: 'Evening Reagent Exchange',
          description: 'Meet Orin at the Morning Market Apothecary to trade crystal dust & herbal distillations.',
          professions: ['alchemist', 'mage', 'miner'],
          actionLabel: 'Distill Mana Sample',
          rewardSummary: '+1 Moonleaf Tonic, +1 Moonleaf Herb, +24 Alchemy XP',
          rewardItems: [{ id: 'herbal_tonic', qty: 1 }, { id: 'wild_herb', qty: 1 }],
          rewardSkillXp: { skill: 'alchemy', amount: 24 },
        },
      },
      { startHour: 22, endHour: 24, zone: 'tower', x: 21, y: 9, activity: 'Recording star omens' },
    ],
    calendarSchedules: {
      arcane_night: [
        { startHour: 0, endHour: 15, zone: 'tower', x: 20, y: 10, activity: 'Preparing Ley Convergence apparatus' },
        {
          startHour: 15,
          endHour: 24,
          zone: 'tower',
          x: 16,
          y: 10,
          activity: 'Conducting the Leyline Convergence ritual',
          opportunity: {
            id: 'orin_ley_summit',
            title: 'Leyline Summit Transmutation',
            description: 'During Leyline Convergence nights, Orin opens a full conduit at Wizard Tower.',
            professions: ['mage', 'cultivator', 'alchemist', 'miner'],
            actionLabel: 'Attune Converging Leyline',
            rewardSummary: '+2 Mana Shards, +40 Focus, +35 Arcana XP',
            rewardItems: [{ id: 'mana_crystal', qty: 2 }],
            rewardHeal: { focus: 40 },
            rewardSkillXp: { skill: 'arcana', amount: 35 },
          },
        },
      ],
    },
    dialogsByPhase: {
      1: [
        'Mana is memory frozen into crystal. Handle the Tower altar with a steady mind.',
        'Beware draining your Sanity—runes answer back when you push too far.',
      ],
      2: ['The boundary between this realm and the Abyss grows paper-thin after dusk.'],
      3: ['Time and Death runes hum in unison now. Only fools ignore the countdown.'],
      4: ['All equations converge on Day 365. Make your choice count.'],
    },
  },
  {
    id: 'lyra',
    name: 'Lyra',
    role: 'Innkeeper & Cook',
    color: '#be185d',
    hairColor: '#f59e0b',
    secret: 'Lyra feeds deserters in the tavern cellar and helps them slip out before Sgt. Kael finds them.',
    testimony: 'People talk honestly over warm stew. Half the town doesn’t believe the Hero can save them.',
    questTitle: 'Fresh Catch for Stew',
    questItemRequired: 'river_fish',
    questRewardGold: 40,
    relationships: [
      { npcId: 'salty', kind: 'Regular Supplier', note: 'Buys Salty Pete’s whole morning bucket for Tavern chowder.' },
      { npcId: 'mira', kind: 'Sponsor', note: 'Gives Mira free supper in exchange for evening lute sets.' },
      { npcId: 'tessa', kind: 'Friend', note: 'Keeps spiced cider warm for Tessa when lantern shifts end.' },
    ],
    schedule: [
      { startHour: 0, endHour: 7, zone: 'tavern', x: 6, y: 5, activity: 'Resting upstairs at the Tavern' },
      {
        startHour: 7,
        endHour: 12,
        zone: 'market',
        x: 12,
        y: 9,
        activity: 'Haggling for spices at the Market',
        opportunity: {
          id: 'lyra_morning_spices',
          title: 'Fresh Galley Provisioning',
          description: 'Catch Lyra shopping morning spices and fish crates—ideal for fishers and cooks.',
          professions: ['fisher', 'cook', 'farmer', 'merchant'],
          actionLabel: 'Swap Galley Spices & Fish',
          rewardSummary: '+1 Silver Perch, +15g, +25 Fishing XP',
          rewardGold: 15,
          rewardItems: [{ id: 'river_fish', qty: 1 }],
          rewardSkillXp: { skill: 'fishing', amount: 25 },
        },
      },
      {
        startHour: 12,
        endHour: 24,
        zone: 'tavern',
        x: 15,
        y: 8,
        activity: 'Tending The Cracked Cup bar & hearth',
        opportunity: {
          id: 'lyra_tavern_hearth',
          title: 'Evening Kettle Tasting',
          description: 'Meet Lyra at the Tavern counter/hearth for free hot ladle samplings and tavern lore.',
          professions: ['cook', 'bard', 'fisher', 'hero'],
          actionLabel: 'Sample Tavern Kettle',
          rewardSummary: '+25 HP, +35 Stamina, +24 Cooking XP',
          rewardHeal: { hp: 25, stamina: 35 },
          rewardSkillXp: { skill: 'cooking', amount: 24 },
        },
      },
    ],
    calendarSchedules: {
      festival: [
        { startHour: 0, endHour: 10, zone: 'tavern', x: 15, y: 8, activity: 'Spicing festival punch barrels' },
        { startHour: 10, endHour: 19, zone: 'plaza', x: 15, y: 15, activity: 'Passing cider cups around the Plaza' },
        { startHour: 19, endHour: 24, zone: 'tavern', x: 15, y: 8, activity: 'Leading the Tavern Festival banquet' },
      ],
    },
    dialogsByPhase: {
      1: [
        'Welcome to The Cracked Cup! Warm hearth, cold ale, and every rumor in town.',
        'Use the kitchen hearth anytime if you want to cook rations for the road.',
      ],
      2: ['Laughter comes slower lately, so a hot meal matters twice as much.'],
      3: ['I’m watering down nothing—people deserve real strength before tomorrow comes.'],
      4: ['The Last Banquet pot is simmering. Eat well before you go.'],
    },
  },
  {
    id: 'cedric',
    name: 'Cedric',
    role: 'Guild Merchant',
    color: '#ca8a04',
    hairColor: '#451a03',
    secret: 'Cedric bought up southern grain futures expecting the northern roads to burn.',
    testimony: 'Prices don’t lie: panic multiplies the worth of bread long before demons reach the gate.',
    questTitle: 'Timber Shipment',
    questItemRequired: 'wood_common',
    questRewardGold: 38,
    relationships: [
      { npcId: 'pip', kind: 'Employer', note: 'Pays Courier Pip extra coin for road price dispatches.' },
      { npcId: 'vance', kind: 'Debtor', note: 'Holds municipal bridge promissory notes signed by Vance.' },
      { npcId: 'salty', kind: 'Rivalry', note: 'Constantly haggles harbor landing tariffs with Salty Pete.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'tavern', x: 20, y: 9, activity: 'Counting coin by candlelight' },
      {
        startHour: 6,
        endHour: 17,
        zone: 'market',
        x: 14,
        y: 9,
        activity: 'Running the Morning Market Ledger',
        opportunity: {
          id: 'cedric_market_ledger',
          title: 'Guild Caravan Arbitrage',
          description: 'Catch Cedric at his daytime stall for insider caravan rebates and appraisal tips.',
          professions: ['merchant', 'noble', 'rogue', 'miner', 'lumberjack'],
          actionLabel: 'Claim Caravan Dividend',
          rewardSummary: '+28g Gold, +26 Commerce XP',
          rewardGold: 28,
          rewardSkillXp: { skill: 'commerce', amount: 26 },
        },
      },
      {
        startHour: 17,
        endHour: 21,
        zone: 'plaza',
        x: 22,
        y: 12,
        activity: 'Surveying caravan arrivals',
        opportunity: {
          id: 'cedric_caravan_dock',
          title: 'Dusk Wagon Check-In',
          description: 'Help Cedric tally dusk incoming crates in Plaza Mayor for stray timber or linen.',
          professions: ['lumberjack', 'merchant', 'tailor', 'fisher'],
          actionLabel: 'Unload Stray Crates',
          rewardSummary: '+2 Oak Timber, +1 Woven Linen, +12g',
          rewardGold: 12,
          rewardItems: [{ id: 'wood_common', qty: 2 }, { id: 'linen_cloth', qty: 1 }],
        },
      },
      { startHour: 21, endHour: 24, zone: 'tavern', x: 19, y: 11, activity: 'Negotiating late deals' },
    ],
    calendarSchedules: {
      market_day: [
        { startHour: 0, endHour: 6, zone: 'tavern', x: 20, y: 9, activity: 'Signing caravan manifests' },
        {
          startHour: 6,
          endHour: 18,
          zone: 'market',
          x: 14,
          y: 9,
          activity: 'Directing the Grand Market Auction',
          opportunity: {
            id: 'cedric_grand_dividend',
            title: 'Grand Market Guild Share',
            description: 'Every 7th day, Cedric splits surplus guild tariff coin with active partners.',
            professions: ['merchant', 'noble', 'rogue', 'fisher', 'miner'],
            actionLabel: 'Collect Market Dividend',
            rewardSummary: '+42g Gold, +30 Commerce XP',
            rewardGold: 42,
            rewardSkillXp: { skill: 'commerce', amount: 30 },
          },
        },
        { startHour: 18, endHour: 24, zone: 'tavern', x: 19, y: 11, activity: 'Auditing Grand Market profits' },
      ],
    },
    dialogsByPhase: {
      1: ['Buy low while the roads are clear, friend. Peace is always undervalued.'],
      2: ['War tariffs just doubled metal and herb margins! Opportunity knocks loudly.'],
      3: ['Caravans stopped coming from the capital. Everything left in these walls is all we have.'],
      4: ['Gold feels lighter than ash today... yet maybe even a Demon Envoy has a price.'],
    },
  },
  {
    id: 'vance',
    name: 'Elder Vance',
    role: 'Town Magistrate',
    color: '#5b21b6',
    hairColor: '#cbd5e1',
    secret: 'Vance received a sealed truce offer from the Demon Vanguard and hasn’t burned it yet.',
    testimony: 'History must inspire courage, even if the ink obscures bitter compromises.',
    questTitle: 'Soothing Moonleaf',
    questItemRequired: 'wild_herb',
    questRewardGold: 45,
    relationships: [
      { npcId: 'tomas', kind: 'Confidant', note: 'Trusts Tomas to archive delicate frontier treaties safely.' },
      { npcId: 'kael', kind: 'Estranged Ally', note: 'Respects Kael’s discipline, yet conceals past tactical losses.' },
      { npcId: 'cedric', kind: 'Political Weight', note: 'Relies on Cedric’s silver whenever granary coffers dip.' },
    ],
    schedule: [
      { startHour: 0, endHour: 8, zone: 'palace', x: 16, y: 10, activity: 'Reviewing the night council docket' },
      {
        startHour: 8,
        endHour: 17,
        zone: 'palace',
        x: 16,
        y: 10,
        activity: 'Hearing citizen petitions in the Council Hall',
        opportunity: {
          id: 'vance_civic_audience',
          title: 'Midday Civic Audience',
          description: 'Present petitions or ballads while Elder Vance holds open court in the Palace Council Hall.',
          professions: ['noble', 'bard', 'alchemist', 'soldier'],
          actionLabel: 'Settle Open Petition',
          rewardSummary: '+20g Stipend, +4 Village Morale, +28 Politics XP',
          rewardGold: 20,
          rewardTownStats: { morale: 4 },
          rewardSkillXp: { skill: 'politics', amount: 28 },
        },
      },
      { startHour: 17, endHour: 24, zone: 'palace', x: 16, y: 10, activity: 'Drafting evening decrees in the Council Hall' },
    ],
    calendarSchedules: {
      festival: [
        { startHour: 0, endHour: 9, zone: 'plaza', x: 9, y: 21, activity: 'Polishing the Magistrate chain' },
        {
          startHour: 9,
          endHour: 21,
          zone: 'plaza',
          x: 16,
          y: 11,
          activity: 'Presiding over Plaza Festival speeches',
          opportunity: {
            id: 'vance_festival_proclamation',
            title: 'Civic Festival Grant',
            description: 'Elder Vance distributes civic stipends during Town Festivals to bolster spirits.',
            professions: 'all',
            actionLabel: 'Claim Civic Stipend',
            rewardSummary: '+25g Gold, +5 Morale, +24 Lore XP',
            rewardGold: 25,
            rewardTownStats: { morale: 5 },
            rewardSkillXp: { skill: 'lore', amount: 24 },
          },
        },
        { startHour: 21, endHour: 24, zone: 'tavern', x: 10, y: 12, activity: 'Dining with guildmasters at Tavern' },
      ],
    },
    dialogsByPhase: {
      1: ['Walls of Hope endures because every trade—from fisher to smith—pulls the same rope.'],
      2: ['Hard decrees leave scars, yet indecision destroys a town faster than monsters.'],
      3: ['Keep the Chronicle inspiring, Bard, or panic will open the gates before the demons do.'],
      4: ['Whatever happens at Day 365, let future generations know we stood.'],
    },
  },

  // =========================================================================
  // 9-24: EXTENDED VILLAGE CAST (Stardew Valley / Fantasy Life Density)
  // =========================================================================
  {
    id: 'finn',
    name: 'Apothecary Finn',
    role: 'Field Physician',
    color: '#0891b2',
    hairColor: '#f59e0b',
    secret: 'Finn tested diluted Demon Essence on his own frostbitten fingers and found they stopped aching.',
    testimony: 'The first fever victims didn’t die of hunger—black dust settled in their lungs after the forest burns.',
    questTitle: 'Pestle Supply',
    questItemRequired: 'wild_herb',
    questRewardGold: 42,
    relationships: [
      { npcId: 'ivy', kind: 'Field Partner', note: 'Depends on Ivy’s dawn herb baskets for tonic infusions.' },
      { npcId: 'orin', kind: 'Scholar Tie', note: 'Exchanges herbal sedatives for Archmage Orin’s crystal mortars.' },
    ],
    schedule: [
      { startHour: 0, endHour: 7, zone: 'market', x: 7, y: 17, activity: 'Sleeping beside the Apothecary racks' },
      {
        startHour: 7,
        endHour: 15,
        zone: 'market',
        x: 7,
        y: 15,
        activity: 'Grinding Moonleaf poultices at the Bench',
        opportunity: {
          id: 'finn_reagent_prep',
          title: 'Tincture Cleanse Check',
          description: 'Assist Finn at the Apothecary Bench to receive field bandages and Alchemy practice.',
          professions: ['alchemist', 'hero', 'soldier', 'farmer'],
          actionLabel: 'Brew Sample Vial',
          rewardSummary: '+1 Moonleaf Tonic, +25 Alchemy XP',
          rewardItems: [{ id: 'herbal_tonic', qty: 1 }],
          rewardSkillXp: { skill: 'alchemy', amount: 25 },
        },
      },
      { startHour: 15, endHour: 20, zone: 'plaza', x: 13, y: 15, activity: 'Checking villagers for early coughs' },
      { startHour: 20, endHour: 24, zone: 'tavern', x: 16, y: 14, activity: 'Sharing ginger tea at The Cracked Cup' },
    ],
    dialogsByPhase: {
      1: ['Boil ditch-water before drinking, and save every crisp Moonleaf leaf you spot!'],
      2: ['Coughs are drifting in from the eastern hamlets. Stock up on Tonics early.'],
      3: ['The plague isn’t natural—we need true Panacea or healers walking every ward!'],
      4: ['I’ll keep boiling herbs until every last glass vial shatters.'],
    },
  },
  {
    id: 'nora',
    name: 'Baker Nora',
    role: 'Village Miller & Baker',
    color: '#d97706',
    hairColor: '#fde047',
    secret: 'Nora slips honey rolls onto orphan steps before sunrise so nobody has to beg at the Town Hall.',
    testimony: 'Half our flour barrels got commandeered by noble seals, leaving laborers chewing stale oats.',
    questTitle: 'Flour for the Ovens',
    questItemRequired: 'wheat',
    questRewardGold: 36,
    relationships: [
      { npcId: 'maria', kind: 'Partner', note: 'Waits by the north road every morning for Maria’s wheat sacks.' },
      { npcId: 'lyra', kind: 'Cousin', note: 'Bakes dark rye loaves specifically for Lyra’s Tavern tables.' },
    ],
    schedule: [
      { startHour: 0, endHour: 5, zone: 'farm', x: 24, y: 17, activity: 'Kneading dawn dough by lantern light' },
      {
        startHour: 5,
        endHour: 13,
        zone: 'plaza',
        x: 13,
        y: 11,
        activity: 'Passing fresh loaves in Plaza Mayor',
        opportunity: {
          id: 'nora_dawn_loaf',
          title: 'Warm Hearth Loaf',
          description: 'Early risers near the Plaza catch Nora distributing hot seeded bread.',
          professions: ['cook', 'farmer', 'lumberjack', 'hero', 'soldier', 'miner'],
          actionLabel: 'Grab Warm Rye Loaf',
          rewardSummary: '+35 Stamina, +15 HP, +22 Cooking XP',
          rewardHeal: { hp: 15, stamina: 35 },
          rewardSkillXp: { skill: 'cooking', amount: 22 },
        },
      },
      { startHour: 13, endHour: 18, zone: 'farm', x: 9, y: 16, activity: 'Milling wheat beside the Family Barn' },
      { startHour: 18, endHour: 24, zone: 'tavern', x: 23, y: 14, activity: 'Helping Lyra scrub baking pans' },
    ],
    dialogsByPhase: {
      1: ['Nothing rallies a sleepy morning like crust crisp out of the brick oven!'],
      2: ['More mouths arrive every week, yet somehow Maria’s wheat still stretches.'],
      3: ['Even when ash dust settles on the sill, people line up before dawn for warm bread.'],
      4: ['I’ll bake till the last scoop of flour leaves the bin.'],
    },
  },
  {
    id: 'salty',
    name: 'Salty Pete',
    role: 'Harbor Master & Angler',
    color: '#0284c7',
    hairColor: '#94a3b8',
    secret: 'Pete hooked an iron chest bearing a royal traitor crest at low tide and sank it back under the pilings.',
    testimony: 'The sea went quiet a month before the demons came—no gulls, only cold lanterns under the waves.',
    questTitle: 'Bait & Tackle Repair',
    questItemRequired: 'river_fish',
    questRewardGold: 42,
    relationships: [
      { npcId: 'lyra', kind: 'Buyer', note: 'Brings his heaviest Silver Perch straight up to Lyra’s kitchen.' },
      { npcId: 'cedric', kind: 'Rivalry', note: 'Grumbles over Cedric’s pier docking levies every market day.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'plaza', x: 16, y: 21, activity: 'Mending hemp nets beside the Pier' },
      {
        startHour: 6,
        endHour: 14,
        zone: 'harbor',
        x: 17,
        y: 15,
        activity: 'Casting lines off the Outer Shoals',
        opportunity: {
          id: 'salty_pier_cast',
          title: 'Tide-Reading Lesson',
          description: 'Stand beside Salty Pete at the harbor planks to learn deep-bite rhythm.',
          professions: ['fisher', 'cook', 'rogue', 'alchemist'],
          actionLabel: 'Pull Spare Catch',
          rewardSummary: '+2 Silver Perch, +28 Fishing XP',
          rewardItems: [{ id: 'river_fish', qty: 2 }],
          rewardSkillXp: { skill: 'fishing', amount: 28 },
        },
      },
      { startHour: 14, endHour: 19, zone: 'market', x: 10, y: 10, activity: 'Weighing fish baskets at Market' },
      { startHour: 19, endHour: 24, zone: 'tavern', x: 11, y: 12, activity: 'Spinning sea yarns at The Cracked Cup' },
    ],
    calendarSchedules: {
      market_day: [
        { startHour: 0, endHour: 7, zone: 'harbor', x: 17, y: 15, activity: 'Checking the outer shoals before the tide turns' },
        {
          startHour: 7,
          endHour: 18,
          zone: 'harbor',
          x: 17,
          y: 15,
          activity: 'Hosting the Harbor Tide Market',
          opportunity: {
            id: 'salty_tide_market',
            title: 'Harbor Tide Market',
            description: 'Pete shares the market-day catch with working fishers and cooks.',
            professions: ['fisher', 'cook', 'merchant', 'alchemist'],
            actionLabel: 'Collect the Fresh Catch',
            rewardSummary: '+2 Silver Perch, +25 Fishing XP',
            rewardItems: [{ id: 'river_fish', qty: 2 }],
            rewardSkillXp: { skill: 'fishing', amount: 25 },
          },
        },
        { startHour: 18, endHour: 24, zone: 'tavern', x: 11, y: 12, activity: 'Sharing storm stories at The Cracked Cup' },
      ],
    },
    dialogsByPhase: {
      1: ['Watch the ripple ring twice—yank too early and all you catch is wet boots!'],
      2: ['Tides taste faintly of brimstone lately. Something huge stirs down in the trench.'],
      3: ['Even the perch swim nervously toward shallow pilings now. Keep your rod tight.'],
      4: ['I’ve survived three hurricanes—this Crimson sky won’t capsize my pier!'],
    },
  },
  {
    id: 'seraphina',
    name: 'Sister Seraphina',
    role: 'Summit Shrine Maiden',
    color: '#7c3aed',
    hairColor: '#1e293b',
    secret: 'Seraphina hears the fallen Hero’s lingering echo resonating inside the mountain meditation stone.',
    testimony: 'Those on the peaks preach detachment, yet they still light incense hoping the valley survives.',
    questTitle: 'Mountain Incense',
    questItemRequired: 'wild_herb',
    questRewardGold: 46,
    relationships: [
      { npcId: 'orin', kind: 'Peak Neighbor', note: 'Respects Orin’s vigilance though their disciplines differ.' },
      { npcId: 'ivy', kind: 'Old Friend', note: 'Leaves prayer blossoms for Ivy along the lower ridge.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'tower', x: 8, y: 8, activity: 'Keeping dawn vigil at Summit Shrine' },
      {
        startHour: 6,
        endHour: 15,
        zone: 'tower',
        x: 7,
        y: 9,
        activity: 'Sweeping stone steps & burning incense',
        opportunity: {
          id: 'seraphina_qi_bell',
          title: 'Morning Clarity Bell',
          description: 'Sit beside Sister Seraphina’s bronze wind-bell to settle Focus and fatigue.',
          professions: ['cultivator', 'mage', 'bard', 'noble'],
          actionLabel: 'Breathe with the Shrine Bell',
          rewardSummary: '+45 Focus, +25 Stamina, +28 Cultivation XP',
          rewardHeal: { focus: 45, stamina: 25 },
          rewardSkillXp: { skill: 'cultivation', amount: 28 },
        },
      },
      { startHour: 15, endHour: 20, zone: 'plaza', x: 15, y: 14, activity: 'Blessing Plaza fountain waters' },
      { startHour: 20, endHour: 24, zone: 'tower', x: 9, y: 7, activity: 'Meditating beneath starlight' },
    ],
    dialogsByPhase: {
      1: ['Calm breath weighs more than frantic steel. The mountain remembers every step.'],
      2: ['Even clouds feel heavier lately—steady your core before darkness climbs higher.'],
      3: ['Should you reach Stage 10 Awakening, descend with mercy, not pride.'],
      4: ['The bell tolls across every realm tonight. Walk unafraid.'],
    },
  },
  {
    id: 'bram',
    name: 'Foreman Bram',
    role: 'Mine Overseer',
    color: '#52525b',
    hairColor: '#a16207',
    secret: 'Bram bricked up Drift Seven himself after his crew saw an amethyst vein whisper names.',
    testimony: 'The Baron taxed every ore cart twice while refusing to fund spare bracing timber.',
    questTitle: 'Timber Pit Props',
    questItemRequired: 'wood_common',
    questRewardGold: 44,
    relationships: [
      { npcId: 'bob', kind: 'Trusted Trade', note: 'Sends his cleanest iron blooms straight to Master Bob.' },
      { npcId: 'rowan', kind: 'Partner', note: 'Needs Rowan’s pine trunks to shore up unstable mine ceilings.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'plaza', x: 4, y: 11, activity: 'Sharpening pick wedges near West Gate' },
      {
        startHour: 6,
        endHour: 16,
        zone: 'deep_mine',
        x: 18,
        y: 16,
        activity: 'Inspecting lower-shaft bracing & ore veins',
        opportunity: {
          id: 'bram_vein_tip',
          title: 'Vein Fault Read',
          description: 'Foreman Bram points out soft seam strikes in the Abyssal Lower Depths.',
          professions: ['miner', 'blacksmith', 'soldier'],
          actionLabel: 'Chip Tagged Vein',
          rewardSummary: '+2 Iron Ore, +1 Black Coal, +28 Mining XP',
          rewardItems: [{ id: 'iron_ore', qty: 2 }, { id: 'coal', qty: 1 }],
          rewardSkillXp: { skill: 'mining', amount: 28 },
        },
      },
      { startHour: 16, endHour: 20, zone: 'smithy', x: 20, y: 12, activity: 'Delivering ore sacks to Smithy' },
      { startHour: 20, endHour: 24, zone: 'tavern', x: 10, y: 9, activity: 'Washing stone dust down with ale' },
    ],
    dialogsByPhase: {
      1: ['Tap the beam twice before swinging—if it rings hollow, back out slowly!'],
      2: ['Purple ore grows brighter down by the northern chasm. Don’t linger past midnight.'],
      3: ['Golems walk right over loose rubble now. Carry a heavy hammer or strong pick.'],
      4: ['Only thing tougher than granite is a miner who refuses to abandon his tunnel.'],
    },
  },
  {
    id: 'rowan',
    name: 'Rowan',
    role: 'Master Forester',
    color: '#166534',
    hairColor: '#7c2d12',
    secret: 'Rowan carved quiet truces onto three boundary oaks so Awakened Ents spare northern logging camps.',
    testimony: 'Every spear handle Sgt. Kael breaks costs an ancient sapling twenty years of growth.',
    questTitle: 'Coal for Boundary Bonfires',
    questItemRequired: 'coal',
    questRewardGold: 42,
    relationships: [
      { npcId: 'bram', kind: 'Supplier', note: 'Hauls felled oak props up to Bram’s Abyssal Mine yard.' },
      { npcId: 'ivy', kind: 'Sibling', note: 'Grew up foraging Old Forest clearings beside Botanist Ivy.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'plaza', x: 32, y: 11, activity: 'Resting beside East Timber Yard' },
      {
        startHour: 6,
        endHour: 15,
        zone: 'forest',
        x: 11,
        y: 12,
        activity: 'Clearing fallen timber & watching saplings',
        opportunity: {
          id: 'rowan_sweetspot',
          title: 'Ring-Grain Axe Rhythm',
          description: 'Rowan teaches deep woodland swing timing along the Old Forest trail.',
          professions: ['lumberjack', 'farmer', 'hero'],
          actionLabel: 'Split Stacked Logs',
          rewardSummary: '+3 Oak Timber, +28 Woodcutting XP',
          rewardItems: [{ id: 'wood_common', qty: 3 }],
          rewardSkillXp: { skill: 'woodcutting', amount: 28 },
        },
      },
      { startHour: 15, endHour: 19, zone: 'market', x: 24, y: 9, activity: 'Pricing clean lumber planks' },
      { startHour: 19, endHour: 24, zone: 'tavern', x: 14, y: 10, activity: 'Playing dice by the hearth' },
    ],
    dialogsByPhase: {
      1: ['Read the lean of the crown before your axe kisses bark.'],
      2: ['The Heartwood Shrine still answers kindly if you carry respect instead of fire.'],
      3: ['Briarbeasts choke the eastern clearings—keep an edge sharp when felling!'],
      4: ['If we survive, I mean to plant two acorns for every shield we split.'],
    },
  },
  {
    id: 'pip',
    name: 'Courier Pip',
    role: 'Swift Messenger',
    color: '#0d9488',
    hairColor: '#fbbf24',
    secret: 'Pip memorized secret smuggler footpaths linking the Tavern cellar directly to Old Forest trails.',
    testimony: 'Roads stay open longer for kids with fast shoes and small mouths.',
    questTitle: 'Traveller’s Rations',
    questItemRequired: 'carrot',
    questRewardGold: 34,
    relationships: [
      { npcId: 'cedric', kind: 'Contract', note: 'Runs Cedric’s price slips across plaza stalls faster than bells ring.' },
      { npcId: 'elara', kind: 'Whisperer', note: 'Delivers wrapped twilight bolts discreetly to Elara’s corner.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'tavern', x: 5, y: 9, activity: 'Snoozing on stacked grain bags' },
      {
        startHour: 6,
        endHour: 12,
        zone: 'plaza',
        x: 16,
        y: 10,
        activity: 'Pinning bulletins near the Task Board',
        opportunity: {
          id: 'pip_rumor_run',
          title: 'Early Dispatch Tipoff',
          description: 'Courier Pip swaps fast alley shortcuts and dropped coins from road deliveries.',
          professions: ['rogue', 'bard', 'merchant', 'noble'],
          actionLabel: 'Trade Street Tips',
          rewardSummary: '+18g Gold, +24 Stealth XP',
          rewardGold: 18,
          rewardSkillXp: { skill: 'stealth', amount: 24 },
        },
      },
      { startHour: 12, endHour: 17, zone: 'market', x: 16, y: 11, activity: 'Delivering receipts across stalls' },
      { startHour: 17, endHour: 21, zone: 'farm', x: 15, y: 14, activity: 'Dropping mail at Family Farmstead' },
      { startHour: 21, endHour: 24, zone: 'tavern', x: 9, y: 12, activity: 'Sipping apple juice & eavesdropping' },
    ],
    dialogsByPhase: {
      1: ['Bet I can cross Plaza Mayor faster than your dash roll! Need any letters sent?'],
      2: ['Refugees say south bridges are packed bumper to bumper with carts.'],
      3: ['Even demons can’t hit what never stands still on open cobbles!'],
      4: ['I’ll carry every last dispatch while these boots still hold soles!'],
    },
  },
  {
    id: 'mira',
    name: 'Mira',
    role: 'Apprentice Lutenist',
    color: '#db2777',
    hairColor: '#fb7185',
    secret: 'Mira wrote three verses mocking Elder Vance’s gold taxes—tucked inside an old ballad scroll.',
    testimony: 'Songs don’t fill bellies, yet folks stop crying inside The Cracked Cup once strings start singing.',
    questTitle: 'Fresh Stage Candle',
    questItemRequired: 'linen_cloth',
    questRewardGold: 38,
    relationships: [
      { npcId: 'lyra', kind: 'Grateful Friend', note: 'Rehearses beside Lyra’s counter until tavern chairs empty.' },
      { npcId: 'tomas', kind: 'Muse', note: 'Turns Archivist Tomas’s dry dust histories into sung ballads.' },
    ],
    schedule: [
      { startHour: 0, endHour: 8, zone: 'tavern', x: 6, y: 16, activity: 'Tuning lute pegs beside the Stage' },
      { startHour: 8, endHour: 14, zone: 'plaza', x: 16, y: 15, activity: 'Humming melodies by Plaza Fountain' },
      {
        startHour: 14,
        endHour: 24,
        zone: 'tavern',
        x: 5,
        y: 16,
        activity: 'Playing evening ballads at The Cracked Cup',
        opportunity: {
          id: 'mira_stage_duet',
          title: 'Evening Hearth Duet',
          description: 'Step onto The Cracked Cup floor with Mira to lift town spirits and sharpen Lore.',
          professions: ['bard', 'noble', 'cook', 'tailor'],
          actionLabel: 'Join Tavern Harmonies',
          rewardSummary: '+4 Village Morale, +25 Focus, +26 Lore XP',
          rewardTownStats: { morale: 4 },
          rewardHeal: { focus: 25 },
          rewardSkillXp: { skill: 'lore', amount: 26 },
        },
      },
    ],
    dialogsByPhase: {
      1: ['Every good tavern needs at least three songs nobody cries to—yet!'],
      2: ['Townsfolk ask for brave ballads louder whenever bad news arrives from the East Gate.'],
      3: ['Keep playing! Silence lets fear grow louder than steel.'],
      4: ['If tomorrow’s dawn comes, every voice in Walls of Hope will belong to the song!'],
    },
  },
  {
    id: 'dorn',
    name: 'Sentinel Dorn',
    role: 'East Gate Spearman',
    color: '#991b1b',
    hairColor: '#475569',
    secret: 'Dorn sneaks sweet carrots out to tired watch-dogs rather than slaughtering strays.',
    testimony: 'Half my boots wore through last winter while garrison requisitions bought gilded spurs for captains.',
    questTitle: 'Hot Broth on Watch',
    questItemRequired: 'hearth_stew',
    questRewardGold: 52,
    relationships: [
      { npcId: 'kael', kind: 'Commander', note: 'Follows Sgt. Kael’s shield drills without blinking.' },
      { npcId: 'corvus', kind: 'Watch Relief', note: 'Hands the east lantern directly to Corvus every dusk.' },
    ],
    schedule: [
      { startHour: 0, endHour: 7, zone: 'barracks', x: 8, y: 16, activity: 'Resting beside the Garrison brazier' },
      {
        startHour: 7,
        endHour: 18,
        zone: 'battlefield',
        x: 4,
        y: 13,
        activity: 'Guarding the forward defensive line',
        opportunity: {
          id: 'dorn_gate_watch',
          title: 'East Gate Pike Inspection',
          description: 'Compare stances with Sentinel Dorn on the battlefield approach before crossing the trenches.',
          professions: ['soldier', 'hero', 'lumberjack'],
          actionLabel: 'Stand Watch Drill',
          rewardSummary: '+4 Defense Buff (8h), +3 Army Supplies, +22 Combat XP',
          rewardBuff: { name: 'Gatehouse Pike Brace', attackBonus: 3, defenseBonus: 4, hoursLeft: 8 },
          rewardTownStats: { army: 3 },
          rewardSkillXp: { skill: 'combat', amount: 22 },
        },
      },
      { startHour: 18, endHour: 24, zone: 'barracks', x: 8, y: 16, activity: 'Polishing helm before the night watch' },
    ],
    dialogsByPhase: {
      1: ['Forest trail is quiet enough today—still, keep steel clear of scabbards past the post.'],
      2: ['Ash Imps love testing the brush just out of lantern sight.'],
      3: ['Hellfire Hounds bark across the ditch every sunset now. Stand firm.'],
      4: ['None pass East Gate while my two heels still grip stone.'],
    },
  },
  {
    id: 'tomas',
    name: 'Archivist Tomas',
    role: 'Civic Chronicler',
    color: '#4338ca',
    hairColor: '#e2e8f0',
    secret: 'Tomas preserved banned First-Eclipse scrolls inside false bottoms beneath Elder Vance’s tax shelves.',
    testimony: 'Every war ends twice: first in iron, and again when someone erases who bled for it.',
    questTitle: 'Ink & Ore Tannin',
    questItemRequired: 'iron_ore',
    questRewardGold: 44,
    relationships: [
      { npcId: 'orin', kind: 'Scholar', note: 'Swaps illegible stone rubbings weekly with Archmage Orin.' },
      { npcId: 'vance', kind: 'Archivist', note: 'Quietly guards Elder Vance’s unredacted correspondence.' },
    ],
    schedule: [
      { startHour: 0, endHour: 8, zone: 'palace', x: 8, y: 15, activity: 'Cataloging the Royal Archive before court' },
      {
        startHour: 8,
        endHour: 17,
        zone: 'palace',
        x: 8,
        y: 15,
        activity: 'Indexing Palace archives & decrees',
        opportunity: {
          id: 'tomas_archive_notes',
          title: 'Forgotten Eclipse Gloss',
          description: 'Read early-run margin notes with Archivist Tomas in the Palace archive for Politics & Lore growth.',
          professions: ['bard', 'noble', 'mage', 'cultivator'],
          actionLabel: 'Transcribe Old Ledger',
          rewardSummary: '+15g Fee, +28 Lore XP',
          rewardGold: 15,
          rewardSkillXp: { skill: 'lore', amount: 28 },
        },
      },
      { startHour: 17, endHour: 24, zone: 'tower', x: 20, y: 11, activity: 'Cross-checking runes with Orin' },
    ],
    dialogsByPhase: {
      1: ['Truth is fragile—ink fades faster than brick unless someone checks the margins.'],
      2: ['Three centuries ago, a valley just like ours stood by sixteen united crafts.'],
      3: ['Tell the Bard: whatever chronicle enters print echoes across generations.'],
      4: ['Record every name on the walls today. Memory outlasts stone.'],
    },
  },
  {
    id: 'lin',
    name: 'Weaver Lin',
    role: 'Botanical Dyer',
    color: '#c026d3',
    hairColor: '#1e293b',
    secret: 'Lin harvests iridescent beetle shells from Old Forest to weave stealth sheen into cloak hems.',
    testimony: 'Silk shortages forced militia scarves to be dyed with common soot and beet juice.',
    questTitle: 'Dye Vat Mordant',
    questItemRequired: 'coal',
    questRewardGold: 38,
    relationships: [
      { npcId: 'elara', kind: 'Master', note: 'Admires Elara’s sharp shears while gently hiding softer dye secrets.' },
      { npcId: 'ivy', kind: 'Forage Mate', note: 'Walks forest creek beds with Ivy seeking rare moss pigments.' },
    ],
    schedule: [
      { startHour: 0, endHour: 7, zone: 'market', x: 24, y: 17, activity: 'Steeping overnight indigo vats' },
      {
        startHour: 7,
        endHour: 16,
        zone: 'market',
        x: 24,
        y: 14,
        activity: 'Drying dyed linen beside the Loom',
        opportunity: {
          id: 'lin_dye_trim',
          title: 'Silk-Thread Trim',
          description: 'Weaver Lin gifts trimmed bolt ends to Tailors, Rogues, and Nobles.',
          professions: ['tailor', 'rogue', 'noble', 'merchant'],
          actionLabel: 'Collect Dyed Bolt Trim',
          rewardSummary: '+1 Woven Linen, +26 Tailoring XP',
          rewardItems: [{ id: 'linen_cloth', qty: 1 }],
          rewardSkillXp: { skill: 'tailoring', amount: 26 },
        },
      },
      { startHour: 16, endHour: 20, zone: 'plaza', x: 14, y: 12, activity: 'Rinsing brushes near the Fountain' },
      { startHour: 20, endHour: 24, zone: 'tavern', x: 17, y: 12, activity: 'Sketching floral patterns' },
    ],
    dialogsByPhase: {
      1: ['A stitch in bright cobalt makes a traveler look like nobility from twenty paces!'],
      2: ['Even scarred cloaks mend cleanly with silver thread and steady hands.'],
      3: ['Black ash stains every white bolt outside—boil dyes twice!'],
      4: ['I dyed twenty gold ribbons tonight for whoever walks back through the gate.'],
    },
  },
  {
    id: 'barnaby',
    name: 'Barnaby',
    role: 'Stablehand & Carter',
    color: '#a16207',
    hairColor: '#78350f',
    secret: 'Barnaby quietly unhitched two conscripted draft horses so sick farmers could finish planting.',
    testimony: 'When wagon axles crack from bad timber, it’s carters who bleed in the mud, not nobles.',
    questTitle: 'Axle Timber Spares',
    questItemRequired: 'wood_common',
    questRewardGold: 36,
    relationships: [
      { npcId: 'maria', kind: 'Farmhand', note: 'Hauls Maria’s full grain carts before morning heat climbs.' },
      { npcId: 'garrick', kind: 'Repair Pal', note: 'Has Garrick oil crooked wagon hubs twice a week.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'farm', x: 8, y: 16, activity: 'Currying draft oxen in the Barn' },
      {
        startHour: 6,
        endHour: 14,
        zone: 'farm',
        x: 11,
        y: 13,
        activity: 'Loading hay & root wagons',
        opportunity: {
          id: 'barnaby_hay_cart',
          title: 'Hay-Wagon Provision',
          description: 'Help Barnaby heave morning baskets onto the Family Farmstead wagon.',
          professions: ['farmer', 'lumberjack', 'merchant', 'soldier'],
          actionLabel: 'Heave Harvest Sacks',
          rewardSummary: '+2 Sweet Carrot, +2 Food Reserves, +24 Farming XP',
          rewardItems: [{ id: 'carrot', qty: 2 }],
          rewardTownStats: { food: 2 },
          rewardSkillXp: { skill: 'farming', amount: 24 },
        },
      },
      { startHour: 14, endHour: 19, zone: 'plaza', x: 17, y: 7, activity: 'Parking supply carts near North Gate' },
      { startHour: 19, endHour: 24, zone: 'tavern', x: 12, y: 14, activity: 'Resting aching shoulders by fire' },
    ],
    dialogsByPhase: {
      1: ['Strong shoulders and dry hay keep the whole valley turning!'],
      2: ['Oxen catch the tremor smell miles before we spot any smoke.'],
      3: ['No wagon rolls east anymore—we haul straight for town silos now.'],
      4: ['Hitched and ready—nobody leaves anyone behind in these walls.'],
    },
  },
  {
    id: 'ivy',
    name: 'Ivy',
    role: 'Wilderness Botanist',
    color: '#0d9488',
    hairColor: '#16a34a',
    secret: 'Ivy cultivates Demon-Root hybrids peacefully inside hollow logs to study how they resist blight.',
    testimony: 'Wild Moonleaf died out wherever troops salted camp ditches without listening to locals.',
    questTitle: 'Root Study Samples',
    questItemRequired: 'potato',
    questRewardGold: 40,
    relationships: [
      { npcId: 'rowan', kind: 'Sibling', note: 'Follows Rowan’s axe paths collecting unbroken moss & herbs.' },
      { npcId: 'finn', kind: 'Partner', note: 'Supplies crisp silver Moonleaf leaves straight to Finn’s mortar.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'market', x: 5, y: 17, activity: 'Pressing dried flora specimens' },
      {
        startHour: 6,
        endHour: 14,
        zone: 'forest',
        x: 18,
        y: 16,
        activity: 'Cataloging wild Moonleaf near the Shrine',
        opportunity: {
          id: 'ivy_herb_forage',
          title: 'Shrine-Side Herb Walk',
          description: 'Forage beside Botanist Ivy near Old Forest’s Heartwood clearing.',
          professions: ['alchemist', 'farmer', 'lumberjack', 'cultivator'],
          actionLabel: 'Gather Fresh Moonleaf',
          rewardSummary: '+2 Moonleaf Herb, +24 Alchemy XP',
          rewardItems: [{ id: 'wild_herb', qty: 2 }],
          rewardSkillXp: { skill: 'alchemy', amount: 24 },
        },
      },
      { startHour: 14, endHour: 19, zone: 'market', x: 8, y: 15, activity: 'Stocking Apothecary herb trays' },
      { startHour: 19, endHour: 24, zone: 'plaza', x: 13, y: 10, activity: 'Tending courtyard flower boxes' },
    ],
    dialogsByPhase: {
      1: ['Listen to pale leaves before plucking—healthy soil heals faster than potions!'],
      2: ['Even blighted roots carry one silver shoot if watered with spring water.'],
      3: ['When coughs sweep Plaza Mayor, Moonleaf and Panacea become gold dust.'],
      4: ['I pressed one leaf for every season. We’ll bloom again after the Eclipse.'],
    },
  },
  {
    id: 'corvus',
    name: 'Watchman Corvus',
    role: 'Night Lantern Warden',
    color: '#334155',
    hairColor: '#0f172a',
    secret: 'Corvus once ran lockpicks for a border thieves’ guild before Sgt. Kael offered him honest armor.',
    testimony: 'At 2 AM you learn who sneaks crates out through drainage grates—nobles and merchants both.',
    questTitle: 'Night Watch Ration',
    questItemRequired: 'river_fish',
    questRewardGold: 45,
    relationships: [
      { npcId: 'kael', kind: 'Loyalty', note: 'Repays Kael’s second chance by walking the coldest midnight shifts.' },
      { npcId: 'tessa', kind: 'Co-Worker', note: 'Trims lamp wicks together with Tessa before curfew strikes.' },
    ],
    schedule: [
      { startHour: 0, endHour: 6, zone: 'plaza', x: 15, y: 12, activity: 'Patrolling Plaza shadows after midnight' },
      { startHour: 6, endHour: 14, zone: 'plaza', x: 29, y: 21, activity: 'Sleeping in Barracks shuttered loft' },
      { startHour: 14, endHour: 19, zone: 'tavern', x: 7, y: 10, activity: 'Sipping black chicory before shift' },
      {
        startHour: 19,
        endHour: 24,
        zone: 'plaza',
        x: 23,
        y: 12,
        activity: 'Watching East Gate wall approaches',
        opportunity: {
          id: 'corvus_night_shift',
          title: 'Shadow Perimeter Tip',
          description: 'Cross paths with Corvus on night patrol for stealth tips and dropped contraband.',
          professions: ['rogue', 'soldier', 'hero', 'mage'],
          actionLabel: 'Share Night Sightings',
          rewardSummary: '+22g Gold, +26 Stealth XP',
          rewardGold: 22,
          rewardSkillXp: { skill: 'stealth', amount: 26 },
        },
      },
    ],
    dialogsByPhase: {
      1: ['Watch the roof silhouettes after ten—implying peace doesn’t mean shadows sleep.'],
      2: ['Shadow Stalkers hate loud brass and sudden dashes.'],
      3: ['I know every crack in these cobblestones—none open on my watch!'],
      4: ['Dawn is overdue, yet our wall lanterns haven’t flickered once.'],
    },
  },
  {
    id: 'tessa',
    name: 'Lantern-Keeper Tessa',
    role: 'Town Wick & Lampwright',
    color: '#eab308',
    hairColor: '#92400e',
    secret: 'Tessa blends tiny pinches of crushed Mana Shard into Plaza street-lamps to keep wraiths back.',
    testimony: 'City oil funds vanished weeks ago—we burn lard scraps and prayer wicks now.',
    questTitle: 'Resin for Street Lamps',
    questItemRequired: 'coal',
    questRewardGold: 38,
    relationships: [
      { npcId: 'corvus', kind: 'Night Ally', note: 'Signals Watchman Corvus by lighting West corner lanterns twice.' },
      { npcId: 'lyra', kind: 'Friend', note: 'Warms frostbitten hands beside Lyra’s Tavern stove after rounds.' },
    ],
    schedule: [
      { startHour: 0, endHour: 7, zone: 'tavern', x: 22, y: 12, activity: 'Resting near Tavern warm bricks' },
      { startHour: 7, endHour: 14, zone: 'smithy', x: 21, y: 14, activity: 'Fetching tallow & tin shades' },
      {
        startHour: 14,
        endHour: 21,
        zone: 'plaza',
        x: 19,
        y: 10,
        activity: 'Trimming & lighting Plaza street lamps',
        opportunity: {
          id: 'tessa_lamp_oil',
          title: 'Blessed Wick Polish',
          description: 'Help Tessa spark Plaza street lamps before dusk settles.',
          professions: ['mage', 'blacksmith', 'rogue', 'bard'],
          actionLabel: 'Light Plaza Lanterns',
          rewardSummary: '+3 Village Morale, +20 Focus, +22 Arcana XP',
          rewardTownStats: { morale: 3 },
          rewardHeal: { focus: 20 },
          rewardSkillXp: { skill: 'arcana', amount: 22 },
        },
      },
      { startHour: 21, endHour: 24, zone: 'plaza', x: 12, y: 16, activity: 'Checking lantern flames against wind' },
    ],
    dialogsByPhase: {
      1: ['One honest street lamp turns three nervous corners into a welcoming neighborhood!'],
      2: ['Even misty nights don’t dare swallow Plaza Mayor while my lanterns hold steady.'],
      3: ['People hurry indoors faster now, yet small flames remind them neighbors are awake.'],
      4: ['I’ll keep every last wick burning right through the Eclipse!'],
    },
  },
  {
    id: 'garrick',
    name: 'Tinker Garrick',
    role: 'Locksmith & Gearwright',
    color: '#64748b',
    hairColor: '#cbd5e1',
    secret: 'Garrick quietly disarmed three Baron tax-trap chests so desperate families could eat.',
    testimony: 'Locks never keep starving men out—only honest ironcraft held together by trust does.',
    questTitle: 'Scrap Ore Hinges',
    questItemRequired: 'iron_ore',
    questRewardGold: 42,
    relationships: [
      { npcId: 'bob', kind: 'Workshop Neighbor', note: 'Borrows hammer blows from Master Bob for tempered springs.' },
      { npcId: 'barnaby', kind: 'Friend', note: 'Tunes wagon axles & iron wheel-rims with Barnaby.' },
    ],
    schedule: [
      { startHour: 0, endHour: 7, zone: 'smithy', x: 21, y: 7, activity: 'Oil-oiling brass springs in shed' },
      {
        startHour: 7,
        endHour: 15,
        zone: 'smithy',
        x: 15,
        y: 12,
        activity: 'Filing hinges beside Master Smithy',
        opportunity: {
          id: 'garrick_gear_tune',
          title: 'Fine-Tuned Gear Balance',
          description: 'Let Tinker Garrick balance your tool hilt or lockpick spring at the Smithy.',
          professions: ['blacksmith', 'rogue', 'miner', 'fisher'],
          actionLabel: 'Calibrate Gear Balance',
          rewardSummary: '+5 ATK Buff (8h), +24 Smithing XP',
          rewardBuff: { name: 'Precision Springs', attackBonus: 5, defenseBonus: 2, hoursLeft: 8 },
          rewardSkillXp: { skill: 'smithing', amount: 24 },
        },
      },
      { startHour: 15, endHour: 20, zone: 'market', x: 18, y: 12, activity: 'Fixing stall latches & scales' },
      { startHour: 20, endHour: 24, zone: 'tavern', x: 16, y: 9, activity: 'Teaching cup-tricks at the bar' },
    ],
    dialogsByPhase: {
      1: ['Everything’s got a sweet pin if you listen close—locks, tools, even obstinate wagons!'],
      2: ['Garrison crossbows are snapping springs from overuse. Keep extra iron close.'],
      3: ['Even Obsidian automatons run on gears and fault lines once you study them!'],
      4: ['I greased every hinge on East Gate—when we push back, the door flies wide!'],
    },
  },
];

export interface ResolvedNPCSchedule {
  entry: NPCScheduleEntry;
  sourceLabel: string;
}

export interface NPCHomeDef {
  zone: ZoneId;
  x: number;
  y: number;
  /** Where the bed actually is, in player-facing language. */
  label: string;
  /** Inclusive start, exclusive end. Wraps midnight when start > end. */
  sleep: [number, number];
  /** What they murmur when the player knocks at the door. */
  sleepTalk: string;
  /** Their characterful answer to being woken. */
  wakeLine: string;
}

/**
 * Every named villager has a real bed. Homes are actual walkable places in
 * existing maps, so players can find a dark window and knock instead of being
 * told an abstract "activity" happened somewhere off-screen.
 * Sleep windows preserve deliberate night work (tavern keeper, night watch,
 * early baker, the tower's night-owl scholar).
 */
export const NPC_HOMES: Record<string, NPCHomeDef> = {
  bob: {
    zone: 'smithy', x: 6, y: 6, label: 'the smithy loft',
    sleep: [22, 5],
    sleepTalk: 'Mmf—quench trough... don’t let the edge run cold...',
    wakeLine: 'Five more minutes. The steel is still annealing.',
  },
  maria: {
    zone: 'farm', x: 25, y: 17, label: 'the farmhouse',
    sleep: [21, 5],
    sleepTalk: 'The north rows need rain... not ash...',
    wakeLine: 'If it’s blight at this hour, tell it to wait till sunrise.',
  },
  elara: {
    zone: 'tavern', x: 3, y: 3, label: 'her room above The Cracked Cup',
    sleep: [22, 6],
    sleepTalk: 'Mind the pins... silk catches on rough hands...',
    wakeLine: 'This had better be a commission worth waking for.',
  },
  kael: {
    zone: 'barracks', x: 9, y: 5, label: 'the garrison bunk',
    sleep: [2, 6],
    sleepTalk: 'Second squad... hold the bridge...',
    wakeLine: 'Report. Quietly. Half the barracks is asleep.',
  },
  orin: {
    zone: 'tower', x: 24, y: 7, label: 'the scholar’s cot',
    sleep: [5, 9],
    sleepTalk: 'The cipher repeats... three, seven, three...',
    wakeLine: 'I was not asleep. I was reviewing the inside of my eyelids.',
  },
  lyra: {
    zone: 'tavern', x: 2, y: 3, label: 'the innkeeper’s room',
    sleep: [3, 10],
    sleepTalk: 'Last call was an hour ago...',
    wakeLine: 'The Cup opens at noon. Unless the roof is on fire, it can wait.',
  },
  cedric: {
    zone: 'tavern', x: 4, y: 3, label: 'a rented back room',
    sleep: [22, 6],
    sleepTalk: 'Two coppers on the tallow... no, the salt...',
    wakeLine: 'Everything is closed. Including me.',
  },
  vance: {
    zone: 'palace', x: 16, y: 20, label: 'the elder’s quarters',
    sleep: [22, 6],
    sleepTalk: 'The petition can wait... the wall cannot...',
    wakeLine: 'A council matter at this hour? Speak, and be brief.',
  },
  finn: {
    zone: 'market', x: 5, y: 15, label: 'the apothecary backroom',
    sleep: [23, 7],
    sleepTalk: 'Three drops of tincture... not four...',
    wakeLine: 'Unless someone is bleeding, the apothecary is closed.',
  },
  nora: {
    zone: 'farm', x: 24, y: 18, label: 'the baker’s farmhouse room',
    sleep: [23, 3],
    sleepTalk: 'The ovens... don’t let them go cold...',
    wakeLine: 'I’m up, I’m up—the dough won’t knead itself.',
  },
  salty: {
    zone: 'harbor', x: 7, y: 9, label: 'a bunk in the harbor warehouse',
    sleep: [22, 5],
    sleepTalk: 'Tie off the stern line... she’s drifting...',
    wakeLine: 'Tide’s not in yet. Neither am I.',
  },
  seraphina: {
    zone: 'tower', x: 25, y: 8, label: 'the shrine alcove',
    sleep: [1, 6],
    sleepTalk: 'Breathe in... hold the peak...',
    wakeLine: 'The shrine bell is silent. Whatever brought you here must be louder than it.',
  },
  bram: {
    zone: 'mine', x: 6, y: 14, label: 'the miners’ camp',
    sleep: [21, 5],
    sleepTalk: 'Brace the beam... she’s groaning...',
    wakeLine: 'Someone hurt? A tunnel down? Then talk. Otherwise let me sleep.',
  },
  rowan: {
    zone: 'forest', x: 4, y: 12, label: 'the woodsman’s camp',
    sleep: [21, 5],
    sleepTalk: 'Two acorns for every shield...',
    wakeLine: 'The trees don’t wake this early. Neither should you.',
  },
  pip: {
    zone: 'tavern', x: 5, y: 3, label: 'a cot in the loft',
    sleep: [23, 5],
    sleepTalk: 'Special delivery... east gate... before dawn...',
    wakeLine: 'A letter? No? Then why am I awake?',
  },
  mira: {
    zone: 'tavern', x: 2, y: 4, label: 'the stage loft',
    sleep: [2, 9],
    sleepTalk: 'One more verse... just one...',
    wakeLine: 'If the strings are calling, they can wait. I just got to sleep.',
  },
  dorn: {
    zone: 'barracks', x: 10, y: 5, label: 'the gate watch bunk',
    sleep: [23, 7],
    sleepTalk: 'Lantern’s low... refill it...',
    wakeLine: 'Quiet. The night watch just came off duty.',
  },
  tomas: {
    zone: 'palace', x: 12, y: 20, label: 'the archivist’s cell',
    sleep: [22, 6],
    sleepTalk: 'Margin note... the ink bled again...',
    wakeLine: 'Do you have any idea how hard it is to sleep in an archive?',
  },
  lin: {
    zone: 'market', x: 22, y: 15, label: 'the tailor’s backroom',
    sleep: [22, 6],
    sleepTalk: 'Indigo first... then the crimson...',
    wakeLine: 'The loom is asleep too. Come back with daylight.',
  },
  barnaby: {
    zone: 'farm', x: 23, y: 17, label: 'the farmhouse loft',
    sleep: [21, 5],
    sleepTalk: 'Compost before dawn... oxen first...',
    wakeLine: 'Is it dawn? No? Then the oxen and I are staying put.',
  },
  ivy: {
    zone: 'market', x: 7, y: 15, label: 'the botanist’s backroom',
    sleep: [22, 6],
    sleepTalk: 'Water the nightbloom... not the roots...',
    wakeLine: 'Plants need sleep. So do botanists. Shoo.',
  },
  corvus: {
    zone: 'barracks', x: 9, y: 6, label: 'the watch cot',
    sleep: [7, 15],
    sleepTalk: 'All’s quiet on the east wall...',
    wakeLine: 'I’m on watch tonight. This is my night. Go away—politely.',
  },
  tessa: {
    zone: 'tavern', x: 4, y: 4, label: 'a lamp-keeper’s room',
    sleep: [1, 7],
    sleepTalk: 'Trim the wick... mind the glass...',
    wakeLine: 'The lamps are out, and so am I. Come back at dusk.',
  },
  garrick: {
    zone: 'smithy', x: 6, y: 7, label: 'the workshop cot',
    sleep: [22, 6],
    sleepTalk: 'The spring’s undersized... reverse the coil...',
    wakeLine: 'My hands are asleep and so is my brain. Morning, friend.',
  },
};

export function getNPCHome(npcId: string): NPCHomeDef {
  return NPC_HOMES[npcId] ?? NPC_HOMES.bob;
}

export type NPCThreatRole = 'guard' | 'healer' | 'merchant' | 'civilian';

export interface NPCThreatProfile {
  role: NPCThreatRole;
  /** What they shout when violence breaks out in front of them. */
  line: string;
}

/**
 * Role-based crisis behaviour. Guards close in, healers look for the wounded,
 * merchants shutter up, everyone else clears the street. The line is theirs,
 * so a raid in the plaza sounds like the village and not like a siren.
 */
export const NPC_THREAT_PROFILES: Record<string, NPCThreatProfile> = {
  bob: { role: 'civilian', line: 'Out of the forge—take cover!' },
  maria: { role: 'civilian', line: 'The harvest can burn. People first!' },
  elara: { role: 'civilian', line: 'Mind the silk—and run!' },
  kael: { role: 'guard', line: 'To arms! Form the line!' },
  orin: { role: 'civilian', line: 'The wards are holding—get inside!' },
  lyra: { role: 'merchant', line: 'Bar is closing! Everyone behind the counter!' },
  cedric: { role: 'merchant', line: 'Stall is shut! Back away, all of you!' },
  vance: { role: 'civilian', line: 'To the hall—bar the doors!' },
  finn: { role: 'healer', line: 'Bring the wounded to me—quickly!' },
  nora: { role: 'civilian', line: 'Leave the loaves—get to the ovens!' },
  salty: { role: 'merchant', line: 'Off the quay! She is not worth your blood!' },
  seraphina: { role: 'healer', line: 'Steady. The peak still shelters us.' },
  bram: { role: 'civilian', line: 'Back from the shaft—it is not safe!' },
  rowan: { role: 'civilian', line: 'Into the treeline, away from the road!' },
  pip: { role: 'civilian', line: 'I can outrun them—follow me!' },
  mira: { role: 'civilian', line: 'Not the stage—behind it!' },
  dorn: { role: 'guard', line: 'Not one step past this lantern!' },
  tomas: { role: 'civilian', line: 'The archive stays shut. Move!' },
  lin: { role: 'merchant', line: 'The loom is lost—everyone out!' },
  barnaby: { role: 'civilian', line: 'Oxen to the barn—hurry!' },
  ivy: { role: 'merchant', line: 'Away from the stalls!' },
  corvus: { role: 'guard', line: 'I have the night. Ring the bell!' },
  tessa: { role: 'civilian', line: 'Lamps out—do not give them targets!' },
  garrick: { role: 'civilian', line: 'Mind the springs—move!' },
};

export function getNPCThreatProfile(npcId: string): NPCThreatProfile {
  return NPC_THREAT_PROFILES[npcId] ?? {
    role: 'civilian',
    line: 'Demons in the street—get inside!',
  };
}

export function isSleepingHour(hour: number, window: [number, number]): boolean {
  const [start, end] = window;
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

/** Villagers who keep watch through an active breach instead of sleeping. */
export const NIGHT_DUTY_NPC_IDS = ['kael', 'dorn', 'corvus'] as const;

export function getEffectiveNPCScheduleForDay(
  npcId: string,
  eventType: TownEventType,
  incursionActive: boolean
): { entries: NPCScheduleEntry[]; label: string } {
  const def = getNPCDef(npcId);
  if (eventType === 'demon_incursion' && incursionActive && def.calendarSchedules?.demon_incursion) {
    return { entries: def.calendarSchedules.demon_incursion, label: 'Incursion Alert' };
  }
  if (eventType !== 'none' && eventType !== 'demon_incursion' && def.calendarSchedules?.[eventType]) {
    const label =
      eventType === 'festival'
        ? 'Festival Schedule'
        : eventType === 'market_day'
          ? 'Grand Market Schedule'
          : 'Leyline Night Schedule';
    return { entries: def.calendarSchedules[eventType]!, label };
  }
  return { entries: def.schedule, label: 'Daily Routine' };
}

export function resolveNPCScheduleEntry(
  npcId: string,
  hour: number,
  phase: InvasionPhase,
  weather: WeatherType,
  eventType: TownEventType,
  incursionActive: boolean
): ResolvedNPCSchedule {
  const { entries, label } = getEffectiveNPCScheduleForDay(npcId, eventType, incursionActive);
  let chosen = entries.find((s) => hour >= s.startHour && hour < s.endHour) || entries[0];
  let sourceLabel = label;

  const home = getNPCHome(npcId);
  const severeWeather = weather === 'rain' || weather === 'ash_fall';
  const onNightDuty =
    incursionActive && (NIGHT_DUTY_NPC_IDS as readonly string[]).includes(npcId);
  // Festivals keep the village up past midnight; Grand Market dawns start early.
  const festivalNight = eventType === 'festival' && (hour >= 18 || hour < 2);
  const marketDawn = eventType === 'market_day' && hour >= 5 && hour < 7;

  if (isSleepingHour(hour, home.sleep) && !festivalNight && !marketDawn && !onNightDuty) {
    return {
      entry: {
        startHour: home.sleep[0],
        endHour: home.sleep[1],
        zone: home.zone,
        x: home.x,
        y: home.y,
        activity: `Asleep — ${home.label}`,
        asleep: true,
      },
      sourceLabel: 'Home & Sleep',
    };
  }

  // Bad weather empties the streets: anyone caught outdoors heads to a real
  // indoor home. Villagers without an indoor bed keep the old shelter logic.
  const chosenMap = WORLD_MAPS[chosen.zone];
  const homeMap = WORLD_MAPS[home.zone];
  if (severeWeather && !incursionActive && eventType !== 'festival' && !chosenMap.isIndoor && homeMap.isIndoor) {
    chosen = {
      ...chosen,
      zone: home.zone,
      x: home.x,
      y: home.y,
      activity:
        weather === 'ash_fall'
          ? `Sheltering at ${home.label} from the ash-fall`
          : `Sheltering at ${home.label} from the rain`,
    };
    sourceLabel = 'Weather Shelter';
  }

  if (
    severeWeather &&
    !incursionActive &&
    eventType !== 'festival' &&
    chosen.zone === 'plaza' &&
    npcId !== 'kael' &&
    npcId !== 'dorn' &&
    npcId !== 'corvus'
  ) {
    if (npcId === 'bob' || npcId === 'elara' || npcId === 'cedric' || npcId === 'garrick' || npcId === 'nora') {
      chosen = {
        ...chosen,
        zone: 'tavern',
        x: npcId === 'bob' ? 12 : npcId === 'elara' ? 18 : npcId === 'cedric' ? 19 : npcId === 'nora' ? 22 : 16,
        y: 10,
        activity: weather === 'ash_fall' ? 'Sheltering inside Tavern from ash-fall' : 'Ducked inside Tavern out of the rain',
      };
      sourceLabel = 'Weather Shelter';
    } else if (npcId === 'maria' || npcId === 'barnaby') {
      chosen = {
        ...chosen,
        zone: 'farm',
        x: npcId === 'maria' ? 23 : 24,
        y: 16,
        activity: weather === 'ash_fall' ? 'Sealing seed jars indoors from ash' : 'Waiting out the rain in the farmhouse',
      };
      sourceLabel = 'Weather Shelter';
    }
  }

  if (phase >= 3 && eventType === 'none' && hour >= 19 && hour < 22 && npcId === 'kael') {
    chosen = {
      ...chosen,
      zone: 'plaza',
      x: 25,
      y: 13,
      activity: 'Holding night watch on the east wall',
    };
    sourceLabel = 'Wartime Watch';
  }

  return { entry: chosen, sourceLabel };
}

export function isOpportunityMatch(opp: NPCOpportunityDef, profId: ProfessionId): boolean {
  return opp.professions === 'all' || opp.professions.includes(profId);
}

export function createInitialNPCRuntimeStates(): NPCRuntimeState[] {
  return NPCS.map((n) => {
    const first = n.schedule[0];
    return {
      id: n.id,
      zone: first.zone,
      targetZone: first.zone,
      x: first.x,
      y: first.y,
      targetX: first.x,
      targetY: first.y,
      facing: 'down',
      walkFrame: 0,
      talkCount: 0,
      trust: 20,
      respect: 20,
      status: 'alive',
      questCompleted: false,
      questStep: 0,
      questArcId: null,
      questChoices: {},
      questOutcome: null,
      secretDiscovered: false,
      testimonyCollected: false,
      currentActivity: first.activity,
      speechBubble: '',
      speechTimer: 0,
      lastBanterDay: 0,
      asleep: false,
      hp: 100,
      maxHp: 100,
      injury: 0,
      reaction: 'calm',
    };
  });
}

export function getNPCDef(id: string): NPCDef {
  return NPCS.find((n) => n.id === id) || NPCS[0];
}
