# SubnetPulse

**2026 Bittensor Global Hackathon entry — Track 2: Tools and Infrastructure**
(monitoring & analytics: subnet health, emissions, rankings, consensus anomalies).
Submission deadline 2027-01-19 23:59 UTC+8 (HackQuest).

**Live demo:** https://qinglongghw.github.io/bittensor-subnetpulse/ · **Demo video:** `demo.mp4` · **Pitch:** `docs/pitch.md`

## Problem
Subnet operators, miners and validators can see raw metagraph tables, but not
quick answers: *Is this subnet healthy? Are emissions concentrating? Which
miners are about to be deregistered? Which validators disagree with consensus?*

## What it does
Paste/import a metagraph JSON export (Taostats metagraph shape, or generic
aliases) and SubnetPulse computes, fully client-side / zero-dependency:

- **Health score 0–100** with a transparent breakdown (validator trust 25%,
  consensus 20%, incentive spread 20%, active miners 15%, stake spread 10%,
  safety 10%)
- **Concentration metrics**: miner-incentive HHI, stake HHI, top-miner share
- **Anomaly detection**: low validator trust, low consensus, zero-reward
  miners, incentive/stake concentration, deregistration risk (`in_danger`)
- **Deregistration watchlist**: lowest-incentive non-immune miners
- **Snapshot diff**: joined/left UIDs and biggest incentive/emission moves
  between two metagraph exports
- **Markdown report export** for sharing in subnet channels

No API key, no wallet, no cost. Your data never leaves the browser/CLI.

## Run it
```bash
node test/analyze.test.mjs                       # ALL TESTS PASSED
node src/cli.js samples/sample-metagraph.json --netuid 1
node src/cli.js samples/sample-metagraph.json later.json   # + snapshot diff
python3 -m http.server 8000                      # then open /public/
```
Node 18+, zero dependencies.

## Roadmap
- Direct Taostats API / Subtensor RPC fetch by netuid (optional user key)
- Alert webhooks (Telegram/Discord) on new anomalies
- Historical health-score charts across tempos

## Pitch (short)
SubnetPulse turns a raw Bittensor metagraph into a one-glance health score,
concentration metrics and an anomaly/deregistration watchlist — the monitoring
layer subnet teams currently build by hand in spreadsheets.
