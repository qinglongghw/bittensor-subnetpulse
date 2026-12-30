// SubnetPulse core analyzer — zero dependencies, works in Node and browser.
// Input: array of neuron rows (Taostats metagraph shape or generic aliases),
// or { neurons: [...] } / { data: [...] }.
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const pick = (o, keys, d = 0) => { for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null) return o[k]; return d; };

export function normalize(rows) {
  const arr = Array.isArray(rows) ? rows : (rows?.neurons || rows?.data || rows?.metagraph || []);
  if (!Array.isArray(arr)) throw new Error('Expected an array of neurons or {neurons:[...]}');
  return arr.map((r, i) => ({
    uid: Math.trunc(num(pick(r, ['uid', 'UID'], i), i)),
    hotkey: String(pick(r, ['hotkey', 'hotkey_ss58'], '')?.ss58 || pick(r, ['hotkey', 'hotkey_ss58'], '') || ''),
    validator: Boolean(pick(r, ['validator_permit', 'validator', 'is_validator'], false)),
    stake: num(pick(r, ['total_alpha_stake', 'alpha_stake', 'stake', 'total_stake'])),
    trust: num(pick(r, ['trust', 'validator_trust', 'vtrust'])),
    consensus: num(pick(r, ['consensus'])),
    incentive: num(pick(r, ['incentive'])),
    dividends: num(pick(r, ['dividends'])),
    emission: num(pick(r, ['emission', 'daily_reward', 'daily_mining_alpha'])),
    inDanger: Boolean(pick(r, ['in_danger', 'inDanger'], false)),
    immune: Boolean(pick(r, ['is_immunity_period', 'is_immune', 'immune'], false)),
    lastUpdate: pick(r, ['last_update', 'lastUpdate'], null),
  }));
}

const sum = a => a.reduce((s, x) => s + x, 0);
const avg = a => a.length ? sum(a) / a.length : 0;
function hhi(values) { // Herfindahl concentration 0..1
  const t = sum(values); if (!t) return 0;
  return sum(values.map(v => (v / t) ** 2));
}
const clamp01 = v => Math.max(0, Math.min(1, v));

export function analyze(input, { netuid = null } = {}) {
  const neurons = normalize(input);
  if (!neurons.length) throw new Error('No neurons in input');
  const validators = neurons.filter(n => n.validator);
  const miners = neurons.filter(n => !n.validator);
  const totalEmission = sum(neurons.map(n => n.emission));
  const totalStake = sum(neurons.map(n => n.stake));
  const minerIncentiveHHI = hhi(miners.map(n => n.incentive));
  const stakeHHI = hhi(neurons.map(n => n.stake));
  const topMiner = [...miners].sort((a, b) => b.incentive - a.incentive)[0] || null;
  const topMinerShare = topMiner && sum(miners.map(n => n.incentive)) > 0
    ? topMiner.incentive / sum(miners.map(n => n.incentive)) : 0;

  const anomalies = [];
  for (const n of neurons) {
    if (n.inDanger && !n.immune) anomalies.push({ uid: n.uid, type: 'deregistration-risk', detail: `UID ${n.uid} flagged in_danger and not immune` });
    if (!n.validator && !n.immune && n.incentive === 0 && n.emission === 0) anomalies.push({ uid: n.uid, type: 'zero-reward-miner', detail: `Miner UID ${n.uid} earns zero incentive/emission` });
    if (n.validator && n.trust > 0 && n.trust < 0.5) anomalies.push({ uid: n.uid, type: 'low-validator-trust', detail: `Validator UID ${n.uid} trust ${n.trust.toFixed(3)} < 0.5` });
    if (n.consensus > 0 && n.consensus < 0.3) anomalies.push({ uid: n.uid, type: 'low-consensus', detail: `UID ${n.uid} consensus ${n.consensus.toFixed(3)} < 0.3` });
  }
  if (topMinerShare > 0.25) anomalies.push({ uid: topMiner.uid, type: 'incentive-concentration', detail: `Top miner UID ${topMiner.uid} takes ${(topMinerShare * 100).toFixed(1)}% of miner incentive` });
  if (stakeHHI > 0.25) anomalies.push({ uid: null, type: 'stake-concentration', detail: `Stake HHI ${stakeHHI.toFixed(3)} > 0.25 (highly concentrated)` });

  // Health score: transparent weighted components, each 0..1
  const components = {
    validatorTrust: clamp01(avg(validators.map(n => n.trust)) || 0),
    consensus: clamp01(avg(neurons.map(n => n.consensus)) || 0),
    incentiveSpread: clamp01(1 - minerIncentiveHHI),
    stakeSpread: clamp01(1 - stakeHHI),
    activeMiners: miners.length ? clamp01(miners.filter(n => n.incentive > 0).length / miners.length) : 0,
    safety: clamp01(1 - neurons.filter(n => n.inDanger && !n.immune).length / neurons.length),
  };
  const weights = { validatorTrust: .25, consensus: .2, incentiveSpread: .2, stakeSpread: .1, activeMiners: .15, safety: .1 };
  const healthScore = Math.round(100 * sum(Object.entries(weights).map(([k, w]) => components[k] * w)));

  const deregRisk = [...miners].filter(n => !n.immune)
    .sort((a, b) => a.incentive - b.incentive).slice(0, 10)
    .map(n => ({ uid: n.uid, incentive: n.incentive, emission: n.emission, inDanger: n.inDanger }));

  return {
    netuid, neuronCount: neurons.length, validatorCount: validators.length, minerCount: miners.length,
    totalEmission, totalStake, minerIncentiveHHI, stakeHHI, topMinerShare,
    avgValidatorTrust: avg(validators.map(n => n.trust)), avgConsensus: avg(neurons.map(n => n.consensus)),
    healthScore, components, anomalies, deregRisk,
    topMiners: [...miners].sort((a, b) => b.incentive - a.incentive).slice(0, 10),
    topValidators: [...validators].sort((a, b) => b.dividends - a.dividends).slice(0, 10),
  };
}

