import assert from 'node:assert/strict';
import test from 'node:test';
import { getBestiaryDef } from '../src/game/data/bestiary';
import { computeSquadCombatModifiers, getMaxSquadSize } from '../src/game/data/soldierSquad';
import { GameEngine } from '../src/game/engine/GameEngine';
import { resetLegacy } from '../src/game/systems/legacy';

function installMemoryStorage(): void {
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
  installMemoryStorage();
  resetLegacy();
  return new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
}

const SOLDIER_LOOK = {
  name: 'Vanguard Kaelen',
  skinColor: '#f1c27d',
  hairColor: '#1e293b',
  hairStyle: 'short' as const,
  cloakColor: '#b91c1c',
};

test('Soldier starts with a tactical squad while Hero stays solo', () => {
  const hero = makeEngine();
  hero.startNewRun('hero', SOLDIER_LOOK);
  assert.equal(hero.world.soldierSquad, undefined);
  assert.equal(hero.recruitSquadMember('pikeman').ok, false);
  assert.equal(hero.setSoldierFormation('wedge').ok, false);
  assert.equal(hero.issueSoldierOrder('hold_perimeter').ok, false);

  const soldier = makeEngine();
  soldier.startNewRun('soldier', SOLDIER_LOOK);
  assert.ok(soldier.world.soldierSquad);
  assert.equal(soldier.world.soldierSquad!.members.length, 1);
  assert.equal(soldier.world.soldierSquad!.members[0].name, 'Corp. Hal');
  assert.equal(soldier.world.soldierSquad!.formation, 'phalanx');
  assert.equal(soldier.world.soldierSquad!.readiness, 100);
});

test('Squad recruitment enforces Combat-level slot caps and grants NPC veteran discount', () => {
  const engine = makeEngine();
  engine.startNewRun('soldier', SOLDIER_LOOK);
  engine.player.gold = 300;

  assert.equal(getMaxSquadSize(1), 2);
  const firstRecruit = engine.recruitSquadMember('shieldbearer');
  assert.equal(firstRecruit.ok, true);
  assert.equal(engine.world.soldierSquad!.members.length, 2);

  // Lv.1 Combat caps squad at 2 members
  const capBlocked = engine.recruitSquadMember('scout');
  assert.equal(capBlocked.ok, false);

  // Reaching Combat Lv.2 unlocks slot 3; drafting trusted NPC costs 18g less
  engine.player.skills.combat.level = 2;
  assert.equal(getMaxSquadSize(2), 3);
  const finn = engine.npcs.find((n) => n.id === 'finn')!;
  finn.trust = 55;
  const goldBeforeDraft = engine.player.gold;
  const draftRes = engine.recruitSquadMember('medic', 'finn');
  assert.equal(draftRes.ok, true);
  assert.equal(goldBeforeDraft - engine.player.gold, 52 - 18);
  assert.equal(engine.world.soldierSquad!.members[2].sourceNpcId, 'finn');
});

test('Formations meaningfully change ATK, DEF, Trauma mitigation, and Wedge vs Phalanx combat output', () => {
  const engine = makeEngine();
  engine.startNewRun('soldier', SOLDIER_LOOK);
  engine.player.gold = 200;
  engine.recruitSquadMember('shieldbearer');

  const phalanxMods = computeSquadCombatModifiers(engine.world.soldierSquad, 1);
  assert.equal(engine.setSoldierFormation('wedge').ok, true);
  const wedgeMods = computeSquadCombatModifiers(engine.world.soldierSquad, 1);
  assert.equal(engine.setSoldierFormation('skirmish').ok, true);
  const skirmishMods = computeSquadCombatModifiers(engine.world.soldierSquad, 1);

  assert.ok(phalanxMods.defBonus > wedgeMods.defBonus);
  assert.ok(phalanxMods.traumaMitigation > wedgeMods.traumaMitigation);
  assert.ok(wedgeMods.atkBonus > phalanxMods.atkBonus);
  assert.ok(wedgeMods.bossDmgMult > 1);
  assert.ok(skirmishMods.speedMult > phalanxMods.speedMult);
  assert.ok(skirmishMods.supportIntervalSec < phalanxMods.supportIntervalSec);

  // Verify melee damage in Wedge beats Phalanx on a mini-boss in real engine combat
  engine.player.zone = 'forest';
  engine.enemies = [];
  engine.spawnMonsterFromDef(getBestiaryDef('corrupted_treant'), 'forest', engine.player.x + 1, engine.player.y);
  engine.player.facing = 'right';
  const boss = engine.enemies[0];
  const hpStart = boss.hp;

  engine.setSoldierFormation('phalanx');
  engine.performPrimaryAction();
  const phalanxDamage = hpStart - boss.hp;

  boss.hp = hpStart;
  engine.player.stamina = engine.player.maxStamina;
  engine.setSoldierFormation('wedge');
  engine.performPrimaryAction();
  const wedgeDamage = hpStart - boss.hp;

  assert.ok(wedgeDamage > phalanxDamage, `Expected Wedge dmg (${wedgeDamage}) > Phalanx dmg (${phalanxDamage})`);
});

