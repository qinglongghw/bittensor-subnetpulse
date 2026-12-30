#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { analyze, diffSnapshots, toMarkdown } from './analyze.js';
const [file, second] = process.argv.slice(2);
if (!file) { console.error('Usage: node src/cli.js <metagraph.json> [later-metagraph.json] [--netuid N]'); process.exit(1); }
const ni = process.argv.indexOf('--netuid');
const netuid = ni > -1 ? Number(process.argv[ni + 1]) : null;
const data = JSON.parse(readFileSync(file, 'utf8'));
console.log(toMarkdown(analyze(data, { netuid })));
if (second && !second.startsWith('--')) {
  const d = diffSnapshots(data, JSON.parse(readFileSync(second, 'utf8')));
  console.log(`\n## Snapshot diff\n- Joined UIDs: ${d.joined.join(', ') || 'none'}\n- Left UIDs: ${d.left.join(', ') || 'none'}\n- Biggest incentive moves: ${d.changed.slice(0, 5).map(c => `UID ${c.uid} ${c.dIncentive >= 0 ? '+' : ''}${c.dIncentive.toFixed(4)}`).join('; ') || 'none'}`);
}
