import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROFESSIONS } from '../src/game/data/professions';
import {
  PROFESSION_ACT_GOALS,
  getNpcActGuidance,
} from '../src/game/data/professionActGoals';
import { GameEngine } from '../src/game/engine/GameEngine';
import { loadLegacy, resetLegacy } from '../src/game/systems/legacy';
import type { CharacterAppearance, InvasionPhase, ProfessionId } from '../src/game/types';

function installMemoryStorageIfMissing() {
  if (typeof globalThis.localStorage !== 'undefined') return;
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeEngine(): GameEngine {
  installMemoryStorageIfMissing();
  return new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
}

function appearance(name: string): CharacterAppearance {
  return {
    name,
    skinColor: '#f1c27d',
    hairColor: '#1e293b',
    hairStyle: 'short',
    cloakColor: '#0ea5e9',
  };
}

function setDayAndPhase(engine: GameEngine, day: number, phase: InvasionPhase) {
  engine.world.day = day;
  engine.world.phase = phase;
}

function bumpAllSkills(engine: GameEngine, level: number) {
  engine.player.level = Math.max(engine.player.level, level);
  for (const key of Object.keys(engine.player.skills) as (keyof typeof engine.player.skills)[]) {
    engine.player.skills[key].level = Math.max(engine.player.skills[key].level, level);
  }
}

function fulfillAct1(engine: GameEngine, id: ProfessionId) {
  switch (id) {
    case 'hero':
      engine.world.discoveredZones = ['plaza', 'forest'];
      engine.world.demonsSlainThisRun = 3;
      engine.player.skills.combat.level = 2;
      break;
    case 'blacksmith':
      engine.world.forgedItemsThisRun = ['garrison_fittings'];
      engine.player.skills.smithing.level = 2;
      engine.npcs.find((n) => n.id === 'bob')!.trust = 26;
      break;
    case 'farmer':
      engine.world.cropsHarvestedThisRun = 2;
      engine.world.goodsShippedThisRun = 1;
      break;
    case 'mage':
      engine.player.discoveredSpells = ['Fire Spark', 'Arcane Bolt'];
      engine.player.skills.arcana.level = 2;
      break;
    case 'cultivator':
      engine.player.qiStage = 2;
      engine.player.skills.cultivation.level = 2;
      break;
    case 'merchant':
      engine.world.marketTradesThisRun = 2;
      engine.player.skills.commerce.level = 2;
      break;
    case 'rogue':
      engine.world.secretsFound = ['s1', 's2', 's3'];
      engine.player.skills.stealth.level = 2;
      break;
    case 'alchemist':
      engine.world.potionsBrewedThisRun = ['herbal_tonic'];
      engine.player.skills.alchemy.level = 2;
      break;
    case 'cook':
      engine.world.cookedDishes = ['hearth_stew'];
      engine.player.skills.cooking.level = 2;
      break;
    case 'tailor':
      engine.world.outfitsSewnThisRun = ['guard_uniform'];
      engine.player.skills.tailoring.level = 2;
      break;
    case 'fisher':
      engine.world.fishCaughtThisRun = 3;
      engine.player.skills.fishing.level = 2;
      break;
    case 'lumberjack':
      engine.world.treesFelledThisRun = 3;
      engine.player.skills.woodcutting.level = 2;
      break;
    case 'miner':
      engine.world.oresMinedThisRun = 3;
      engine.player.skills.mining.level = 2;
      break;
    case 'bard':
      engine.world.songsPerformed = 1;
      engine.world.testimoniesCollected = ['bob', 'mara', 'orin'];
      break;
    case 'noble':
      engine.world.decreesResolved = 1;
      engine.world.villageMorale = 60;
      engine.player.skills.politics.level = 2;
      break;
    case 'soldier':
      engine.world.demonsSlainThisRun = 2;
      engine.player.skills.combat.level = 2;
      break;
  }
}

function fulfillAct2(engine: GameEngine, id: ProfessionId) {
  switch (id) {
    case 'hero':
      engine.world.armySupplies = 75;
      engine.player.skills.combat.level = 4;
      engine.world.demonsSlainThisRun = 10;
      break;
    case 'blacksmith':
      engine.player.skills.smithing.level = 3;
      engine.world.forgedItemsThisRun = ['garrison_fittings', 'steel_blade'];
      engine.world.goodsShippedThisRun = 1;
      break;
    case 'farmer':
      engine.player.skills.farming.level = 3;
      engine.world.foodReserves = 80;
      break;
    case 'mage':
      engine.player.discoveredSpells = ['Fire Spark', 'Arcane Bolt', 'Bastion Heal'];
      engine.player.skills.arcana.level = 3;
      engine.world.demonsSlainThisRun = 3;
      break;
    case 'cultivator':
      engine.player.qiStage = 4;
      engine.world.demonsSlainThisRun = 3;
      break;
    case 'merchant':
      engine.player.skills.commerce.level = 3;
      engine.player.gold = 300;
      engine.world.marketTradesThisRun = 4;
      break;
    case 'rogue':
      engine.world.discoveredZones = ['plaza', 'forest'];
      engine.player.skills.stealth.level = 3;
      engine.world.secretsFound = ['s1', 's2', 's3', 's4'];
      engine.world.demonsSlainThisRun = 2;
      break;
    case 'alchemist':
      engine.player.skills.alchemy.level = 3;
      engine.world.patientsHealed = 1;
      break;
    case 'cook':
      engine.player.skills.cooking.level = 3;
      engine.world.cookedDishes = ['hearth_stew', 'root_stew'];
      engine.world.foodReserves = 70;
      engine.world.villageMorale = 70;
      break;
    case 'tailor':
      engine.player.skills.tailoring.level = 3;
      engine.world.outfitsSewnThisRun = ['guard_uniform', 'demon_disguise'];
      engine.world.armySupplies = 65;
      break;
    case 'fisher':
      engine.player.skills.fishing.level = 3;
      engine.world.fishCaughtThisRun = 8;
      break;
    case 'lumberjack':
      engine.player.skills.woodcutting.level = 3;
      engine.addItem('spirit_wood', 1);
      break;
    case 'miner':
      engine.player.skills.mining.level = 3;
      engine.addItem('abyssal_ore', 1);
      break;
    case 'bard':
      engine.player.skills.lore.level = 3;
      engine.world.songsPerformed = 3;
      engine.world.testimoniesCollected = ['bob', 'mara', 'orin'];
      break;
    case 'noble':
      engine.world.decreesResolved = 3;
      engine.player.skills.politics.level = 3;
      break;
    case 'soldier':
      engine.world.demonsSlainThisRun = 4;
      engine.player.skills.combat.level = 3;
      engine.player.trauma = 10;
      break;
  }
}

function fulfillAct3(engine: GameEngine, id: ProfessionId) {
  switch (id) {
    case 'hero':
      engine.world.demonKingDefeated = true;
      break;
    case 'blacksmith':
      engine.player.skills.smithing.level = 4;
      engine.world.forgedItemsThisRun = ['garrison_fittings', 'steel_blade', 'ultima_esperanza'];
      break;
    case 'farmer':
      engine.world.harvestedDemonRootThisRun = true;
      engine.world.foodReserves = 85;
      engine.player.skills.farming.level = 4;
      break;
    case 'mage':
      engine.player.discoveredSpells = ['Fire Spark', 'Arcane Bolt', 'Bastion Heal', 'Chrono Seal'];
      engine.player.skills.arcana.level = 4;
      break;
    case 'cultivator':
      engine.player.qiStage = 7;
      engine.world.demonsSlainThisRun = 5;
      break;
    case 'merchant':
      engine.player.gold = 1100;
      engine.player.skills.commerce.level = 4;
      break;
    case 'rogue':
      engine.world.secretsFound = ['s1', 's2', 's3', 's4'];
      engine.world.demonsSlainThisRun = 4;
      engine.player.skills.stealth.level = 4;
      break;
    case 'alchemist':
      engine.world.potionsBrewedThisRun = ['herbal_tonic', 'plague_panacea'];
      engine.world.patientsHealed = 2;
      engine.player.skills.alchemy.level = 4;
      break;
    case 'cook':
      engine.world.cookedDishes = ['hearth_stew', 'root_stew', 'war_feast'];
      engine.player.skills.cooking.level = 4;
      break;
    case 'tailor':
      engine.world.mantleWovenThisRun = true;
      engine.player.skills.tailoring.level = 4;
      break;
    case 'fisher':
      engine.world.fishRelicFoundThisRun = true;
      break;
    case 'lumberjack':
      engine.world.forestPactMadeThisRun = true;
      engine.player.skills.woodcutting.level = 4;
      break;
    case 'miner':
      engine.legacy.abyssSealed = true;
      engine.player.skills.mining.level = 4;
      break;
    case 'bard':
      engine.world.chronicleWritten = 'raw_truth';
      engine.player.skills.lore.level = 4;
      break;
    case 'noble':
      engine.world.villageMorale = 70;
      engine.world.armySupplies = 70;
      break;
    case 'soldier':
      engine.world.armySupplies = 75;
      engine.world.demonsSlainThisRun = 6;
      engine.player.skills.combat.level = 4;
      engine.player.trauma = 10;
      break;
  }
}

test('reaching day/phase and skill thresholds alone does not complete any unmet profession act goal', () => {
  for (const prof of PROFESSIONS) {
    resetLegacy();
    const engine = makeEngine();
    engine.startNewRun(prof.id, appearance(`GateCheck_${prof.id}`));

    // Remove starter items so inventory checks cannot accidentally fire for crafts
    engine.player.inventory = [];
    // Clear starting townsfolk plague for alchemist zero-plague secondary branch without panacea
    bumpAllSkills(engine, 5);

    const checkpoints: Array<{ day: number; phase: InvasionPhase }> = [
      { day: 91, phase: 2 },
      { day: 181, phase: 3 },
      { day: 271, phase: 4 },
      { day: 365, phase: 4 },
    ];

    for (const cp of checkpoints) {
      setDayAndPhase(engine, cp.day, cp.phase);
      engine.syncActGoals(true);
      const prog = engine.getActProgression();
      assert.equal(
        engine.world.completedActGoals.length,
        0,
        `${prof.id} falsely completed act goals on Day ${cp.day} Phase ${cp.phase}: ${engine.world.completedActGoals.join(',')}`
      );
      assert.equal(
        prog.completedCount,
        0,
        `${prof.id} progression reported ${prog.completedCount} complete without profession actions`
      );
      assert.equal(prog.goals[0].status, 'active');
      assert.equal(prog.goals[1].status, 'locked');
      assert.equal(prog.goals[2].status, 'locked');
    }
  }
  resetLegacy();
});

test('all 16 professions enforce sequential Act I -> II -> III prerequisites and separate phase gates', () => {
  for (const prof of PROFESSIONS) {
    const defs = PROFESSION_ACT_GOALS[prof.id];
    assert.equal(defs.length, 3);
    assert.equal(defs[0].act, 1);
    assert.equal(defs[0].minPhase, 1);
    assert.equal(defs[1].act, 2);
    assert.equal(defs[1].minPhase, 2);
    assert.equal(defs[1].requiresGoalId, defs[0].id);
    assert.equal(defs[2].act, 3);
    assert.equal(defs[2].minPhase, prof.id === 'miner' ? 3 : 4);
    assert.equal(defs[2].requiresGoalId, defs[1].id);

    resetLegacy();
    const fresh = makeEngine();
    fresh.startNewRun(prof.id, appearance(`Order_${prof.id}`));
    fulfillAct1(fresh, prof.id);
    fulfillAct2(fresh, prof.id);
    fresh.syncActGoals(true);
    let prog = fresh.getActProgression();
    assert.equal(prog.completedCount, 1, `${prof.id} should complete Act I in Phase 1`);
    assert.equal(prog.goals[0].completed, true);
    assert.equal(prog.goals[1].completed, false, `${prof.id} Act II must wait for Phase 2`);
    assert.equal(prog.goals[1].status, 'awaiting_phase');
    assert.equal(prog.goals[2].status, 'locked');

    // Advance to Phase 2 -> Act II completes; Act III stays waiting for its minPhase
    setDayAndPhase(fresh, 91, 2);
    fulfillAct3(fresh, prof.id);
    fresh.syncActGoals(true);
    prog = fresh.getActProgression();
    assert.equal(prog.completedCount, 2, `${prof.id} should complete Act II in Phase 2`);
    assert.equal(prog.goals[1].completed, true);
    assert.equal(prog.goals[2].completed, false, `${prof.id} Act III must respect its minPhase gate`);
    assert.equal(prog.goals[2].status, 'awaiting_phase');

    // Advance to Act III minPhase (Phase 3 for miner, Phase 4 for others) -> Act III completes
    const act3Def = PROFESSION_ACT_GOALS[prof.id][2];
    const act3Day = act3Def.minPhase === 3 ? 181 : 271;
    setDayAndPhase(fresh, act3Day, act3Def.minPhase);
    fresh.syncActGoals(true);
    prog = fresh.getActProgression();
    assert.equal(prog.completedCount, 3, `${prof.id} should finish all 3 Acts once unlocked & fulfilled`);
    assert.equal(fresh.world.completedActGoals.length, 3);
  }

  // Disjoint prerequisite lock check: fulfilling Act II/III conditions in Phase 4 without Act I keeps Act II & III locked
  const disjointChecks: Array<{ id: ProfessionId; setup: (e: GameEngine) => void }> = [
    {
      id: 'hero',
      setup: (e) => {
        e.world.discoveredZones = ['plaza']; // missing 'forest' for Act I
        e.world.armySupplies = 85;
        e.player.skills.combat.level = 6;
        e.world.demonsSlainThisRun = 20;
        e.world.demonKingDefeated = true;
      },
    },
    {
      id: 'farmer',
      setup: (e) => {
        e.world.cropsHarvestedThisRun = 4;
        e.world.goodsShippedThisRun = 0; // missing shipment for Act I
        e.player.skills.farming.level = 4;
        e.world.foodReserves = 90;
        e.world.harvestedDemonRootThisRun = true;
      },
    },
    {
      id: 'noble',
      setup: (e) => {
        e.world.decreesResolved = 0; // missing decrees for Act I & II
        e.player.skills.politics.level = 4;
        e.world.villageMorale = 80;
        e.world.armySupplies = 80;
        e.world.nobleBribedThisRun = true;
      },
    },
  ];

  for (const check of disjointChecks) {
    resetLegacy();
    const eng = makeEngine();
    eng.startNewRun(check.id, appearance(`Lock_${check.id}`));
    setDayAndPhase(eng, 275, 4);
    check.setup(eng);
    eng.syncActGoals(true);
    const prog = eng.getActProgression();
    assert.equal(prog.completedCount, 0, `${check.id} must not complete Act II/III while Act I is incomplete`);
    assert.equal(prog.goals[1].status, 'locked');
    assert.equal(prog.goals[2].status, 'locked');
  }

  resetLegacy();
});

test('goals advance via normal GameEngine gameplay actions across craft, farm, trade, social, and arcane systems', () => {
  // Blacksmith real forging & smithy shipping
  resetLegacy();
  const smith = makeEngine();
  smith.startNewRun('blacksmith', appearance('RealSmith'));
  smith.grantQuestXp(300, 'Smithy Trials');
  smith.grantSkillXp('smithing', 300);
  smith.npcs.find((n) => n.id === 'bob')!.trust = 30;
  smith.addItem('iron_ore', 8);
  smith.addItem('coal', 8);
  smith.addItem('demon_ichor', 3);
  smith.addItem('abyssal_ore', 2);
  smith.addItem('mana_crystal', 2);
  assert.equal(smith.completeForgeRecipe('steel_blade', 85).outId, 'steel_blade');
  assert.equal(smith.world.completedActGoals.includes('blacksmith_act1'), true);
  setDayAndPhase(smith, 95, 2);
  assert.equal(smith.smeltGarrisonFittings().ok, true);
  assert.equal(smith.world.completedActGoals.includes('blacksmith_act2'), true);
  setDayAndPhase(smith, 275, 4);
  assert.equal(smith.completeForgeRecipe('ultima_esperanza', 92).outId, 'ultima_esperanza');
  assert.equal(smith.world.completedActGoals.includes('blacksmith_act3'), true);

  // Farmer real plot harvesting & shipping bin
  resetLegacy();
  const farmer = makeEngine();
  farmer.startNewRun('farmer', appearance('RealFarmer'));
  farmer.grantQuestXp(300, 'Harvest Trials');
  farmer.grantSkillXp('farming', 300);
  farmer.player.zone = 'farm';
  for (const n of farmer.npcs) n.zone = 'plaza';
  for (const p of farmer.crops) {
    p.stage = 3;
    p.cropType = 'wheat';
  }
  farmer.player.x = farmer.crops[0].x;
  farmer.player.y = farmer.crops[0].y;
  farmer.performPrimaryAction();
  farmer.player.x = farmer.crops[1].x;
  farmer.player.y = farmer.crops[1].y;
  farmer.performPrimaryAction();
  assert.ok(farmer.deliverFarmAndForgeGoods().delivered > 0);
  assert.equal(farmer.world.completedActGoals.includes('farmer_act1'), true);
  setDayAndPhase(farmer, 95, 2);
  farmer.world.foodReserves = 80;
  farmer.syncActGoals(true);
  assert.equal(farmer.world.completedActGoals.includes('farmer_act2'), true);
  setDayAndPhase(farmer, 275, 4);
  const rootPlot = farmer.crops[2];
  rootPlot.cropType = 'demon_root';
  rootPlot.stage = 3;
  farmer.player.x = rootPlot.x;
  farmer.player.y = rootPlot.y;
  farmer.performPrimaryAction();
  assert.equal(farmer.world.completedActGoals.includes('farmer_act3'), true);

  // Alchemist real brewing & healing
  resetLegacy();
  const alch = makeEngine();
  alch.startNewRun('alchemist', appearance('RealAlch'));
  alch.grantQuestXp(300, 'Lab Trials');
  alch.grantSkillXp('alchemy', 300);
  alch.addItem('wild_herb', 6);
  alch.addItem('demon_ichor', 2);
  assert.equal(alch.brewAlchemyRecipe('herbal_tonic').ok, true);
  assert.equal(alch.world.completedActGoals.includes('alchemist_act1'), true);
  setDayAndPhase(alch, 95, 2);
  alch.npcs.find((n) => n.id === 'bob')!.status = 'sick';
  assert.equal(alch.cureOrTreatNpc('bob').ok, true);
  assert.equal(alch.world.completedActGoals.includes('alchemist_act2'), true);
  setDayAndPhase(alch, 275, 4);
  assert.equal(alch.brewAlchemyRecipe('plague_panacea').ok, true);
  assert.equal(alch.world.completedActGoals.includes('alchemist_act3'), true);

  // Merchant real market trading
  resetLegacy();
  const merch = makeEngine();
  merch.startNewRun('merchant', appearance('RealMerchant'));
  merch.grantQuestXp(300, 'Guild Charter');
  merch.grantSkillXp('commerce', 300);
  merch.player.gold = 350;
  assert.equal(merch.buyMarketItem('wheat', 2), true);
  assert.equal(merch.sellMarketItem('wheat').ok, true);
  assert.equal(merch.world.completedActGoals.includes('merchant_act1'), true);
  setDayAndPhase(merch, 95, 2);
  assert.equal(merch.buyMarketItem('wheat', 2), true);
  assert.equal(merch.sellMarketItem('wheat').ok, true);
  assert.equal(merch.world.completedActGoals.includes('merchant_act2'), true);
  setDayAndPhase(merch, 275, 4);
  merch.player.gold = 1100;
  merch.syncActGoals(true);
  assert.equal(merch.world.completedActGoals.includes('merchant_act3'), true);

  // Mage real rune synthesis
  resetLegacy();
  const mage = makeEngine();
  mage.startNewRun('mage', appearance('RealMage'));
  mage.grantQuestXp(300, 'Tower Studies');
  mage.grantSkillXp('arcana', 300);
  mage.addItem('mana_crystal', 4);
  assert.equal(mage.synthesizeRuneSpell(['Fire', 'Air']).ok, true);
  assert.equal(mage.world.completedActGoals.includes('mage_act1'), true);
  setDayAndPhase(mage, 95, 2);
  assert.equal(mage.synthesizeRuneSpell(['Earth', 'Life']).ok, true);
  mage.world.demonsSlainThisRun = 3;
  mage.syncActGoals(true);
  assert.equal(mage.world.completedActGoals.includes('mage_act2'), true);
  setDayAndPhase(mage, 275, 4);
  assert.equal(mage.synthesizeRuneSpell(['Time', 'Death']).ok, true);
  assert.equal(mage.world.completedActGoals.includes('mage_act3'), true);

  resetLegacy();
});

test('act goal progress and completed counts survive save/load and legacy run transitions', () => {
  resetLegacy();
  const first = makeEngine();
  first.startNewRun('farmer', appearance('SaveFarmer'));
  first.player.zone = 'farm';
  for (const n of first.npcs) n.zone = 'plaza';
  first.crops[0].stage = 3;
  first.crops[0].cropType = 'wheat';
  first.player.x = first.crops[0].x;
  first.player.y = first.crops[0].y;
  first.performPrimaryAction();
  first.crops[1].stage = 3;
  first.crops[1].cropType = 'carrot';
  first.player.x = first.crops[1].x;
  first.player.y = first.crops[1].y;
  first.performPrimaryAction();
  assert.ok(first.deliverFarmAndForgeGoods().delivered > 0);
  assert.deepEqual(first.world.completedActGoals, ['farmer_act1']);
  assert.equal(first.world.cropsHarvestedThisRun, 2);

  first.saveActiveRun();

  const reloaded = makeEngine();
  assert.equal(reloaded.loadSavedRun(), true);
  assert.deepEqual(reloaded.world.completedActGoals, ['farmer_act1']);
  assert.equal(reloaded.world.cropsHarvestedThisRun, 2);
  assert.ok((reloaded.world.goodsShippedThisRun ?? 0) >= 1);

  // Mentor guidance updates dynamically and Climax synergy grants Act bonus
  const maraGuidance = getNpcActGuidance('farmer', reloaded.getActProgression(), 'mara');
  assert.ok(maraGuidance && maraGuidance.includes('Phase 2'), `expected Mara Phase 2 guidance, got ${maraGuidance}`);

  reloaded.grantQuestXp(300, 'Master Harvest');
  reloaded.grantSkillXp('farming', 300);
  setDayAndPhase(reloaded, 95, 2);
  reloaded.world.foodReserves = 85;
  reloaded.syncActGoals(true);
  setDayAndPhase(reloaded, 275, 4);
  for (const n of reloaded.npcs) n.zone = 'plaza';
  reloaded.player.zone = 'farm';
  reloaded.crops[2].cropType = 'demon_root';
  reloaded.crops[2].stage = 3;
  reloaded.player.x = reloaded.crops[2].x;
  reloaded.player.y = reloaded.crops[2].y;
  reloaded.performPrimaryAction();
  assert.equal(reloaded.world.completedActGoals.length, 3);

  reloaded.world.villageMorale = 75;
  reloaded.world.armySupplies = 70;
  const climaxRes = reloaded.attemptJobClimax();
  assert.equal(climaxRes.ok, true, `expected farmer climax ok: ${climaxRes.message}`);

  reloaded.commitVictoryLegacy('VICTORY_SURVIVOR', 'Fed the garrison through all three Acts.');
  const leg = loadLegacy();
  assert.equal(leg.records[0].actGoalsCompleted, 3);
  resetLegacy();
});
