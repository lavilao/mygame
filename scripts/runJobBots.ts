import { runAllJobBots } from '../src/game/testing/jobBots';

const suite = runAllJobBots();

console.log('\n=== WALLS OF HOPE · AUTOMATED 16-LIFE BOT AUDIT ===\n');

for (const w of suite.worldChecks) {
  console.log(`[${w.passed ? 'PASS' : 'FAIL'}] ${w.name} — ${w.details}`);
}
console.log(`[${suite.legacyCheck.passed ? 'PASS' : 'FAIL'}] ${suite.legacyCheck.name} — ${suite.legacyCheck.details}`);
for (const c of suite.legacyContinuity) {
  console.log(`[${c.passed ? 'PASS' : 'FAIL'}] ${c.name} — ${c.details}`);
}
for (const c of suite.professionChecks) {
  console.log(`[${c.passed ? 'PASS' : 'FAIL'}] ${c.name} — ${c.details}`);
}
for (const c of suite.campaignProgressionChecks) {
  console.log(`[${c.passed ? 'PASS' : 'FAIL'}] ${c.name} — ${c.details}`);
}

console.log('\n--- Job Bot Simulation Reports (All 16 Professions) ---');
for (const r of suite.jobReports) {
  const tag = r.passed ? 'PASS' : 'FAIL';
  console.log(
    `[${tag}] ${r.professionName.padEnd(11)} | Day ${String(r.endDay).padEnd(2)} | PLv ${r.playerLevel} | ${r.primarySkill.padEnd(11)} Lv.${r.primarySkillLevel} | Gold ${String(r.gold).padStart(3)}g | Kills ${r.demonsSlain} | Zones ${r.zonesVisited.length} | ${r.durationMs}ms`
  );
  if (!r.passed) {
    for (const f of r.failures) {
      console.log(`       -> ERROR: ${f}`);
    }
  }
}

const passedJobs = suite.jobReports.filter((r) => r.passed).length;
console.log(
  `\nSummary: ${passedJobs}/${suite.jobReports.length} jobs passed · Total runtime: ${suite.totalDurationMs}ms\n`
);

if (!suite.passed) {
  process.exit(1);
}