export function diffSnapshots(beforeInput, afterInput) {
  const b = new Map(normalize(beforeInput).map(n => [n.uid, n]));
  const a = new Map(normalize(afterInput).map(n => [n.uid, n]));
  const joined = [...a.keys()].filter(u => !b.has(u));
  const left = [...b.keys()].filter(u => !a.has(u));
  const changed = [];
  for (const [uid, n] of a) if (b.has(uid)) {
    const o = b.get(uid), dIncentive = n.incentive - o.incentive, dEmission = n.emission - o.emission;
    if (Math.abs(dIncentive) > 1e-9 || Math.abs(dEmission) > 1e-9) changed.push({ uid, dIncentive, dEmission });
  }
  changed.sort((x, y) => Math.abs(y.dIncentive) - Math.abs(x.dIncentive));
  return { joined, left, changed: changed.slice(0, 20) };
}

export function toMarkdown(r) {
  const pct = v => `${(v * 100).toFixed(1)}%`;
  return `# SubnetPulse report${r.netuid != null ? ` — netuid ${r.netuid}` : ''}

- Health score: **${r.healthScore}/100**
- Neurons: ${r.neuronCount} (${r.validatorCount} validators, ${r.minerCount} miners)
- Total emission (input units): ${r.totalEmission.toFixed(4)} · Total stake: ${r.totalStake.toFixed(2)}
- Avg validator trust: ${r.avgValidatorTrust.toFixed(3)} · Avg consensus: ${r.avgConsensus.toFixed(3)}
- Miner incentive HHI: ${r.minerIncentiveHHI.toFixed(3)} · Stake HHI: ${r.stakeHHI.toFixed(3)} · Top miner share: ${pct(r.topMinerShare)}

## Anomalies (${r.anomalies.length})
${r.anomalies.length ? r.anomalies.map(a => `- [${a.type}] ${a.detail}`).join('\n') : '- None detected'}

## Deregistration watchlist (lowest-incentive non-immune miners)
${r.deregRisk.map(n => `- UID ${n.uid}: incentive ${n.incentive.toFixed(4)}, emission ${n.emission.toFixed(4)}${n.inDanger ? ' ⚠ in_danger' : ''}`).join('\n') || '- None'}
`;
}
