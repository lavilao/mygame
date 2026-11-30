import { getTownEventForDay } from './calendarEvents';
import { getItem } from './itemsAndRecipes';
import {
  InvasionPhase,
  NPCRuntimeState,
  PlayerRuntimeState,
  SkillKey,
  TownEventType,
  WorldRuntimeState,
} from '../types';

export type NPCStoryReqType =
  | 'item'
  | 'gold'
  | 'skill_level'
  | 'secret'
  | 'testimony'
  | 'talk_npc'
  | 'npc_trust'
  | 'event'
  | 'phase'
  | 'choice';

export interface NPCStoryConsequences {
  trustDelta?: number;
  respectDelta?: number;
  moraleDelta?: number;
  armyDelta?: number;
  foodDelta?: number;
  threatDelta?: number;
  status?: 'alive' | 'enlisted';
  unlockSecret?: boolean;
  unlockTestimony?: boolean;
  cureIfSick?: boolean;
  rewardGold?: number;
  rewardItems?: Array<{ id: string; qty: number }>;
  rewardSkill?: SkillKey;
  rewardSkillXp?: number;
  legacySecretNote?: string;
}

export interface NPCStoryChoice {
  id: string;
  label: string;
  description: string;
  costGold?: number;
  reqItemId?: string;
  reqItemQty?: number;
  outcomeText: string;
  dialogueEcho: string;
  consequences: NPCStoryConsequences;
}

export interface NPCStoryArcStep {
  step: number;
  title: string;
  narrativePrompt: string;
  reqType: NPCStoryReqType;
  reqItemId?: string;
  reqQty: number;
  reqSkill?: SkillKey;
  reqTargetNpcId?: string;
  reqEventTypes?: TownEventType[];
  minPhase?: InvasionPhase;
  minTrust?: number;
  rewardGold: number;
  rewardItems?: Array<{ id: string; qty: number }>;
  rewardSkill?: SkillKey;
  rewardSkillXp?: number;
  consequences?: NPCStoryConsequences;
  outcomeText?: string;
  dialogueEcho?: string;
  choices?: NPCStoryChoice[];
}

export interface EvaluatedNPCStoryChoice extends NPCStoryChoice {
  available: boolean;
  unavailableReason?: string;
}

export interface RecordedNPCStoryChoice {
  step: number;
  stepTitle: string;
  choiceId: string;
  choiceLabel: string;
  outcomeText: string;
  dialogueEcho: string;
}

export interface EvaluatedNPCStoryStep {
  arc: NPCStoryArcStep[];
  totalSteps: number;
  currentStepIndex: number;
  currentStep: NPCStoryArcStep | null;
  completed: boolean;
  requirementMet: boolean;
  requirementSummary: string;
  progressLabel: string;
  choices: EvaluatedNPCStoryChoice[];
  recordedChoices: RecordedNPCStoryChoice[];
  outcomeText: string | null;
  dialogueEcho: string | null;
}

const NPC_DISPLAY_NAMES: Record<string, string> = {
  bob: 'Master Bob',
  maria: 'Maria',
  elara: 'Elara',
  kael: 'Sgt. Kael',
  orin: 'Archmage Orin',
  lyra: 'Lyra',
  cedric: 'Cedric',
  vance: 'Elder Vance',
  finn: 'Apothecary Finn',
  nora: 'Baker Nora',
  salty: 'Salty Pete',
  seraphina: 'Sister Seraphina',
  bram: 'Foreman Bram',
  rowan: 'Rowan',
  pip: 'Courier Pip',
  mira: 'Mira',
  dorn: 'Sentinel Dorn',
  tomas: 'Archivist Tomas',
  lin: 'Weaver Lin',
  barnaby: 'Barnaby',
  ivy: 'Botanist Ivy',
  corvus: 'Watchman Corvus',
  tessa: 'Lantern-Keeper Tessa',
  garrick: 'Tinker Garrick',
};

function npcName(npcId: string | undefined): string {
  if (!npcId) return 'Townsfolk';
  return NPC_DISPLAY_NAMES[npcId] || npcId;
}

