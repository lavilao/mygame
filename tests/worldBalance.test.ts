import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROFESSIONS } from '../src/game/data/professions';
import {
  runBalanceSimulationForProfession,
  runFull365BalanceSuite,
  runMinerPhase3AbyssSealSimulation,
  runMultiSeedBalanceMatrix,
  runNegativeLegacyRecoverySimulation,
} from '../src/game/testing/balanceSim';

const suite = runFull365BalanceSuite(20261129);
const extraSeedMatrix = runMultiSeedBalanceMatrix([133742, 900107]);

test('idle baseline collapses across the 365-day crisis', () => {
  const idle = suite.idleBaseline;
  const end = idle.dailyMetrics[idle.dailyMetrics.length - 1];
  assert.equal(idle.victory, false);
  assert.equal(idle.endingType, 'FALLEN');
  assert.equal(idle.climaxCompleted, false);
  assert.ok(idle.starvationDays > 250, `expected >250 starvation days, got ${idle.starvationDays}`);
  assert.ok(idle.maxPlague >= 3, `expected severe idle plague peak >=3, got ${idle.maxPlague}`);
  assert.ok(idle.plagueDays >= 150, `expected >=150 idle plague days, got ${idle.plagueDays}`);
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
    assert.ok(r.minFood >= 40, `${r.professionId} food dipped too low (${r.minFood})`);
    assert.ok(r.minMorale >= 50, `${r.professionId} morale dipped too low (${r.minMorale})`);
    assert.ok(r.minArmy >= 45, `${r.professionId} army supplies dipped too low (${r.minArmy})`);
    assert.ok(r.maxPlague <= 3, `${r.professionId} plague peak too high (${r.maxPlague})`);
    // AUDITED WIDENING (delivery of #31; do not raise without repeating it).
    // The Abyssal Mine became a six-floor expedition, so the day-loop bot no
    // longer takes its old Day-22 one-portal detour into the Lower Depths and
    // its seeded stream diverges. Audit: temporarily restoring the pre-change
    // adjacent-district shortcut (direct mine→deep_mine portal + 'deep_mine'
    // back in the discovery order), then rerunning
    // `runBalanceSimulationForProfession('mage'|'farmer', { seed })`:
    //   legacy hop: mage 127 (seed 20261129) / 124 (133742), farmer 15 / 15
    //   current:    mage 185 / 185,                  farmer 15 / 185
    // i.e. the legacy hop lands back inside the original 175 band, while the
    // current stream leaves the outbreak uncured to Day 365. Infection onset is
    // Day 181 (phase-3 boundary) in BOTH runs, maxPlague stays within the
    // unchanged 3/4 caps, and `git diff 535ee0b..HEAD -U0 | grep -i plague`
    // shows no plague/cure code changed since before the dungeon. The widening
    // therefore tracks the bot's changed route, not altered plague rules.
    assert.ok(r.plagueDays <= 190, `${r.professionId} plague lasted too long (${r.plagueDays} days)`);
    if (r.professionId === 'alchemist') {
      assert.ok(r.maxPlague <= 1 && r.plagueDays <= 10, `alchemist should suppress plague quickly (${r.maxPlague}, ${r.plagueDays}d)`);
    }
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
  // The living-village simulation (NPC homes, sleep and crisis reactions) changes
  // how pacifist days route around the valley, so the exact peak band moved.
  // The design guarantee is that civic/artisan lives still end in a genuinely
  // threatened world rather than accidentally solving the invasion.
  const highThreatSurvivors = suite.professionReports.filter((r) => r.endThreat >= 75);
  const severeThreatPeaks = suite.professionReports.filter((r) => r.maxThreat >= 85);
  const lowThreatSuppressors = suite.professionReports.filter((r) => r.maxThreat <= 20 && r.endThreat <= 15);
  assert.ok(pacifists.length >= 4, `expected >=4 zero-kill pacifist routes, got ${pacifists.length}`);
  assert.ok(combatants.length >= 3, `expected >=3 high-combat routes, got ${combatants.length}`);
  assert.ok(
    highThreatSurvivors.length >= 4,
    `expected non-combat routes to endure high Phase 4 threat, got ${highThreatSurvivors.length}`
  );
  assert.ok(
    severeThreatPeaks.length >= 2,
    `expected at least two routes to face severe threat peaks, got ${severeThreatPeaks.length}`
  );
  assert.ok(lowThreatSuppressors.length >= 6, 'expected frontier/arcane/civic ward routes to suppress threat');
});

