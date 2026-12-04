#!/usr/bin/env bash
# Starts anvil (Shanghai rules), deploys, seeds the demo scenario, runs one agent pass and the
# x402 call, then leaves anvil running so you can open the web app (VITE_CHAIN_ID=31337).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.foundry/bin:$PATH"
ANVIL_PK=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 # anvil's public test key #0
pkill -f "anvil --hardfork shanghai --silent --port 8545" 2>/dev/null || true
sleep 1
nohup anvil --hardfork shanghai --silent --port 8545 >/tmp/leash-anvil.log 2>&1 &
sleep 2
export ENV_FILE=.env.local-demo CHAIN_ID=31337
printf 'CHAIN_ID=31337\nDEPLOYER_PRIVATE_KEY=%s\n' "$ANVIL_PK" > "$ENV_FILE"
mkdir -p deployments
(cd contracts && forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --private-key $ANVIL_PK --broadcast >/dev/null 2>&1)
node scripts/export-abi.mjs >/dev/null
npm -s -w agent run seed
npm -s -w agent run agent -- --once
npm -s -w agent run x402
echo
echo "Anvil is running on :8545. Start the UI with:  VITE_CHAIN_ID=31337 npm -w web run dev"
echo "Import anvil key #0 into MetaMask to act as the owner (local only)."
