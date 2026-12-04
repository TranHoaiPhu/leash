#!/usr/bin/env bash
# (Re)verifies the deployed contracts' source on the Aevum Blockscout explorer.
set -euo pipefail
cd "$(dirname "$0")/../contracts"
export PATH="$HOME/.foundry/bin:$PATH"
D=../deployments/44005.json
j() { node -p "require('$D').$1"; }
OWNER=$(cast call "$(j registry)" "owner()(address)" --rpc-url https://rpc-test.qday.info)
V="--chain-id 44005 --verifier blockscout --verifier-url https://explorer-test.qday.info/api/ --watch"
forge verify-contract $V "$(j registry)" src/PayeeRegistry.sol:PayeeRegistry --constructor-args "$(cast abi-encode 'c(address)' "$OWNER")"
forge verify-contract $V "$(j invoiceBook)" src/InvoiceBook.sol:InvoiceBook --constructor-args "$(cast abi-encode 'c(address,address,address)' "$(j token)" "$(j registry)" "$OWNER")"
forge verify-contract $V "$(j vault)" src/MandateVault.sol:MandateVault --constructor-args "$(cast abi-encode 'c(address,address,address)' "$(j token)" "$(j registry)" "$(j invoiceBook)")"