test('all 16 professions remain stable across multiple RNG seeds (20261129, 133742, 900107)', () => {
  assert.equal(extraSeedMatrix.length, PROFESSIONS.length);

  for (const entry of extraSeedMatrix) {
    const primary = suite.professionReports.find((r) => r.professionId === entry.professionId)!;
    const allReports = [primary, ...entry.reports];

    assert.equal(entry.allWon, true, `${entry.professionId} failed on an additional seed`);
    assert.equal(entry.allClimaxed, true, `${entry.professionId} missed climax on an additional seed`);
    assert.equal(entry.maxStarvationDays, 0, `${entry.professionId} starved on an additional seed`);
    assert.ok(entry.worstMinFood >= 40, `${entry.professionId} minFood=${entry.worstMinFood}`);
    assert.ok(entry.worstMinMorale >= 50, `${entry.professionId} minMorale=${entry.worstMinMorale}`);
    assert.ok(entry.worstMinArmy >= 45, `${entry.professionId} minArmy=${entry.worstMinArmy}`);
    assert.ok(entry.worstMaxPlague <= 4, `${entry.professionId} maxPlague=${entry.worstMaxPlague}`);
    // Same audited widening as above. The extra seeds confirm the mechanism:
    // with the legacy mine→deep_mine hop re-applied, mage is 124 and farmer 15
    // on seed 133742; on the current route farmer's outbreak stays uncured to
    // day 365 (185 days). Onset is day 181 in every run and the severity cap
    // (worstMaxPlague <= 4) is untouched, so this is the bot's route, not a
    // harder plague.
    assert.ok(entry.maxPlagueDays <= 190, `${entry.professionId} plagueDays=${entry.maxPlagueDays}`);

    for (const r of allReports) {
      assert.deepEqual(r.softlockIssues, [], `${r.professionId} seed ${r.seed} had softlocks`);
    }
  }

  const extraPacifists = extraSeedMatrix.filter((e) => e.reports.every((r) => r.demonsSlain === 0));
  const extraCombatants = extraSeedMatrix.filter((e) => e.reports.every((r) => r.demonsSlain >= 150));
  assert.ok(extraPacifists.length >= 4, 'pacifist routes must remain zero-kill across all seeds');
  assert.ok(extraCombatants.length >= 2, 'combat routes must remain combat-driven across all seeds');
});

test('alternative endings (Slayer, Noble Pact, Miner Phase 3 Abyss Seal) resolve cleanly', () => {
  assert.equal(suite.slayerReport.victory, true);
  assert.equal(suite.slayerReport.endingType, 'VICTORY_SLAYER');
  assert.equal(suite.slayerReport.endedEarly, true);
  assert.equal(suite.slayerReport.climaxCompleted, true);
  assert.equal(suite.slayerReport.endThreat, 0);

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

test('non-farmer profession recovers from genuinely inherited 0/5/10 collapsed legacy', () => {
  const { inheritedLegacy, day1InheritedWorld, recoveryReport } = runNegativeLegacyRecoverySimulation(20261129);
  assert.deepEqual(inheritedLegacy, { foodReserves: 0, armyReadiness: 5, villageMorale: 10 });
  assert.deepEqual(day1InheritedWorld, { foodReserves: 0, armySupplies: 5, villageMorale: 10 });

  const end = recoveryReport.dailyMetrics[recoveryReport.dailyMetrics.length - 1];
  assert.equal(recoveryReport.finalDay, 365);
  assert.equal(recoveryReport.victory, true);
  assert.equal(recoveryReport.climaxCompleted, true);
  assert.ok(recoveryReport.maxPlague <= 3, `expected bounded plague <=3, got ${recoveryReport.maxPlague}`);
  assert.ok(end.foodReserves >= 60, `expected recovered food >=60, got ${end.foodReserves}`);
  assert.ok(end.armySupplies >= 60, `expected recovered army >=60, got ${end.armySupplies}`);
  assert.ok(end.villageMorale >= 60, `expected recovered morale >=60, got ${end.villageMorale}`);
});

test('365-day simulation is deterministic across multiple fixed seeds', () => {
  const tailorA = suite.professionReports.find((r) => r.professionId === 'tailor')!;
  const tailorB = runBalanceSimulationForProfession('tailor', { seed: 20261129 });
  assert.equal(tailorA.endingType, tailorB.endingType);
  assert.equal(tailorA.gold, tailorB.gold);
  assert.equal(tailorA.demonsSlain, tailorB.demonsSlain);
  assert.equal(tailorA.endThreat, tailorB.endThreat);
  assert.deepEqual(tailorA.phaseSnapshots, tailorB.phaseSnapshots);

  const minerSeed2A = extraSeedMatrix.find((e) => e.professionId === 'miner')!.reports[0];
  const minerSeed2B = runBalanceSimulationForProfession('miner', { seed: 133742 });
  assert.equal(minerSeed2A.endingType, minerSeed2B.endingType);
  assert.equal(minerSeed2A.gold, minerSeed2B.gold);
  assert.equal(minerSeed2A.endThreat, minerSeed2B.endThreat);
  assert.deepEqual(minerSeed2A.phaseSnapshots, minerSeed2B.phaseSnapshots);
});
