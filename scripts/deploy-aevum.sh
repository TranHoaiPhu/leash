#!/usr/bin/env bash
# Deploys Leash to QDay Aevum Testnet using DEPLOYER_PRIVATE_KEY from .env (never printed).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.foundry/bin:$PATH"
set -a; source .env; set +a
: "${DEPLOYER_PRIVATE_KEY:?set DEPLOYER_PRIVATE_KEY in .env (npm -w agent run keygen DEPLOYER_PRIVATE_KEY)}"
RPC=${RPC_URL:-https://rpc-test.qday.info}
ADDR=$(cast wallet address --private-key "$DEPLOYER_PRIVATE_KEY")
BAL=$(cast balance "$ADDR" --rpc-url "$RPC")
echo "Deployer $ADDR  balance $(cast from-wei "$BAL") tQDAY"
if [ "$BAL" = "0" ]; then
  echo "No tQDAY for gas. Claim at https://faucet.qday.info/en for $ADDR, then re-run."; exit 1
fi
mkdir -p deployments
cd contracts
TOKEN=0x456569838f1d43009A91ebA4263147Afd7233483 forge script script/Deploy.s.sol \
  --rpc-url "$RPC" --private-key "$DEPLOYER_PRIVATE_KEY" --broadcast --slow \
  --verify --verifier blockscout --verifier-url https://explorer-test.qday.info/api/ \
  || echo "⚠️  forge exited non-zero (often just source verification). Check deployments/44005.json; re-verify with scripts/verify-aevum.sh"
cd .. && node scripts/export-abi.mjs
echo "Saved deployments/44005.json"