test('Daily tactical orders modify world metrics and enforce 1-per-day limit', () => {
  const engine = makeEngine();
  engine.startNewRun('soldier', SOLDIER_LOOK);
  engine.player.gold = 200;
  engine.recruitSquadMember('scout');
  engine.world.armySupplies = 50;
  engine.world.demonThreat = 40;
  engine.world.foodReserves = 30;
  engine.player.trauma = 20;

  const sortie = engine.issueSoldierOrder('sortie_sweep');
  assert.equal(sortie.ok, true);
  assert.equal(engine.world.demonThreat, 34);
  assert.equal(engine.world.armySupplies, 46);
  assert.equal(engine.player.trauma, 25);

  // Second order on the same day must be blocked
  const second = engine.issueSoldierOrder('hold_perimeter');
  assert.equal(second.ok, false);

  // Next day resets order availability; Drill & Stand-Down heals Trauma and restores readiness
  engine.world.day += 1;
  engine.world.soldierSquad!.readiness = 50;
  const standDown = engine.issueSoldierOrder('rest_rotate');
  assert.equal(standDown.ok, true);
  assert.equal(engine.player.trauma, 11);
  assert.equal(engine.world.soldierSquad!.readiness, 100);
});

test('Squad fires autonomous support bolts in combat and persists across save/load', () => {
  const engine = makeEngine();
  engine.startNewRun('soldier', SOLDIER_LOOK);
  engine.player.gold = 120;
  engine.recruitSquadMember('scout');
  engine.setSoldierFormation('skirmish');
  engine.issueSoldierOrder('hold_perimeter');

  engine.player.zone = 'forest';
  // Use a walkable forest tile: the Soldier now starts in the Garrison Barracks,
  // whose starting coordinates are not valid Old Forest terrain.
  engine.player.x = 10;
  engine.player.y = 12;
  engine.enemies = [];
  engine.spawnMonsterFromDef(getBestiaryDef('imp'), 'forest', engine.player.x + 3.5, engine.player.y);
  const imp = engine.enemies[0];
  const hpBefore = imp.hp;

  // Step simulation enough for autonomous squad bolt to fire and travel 3.5 tiles
  for (let i = 0; i < 20; i++) {
    engine.stepSimulation(0.05);
  }
  assert.ok(imp.hp < hpBefore, `Expected autonomous squad bolt to damage nearby imp (${imp.hp} < ${hpBefore})`);

  // Save and reload in a fresh GameEngine instance
  engine.saveActiveRun();
  const reloaded = new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
  assert.equal(reloaded.loadSavedRun(), true);
  assert.ok(reloaded.world.soldierSquad);
  assert.equal(reloaded.world.soldierSquad!.members.length, 2);
  assert.equal(reloaded.world.soldierSquad!.formation, 'skirmish');
  assert.equal(reloaded.world.soldierSquad!.lastOrderId, 'hold_perimeter');
  assert.equal(reloaded.issueSoldierOrder('supply_convoy').ok, false);
});
