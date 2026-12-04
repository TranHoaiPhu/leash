// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {InvoiceBook} from "../src/InvoiceBook.sol";
import {MandateVault} from "../src/MandateVault.sol";

abstract contract LeashBase is Test {
    MockUSD8 usd;
    PayeeRegistry registry;
    InvoiceBook book;
    MandateVault vault;

    address admin = makeAddr("admin");
    address alice = makeAddr("alice"); // business owner
    address agent = makeAddr("agent"); // AI agent session key
    address acme = makeAddr("acme"); // verified merchant
    address shady = makeAddr("shady"); // unverified merchant
    address bob = makeAddr("bob");

    bytes32 acmeId;
    bytes32 shadyId;

    uint128 constant USD = 1e6;

    function setUp() public virtual {
        vm.warp(1_760_000_000);
        usd = new MockUSD8();
        registry = new PayeeRegistry(admin);
        book = new InvoiceBook(usd, registry, admin);
        vault = new MandateVault(usd, registry, book);
        vm.prank(admin);
        book.setTrustedPayer(address(vault), true);

        vm.prank(acme);
        acmeId = registry.register("acme-cloud", "Acme Cloud Ltd", "ipfs://acme");
        vm.prank(admin);
        registry.setVerified(acmeId, true);
        vm.prank(shady);
        shadyId = registry.register("acme-cl0ud", "Acme Cloud (totally real)", "");

        usd.mint(alice, 1_000 * USD);
        vm.startPrank(alice);
        usd.approve(address(vault), type(uint256).max);
        vault.deposit(500 * USD);
        vm.stopPrank();
    }

    function _params() internal view returns (MandateVault.MandateParams memory p) {
        p = MandateVault.MandateParams({
            agent: agent,
            perTxCap: 100 * USD,
            periodBudget: 150 * USD,
            periodLength: 1 days,
            expiresAt: uint64(block.timestamp + 7 days),
            approvalThreshold: 50 * USD,
            verifiedPayeesOnly: true,
            label: "SaaS bill-pay agent"
        });
    }

    function _mandate() internal returns (uint256 id) {
        bytes32[] memory none = new bytes32[](0);
        vm.prank(alice);
        id = vault.createMandate(_params(), none);
    }

    function _invoice(address merchant, uint128 amount) internal returns (uint256 id) {
        vm.prank(merchant);
        id = book.createInvoice(alice, amount, uint64(block.timestamp + 30 days), "October hosting");
    }
}
