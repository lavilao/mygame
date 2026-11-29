export interface NPCStoryArcStep {
  step: number;
  title: string;
  reqType: "item" | "gold" | "skill_level";
  reqItemId?: string;
  reqQty: number;
  rewardGold: number;
  rewardItems?: Array<{ id: string; qty: number }>;
  rewardSkillXp?: number;
}

export const NPC_STORY_ARCS: Record<string, NPCStoryArcStep[]> = {
  bob: [
    { step: 1, title: "Deliver coal", reqType: "item", reqItemId: "coal", reqQty: 1, rewardGold: 45, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 23, rewardSkillXp: 50 },
  ],
  maria: [
    { step: 1, title: "Deliver wheat", reqType: "item", reqItemId: "wheat", reqQty: 1, rewardGold: 35, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 18, rewardSkillXp: 50 },
  ],
  elara: [
    { step: 1, title: "Deliver linen_cloth", reqType: "item", reqItemId: "linen_cloth", reqQty: 1, rewardGold: 40, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 20, rewardSkillXp: 50 },
  ],
  kael: [
    { step: 1, title: "Deliver iron_ore", reqType: "item", reqItemId: "iron_ore", reqQty: 1, rewardGold: 50, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 25, rewardSkillXp: 50 },
  ],
  orin: [
    { step: 1, title: "Deliver mana_crystal", reqType: "item", reqItemId: "mana_crystal", reqQty: 1, rewardGold: 60, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 30, rewardSkillXp: 50 },
  ],
  lyra: [
    { step: 1, title: "Deliver river_fish", reqType: "item", reqItemId: "river_fish", reqQty: 1, rewardGold: 40, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 20, rewardSkillXp: 50 },
  ],
  cedric: [
    { step: 1, title: "Deliver wood_common", reqType: "item", reqItemId: "wood_common", reqQty: 1, rewardGold: 38, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 19, rewardSkillXp: 50 },
  ],
  vance: [
    { step: 1, title: "Deliver wild_herb", reqType: "item", reqItemId: "wild_herb", reqQty: 1, rewardGold: 45, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 23, rewardSkillXp: 50 },
  ],
  finn: [
    { step: 1, title: "Deliver wild_herb", reqType: "item", reqItemId: "wild_herb", reqQty: 1, rewardGold: 42, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 21, rewardSkillXp: 50 },
  ],
  nora: [
    { step: 1, title: "Deliver wheat", reqType: "item", reqItemId: "wheat", reqQty: 1, rewardGold: 36, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 18, rewardSkillXp: 50 },
  ],
  salty: [
    { step: 1, title: "Deliver river_fish", reqType: "item", reqItemId: "river_fish", reqQty: 1, rewardGold: 42, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 21, rewardSkillXp: 50 },
  ],
  seraphina: [
    { step: 1, title: "Deliver wild_herb", reqType: "item", reqItemId: "wild_herb", reqQty: 1, rewardGold: 46, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 23, rewardSkillXp: 50 },
  ],
  bram: [
    { step: 1, title: "Deliver wood_common", reqType: "item", reqItemId: "wood_common", reqQty: 1, rewardGold: 44, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 22, rewardSkillXp: 50 },
  ],
  rowan: [
    { step: 1, title: "Deliver coal", reqType: "item", reqItemId: "coal", reqQty: 1, rewardGold: 42, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 21, rewardSkillXp: 50 },
  ],
  pip: [
    { step: 1, title: "Deliver carrot", reqType: "item", reqItemId: "carrot", reqQty: 1, rewardGold: 34, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 17, rewardSkillXp: 50 },
  ],
  mira: [
    { step: 1, title: "Deliver linen_cloth", reqType: "item", reqItemId: "linen_cloth", reqQty: 1, rewardGold: 38, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 19, rewardSkillXp: 50 },
  ],
  dorn: [
    { step: 1, title: "Deliver hearth_stew", reqType: "item", reqItemId: "hearth_stew", reqQty: 1, rewardGold: 52, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 26, rewardSkillXp: 50 },
  ],
  tomas: [
    { step: 1, title: "Deliver iron_ore", reqType: "item", reqItemId: "iron_ore", reqQty: 1, rewardGold: 44, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 22, rewardSkillXp: 50 },
  ],
  lin: [
    { step: 1, title: "Deliver coal", reqType: "item", reqItemId: "coal", reqQty: 1, rewardGold: 38, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 19, rewardSkillXp: 50 },
  ],
  barnaby: [
    { step: 1, title: "Deliver wood_common", reqType: "item", reqItemId: "wood_common", reqQty: 1, rewardGold: 36, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 18, rewardSkillXp: 50 },
  ],
  ivy: [
    { step: 1, title: "Deliver potato", reqType: "item", reqItemId: "potato", reqQty: 1, rewardGold: 40, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 20, rewardSkillXp: 50 },
  ],
  corvus: [
    { step: 1, title: "Deliver river_fish", reqType: "item", reqItemId: "river_fish", reqQty: 1, rewardGold: 45, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 23, rewardSkillXp: 50 },
  ],
  tessa: [
    { step: 1, title: "Deliver coal", reqType: "item", reqItemId: "coal", reqQty: 1, rewardGold: 38, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 19, rewardSkillXp: 50 },
  ],
  garrick: [
    { step: 1, title: "Deliver iron_ore", reqType: "item", reqItemId: "iron_ore", reqQty: 1, rewardGold: 42, rewardSkillXp: 75 },
    { step: 2, title: "Follow-up: bring a Moonleaf Tonic", reqType: "item", reqItemId: "herbal_tonic", reqQty: 1, rewardGold: 21, rewardSkillXp: 50 },
  ],
};

export function getNPCStoryArc(npcId: string): NPCStoryArcStep[] {
  return NPC_STORY_ARCS[npcId] || [];
}