export const NPC_STORY_ARCS: Record<string, NPCStoryArcStep[]> = {
  bob: [
    {
      step: 1,
      title: 'Heats for the Anvil',
      narrativePrompt:
        'Bob’s bellows wheeze while Sgt. Kael demands twenty spearheads by sundown. Hot Black Coal keeps blades from snapping.',
      reqType: 'item',
      reqItemId: 'coal',
      reqQty: 1,
      rewardGold: 45,
      rewardSkill: 'smithing',
      rewardSkillXp: 75,
      consequences: { armyDelta: 3, respectDelta: 5 },
    },
    {
      step: 2,
      title: 'The Melted Family Crest',
      narrativePrompt:
        'After paying Elder Vance’s debt in forged brass, Bob’s hammer-wrist swells raw. Bring Moonleaf Tonic and tell him how to face Kael’s quotas.',
      reqType: 'item',
      reqItemId: 'herbal_tonic',
      reqQty: 1,
      rewardGold: 35,
      rewardSkill: 'smithing',
      rewardSkillXp: 65,
      choices: [
        {
          id: 'masterwork_pace',
          label: 'Insist on Patient Craft',
          description: 'Urge Bob to keep his standards strict so no recruit carries brittle steel.',
          outcomeText:
            'Bob slowed his bellows to save every edge; Sgt. Kael grumbled, yet zero blades snapped at the gate.',
          dialogueEcho: 'You saved my wrist and my pride. Every edge leaving this anvil now sings true.',
          consequences: { trustDelta: 12, respectDelta: 16, armyDelta: 4, moraleDelta: 3 },
        },
        {
          id: 'emergency_quota',
          label: 'Push Emergency Militia Quotas',
          description: 'Have Bob brace his wrist and hammer extra night shifts for the East Wall.',
          outcomeText:
            'Bob strapped leather around his wrist and enlisted at the East Armory to keep the spear racks full.',
          dialogueEcho: 'My fingers ache by midnight, though at least the boys on the wall aren’t holding sticks.',
          consequences: { trustDelta: -4, respectDelta: 10, armyDelta: 9, status: 'enlisted' },
        },
      ],
    },
  ],

  kael: [
    {
      step: 1,
      title: 'Iron for the East Breach',
      narrativePrompt:
        'Crack lines run down half the garrison pike-heads. Kael needs raw Iron Ore before the next patrol shift.',
      reqType: 'item',
      reqItemId: 'iron_ore',
      reqQty: 2,
      rewardGold: 50,
      rewardSkill: 'combat',
      rewardSkillXp: 70,
      consequences: { armyDelta: 5 },
    },
    {
      step: 2,
      title: 'The Buried Ambush Report',
      narrativePrompt:
        'Kael still stares at an empty scabbard rack. Probe his hidden secret (Trust 30+ or Rogue) to learn why his former squad fell.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 40,
      rewardSkill: 'stealth',
      rewardSkillXp: 60,
      consequences: { trustDelta: 10 },
    },
    {
      step: 3,
      title: 'Vance’s Ledger or the Living Line',
      narrativePrompt:
        'With the ambush cover-up exposed, Kael trusts you to decide whether the town sees the empty supply manifests or buries them.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 65,
      rewardSkill: 'combat',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'expose_vance',
          label: 'Pin the Ambush Manifests in Plaza',
          description: 'Publish Vance’s cut supply records publicly. Boosts garrison resolve, shakes town morale.',
          outcomeText:
            'Kael nailed the empty wagon manifests to the Plaza board; shame shook Town Hall, yet every spear rallied behind him.',
          dialogueEcho: 'The whole square knows why six spears fell—and nobody dares skimp on militia iron again.',
          consequences: {
            respectDelta: 18,
            trustDelta: 8,
            armyDelta: 10,
            moraleDelta: -5,
            status: 'enlisted',
            unlockTestimony: true,
            legacySecretNote: 'Kael proved Vance’s supply cuts doomed the East Ridge squad.',
          },
        },
        {
          id: 'shield_recruits',
          label: 'Burn the Names & Drill the Survivors',
          description: 'Spare the families scandal and focus every waking hour on training green militia.',
          outcomeText:
            'Kael fed the old dispatch to the brazier and turned his grief into relentless dawn drills.',
          dialogueEcho: 'Let the dead sleep clean. My job is bringing the living home through the gate.',
          consequences: {
            trustDelta: 18,
            respectDelta: 10,
            armyDelta: 6,
            moraleDelta: 8,
            status: 'enlisted',
          },
        },
      ],
    },
  ],

  vance: [
    {
      step: 1,
      title: 'Cross-Check the Tax Vaults',
      narrativePrompt:
        'Vance claims every coin went to fortifications. Speak with Archivist Tomas in town to verify the missing seal ledgers.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'tomas',
      reqQty: 1,
      rewardGold: 45,
      rewardSkill: 'politics',
      rewardSkillXp: 65,
    },
    {
      step: 2,
      title: 'The Unburned Vanguard Letter',
      narrativePrompt:
        'Vance keeps one desk drawer double-locked after dark. Uncover his secret to confront him about the Demon Vanguard’s envoy letter.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'politics',
      rewardSkillXp: 70,
    },
    {
      step: 3,
      title: 'The Demon Envoy’s Seal',
      narrativePrompt:
        'The Vanguard offered safe passage for Wall officials in exchange for lowering the north bars. Tell Vance how Walls of Hope answers.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 60,
      rewardSkill: 'politics',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'burn_truce_publicly',
          label: 'Torch the Truce Seal at Plaza Fountain',
          description: 'Burn the demonic parchment openly. Inspires defiance (+Morale, +Army), provokes (+Threat).',
          outcomeText:
            'Vance held the wax seal to a torch before a roaring crowd; spies marked the town, yet spines straightened across every street.',
          dialogueEcho: 'The smoke stung my eyes, but nobody in Walls of Hope mistakes where Town Hall stands now.',
          consequences: {
            respectDelta: 16,
            trustDelta: 8,
            moraleDelta: 12,
            armyDelta: 8,
            threatDelta: 4,
            legacySecretNote: 'Elder Vance publicly burned the Demon Vanguard’s truce offer.',
          },
        },
        {
          id: 'quiet_delay_ploy',
          label: 'Send Stalling Terms & Quietly Fortify',
          description: 'Reply with vague diplomatic delays to buy calm (-Threat, +Gold), risking public suspicion (-Morale).',
          outcomeText:
            'Vance dispatched noncommittal seals to stall enemy scouts, freeing treasury gold while rumors festered.',
          dialogueEcho: 'Paper buys days that blood cannot afford—judge me when the wall still stands on Day 365.',
          consequences: {
            trustDelta: -4,
            respectDelta: 6,
            threatDelta: -6,
            moraleDelta: -5,
            rewardGold: 45,
          },
        },
      ],
    },
  ],

  lyra: [
    {
      step: 1,
      title: 'Warm Bowls for the Night Watch',
      narrativePrompt:
        'Travelers and exhausted laborers pack The Cracked Cup. Bring Hearthside Stew so Lyra can stretch tonight’s kettle.',
      reqType: 'item',
      reqItemId: 'hearth_stew',
      reqQty: 1,
      rewardGold: 45,
      rewardSkill: 'cooking',
      rewardSkillXp: 70,
      consequences: { moraleDelta: 4, foodDelta: 3 },
    },
    {
      step: 2,
      title: 'Footsteps Under the Cellar',
      narrativePrompt:
        'Lyra carries extra bread trays down the cellar steps after midnight. Probe her secret to find out who is hiding below.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 40,
      rewardSkill: 'stealth',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Fate of the Cellar Deserters',
      narrativePrompt:
        'Three terrified young recruits dropped their spears last skirmish. Help Lyra decide whether to smuggle them out or return them to duty.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'cooking',
      rewardSkillXp: 80,
      choices: [
        {
          id: 'smuggle_to_forest',
          label: 'Slip Them Out via Pip’s Paths',
          description: 'Save the frightened youths via smuggler trails (+Trust, +Morale, +Food), leaving Kael short-handed.',
          outcomeText:
            'Lyra packed oat loaves and sent the youths quietly into Old Forest—none bled in vain, though Kael scowled at empty bunks.',
          dialogueEcho: 'A tavern feeds souls, not meat grinders. Those kids sent word from the ridge—they’re safe.',
          consequences: { trustDelta: 20, respectDelta: 8, moraleDelta: 7, foodDelta: 5 },
        },
        {
          id: 'reconcile_garrison',
          label: 'Walk Them Back to Sentinel Dorn at Dawn',
          description: 'Vouch for them with Dorn so they return without chains (+Army, +Respect).',
          outcomeText:
            'With Lyra standing beside them at dawn, the youths returned to the East Gate without chains and strengthened the line.',
          dialogueEcho: 'Dorn gave them soup instead of shackles. Fear fades fast when someone stands beside you.',
          consequences: { trustDelta: 10, respectDelta: 15, armyDelta: 11, moraleDelta: -2 },
        },
      ],
    },
  ],

  orin: [
    {
      step: 1,
      title: 'Resonant Shards for the Astrolabe',
      narrativePrompt:
        'Orin’s sky-lenses crackle whenever crimson clouds drift west. Bring Mana Shards to calibrate his rift readings.',
      reqType: 'item',
      reqItemId: 'mana_crystal',
      reqQty: 2,
      rewardGold: 60,
      rewardSkill: 'arcana',
      rewardSkillXp: 80,
    },
    {
      step: 2,
      title: 'First-Eclipse Concordance',
      narrativePrompt:
        'Orin’s tower notes are missing three centuries of eclipse data. Record Archivist Tomas’s testimony to align the star charts.',
      reqType: 'testimony',
      reqTargetNpcId: 'tomas',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'lore',
      rewardSkillXp: 75,
    },
    {
      step: 3,
      title: 'Anchor Under Plaza Bedrock',
      narrativePrompt:
        'The charts confirm it: Malakor’s outer seal tethers directly beneath Plaza Fountain. Decide how Orin contains the tremor.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 80,
      rewardSkill: 'arcana',
      rewardSkillXp: 95,
      choices: [
        {
          id: 'inscribe_public_wards',
          label: 'Carve Visible Ward Runes Around the Fountain',
          description: 'Show townsfolk how to recognize fissure dust (-Threat, +Army), testing nerves (-Morale).',
          outcomeText:
            'Orin etched cobalt runes around the stone basin and taught every watchman how to douse dark sparks.',
          dialogueEcho: 'Ignorance is darker than any abyss. Now even a baker knows when the fountain stones hum.',
          consequences: { respectDelta: 16, armyDelta: 9, threatDelta: -6, moraleDelta: -3, unlockSecret: true },
        },
        {
          id: 'silent_containment_seal',
          label: 'Sink a Silent Containment Ring at Night',
          description: 'Bind the bedrock quietly without alarming the square (-Threat, +Trust, +Morale).',
          outcomeText:
            'Before dawn, Orin sank three runic pins into the fountain’s base—calming the earth without sparking panic.',
          dialogueEcho: 'The bedrock sleeps quieter tonight, and children still toss copper coins into the water.',
          consequences: { trustDelta: 18, respectDelta: 12, threatDelta: -8, moraleDelta: 5 },
        },
      ],
    },
  ],

  maria: [
    {
      step: 1,
      title: 'Threshing Before the Rain',
      narrativePrompt:
        'Half the granary sacks still need threshing before storm clouds roll in. Deliver Golden Wheat to help Maria clear the yard.',
      reqType: 'item',
      reqItemId: 'wheat',
      reqQty: 2,
      rewardGold: 38,
      rewardSkill: 'farming',
      rewardSkillXp: 70,
      consequences: { foodDelta: 5 },
    },
    {
      step: 2,
      title: 'Spare the Plow Oxen',
      narrativePrompt:
        'Soldiers nearly requisitioned Maria’s draft harness. Speak with Stablehand Barnaby to keep the farm teams intact.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'barnaby',
      reqQty: 1,
      rewardGold: 42,
      rewardSkill: 'farming',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Heirloom Spirit Seeds',
      narrativePrompt:
        'Maria keeps ancient Spirit Seeds hidden beneath her barn boards. Help her decide whether to vault them or plant them now.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'farming',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'hide_in_vault',
          label: 'Wax & Vault Beneath the Barn',
          description: 'Preserve heirloom seed stock in case the valley burns (+Trust, +Food, unlocks secret).',
          outcomeText:
            'Maria sealed three wax jars of Spirit Seeds beneath the barn—if the wall falls, spring will still return.',
          dialogueEcho: 'Even ash eventually cools. Whatever happens, somebody after us will still know bread.',
          consequences: { trustDelta: 18, respectDelta: 8, foodDelta: 8, unlockSecret: true },
        },
        {
          id: 'sow_war_fields',
          label: 'Sow Half Now for Refugee Stew',
          description: 'Break out the heirloom stock immediately to boost war harvests (+Food, +Morale).',
          outcomeText:
            'Maria cracked open a jar at dawn, turning barren south furrows emerald with rapid-sprouting grain.',
          dialogueEcho: 'No sense guarding seeds for tomorrow if neighbors starve before winter.',
          consequences: { trustDelta: 10, respectDelta: 16, foodDelta: 16, moraleDelta: 6 },
        },
      ],
    },
  ],

  elara: [
    {
      step: 1,
      title: 'Lining for North-Wall Cloaks',
      narrativePrompt:
        'Night patrols shiver in thin shirts while ceremonial banners pile up. Bring Woven Linen for proper thermal linings.',
      reqType: 'item',
      reqItemId: 'linen_cloth',
      reqQty: 2,
      rewardGold: 42,
      rewardSkill: 'tailoring',
      rewardSkillXp: 75,
    },
    {
      step: 2,
      title: 'Botanical Indigo Supply',
      narrativePrompt:
        'Elara’s dye pots ran pale. Check in with Weaver Lin so dark indigo and beetle-sheen pigments keep flowing.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'lin',
      reqQty: 1,
      rewardGold: 44,
      rewardSkill: 'tailoring',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Frontier Demon-Silk Bolt',
      narrativePrompt:
        'Courier Pip smuggled a luminous spool of demon-silk across the border. Decide how Elara puts it on the loom.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 50,
      rewardSkill: 'tailoring',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'weave_scout_cloaks',
          label: 'Stitch Stealth Cloaks for Night Watch',
          description: 'Turn contraband thread into shadow-cloaks (+Army, +Trust, receive Ashen Veil Cloak).',
          outcomeText:
            'Elara lined sentry cloaks with shadow-sheen silk and slipped a finished Veil Cloak into your pack.',
          dialogueEcho: 'Let Vance hang plain wool banners—the watchmen stay unseen out past midnight.',
          consequences: {
            trustDelta: 14,
            respectDelta: 14,
            armyDelta: 9,
            rewardItems: [{ id: 'demon_disguise', qty: 1 }],
            unlockSecret: true,
          },
        },
        {
          id: 'sell_civic_banners',
          label: 'Weave Gilded Banners for Town Coffer',
          description: 'Fill Vance’s ceremonial order to keep apprentices fed and coin flowing (+Gold, +Morale).',
          outcomeText:
            'Elara delivered crimson-and-gold plaza banners; Town Hall paid handsomely, keeping every apprentice fed.',
          dialogueEcho: 'Pride keeps coin circulating even in siege winter—just don’t ask me to admire the gold trim.',
          consequences: { trustDelta: 8, respectDelta: 6, moraleDelta: 6, rewardGold: 75 },
        },
      ],
    },
  ],

  cedric: [
    {
      step: 1,
      title: 'Crate Timber for Caravans',
      narrativePrompt:
        'Salt-damp split Cedric’s southern freight crates. Supply Oak Timber to rebuild the merchant carts.',
      reqType: 'item',
      reqItemId: 'wood_common',
      reqQty: 3,
      rewardGold: 40,
      rewardSkill: 'commerce',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'Grand Market Ledger Audit',
      narrativePrompt:
        'Cedric only opens his wholesale books when caravans crowd the stalls. Meet him during a Grand Market Day or Town Festival.',
      reqType: 'event',
      reqEventTypes: ['market_day', 'festival'],
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'commerce',
      rewardSkillXp: 75,
    },
    {
      step: 3,
      title: 'Southern Grain Futures',
      narrativePrompt:
        'The audit shows Cedric locked up southern grain expecting war prices to double. Choose how to resolve his speculative hoard.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 50,
      rewardSkill: 'commerce',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'release_grain_reserve',
          label: 'Cap Bread Prices & Open the Grain',
          description: 'Force cheap loaves onto the stalls (+Food, +Morale), bruising Cedric’s margins (-Trust).',
          outcomeText:
            'Cedric grimaced as his futures dissolved into cheap flour—yet fewer families went hungry at month’s end.',
          dialogueEcho: 'You ruined a tidy profit margin, friend—though I admit the square sleeps easier with full ovens.',
          consequences: { trustDelta: -5, respectDelta: 14, foodDelta: 14, moraleDelta: 10, unlockSecret: true },
        },
        {
          id: 'fund_mercenary_convoy',
          label: 'Tax Profits to Hire Caravan Escorts',
          description: 'Let market rates stand and divert half the windfall into armed guards (+Gold, +Army, +Trust).',
          outcomeText:
            'Cedric preserved his guild charter and paid directly for armored escorts along the southern road.',
          dialogueEcho: 'Coin moves steel faster than charity. Our next convoy carries twice the iron.',
          consequences: { trustDelta: 14, respectDelta: 10, armyDelta: 10, rewardGold: 80 },
        },
      ],
    },
  ],

  finn: [
    {
      step: 1,
      title: 'Document the Black-Dust Cough',
      narrativePrompt:
        'Finn insists the fever isn’t ordinary winter chill. Record his clinical testimony so Town Hall takes the smoke blight seriously.',
      reqType: 'testimony',
      reqQty: 1,
      rewardGold: 42,
      rewardSkill: 'alchemy',
      rewardSkillXp: 65,
    },
    {
      step: 2,
      title: 'Clean Poultice Herbs',
      narrativePrompt:
        'Fever beds are running out of fresh compresses. Deliver Moonleaf Herb to restock the apothecary shelf.',
      reqType: 'item',
      reqItemId: 'wild_herb',
      reqQty: 2,
      rewardGold: 40,
      rewardSkill: 'alchemy',
      rewardSkillXp: 70,
      consequences: { moraleDelta: 3 },
    },
    {
      step: 3,
      title: 'Diluted Essence Frostbite Trials',
      narrativePrompt:
        'Finn secretly discovered diluted Demon Essence arrests necrosis—at terrible risk. Guide his clinical ethics.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 65,
      rewardSkill: 'alchemy',
      rewardSkillXp: 95,
      choices: [
        {
          id: 'essence_serum_trial',
          label: 'Test Demon-Essence Salve (1 Demon Essence)',
          description: 'Requires 1 Demon Essence. Cuts threat & bolsters wall medics (-Threat, +Army, cures if sick).',
          reqItemId: 'demon_ichor',
          reqItemQty: 1,
          outcomeText:
            'Finn refined volatile essence into a fierce frostbite salve—saving sentries on the wall and slowing blight.',
          dialogueEcho: 'Fire fights frostbite when boiled clean. Keep that recipe locked beside your heart.',
          consequences: {
            trustDelta: 12,
            respectDelta: 18,
            threatDelta: -5,
            armyDelta: 11,
            cureIfSick: true,
            unlockSecret: true,
          },
        },
        {
          id: 'strict_moonleaf_care',
          label: 'Stick to Gentle Moonleaf Ward Care',
          description: 'Refuse demonic reagents and focus on safe herbal convalescence (+Morale, +Trust, cures if sick).',
          outcomeText:
            'Finn poured out his experimental vial and nursed the ward gently with clean Moonleaf draughts.',
          dialogueEcho: 'No healer should borrow poison to mend bone. The patients trust every cup we pour.',
          consequences: { trustDelta: 18, respectDelta: 10, moraleDelta: 12, cureIfSick: true },
        },
      ],
    },
  ],

  nora: [
    {
      step: 1,
      title: 'Restock the Morning Ovens',
      narrativePrompt:
        'Noble seals skimmed half Nora’s flour barrels. Bring Golden Wheat so her stone ovens don’t cool.',
      reqType: 'item',
      reqItemId: 'wheat',
      reqQty: 2,
      rewardGold: 38,
      rewardSkill: 'cooking',
      rewardSkillXp: 70,
      consequences: { foodDelta: 4 },
    },
    {
      step: 2,
      title: 'Verify Direct Mill Carts',
      narrativePrompt:
        'Speak with Maria on the farms to set up direct morning grain handoffs bypassing middlemen.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'maria',
      reqQty: 1,
      rewardGold: 36,
      rewardSkill: 'cooking',
      rewardSkillXp: 60,
    },
    {
      step: 3,
      title: 'Before-Sunrise Loaves',
      narrativePrompt:
        'With Maria’s grain flowing directly to her mill, Nora has one spare sack per dawn. Choose who eats first.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 48,
      rewardSkill: 'cooking',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'feed_orphans_quietly',
          label: 'Slip Honey Rolls to Orphan Doorsteps',
          description: 'Keep vulnerable children fed before dawn (+Morale, +Trust, +2 Hearthside Stew).',
          outcomeText:
            'Warm honey rolls appeared on quiet doorsteps every sunrise—no child stood begging outside Town Hall.',
          dialogueEcho: 'Nothing chases shadows out of a cold street faster than warm crust before sunrise.',
          consequences: {
            trustDelta: 18,
            respectDelta: 12,
            moraleDelta: 12,
            rewardItems: [{ id: 'hearth_stew', qty: 2 }],
            unlockSecret: true,
          },
        },
        {
          id: 'bake_garrison_hardtack',
          label: 'Bake Marching Hardtack for the Wall',
          description: 'Press long-keeping trail biscuits for watchmen (+Food, +Army).',
          outcomeText:
            'Nora’s ovens burned past midnight turning out crisp trail loaves that kept wall patrols sharp.',
          dialogueEcho: 'Dorn swears hardtack doubles as shield-padding—though the boys eat every crumb anyway.',
          consequences: { trustDelta: 10, respectDelta: 14, foodDelta: 10, armyDelta: 8 },
        },
      ],
    },
  ],

  salty: [
    {
      step: 1,
      title: 'Tackle & Pier Catch',
      narrativePrompt:
        'Cold currents scared off half the harbor shoals. Bring Silver Perch so Salty Pete can re-bait deep-water lines.',
      reqType: 'item',
      reqItemId: 'river_fish',
      reqQty: 2,
      rewardGold: 42,
      rewardSkill: 'fishing',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'What Hooked Under the Pilings',
      narrativePrompt:
        'Pete mutters about barnacled iron whenever the tide drops low. Probe his secret to learn what sits under Pier Three.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 48,
      rewardSkill: 'stealth',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'The Sunken Traitor Chest',
      narrativePrompt:
        'An iron strongbox bearing a royal traitor’s crest rests tangled in harbor kelp. Decide its fate with Pete.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'fishing',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'turn_chest_to_kael',
          label: 'Haul It Up for Sgt. Kael’s Armory',
          description: 'Salvage the old lockbox coin and brass for militia gear (+Army, +Respect, +45 Gold).',
          outcomeText:
            'Kael’s smiths melted the traitor crest into crossbow bolts and swore Pete to quiet honor.',
          dialogueEcho: 'Good riddance to dead treason—at least the brass keeps living men alive on the wall.',
          consequences: { respectDelta: 14, trustDelta: 8, armyDelta: 12, rewardGold: 45 },
        },
        {
          id: 'keep_chest_buried',
          label: 'Cut the Buoy & Leave It to the Sea',
          description: 'Spare the harbor bitter royal rumors and focus on protecting the living (+Trust, -Threat, +Morale).',
          outcomeText:
            'Pete severed the hemp marker at slack tide, letting dark water swallow old betrayals for good.',
          dialogueEcho: 'The sea knows how to keep ghosts down. We’ve got enough live demons knocking at the pier.',
          consequences: { trustDelta: 18, respectDelta: 10, threatDelta: -4, moraleDelta: 6 },
        },
      ],
    },
  ],

  seraphina: [
    {
      step: 1,
      title: 'Mountain Purification Incense',
      narrativePrompt:
        'Cold ash drifts across Summit Shrine. Deliver Moonleaf Herb to keep the brazier smoke clean.',
      reqType: 'item',
      reqItemId: 'wild_herb',
      reqQty: 2,
      rewardGold: 46,
      rewardSkill: 'cultivation',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'Compare Resonance with Archmage Orin',
      narrativePrompt:
        'Seraphina hears a human echo vibrating inside the meditation stone. Speak with Archmage Orin to interpret its resonance.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'orin',
      reqQty: 1,
      rewardGold: 50,
      rewardSkill: 'lore',
      rewardSkillXp: 70,
    },
    {
      step: 3,
      title: 'The Fallen Hero’s Echo',
      narrativePrompt:
        'Orin confirmed the stone holds the resolve of a fallen protector. Guide how Seraphina channels that memory.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 65,
      rewardSkill: 'cultivation',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'share_blessing_valley',
          label: 'Ring the Summit Bell Over the Valley',
          description: 'Carry the fallen protector’s courage down to townsfolk and soldiers (+Morale, +Army).',
          outcomeText:
            'Seraphina struck the bronze bell at dusk; its low note steadied anxious sentries clear across Plaza Mayor.',
          dialogueEcho: 'Even those who never climbed the steps felt less alone tonight.',
          consequences: { trustDelta: 12, respectDelta: 15, moraleDelta: 12, armyDelta: 7, unlockSecret: true },
        },
        {
          id: 'seal_shrine_silence',
          label: 'Anchor the Echo in Quiet Vigil',
          description: 'Calm the mountain tremor in meditation to blunt demonic pressure (-Threat, +Trust).',
          outcomeText:
            'Seraphina laid palms on the cold granite until the humming storm above the ridge slackened.',
          dialogueEcho: 'Strength needn’t shout. The mountain holds quieter against the dark.',
          consequences: { trustDelta: 18, respectDelta: 12, threatDelta: -6 },
        },
      ],
    },
  ],

  bram: [
    {
      step: 1,
      title: 'Bracing Timber for Shaft Three',
      narrativePrompt:
        'Heavy ore carts groan against cracked pit-props. Supply Oak Timber before a gallery caves in.',
      reqType: 'item',
      reqItemId: 'wood_common',
      reqQty: 2,
      rewardGold: 44,
      rewardSkill: 'mining',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'The Whispering Drift Seven',
      narrativePrompt:
        'Bram checks the mortared wall at Drift Seven every shift with clenched jaws. Uncover his secret.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 50,
      rewardSkill: 'stealth',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Drift Seven’s Singing Amethyst',
      narrativePrompt:
        'Behind fresh brick lies an abyssal vein that whispers workers’ names—alongside priceless crystal ore. Give Bram the call.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'mining',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'seal_drift_forever',
          label: 'Pour Double Mortar & Seal It Forever',
          description: 'Protect miners’ minds and calm the abyssal seam (-Threat, +Trust, +Morale).',
          outcomeText:
            'Bram mortared Drift Seven two stones thick; not a single pickaxe struck that singing vein again.',
          dialogueEcho: 'No ingot is worth losing good lads to voices in the dark. Thank you for backing me.',
          consequences: { trustDelta: 18, respectDelta: 12, threatDelta: -7, moraleDelta: 7 },
        },
        {
          id: 'extract_careful_ore',
          label: 'Chip One Resonant Shard for the Forge',
          description: 'Harvest 1 Abyssal Ore before collapsing the tunnel (+Army, +1 Abyssal Ore, +Threat).',
          outcomeText:
            'Under Bram’s steady lamp, miners pried out one humming crystal for Master Bob before dropping the ceiling.',
          dialogueEcho: 'That single shard nearly cost my lantern-boy’s nerve—make sure the smithy uses it well.',
          consequences: {
            trustDelta: 6,
            respectDelta: 14,
            armyDelta: 9,
            threatDelta: 4,
            rewardItems: [{ id: 'abyssal_ore', qty: 1 }],
          },
        },
      ],
    },
  ],

  rowan: [
    {
      step: 1,
      title: 'Boundary Bonfire Embers',
      narrativePrompt:
        'Chill fog creeps between Old Forest pines. Bring Black Coal to keep boundary watch-fires lit.',
      reqType: 'item',
      reqItemId: 'coal',
      reqQty: 2,
      rewardGold: 42,
      rewardSkill: 'woodcutting',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'Carvings on the Boundary Oaks',
      narrativePrompt:
        'Rowan’s loggers come home untouched while garrison scouts scatter in panic. Probe Rowan’s secret.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 48,
      rewardSkill: 'stealth',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Honoring the Old Forest Truce',
      narrativePrompt:
        'Awakened Ents agreed to spare logging camps if old-growth trunks stay untouched. Choose between the pact or emergency palisades.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'woodcutting',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'respect_ent_boundaries',
          label: 'Chalk the Sacred Oaks & Take Windfall Only',
          description: 'Keep peace with Old Forest spirits (-Threat, +Trust, +1 Ancient Spirit Wood).',
          outcomeText:
            'Rowan marked ancient trunks in white chalk; the canopy rustled calm and yielded a fallen Spirit branch.',
          dialogueEcho: 'The woods remember kindness longer than kings do. Guard that heartwood well.',
          consequences: {
            trustDelta: 18,
            respectDelta: 12,
            threatDelta: -5,
            moraleDelta: 5,
            rewardItems: [{ id: 'spirit_wood', qty: 1 }],
          },
        },
        {
          id: 'press_timber_levy',
          label: 'Fell Heavy Oak for Gate Palisades',
          description: 'Cut green trunks to fortify East Wall defenses immediately (+Army, +50 Gold, -Trust).',
          outcomeText:
            'Axes rang until dusk; the East Gate palisade doubled in height while Old Forest fell eerily silent.',
          dialogueEcho: 'The wall stands thicker, yes—just don’t walk beneath the western canopy alone anymore.',
          consequences: { trustDelta: -8, respectDelta: 10, armyDelta: 14, rewardGold: 50 },
        },
      ],
    },
  ],

  pip: [
    {
      step: 1,
      title: 'Trail Provisions for Fast Shoes',
      narrativePrompt:
        'Pip runs messages between farms and forest gates on an empty stomach. Deliver Sweet Carrots for his satchel.',
      reqType: 'item',
      reqItemId: 'carrot',
      reqQty: 2,
      rewardGold: 36,
      rewardSkill: 'stealth',
      rewardSkillXp: 65,
    },
    {
      step: 2,
      title: 'Pick Up Elara’s Wrapped Parcel',
      narrativePrompt:
        'Elara has a stitched frontier bundle waiting for Pip. Speak with Master Tailor Elara to clear the handoff.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'elara',
      reqQty: 1,
      rewardGold: 42,
      rewardSkill: 'stealth',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'The Smuggler Footpaths',
      narrativePrompt:
        'Pip knows hidden root-paths linking Tavern cellar to Old Forest. Decide who gets the map.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 50,
      rewardSkill: 'stealth',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'map_for_scouts',
          label: 'Chalk the Footpaths for Kael’s Scouts',
          description: 'Give militia scouts flank routes behind demon lines (+Army, +Respect).',
          outcomeText:
            'Pip traced every culvert and bramble tunnel onto Kael’s wall chart, extending scout reach overnight.',
          dialogueEcho: 'The big boots still crunch too many twigs, though at least they won’t walk into ambushes.',
          consequences: { trustDelta: 10, respectDelta: 16, armyDelta: 12, unlockSecret: true },
        },
        {
          id: 'keep_civilian_escape',
          label: 'Reserve the Paths for Families & Mail',
          description: 'Keep the trails secret so frightened townsfolk and letters always get through (+Morale, +Trust).',
          outcomeText:
            'Pip kept the footpaths off military ink, preserving safe quiet passage for refugees and kin.',
          dialogueEcho: 'Walls aren’t the only way to keep folks alive. Nobody lost a letter on my watch.',
          consequences: { trustDelta: 18, respectDelta: 10, moraleDelta: 13, unlockSecret: true },
        },
      ],
    },
  ],

  mira: [
    {
      step: 1,
      title: 'Fresh Stage Candle & Strap',
      narrativePrompt:
        'Mira’s lute strap frayed right before evening set. Bring Woven Linen so she can keep playing at The Cracked Cup.',
      reqType: 'item',
      reqItemId: 'linen_cloth',
      reqQty: 1,
      rewardGold: 38,
      rewardSkill: 'lore',
      rewardSkillXp: 65,
    },
    {
      step: 2,
      title: 'Chorus of the Cracked Cup',
      narrativePrompt:
        'Record Mira’s testimony about how tavern music holds panic back when winter sirens wail.',
      reqType: 'testimony',
      reqQty: 1,
      rewardGold: 40,
      rewardSkill: 'lore',
      rewardSkillXp: 70,
    },
    {
      step: 3,
      title: 'The Mocking Tax Ballad',
      narrativePrompt:
        'Mira penned biting verses mocking Elder Vance’s gilded levies. Choose what tune echoes through town tonight.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 52,
      rewardSkill: 'lore',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'sing_satire_loudly',
          label: 'Play the Tax Satire Loud & Clear',
          description: 'Let laughter break the town’s gloom (+Morale, +Trust), ruffling garrison pride (-Army).',
          outcomeText:
            'Laughter rolled out of The Cracked Cup onto Plaza cobbles; fear cracked even as Vance scowled indoors.',
          dialogueEcho: 'A tyrant hates giggles more than spears—look how much lighter folks walked home tonight.',
          consequences: { trustDelta: 16, respectDelta: 12, moraleDelta: 14, armyDelta: -3, unlockSecret: true },
        },
        {
          id: 'compose_rally_hymn',
          label: 'Adapt the Melody into a Garrison March',
          description: 'Turn sharp wit into a unifying march for wall defenders (+Army, +Morale, +Respect).',
          outcomeText:
            'Mira swapped bitter jokes for steady drumbeats; spearmen hummed her cadence all the way to East Gate.',
          dialogueEcho: 'Even Dorn tapped his pike to the chorus. Maybe songs do hold a wall.',
          consequences: { trustDelta: 12, respectDelta: 16, armyDelta: 10, moraleDelta: 8 },
        },
      ],
    },
  ],

  dorn: [
    {
      step: 1,
      title: 'Hot Broth on Gate Watch',
      narrativePrompt:
        'Frost settles straight through worn boots on East Gate duty. Bring Hearthside Stew to warm Dorn’s shift.',
      reqType: 'item',
      reqItemId: 'hearth_stew',
      reqQty: 1,
      rewardGold: 50,
      rewardSkill: 'combat',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'Fitted Boot-Plates from Bob',
      narrativePrompt:
        'Dorn’s soles flapped loose all week while captains bought gilded spurs. Speak with Master Bob about proper iron heel-plates.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'bob',
      reqQty: 1,
      rewardGold: 44,
      rewardSkill: 'combat',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Watch-Dogs & Ration Discipline',
      narrativePrompt:
        'Dorn secretly feeds strays at the gate while garrison rations tighten. Choose how he runs the watch.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 58,
      rewardSkill: 'combat',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'share_with_strays',
          label: 'Keep Feeding the Gate Watch-Hounds',
          description: 'Loyal hounds warn of night stalkers early (+Trust, +Morale).',
          outcomeText:
            'Two lean watch-hounds now sleep by Dorn’s brazier, growling long before shadows reach the gate.',
          dialogueEcho: 'Good dogs smell smoke and fiends better than any captain’s spyglass.',
          consequences: { trustDelta: 18, respectDelta: 10, moraleDelta: 8, unlockSecret: true },
        },
        {
          id: 'enlist_shield_wall',
          label: 'Commit Dorn to Full Vanguard Drill',
          description: 'Suit Dorn in full plate for the eastern shield-wall (+Army, +Respect, enlists Dorn).',
          outcomeText:
            'Dorn buckled heavy iron greaves over patched boots and took station at the front of the East Gate line.',
          dialogueEcho: 'No more leaky soles—tell Malakor’s vanguard to bring sharper axes next time.',
          consequences: { trustDelta: 10, respectDelta: 16, armyDelta: 12, status: 'enlisted' },
        },
      ],
    },
  ],

  tomas: [
    {
      step: 1,
      title: 'Iron Gall Ink for the Vault',
      narrativePrompt:
        'Tomas needs iron ore filings to brew lasting archival ink before damp ruins town registers.',
      reqType: 'item',
      reqItemId: 'iron_ore',
      reqQty: 2,
      rewardGold: 45,
      rewardSkill: 'lore',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'The False-Bottomed Shelf',
      narrativePrompt:
        'Tomas taps twice on a cedar panel whenever Elder Vance steps out. Probe his secret to uncover banned First-Eclipse scrolls.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 50,
      rewardSkill: 'stealth',
      rewardSkillXp: 70,
    },
    {
      step: 3,
      title: 'Who Owns the First-Eclipse Scrolls',
      narrativePrompt:
        'The hidden scrolls prove past councils surrendered outer hamlets during the first eclipse. Decide where those records go.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 62,
      rewardSkill: 'lore',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'archive_public_copy',
          label: 'Post Plain Copies Outside Town Hall',
          description: 'Let citizens read unedited history (+Respect, +Morale, -Threat).',
          outcomeText:
            'Tomas pinned clear copies outside Town Hall—the truth stung, yet nobody walked blind into winter.',
          dialogueEcho: 'Every life remembered honestly makes the next generation harder to fool.',
          consequences: { respectDelta: 16, trustDelta: 12, moraleDelta: 7, threatDelta: -4 },
        },
        {
          id: 'entrust_to_orin',
          label: 'Seal Originals in Orin’s Tower Vault',
          description: 'Protect fragile eclipse maps from fire and censorship (-Threat, +Trust, +1 Mana Shard).',
          outcomeText:
            'Tomas carried the brittle parchment up Wizard Tower where Orin’s runes guard it from both fire and politics.',
          dialogueEcho: 'Orin wept reading the third folio. At least ink won’t burn if Plaza Hall does.',
          consequences: {
            trustDelta: 18,
            respectDelta: 12,
            threatDelta: -6,
            rewardItems: [{ id: 'mana_crystal', qty: 1 }],
          },
        },
      ],
    },
  ],

  lin: [
    {
      step: 1,
      title: 'Simmer the Mordant Vats',
      narrativePrompt:
        'Lin’s dye vats lost heat before sunrise. Bring Black Coal to fix indigo fastness in militia scarves.',
      reqType: 'item',
      reqItemId: 'coal',
      reqQty: 2,
      rewardGold: 40,
      rewardSkill: 'tailoring',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'Beetle-Sheen Pigment Notes',
      narrativePrompt:
        'Lin wants fresh Old Forest pigment samples without disturbing wild nests. Speak with Botanist Ivy.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'ivy',
      reqQty: 1,
      rewardGold: 44,
      rewardSkill: 'tailoring',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Dyes for War or Dignity',
      narrativePrompt:
        'With Ivy’s pigment notes, Lin has one vat of iridescent forest dye. Choose what color wears Walls of Hope.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 54,
      rewardSkill: 'tailoring',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'camouflage_scout_dyes',
          label: 'Steep Shadow-Sheen for Night Scouts',
          description: 'Hide wall spotters beneath ash clouds (+Army, +Respect).',
          outcomeText:
            'Lin steeped dark moss-and-beetle cloaks that vanished into twilight along the outer ditch.',
          dialogueEcho: 'Corvus says even tower lanterns slide right past his hem now.',
          consequences: { respectDelta: 16, trustDelta: 10, armyDelta: 10, unlockSecret: true },
        },
        {
          id: 'bright_festival_scarves',
          label: 'Dye Saffron Scarves for Villagers',
          description: 'Bring warm bright color back into gray streets (+Morale, +Trust).',
          outcomeText:
            'Bright saffron scarves bloomed across Market Square, reminding tired neighbors that winter would pass.',
          dialogueEcho: 'Color is courage worn on the collarbone. Even Cedric smiled at the stalls.',
          consequences: { trustDelta: 18, respectDelta: 12, moraleDelta: 14 },
        },
      ],
    },
  ],

  barnaby: [
    {
      step: 1,
      title: 'Replace Cracked Wagon Axles',
      narrativePrompt:
        'Heavy stone ruts snapped two cart axles yesterday. Bring Oak Timber before supply hauls stall.',
      reqType: 'item',
      reqItemId: 'wood_common',
      reqQty: 2,
      rewardGold: 38,
      rewardSkill: 'farming',
      rewardSkillXp: 65,
    },
    {
      step: 2,
      title: 'Carters’ Mud & Noble Timber',
      narrativePrompt:
        'Record Barnaby’s testimony about nobles requisitioning draft carts while neglecting wagon repairs.',
      reqType: 'testimony',
      reqQty: 1,
      rewardGold: 42,
      rewardSkill: 'lore',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'The Conscripted Draft Horses',
      narrativePrompt:
        'Two sturdy plow horses sit unhitched in Barnaby’s barn, claimed by both farms and the garrison. Set their route.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 50,
      rewardSkill: 'farming',
      rewardSkillXp: 85,
      choices: [
        {
          id: 'plow_first',
          label: 'Keep the Draft Pair on Sick Farms',
          description: 'Help weakened farmers turn fallow acres before frost (+Food, +Trust).',
          outcomeText:
            'Barnaby’s horses plowed three stalled fields before hard frost locked the mud, sparing winter hunger.',
          dialogueEcho: 'Good mares pull food faster than speeches. Maria’s south rows are green again.',
          consequences: { trustDelta: 18, respectDelta: 10, foodDelta: 14, unlockSecret: true },
        },
        {
          id: 'haul_munitions',
          label: 'Hitch Double Iron Carts for the Gate',
          description: 'Haul heavy ore and barricade stone straight up to Plaza Armory (+Army, +45 Gold).',
          outcomeText:
            'Strong hooves hauled double ore sleds up to Master Bob’s forge before autumn rains washed out the road.',
          dialogueEcho: 'We hauled enough iron to shield half the east parapet. Good beasts earned extra oats.',
          consequences: { trustDelta: 10, respectDelta: 14, armyDelta: 12, rewardGold: 45 },
        },
      ],
    },
  ],

  ivy: [
    {
      step: 1,
      title: 'Hardy Root Specimens',
      narrativePrompt:
        'Ivy’s field journal lacks cold-soil tubers. Bring Hearty Potatoes to compare root-rot resistance.',
      reqType: 'item',
      reqItemId: 'potato',
      reqQty: 2,
      rewardGold: 40,
      rewardSkill: 'farming',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'Hollow-Log Demon-Root Hybrids',
      narrativePrompt:
        'Ivy sneaks past Old Forest clearings with waxed baskets. Probe her secret to see what grows inside those hollow logs.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 48,
      rewardSkill: 'alchemy',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'How to Use Blight-Hardy Hybrids',
      narrativePrompt:
        'Ivy’s Demon-Root hybrids shrug off ash blight, yet carry a faint abyssal tang. Decide what she cultivates.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 58,
      rewardSkill: 'alchemy',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'hybrid_crop_grafts',
          label: 'Graft Blight Resistance into Village Crops',
          description: 'Safeguard winter harvests against ash-fall (+Food, +Respect).',
          outcomeText:
            'Ivy spliced hardy rootstock into town turnips and potatoes—keeping cellars full under ash clouds.',
          dialogueEcho: 'Nature adapts faster than generals. Even scorched soil yields clean soup if you listen.',
          consequences: { trustDelta: 12, respectDelta: 16, foodDelta: 14 },
        },
        {
          id: 'burn_and_study_ash',
          label: 'Purify Sap into Anti-Plague Reagents',
          description: 'Burn off corrupted shoots and distill clean healing sap (-Threat, +Trust, +1 Moonleaf Tonic).',
          outcomeText:
            'Ivy burned every dark shoot cleanly and bottled pure restorative sap for Apothecary Finn’s ward.',
          dialogueEcho: 'Not a single blight spore left that hollow log—only clean medicine.',
          consequences: {
            trustDelta: 18,
            respectDelta: 12,
            threatDelta: -5,
            rewardItems: [{ id: 'herbal_tonic', qty: 1 }],
          },
        },
      ],
    },
  ],

  corvus: [
    {
      step: 1,
      title: 'Midnight Watch Rations',
      narrativePrompt:
        'Corvus walks the wall from midnight till dawn on cold tea. Bring Silver Perch for his brazier grate.',
      reqType: 'item',
      reqItemId: 'river_fish',
      reqQty: 2,
      rewardGold: 45,
      rewardSkill: 'stealth',
      rewardSkillXp: 65,
    },
    {
      step: 2,
      title: 'What Moves at 2 AM',
      narrativePrompt:
        'Record Corvus’s testimony about crates slipping quietly through southern drainage grates after curfew.',
      reqType: 'testimony',
      reqQty: 1,
      rewardGold: 48,
      rewardSkill: 'lore',
      rewardSkillXp: 70,
    },
    {
      step: 3,
      title: 'The Smuggled Grate Crates',
      narrativePrompt:
        'Using his old guild eyes, Corvus tracked the drainage smugglers. Choose whether to seal the grates or spring a sting.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'stealth',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'lock_the_grates',
          label: 'Weld Every Drainage Grate Shut',
          description: 'Shut the infiltrators’ tunnel for good (+Army, -Threat, enlists Corvus).',
          outcomeText:
            'Corvus chained and welded every culvert bar himself, joining Sgt. Kael’s enlisted night roster.',
          dialogueEcho: 'No rat—two-legged or horned—slips under the wall on my lantern shift.',
          consequences: { trustDelta: 12, respectDelta: 16, armyDelta: 12, threatDelta: -5, status: 'enlisted' },
        },
        {
          id: 'trace_buyers_gold',
          label: 'Spring a Sting & Seize Smuggler Coin',
          description: 'Arrest the fence mid-handoff and pour confiscated gold into town relief (+85 Gold, +Trust).',
          outcomeText:
            'Corvus waited in roof-shadow till the purse changed hands, dumping confiscated coin onto town relief.',
          dialogueEcho: 'Once a thief, always knows where to stand at 2 AM. Tell Nora her flour tax is paid.',
          consequences: { trustDelta: 18, respectDelta: 10, rewardGold: 85, unlockSecret: true },
        },
      ],
    },
  ],

  tessa: [
    {
      step: 1,
      title: 'Pitch & Resin for Plaza Lamps',
      narrativePrompt:
        'Streetlamps gutter by midnight when shadows hug the alleys. Bring Black Coal to keep Tessa’s lamp pots burning.',
      reqType: 'item',
      reqItemId: 'coal',
      reqQty: 2,
      rewardGold: 40,
      rewardSkill: 'arcana',
      rewardSkillXp: 65,
    },
    {
      step: 2,
      title: 'Coordinate Lantern Shifts with Corvus',
      narrativePrompt:
        'Tessa needs to know which alleys go dark fastest. Speak with Watchman Corvus to map blind spots.',
      reqType: 'talk_npc',
      reqTargetNpcId: 'corvus',
      reqQty: 1,
      rewardGold: 42,
      rewardSkill: 'lore',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Crushed Shards in Streetlamps',
      narrativePrompt:
        'Tessa discovered Mana Shard dust turns ordinary wicks into wraith-repelling wards. Choose how she lights the town.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'arcana',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'ward_all_streets',
          label: 'Infuse Mana Dust into Plaza Wicks (1 Mana Shard)',
          description: 'Requires 1 Mana Shard. Pushes night threats clear back (-Threat, +Morale, +Respect).',
          reqItemId: 'mana_crystal',
          reqItemQty: 1,
          outcomeText:
            'Blue-gold streetlamps hummed across Plaza Mayor, turning wraiths back at the stone curb.',
          dialogueEcho: 'Look at those flames sing. Nothing creeping out of shadow likes standing in crystal light.',
          consequences: {
            trustDelta: 12,
            respectDelta: 18,
            threatDelta: -7,
            moraleDelta: 12,
            unlockSecret: true,
          },
        },
        {
          id: 'conserve_oil_lamps',
          label: 'Stretch Clean Tallow for Ward Sickrooms',
          description: 'Keep fever beds and watchtowers safely lit without scarce shards (+Morale, +Trust).',
          outcomeText:
            'Tessa trimmed every indoor wick clean so Finn’s sickroom and Dorn’s tower never sat in pitch dark.',
          dialogueEcho: 'Folks heal faster when they can see a friendly face across the cot.',
          consequences: { trustDelta: 18, respectDelta: 10, moraleDelta: 10 },
        },
      ],
    },
  ],

  garrick: [
    {
      step: 1,
      title: 'Forged Pins & Gate Hinges',
      narrativePrompt:
        'Rusted gate latches stick in wet weather. Bring Iron Ore so Garrick can file smooth replacement hinges.',
      reqType: 'item',
      reqItemId: 'iron_ore',
      reqQty: 2,
      rewardGold: 44,
      rewardSkill: 'smithing',
      rewardSkillXp: 70,
    },
    {
      step: 2,
      title: 'Disarmed Tax-Trap Chests',
      narrativePrompt:
        'Garrick keeps spare brass springs tucked behind his workbench. Probe his secret to learn whose lockboxes he disarmed.',
      reqType: 'secret',
      reqQty: 1,
      rewardGold: 46,
      rewardSkill: 'stealth',
      rewardSkillXp: 65,
    },
    {
      step: 3,
      title: 'Locks for Gates or Kitchens',
      narrativePrompt:
        'Garrick forged one final batch of tempered brass tumblers. Choose where his craftsmanship stands guard.',
      reqType: 'choice',
      reqQty: 1,
      rewardGold: 55,
      rewardSkill: 'smithing',
      rewardSkillXp: 90,
      choices: [
        {
          id: 'rig_gate_deadbolts',
          label: 'Fit Spring-Bolts onto East Gate Shutters',
          description: 'Reinforce perimeter gates against vanguard rams (+Army, +Respect).',
          outcomeText:
            'Garrick’s brass deadbolts snapped the East Gate tight enough to withstand a demon battering ram.',
          dialogueEcho: 'Try kicking that shutter down now! Even a colossus will bruise its knuckles first.',
          consequences: { trustDelta: 10, respectDelta: 16, armyDelta: 12 },
        },
        {
          id: 'quiet_pantry_locks',
          label: 'Fit Hidden Pantry Locks for Vulnerable Homes',
          description: 'Protect widows’ and bakers’ grain bins during hard nights (+Morale, +Trust, +35 Gold).',
          outcomeText:
            'With Garrick’s quiet tumblers guarding cellars and orphanages, scarcity never spilled into panic looting.',
          dialogueEcho: 'Honest craft doesn’t guard vaults—it keeps an old neighbor’s winter flour safe.',
          consequences: { trustDelta: 18, respectDelta: 12, moraleDelta: 12, rewardGold: 35 },
        },
      ],
    },
  ],
};

