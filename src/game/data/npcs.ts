import { NPCDef, NPCRuntimeState } from '../types';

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
      { startHour: 6, endHour: 12, zone: 'smithy', x: 13, y: 11, activity: 'Hammering tools at the anvil' },
      { startHour: 12, endHour: 14, zone: 'plaza', x: 15, y: 14, activity: 'Lunch break near the Plaza fountain' },
      { startHour: 14, endHour: 19, zone: 'smithy', x: 10, y: 12, activity: 'Inspecting forge steel' },
      { startHour: 19, endHour: 24, zone: 'tavern', x: 12, y: 9, activity: 'Unwinding at The Cracked Cup' },
    ],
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
      { startHour: 6, endHour: 13, zone: 'farm', x: 14, y: 12, activity: 'Tending the family fields' },
      { startHour: 13, endHour: 17, zone: 'market', x: 8, y: 9, activity: 'Selling fresh produce at the Market' },
      { startHour: 17, endHour: 21, zone: 'plaza', x: 19, y: 14, activity: 'Drawing water at the Plaza' },
      { startHour: 21, endHour: 24, zone: 'farm', x: 23, y: 16, activity: 'Preparing evening broth' },
    ],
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
      { startHour: 0, endHour: 7, zone: 'plaza', x: 6, y: 19, activity: 'Resting near the west ward' },
      { startHour: 7, endHour: 16, zone: 'market', x: 21, y: 15, activity: 'Weaving cloaks at the Tailor Loom' },
      { startHour: 16, endHour: 19, zone: 'smithy', x: 16, y: 12, activity: 'Comparing rivet fittings at the Smithy' },
      { startHour: 19, endHour: 24, zone: 'tavern', x: 18, y: 10, activity: 'Sketching designs at the Tavern' },
    ],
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
      { startHour: 0, endHour: 5, zone: 'plaza', x: 27, y: 19, activity: 'Inspecting night watch at Barracks' },
      { startHour: 5, endHour: 12, zone: 'plaza', x: 26, y: 15, activity: 'Drilling militia in the Plaza' },
      { startHour: 12, endHour: 17, zone: 'forest', x: 6, y: 12, activity: 'Scouting the Old Forest perimeter' },
      { startHour: 17, endHour: 21, zone: 'plaza', x: 26, y: 19, activity: 'Reviewing supply ledgers' },
      { startHour: 21, endHour: 24, zone: 'tavern', x: 8, y: 10, activity: 'Drinking quietly in the corner' },
    ],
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
      { startHour: 15, endHour: 18, zone: 'tower', x: 10, y: 9, activity: 'Observing mountain Qi currents' },
      { startHour: 18, endHour: 22, zone: 'market', x: 7, y: 14, activity: 'Consulting the Apothecary shelves' },
      { startHour: 22, endHour: 24, zone: 'tower', x: 21, y: 9, activity: 'Recording star omens' },
    ],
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
      { startHour: 7, endHour: 12, zone: 'market', x: 12, y: 9, activity: 'Haggling for spices at the Market' },
      { startHour: 12, endHour: 24, zone: 'tavern', x: 15, y: 8, activity: 'Tending The Cracked Cup bar & hearth' },
    ],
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
      { startHour: 6, endHour: 17, zone: 'market', x: 14, y: 9, activity: 'Running the Morning Market Ledger' },
      { startHour: 17, endHour: 21, zone: 'plaza', x: 22, y: 12, activity: 'Surveying caravan arrivals' },
      { startHour: 21, endHour: 24, zone: 'tavern', x: 19, y: 11, activity: 'Negotiating late deals' },
    ],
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
      { startHour: 0, endHour: 8, zone: 'plaza', x: 7, y: 19, activity: 'In the Town Hall chambers' },
      { startHour: 8, endHour: 17, zone: 'plaza', x: 10, y: 14, activity: 'Reading petitions at Plaza Hall' },
      { startHour: 17, endHour: 24, zone: 'plaza', x: 8, y: 19, activity: 'Drafting decrees by oil lamp' },
    ],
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

export function createInitialNPCRuntimeStates(): NPCRuntimeState[] {
  return NPCS.map((n) => {
    const first = n.schedule[0];
    return {
      id: n.id,
      zone: first.zone,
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
