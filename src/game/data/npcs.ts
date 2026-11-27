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

export const NPCS: NPCDef[] = [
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
      4: [
        'This is the final fire. Put everything you have into steel before the gate breaks.',
      ],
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
      arcane_night: [
        { startHour: 0, endHour: 16, zone: 'farm', x: 14, y: 12, activity: 'Tending crops under shimmering skies' },
        { startHour: 16, endHour: 22, zone: 'tower', x: 12, y: 12, activity: 'Gathering dew-blessed herbs on Tower path' },
        { startHour: 22, endHour: 24, zone: 'farm', x: 23, y: 17, activity: 'Resting after twilight' },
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
      4: [
        'I sealed seeds in wax jars. Even if everything burns, someone will plant again.',
      ],
    },
  },
  {
    id: 'elara',
    name: 'Elara',
    role: 'Rival Artisan & Tailor',
    color: '#9333ea',
    hairColor: '#1e1b4b',
    secret: 'Elara secretly trades demon-silk patterns with a courier from the frontier to keep her loom running.',
    testimony: 'The nobles ordered ceremonial banners while scouts froze without lined cloaks.',
    questTitle: 'Fresh Linen Bolt',
    questItemRequired: 'linen_cloth',
    questRewardGold: 40,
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
        { startHour: 6, endHour: 22, zone: 'tavern', x: 18, y: 10, activity: 'Stitching field bandages at Tavern shelter' },
        { startHour: 22, endHour: 24, zone: 'tavern', x: 18, y: 10, activity: 'Tending wounded cloaks' },
      ],
      arcane_night: [
        { startHour: 0, endHour: 16, zone: 'market', x: 21, y: 15, activity: 'Dyeing moonlit velvet' },
        {
          startHour: 16,
          endHour: 22,
          zone: 'tower',
          x: 15,
          y: 10,
          activity: 'Collecting aurora-thread hues on Tower path',
          opportunity: {
            id: 'elara_aurora_thread',
            title: 'Aurora Dye Inspiration',
            description: 'Meet Elara under Wizard Tower auroras for enchanted lining and arcane insight.',
            professions: ['tailor', 'mage', 'bard'],
            actionLabel: 'Bottle Starlight Thread',
            rewardSummary: '+1 Mana Shard, +1 Woven Linen, +25 Tailoring XP',
            rewardItems: [{ id: 'mana_crystal', qty: 1 }, { id: 'linen_cloth', qty: 1 }],
            rewardSkillXp: { skill: 'tailoring', amount: 25 },
          },
        },
        { startHour: 22, endHour: 24, zone: 'tavern', x: 18, y: 10, activity: 'Sketching aurora motifs' },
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
      3: [
        'Cloth is stained with soot now, yet people stand taller when wearing clean colors.',
      ],
      4: [
        'Wear something worthy of memory when you walk to the gate.',
      ],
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
    schedule: [
      { startHour: 0, endHour: 5, zone: 'plaza', x: 27, y: 21, activity: 'Inspecting night watch at Barracks' },
      {
        startHour: 5,
        endHour: 12,
        zone: 'plaza',
        x: 24,
        y: 15,
        activity: 'Drilling militia in the Plaza',
        opportunity: {
          id: 'kael_plaza_drill',
          title: 'Dawn Militia Sparring Drill',
          description: 'Join Sgt. Kael’s morning formation in Plaza Mayor to sharpen footwork and spear timing.',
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
        zone: 'forest',
        x: 6,
        y: 12,
        activity: 'Scouting the Old Forest perimeter',
        opportunity: {
          id: 'kael_forest_recon',
          title: 'Frontier Recon Brief',
          description: 'Intercept Sgt. Kael on active forest patrol for scout intel and field rations.',
          professions: ['rogue', 'soldier', 'hero', 'lumberjack'],
          actionLabel: 'Exchange Patrol Intel',
          rewardSummary: '+25g Bounty, +1 Hearthside Stew, +26 Combat XP',
          rewardGold: 25,
          rewardItems: [{ id: 'hearth_stew', qty: 1 }],
          rewardSkillXp: { skill: 'combat', amount: 26 },
        },
      },
      { startHour: 17, endHour: 21, zone: 'plaza', x: 26, y: 21, activity: 'Reviewing supply ledgers' },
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
      2: [
        'Half the recruits are farm boys holding spears upside down. Donate supplies at the Barracks banner when you can.',
      ],
      3: [
        'Sleep is a luxury. Every patrol returns with fewer boots.',
      ],
      4: [
        'No speeches left. Hold the walls until breath runs out.',
      ],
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
      market_day: [
        { startHour: 0, endHour: 11, zone: 'tower', x: 20, y: 10, activity: 'Cataloging rune shards' },
        { startHour: 11, endHour: 16, zone: 'market', x: 7, y: 14, activity: 'Buying rare inks at Grand Market' },
        { startHour: 16, endHour: 24, zone: 'tower', x: 21, y: 9, activity: 'Testing purchased crystal catalysts' },
      ],
      festival: [
        { startHour: 0, endHour: 11, zone: 'tower', x: 20, y: 10, activity: 'Inking commemorative wards' },
        { startHour: 11, endHour: 19, zone: 'plaza', x: 19, y: 15, activity: 'Checking Plaza fountain seals amidst celebration' },
        { startHour: 19, endHour: 24, zone: 'tower', x: 21, y: 9, activity: 'Observing festival lanterns from the Tower' },
      ],
      demon_incursion: [
        { startHour: 0, endHour: 6, zone: 'tower', x: 20, y: 10, activity: 'Sensing Abyssal tremors' },
        {
          startHour: 6,
          endHour: 22,
          zone: 'plaza',
          x: 16,
          y: 11,
          activity: 'Anchoring protective wards by Plaza Fountain',
          opportunity: {
            id: 'orin_fountain_ward',
            title: 'Fountain Ward Channeling',
            description: 'Help Orin stabilize the Plaza Fountain bedrock seal while demons raid.',
            professions: ['mage', 'cultivator', 'alchemist', 'bard'],
            actionLabel: 'Anchor Protective Ward',
            rewardSummary: '+1 Mana Shard, +40 Focus, +6 DEF Ward (8h)',
            rewardItems: [{ id: 'mana_crystal', qty: 1 }],
            rewardHeal: { focus: 40 },
            rewardBuff: { name: 'Fountain Aegis Ward', attackBonus: 3, defenseBonus: 6, hoursLeft: 8 },
          },
        },
        { startHour: 22, endHour: 24, zone: 'tower', x: 21, y: 9, activity: 'Re-sealing rift charts' },
      ],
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
      2: [
        'The boundary between this realm and the Abyss grows paper-thin after dusk.',
      ],
      3: [
        'Time and Death runes hum in unison now. Only fools ignore the countdown.',
      ],
      4: [
        'All equations converge on Day 365. Make your choice count.',
      ],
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
      market_day: [
        { startHour: 0, endHour: 7, zone: 'tavern', x: 6, y: 5, activity: 'Baking tavern spice loaves' },
        {
          startHour: 7,
          endHour: 16,
          zone: 'market',
          x: 12,
          y: 9,
          activity: 'Running the Market Spice & Chowder Stand',
          opportunity: {
            id: 'lyra_market_chowder',
            title: 'Grand Market Chowder Bowl',
            description: 'Lyra ladles hot perch chowder to keep merchants and fishers energized.',
            professions: 'all',
            actionLabel: 'Grab Market Chowder',
            rewardSummary: '+30 HP, +40 Stamina, +3 ATK Buff (8h)',
            rewardHeal: { hp: 30, stamina: 40 },
            rewardBuff: { name: 'Spiced Chowder Warmth', attackBonus: 3, defenseBonus: 2, hoursLeft: 8 },
          },
        },
        { startHour: 16, endHour: 24, zone: 'tavern', x: 15, y: 8, activity: 'Hosting Market Night crowds' },
      ],
      festival: [
        { startHour: 0, endHour: 10, zone: 'tavern', x: 15, y: 8, activity: 'Spicing festival punch barrels' },
        { startHour: 10, endHour: 19, zone: 'plaza', x: 15, y: 15, activity: 'Passing cider cups around the Plaza' },
        { startHour: 19, endHour: 24, zone: 'tavern', x: 15, y: 8, activity: 'Leading the Tavern Festival banquet' },
      ],
      demon_incursion: [
        { startHour: 0, endHour: 7, zone: 'tavern', x: 6, y: 5, activity: 'Sheltering guests indoors' },
        { startHour: 7, endHour: 24, zone: 'tavern', x: 15, y: 8, activity: 'Boiling broth & bandages at Tavern shelter' },
      ],
    },
    dialogsByPhase: {
      1: [
        'Welcome to The Cracked Cup! Warm hearth, cold ale, and every rumor in town.',
        'Use the kitchen hearth anytime if you want to cook rations for the road.',
      ],
      2: [
        'Laughter comes slower lately, so a hot meal matters twice as much.',
      ],
      3: [
        'I’m watering down nothing—people deserve real strength before tomorrow comes.',
      ],
      4: [
        'The Last Banquet pot is simmering. Eat well before you go.',
      ],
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
      festival: [
        { startHour: 0, endHour: 10, zone: 'market', x: 14, y: 9, activity: 'Hanging gilded merchant pennants' },
        { startHour: 10, endHour: 20, zone: 'plaza', x: 20, y: 12, activity: 'Tossing festival coins near Plaza stalls' },
        { startHour: 20, endHour: 24, zone: 'tavern', x: 19, y: 11, activity: 'Buying rounds for caravan guards' },
      ],
      demon_incursion: [
        { startHour: 0, endHour: 6, zone: 'tavern', x: 20, y: 9, activity: 'Locking strongboxes' },
        { startHour: 6, endHour: 22, zone: 'tavern', x: 12, y: 13, activity: 'Issuing emergency supply vouchers indoors' },
        { startHour: 22, endHour: 24, zone: 'tavern', x: 19, y: 11, activity: 'Tallied losses at candlelit table' },
      ],
    },
    dialogsByPhase: {
      1: [
        'Buy low while the roads are clear, friend. Peace is always undervalued.',
      ],
      2: [
        'War tariffs just doubled metal and herb margins! Opportunity knocks loudly.',
      ],
      3: [
        'Caravans stopped coming from the capital. Everything left in these walls is all we have.',
      ],
      4: [
        'Gold feels lighter than ash today... yet maybe even a Demon Envoy has a price.',
      ],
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
    schedule: [
      { startHour: 0, endHour: 8, zone: 'plaza', x: 7, y: 21, activity: 'Inspecting the Town Hall steps at dawn' },
      {
        startHour: 8,
        endHour: 17,
        zone: 'plaza',
        x: 11,
        y: 14,
        activity: 'Hearing citizen petitions in Plaza Mayor',
        opportunity: {
          id: 'vance_civic_audience',
          title: 'Midday Civic Audience',
          description: 'Present petitions or ballads while Elder Vance holds open court in Plaza Mayor.',
          professions: ['noble', 'bard', 'alchemist', 'soldier'],
          actionLabel: 'Settle Open Petition',
          rewardSummary: '+20g Stipend, +4 Village Morale, +28 Politics XP',
          rewardGold: 20,
          rewardTownStats: { morale: 4 },
          rewardSkillXp: { skill: 'politics', amount: 28 },
        },
      },
      { startHour: 17, endHour: 24, zone: 'plaza', x: 9, y: 21, activity: 'Drafting evening decrees near Town Hall' },
    ],
    calendarSchedules: {
      market_day: [
        { startHour: 0, endHour: 10, zone: 'plaza', x: 11, y: 14, activity: 'Checking trade tax seals' },
        { startHour: 10, endHour: 16, zone: 'market', x: 16, y: 13, activity: 'Overseeing Grand Market weights & peace' },
        { startHour: 16, endHour: 24, zone: 'plaza', x: 9, y: 21, activity: 'Filing weekly market charters' },
      ],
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
      demon_incursion: [
        { startHour: 0, endHour: 6, zone: 'plaza', x: 9, y: 21, activity: 'Dispatching emergency riders' },
        { startHour: 6, endHour: 22, zone: 'plaza', x: 12, y: 15, activity: 'Coordinating citizen shelter in Plaza west' },
        { startHour: 22, endHour: 24, zone: 'plaza', x: 9, y: 21, activity: 'Signing emergency supply writs' },
      ],
      arcane_night: [
        { startHour: 0, endHour: 17, zone: 'plaza', x: 11, y: 14, activity: 'Reviewing Orin’s arcane warnings' },
        { startHour: 17, endHour: 22, zone: 'tower', x: 13, y: 12, activity: 'Consulting Orin beneath the Leylines' },
        { startHour: 22, endHour: 24, zone: 'plaza', x: 9, y: 21, activity: 'Writing sealed night dispatches' },
      ],
    },
    dialogsByPhase: {
      1: [
        'Walls of Hope endures because every trade—from fisher to smith—pulls the same rope.',
      ],
      2: [
        'Hard decrees leave scars, yet indecision destroys a town faster than monsters.',
      ],
      3: [
        'Keep the Chronicle inspiring, Bard, or panic will open the gates before the demons do.',
      ],
      4: [
        'Whatever happens at Day 365, let future generations know we stood.',
      ],
    },
  },
];

export interface ResolvedNPCSchedule {
  entry: NPCScheduleEntry;
  sourceLabel: string;
}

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

  // Weather shelter override: during heavy rain or ash-fall, civilians who aren't on festival/market/military patrol
  // duck indoors instead of standing outside in Plaza Plaza fountain or Farm fields.
  const severeWeather = weather === 'rain' || weather === 'ash_fall';
  if (
    severeWeather &&
    !incursionActive &&
    eventType !== 'festival' &&
    chosen.zone === 'plaza' &&
    npcId !== 'kael'
  ) {
    if (npcId === 'bob' || npcId === 'elara' || npcId === 'cedric') {
      chosen = {
        ...chosen,
        zone: 'tavern',
        x: npcId === 'bob' ? 12 : npcId === 'elara' ? 18 : 19,
        y: 10,
        activity: weather === 'ash_fall' ? 'Sheltering inside Tavern from ash-fall' : 'Ducked inside Tavern out of the rain',
      };
      sourceLabel = 'Weather Shelter';
    } else if (npcId === 'maria') {
      chosen = {
        ...chosen,
        zone: 'farm',
        x: 23,
        y: 16,
        activity: weather === 'ash_fall' ? 'Sealing seed jars indoors from ash' : 'Waiting out the rain in the farmhouse',
      };
      sourceLabel = 'Weather Shelter';
    }
  }

  // Late-phase vigilance: Sgt. Kael & Master Bob guard Plaza east road later into the evening in Phase 3-4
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
      secretDiscovered: false,
      testimonyCollected: false,
      currentActivity: first.activity,
      speechBubble: '',
      speechTimer: 0,
    };
  });
}

export function getNPCDef(id: string): NPCDef {
  return NPCS.find((n) => n.id === id) || NPCS[0];
}
