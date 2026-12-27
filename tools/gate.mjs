// One-command quality gate (card-games.md §8)
import { execSync } from 'child_process';

const steps = [
  ['typecheck', 'npx tsc --noEmit'],
  ['vitest', 'npm test'],
  ['validate-data', 'npm run validate:data'],
  ['audit-cards', 'npm run audit:cards'],
  ['sim-invariants', 'npm run sim -- --games 20'],
  ['check-look', 'npm run check:look'],
  ['check-art', 'npm run check:art'],
  ['build', 'npm run build'],
];

for (const [name, cmd] of steps) {
  try {
    const out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const summary = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('>'))
      .slice(-2)
      .join(' | ');
    console.log(`[PASS] ${name.padEnd(15)} ${summary}`);
  } catch (err) {
    console.error(`[FAIL] ${name}:`);
    if (err.stdout) console.error(String(err.stdout));
    if (err.stderr) console.error(String(err.stderr));
    process.exit(1);
  }
}
console.log(`\nALL ${steps.length}/${steps.length} GATES PASSED.`);
