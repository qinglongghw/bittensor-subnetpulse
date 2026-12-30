import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { analyze, diffSnapshots, toMarkdown, normalize } from '../src/analyze.js';
const sample = JSON.parse(readFileSync(new URL('../samples/sample-metagraph.json', import.meta.url)));
const r = analyze(sample, { netuid: 1 });
assert.equal(r.neuronCount, 13); assert.equal(r.validatorCount, 3); assert.equal(r.minerCount, 10);
assert.ok(r.healthScore > 0 && r.healthScore <= 100, 'health in range');
assert.ok(r.anomalies.some(a => a.type === 'low-validator-trust'));
assert.ok(r.anomalies.some(a => a.type === 'incentive-concentration'));
assert.ok(r.anomalies.some(a => a.type === 'deregistration-risk'));
assert.ok(r.anomalies.some(a => a.type === 'zero-reward-miner'));
assert.equal(r.deregRisk[0].incentive, 0);
assert.ok(toMarkdown(r).includes('Health score'));
// aliases / wrapper shapes
assert.equal(normalize({ data: [{ uid: 5, validator: true, stake: 10 }] })[0].validator, true);
assert.throws(() => analyze([]));
// diff
const later = sample.filter(n => n.uid !== 11).map(n => n.uid === 3 ? { ...n, incentive: 0.4 } : n);
later.push({ uid: 99, validator_permit: false, incentive: 0.01, emission: 0.5 });
const d = diffSnapshots(sample, later);
assert.deepEqual(d.joined, [99]); assert.deepEqual(d.left, [11]);
assert.ok(d.changed[0].uid === 3);
console.log('ALL TESTS PASSED', { healthScore: r.healthScore, anomalies: r.anomalies.length });
