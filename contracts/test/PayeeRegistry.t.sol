// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {LeashBase} from "./LeashBase.t.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";

contract PayeeRegistryTest is LeashBase {
    function test_RegisterAndConfirm() public view {
        (bool matches, bool verified, string memory name) = registry.confirm(acmeId, acme);
        assertTrue(matches);
        assertTrue(verified);
        assertEq(name, "Acme Cloud Ltd");
        (matches,,) = registry.confirm(acmeId, shady);
        assertFalse(matches);
        assertEq(registry.handleOf(acme), acmeId);
    }

    function test_RejectsBadHandles() public {
        string[6] memory bad = ["ab", "Acme", "acme cloud", "-acme", "acme-", unicode"аcme"];
        for (uint256 i; i < bad.length; ++i) {
            vm.prank(makeAddr(bad[i]));
            vm.expectRevert(PayeeRegistry.InvalidHandle.selector);
            registry.register(bad[i], "x", "");
        }
    }

    function test_HandleTakenAndOneHandlePerWallet() public {
        vm.prank(bob);
        vm.expectRevert(PayeeRegistry.HandleTaken.selector);
        registry.register("acme-cloud", "Impostor", "");
        vm.prank(acme);
        vm.expectRevert(PayeeRegistry.WalletAlreadyRegistered.selector);
        registry.register("acme-two", "Acme 2", "");
    }

    function test_OnlyVerifierCanVerify() public {
        vm.prank(bob);
        vm.expectRevert(PayeeRegistry.NotVerifier.selector);
        registry.setVerified(shadyId, true);
        vm.prank(admin);
        registry.setVerifier(bob, true);
        vm.prank(bob);
        registry.setVerified(shadyId, true);
        assertTrue(registry.isVerified(shadyId));
    }
}