export function getNPCStoryArc(npcId: string): NPCStoryArcStep[] {
  return NPC_STORY_ARCS[npcId] || [];
}

function formatRequirementSummary(
  step: NPCStoryArcStep,
  player: Pick<PlayerRuntimeState, 'inventory' | 'gold' | 'skills'>,
  world: Pick<WorldRuntimeState, 'phase' | 'day'>,
  npc: NPCRuntimeState,
  npcs: NPCRuntimeState[]
): { met: boolean; summary: string; progress: string } {
  const targetNpc = step.reqTargetNpcId
    ? npcs.find((n) => n.id === step.reqTargetNpcId)
    : npc;

  if (step.minPhase && world.phase < step.minPhase) {
    return {
      met: false,
      summary: `Requires Invasion Phase ${step.minPhase}+`,
      progress: `Phase ${world.phase}/${step.minPhase}`,
    };
  }
  if (step.minTrust && npc.trust < step.minTrust) {
    return {
      met: false,
      summary: `Build ${step.minTrust}% Trust with ${npcName(npc.id)}`,
      progress: `${npc.trust}/${step.minTrust}% Trust`,
    };
  }

  switch (step.reqType) {
    case 'item': {
      const owned = step.reqItemId
        ? player.inventory.find((s) => s.id === step.reqItemId)?.qty || 0
        : 0;
      const itemName = step.reqItemId ? getItem(step.reqItemId).name : 'Item';
      return {
        met: Boolean(step.reqItemId) && owned >= step.reqQty,
        summary: `Deliver ${step.reqQty}x ${itemName}`,
        progress: `${Math.min(owned, step.reqQty)}/${step.reqQty}`,
      };
    }
    case 'gold': {
      return {
        met: player.gold >= step.reqQty,
        summary: `Contribute ${step.reqQty}g`,
        progress: `${Math.min(player.gold, step.reqQty)}/${step.reqQty}g`,
      };
    }
    case 'skill_level': {
      const skill = step.reqSkill || 'lore';
      const lvl = player.skills[skill]?.level || 1;
      return {
        met: lvl >= step.reqQty,
        summary: `Reach ${skill.charAt(0).toUpperCase() + skill.slice(1)} Lv.${step.reqQty}`,
        progress: `Lv.${lvl}/${step.reqQty}`,
      };
    }
    case 'secret': {
      const targetName = npcName(targetNpc?.id || npc.id);
      const met = Boolean(targetNpc?.secretDiscovered);
      return {
        met,
        summary: step.reqTargetNpcId
          ? `Uncover ${targetName}’s hidden secret`
          : `Probe & uncover ${targetName}’s hidden secret`,
        progress: met ? 'Secret Uncovered' : 'Not Yet Probed',
      };
    }
    case 'testimony': {
      const targetName = npcName(targetNpc?.id || npc.id);
      const met = Boolean(targetNpc?.testimonyCollected);
      return {
        met,
        summary: step.reqTargetNpcId
          ? `Record ${targetName}’s testimony`
          : `Record ${targetName}’s testimony`,
        progress: met ? 'Testimony Recorded' : 'Not Yet Recorded',
      };
    }
    case 'talk_npc': {
      const targetName = npcName(step.reqTargetNpcId);
      const met = Boolean(targetNpc && (targetNpc.talkCount >= step.reqQty || targetNpc.trust >= 35));
      return {
        met,
        summary: `Speak with ${targetName} in town`,
        progress: met ? `Spoke with ${targetName}` : `Visit ${targetName}`,
      };
    }
    case 'npc_trust': {
      const targetName = npcName(targetNpc?.id || npc.id);
      const current = targetNpc?.trust || 0;
      return {
        met: current >= step.reqQty,
        summary: `Reach ${step.reqQty}% Trust with ${targetName}`,
        progress: `${current}/${step.reqQty}%`,
      };
    }
    case 'event': {
      const ev = getTownEventForDay(world.day, world.phase);
      const allowed = step.reqEventTypes || ['market_day'];
      const met = allowed.includes(ev.type);
      const names = allowed
        .map((t) =>
          t === 'market_day'
            ? 'Market Day'
            : t === 'festival'
              ? 'Festival'
              : t === 'arcane_night'
                ? 'Leyline Night'
                : 'Demon Incursion'
        )
        .join(' or ');
      return {
        met,
        summary: `Meet during ${names}`,
        progress: met ? `Active: ${ev.title}` : `Today: ${ev.title}`,
      };
    }
    case 'phase': {
      const needed = step.minPhase || step.reqQty;
      return {
        met: world.phase >= needed,
        summary: `Reach Invasion Phase ${needed}`,
        progress: `Phase ${world.phase}/${needed}`,
      };
    }
    case 'choice': {
      const hasAnyChoice = (step.choices || []).some((c) => {
        const goldOk = !c.costGold || player.gold >= c.costGold;
        const itemOk =
          !c.reqItemId ||
          (player.inventory.find((s) => s.id === c.reqItemId)?.qty || 0) >= (c.reqItemQty || 1);
        return goldOk && itemOk;
      });
      return {
        met: hasAnyChoice,
        summary: 'Choose how to resolve this turning point',
        progress: hasAnyChoice ? 'Decision Ready' : 'Missing Choice Requirement',
      };
    }
  }
}

