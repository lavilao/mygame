import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROFESSIONS } from '../src/game/data/professions';
import {
  runBalanceSimulationForProfession,
  runFull365BalanceSuite,
  runMinerPhase3AbyssSealSimulation,
  runNegativeLegacyRecoverySimulation,
} from '../src/game/testing/balanceSim';

const suite = runFull365BalanceSuite(20261129);

test('idle baseline collapses across the 365-day crisis', () => {
  const idle = suite.idleBaseline;
  const end = idle.dailyMetrics[idle.dailyMetrics.length - 1];
  assert.equal(idle.victory, false);
  assert.equal(idle.endingType, 'FALLEN');
  assert.equal(idle.climaxCompleted, false);
  assert.ok(idle.starvationDays > 250, `expected >250 starvation days, got ${idle.starvationDays}`);
  assert.equal(end.foodReserves, 0);
  assert.equal(end.armySupplies, 0);
  assert.equal(end.villageMorale, 0);
  assert.equal(end.demonThreat, 100);
});

test('all 16 professions have viable, distinct 365-day survival and climax routes', () => {
  assert.equal(suite.professionReports.length, PROFESSIONS.length);

  for (const r of suite.professionReports) {
    assert.equal(r.finalDay, 365, `${r.professionId} ended early on day ${r.finalDay}`);
    assert.equal(r.victory, true, `${r.professionId} failed to win (${r.endingType})`);
    assert.equal(r.endingType, 'VICTORY_SURVIVOR', `${r.professionId} unexpected ending ${r.endingType}`);
    assert.equal(r.climaxCompleted, true, `${r.professionId} missed its War Climax`);
    assert.equal(r.starvationDays, 0, `${r.professionId} suffered ${r.starvationDays} starvation days`);
    assert.ok(r.minMorale > 0, `${r.professionId} morale hit 0`);
    assert.ok(r.minArmy > 0, `${r.professionId} army supplies hit 0`);
    assert.deepEqual(r.softlockIssues, [], `${r.professionId} had softlock issues`);

    // Verify all 4 calendar event families & all 4 invasion phases were exercised
    assert.ok(r.eventCounts.market_day > 0, `${r.professionId} had no market_day events`);
    assert.ok(r.eventCounts.festival > 0, `${r.professionId} had no festival events`);
    assert.ok(r.eventCounts.arcane_night > 0, `${r.professionId} had no arcane_night events`);
    assert.ok(r.eventCounts.demon_incursion > 0, `${r.professionId} had no demon_incursion events`);
    assert.deepEqual(
      r.phaseSnapshots.map((s) => s.phase),
      [1, 1, 2, 3, 4],
      `${r.professionId} phase snapshots mismatch`
    );
  }

  // Distinctness: combat vs civic/pacifist differentiation (no single dominant loop)
  const pacifists = suite.professionReports.filter((r) => r.demonsSlain === 0);
  const combatants = suite.professionReports.filter((r) => r.demonsSlain >= 150);
  const highThreatSurvivors = suite.professionReports.filter((r) => r.maxThreat >= 80);
  const lowThreatSuppressors = suite.professionReports.filter((r) => r.maxThreat <= 20);
  assert.ok(pacifists.length >= 4, `expected >=4 zero-kill pacifist routes, got ${pacifists.length}`);
  assert.ok(combatants.length >= 3, `expected >=3 high-combat routes, got ${combatants.length}`);
  assert.ok(highThreatSurvivors.length >= 4, 'expected non-combat routes to endure high Phase 4 threat');
  assert.ok(lowThreatSuppressors.length >= 6, 'expected frontier/arcane/civic ward routes to suppress threat');
});

test('alternative endings (Slayer, Noble Pact, Miner Phase 3 Abyss Seal) resolve cleanly', () => {
  assert.equal(suite.slayerReport.victory, true);
  assert.equal(suite.slayerReport.endingType, 'VICTORY_SLAYER');
  assert.equal(suite.slayerReport.endedEarly, true);
  assert.equal(suite.slayerReport.climaxCompleted, true);

  assert.equal(suite.pactReport.victory, false);
  assert.equal(suite.pactReport.endingType, 'PACT');
  assert.equal(suite.pactReport.endedEarly, true);
  assert.equal(suite.pactReport.finalDay, 90);

  const seal = runMinerPhase3AbyssSealSimulation();
  assert.equal(seal.phase1Ended, false, 'Abyssal Seal must not end a Phase 1 run prematurely');
  assert.equal(seal.phase3Ended, true, 'Abyssal Seal should finish in Phase 3+ at Mining Lv.4+');
  assert.equal(seal.endingType, 'VICTORY_SURVIVOR');
  assert.equal(seal.abyssSealed, true);
  assert.equal(seal.chronicleCount, 1);
});

test('non-farmer profession recovers from near-collapse 0/5/10 carried legacy state', () => {
  const recovery = runNegativeLegacyRecoverySimulation(20261129);
  const end = recovery.dailyMetrics[recovery.dailyMetrics.length - 1];
  assert.equal(recovery.finalDay, 365);
  assert.equal(recovery.victory, true);
  assert.equal(recovery.climaxCompleted, true);
  assert.ok(end.foodReserves >= 60, `expected recovered food >=60, got ${end.foodReserves}`);
  assert.ok(end.armySupplies >= 60, `expected recovered army >=60, got ${end.armySupplies}`);
  assert.ok(end.villageMorale >= 60, `expected recovered morale >=60, got ${end.villageMorale}`);
});

test('365-day simulation is repeatable for a fixed seed', () => {
  const a = runBalanceSimulationForProfession('tailor', { seed: 20261129 });
  const b = runBalanceSimulationForProfession('tailor', { seed: 20261129 });
  assert.equal(a.endingType, b.endingType);
  assert.equal(a.gold, b.gold);
  assert.equal(a.demonsSlain, b.demonsSlain);
  assert.deepEqual(a.phaseSnapshots, b.phaseSnapshots);
});
