#!/usr/bin/env bash
# Full end-to-end demo on a local anvil chain (Shanghai rules, like Aevum). No real funds, no accounts.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.foundry/bin:$PATH"
ANVIL_PK=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 # anvil's public test key #0
STARTED=""
if ! cast chain-id --rpc-url http://127.0.0.1:8545 >/dev/null 2>&1; then
  anvil --hardfork shanghai --silent --port 8545 & STARTED=$!
  trap '[ -n "$STARTED" ] && kill "$STARTED" 2>/dev/null || true' EXIT
  for _ in $(seq 1 50); do
    cast chain-id --rpc-url http://127.0.0.1:8545 >/dev/null 2>&1 && break
    sleep 0.2
  done
  cast chain-id --rpc-url http://127.0.0.1:8545 >/dev/null 2>&1 || { echo "anvil failed to start on :8545" >&2; exit 1; }
fi
export ENV_FILE=.env.local-demo CHAIN_ID=31337
rm -f "$ENV_FILE" && printf 'CHAIN_ID=31337\nDEPLOYER_PRIVATE_KEY=%s\n' "$ANVIL_PK" > "$ENV_FILE"
step() { printf '\n\033[1;36m━━ %s\033[0m\n' "$*"; }
step "1/7 Deploy contracts"
mkdir -p deployments
(cd contracts && forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --private-key $ANVIL_PK --broadcast >/dev/null && echo "  deployed → deployments/31337.json")
node scripts/export-abi.mjs >/dev/null
step "2/7 Seed: merchants, verifier, vault deposit, mandate, 4 invoices"
npm -s -w agent run seed
step "3/7 Agent pass: pays, escalates, refuses"
npm -s -w agent run agent -- --once
step "4/7 Agent buys a pay-per-call API (HTTP 402 → mandate payment → verified)"
npm -s -w agent run x402
step "5/7 Rogue agent tries to bypass policy — contract refuses"
npm -s -w agent run rogue
step "6/7 Owner reviews and approves the escalated payment"
npm -s -w agent run owner -- status
npm -s -w agent run owner -- approve-all
step "7/7 Owner revokes the mandate — agent stops instantly"
npm -s -w agent run owner -- revoke
npm -s -w agent run agent -- --once
npm -s -w agent run owner -- status