export function evaluateNPCStoryStep(
  npc: NPCRuntimeState,
  player: Pick<PlayerRuntimeState, 'inventory' | 'gold' | 'skills'>,
  world: Pick<WorldRuntimeState, 'phase' | 'day'>,
  npcs: NPCRuntimeState[]
): EvaluatedNPCStoryStep {
  const arc = getNPCStoryArc(npc.id);
  const totalSteps = arc.length;
  const clampedStep = totalSteps > 0 ? Math.max(0, Math.min(totalSteps, npc.questStep)) : 0;
  const completed = npc.questCompleted || (totalSteps > 0 && clampedStep >= totalSteps);
  const currentStep = !completed && totalSteps > 0 ? arc[clampedStep] : null;

  const choicesMap = npc.questChoices || {};
  const recordedChoices: RecordedNPCStoryChoice[] = [];
  for (const stepDef of arc) {
    const chosenId = choicesMap[String(stepDef.step)];
    if (!chosenId || !stepDef.choices) continue;
    const foundChoice = stepDef.choices.find((c) => c.id === chosenId);
    if (foundChoice) {
      recordedChoices.push({
        step: stepDef.step,
        stepTitle: stepDef.title,
        choiceId: foundChoice.id,
        choiceLabel: foundChoice.label,
        outcomeText: foundChoice.outcomeText,
        dialogueEcho: foundChoice.dialogueEcho,
      });
    }
  }

  const latestRecorded = recordedChoices[recordedChoices.length - 1] || null;
  const outcomeText = npc.questOutcome || latestRecorded?.outcomeText || null;
  const dialogueEcho = latestRecorded?.dialogueEcho || currentStep?.dialogueEcho || null;

  if (!currentStep) {
    return {
      arc,
      totalSteps,
      currentStepIndex: totalSteps,
      currentStep: null,
      completed,
      requirementMet: false,
      requirementSummary: completed ? 'Story Arc Complete' : 'No Story Arc',
      progressLabel: completed ? `${totalSteps}/${totalSteps} Steps` : '0/0',
      choices: [],
      recordedChoices,
      outcomeText,
      dialogueEcho,
    };
  }

  const req = formatRequirementSummary(currentStep, player, world, npc, npcs);
  const evaluatedChoices: EvaluatedNPCStoryChoice[] = (currentStep.choices || []).map((c) => {
    const ownedItem = c.reqItemId
      ? player.inventory.find((s) => s.id === c.reqItemId)?.qty || 0
      : 0;
    const neededItem = c.reqItemQty || 1;
    const goldOk = !c.costGold || player.gold >= c.costGold;
    const itemOk = !c.reqItemId || ownedItem >= neededItem;
    let unavailableReason: string | undefined;
    if (!itemOk && c.reqItemId) {
      unavailableReason = `Need ${neededItem}x ${getItem(c.reqItemId).name}`;
    } else if (!goldOk && c.costGold) {
      unavailableReason = `Need ${c.costGold}g`;
    }
    return {
      ...c,
      available: req.met && goldOk && itemOk,
      unavailableReason,
    };
  });

  const anyChoiceAvailable =
    evaluatedChoices.length === 0 || evaluatedChoices.some((c) => c.available);

  return {
    arc,
    totalSteps,
    currentStepIndex: clampedStep,
    currentStep,
    completed: false,
    requirementMet: npc.status !== 'dead' && req.met && anyChoiceAvailable,
    requirementSummary: req.summary,
    progressLabel: req.progress,
    choices: evaluatedChoices,
    recordedChoices,
    outcomeText,
    dialogueEcho,
  };
}
