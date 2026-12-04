// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {InvoiceBook} from "../src/InvoiceBook.sol";
import {MandateVault} from "../src/MandateVault.sol";

/// Usage:
///   Aevum:  TOKEN=0x456569838f1d43009A91ebA4263147Afd7233483 forge script script/Deploy.s.sol \
///             --rpc-url aevum --private-key $DEPLOYER_PRIVATE_KEY --broadcast --legacy
///   Local:  forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --private-key <anvil key> --broadcast
///           (TOKEN unset => a MockUSD8 is deployed; only allowed when chainid != 44005)
contract Deploy is Script {
    address constant AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    function run() external {
        address token = vm.envOr("TOKEN", address(0));
        vm.startBroadcast();
        address deployer = msg.sender;
        if (block.chainid == 44005) {
            require(token == AEVUM_TUSD8, "Aevum deploy must use official tUSD8");
        } else if (token == address(0)) {
            token = address(new MockUSD8());
        }
        PayeeRegistry registry = new PayeeRegistry(deployer);
        InvoiceBook book = new InvoiceBook(IERC20(token), registry, deployer);
        MandateVault vault = new MandateVault(IERC20(token), registry, book);
        book.setTrustedPayer(address(vault), true);
        vm.stopBroadcast();

        console2.log("TOKEN", token);
        console2.log("REGISTRY", address(registry));
        console2.log("INVOICE_BOOK", address(book));
        console2.log("VAULT", address(vault));

        string memory k = "deploy";
        vm.serializeUint(k, "chainId", block.chainid);
        vm.serializeUint(k, "deployedAtBlock", block.number);
        vm.serializeAddress(k, "token", token);
        vm.serializeAddress(k, "registry", address(registry));
        vm.serializeAddress(k, "invoiceBook", address(book));
        string memory json = vm.serializeAddress(k, "vault", address(vault));
        vm.writeJson(json, string.concat("../deployments/", vm.toString(block.chainid), ".json"));
    }
}
