// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {LeashBase} from "./LeashBase.t.sol";
import {MandateVault} from "../src/MandateVault.sol";
import {InvoiceBook} from "../src/InvoiceBook.sol";

contract MandateVaultTest is LeashBase {
    // ------------------------------------------------------------ funds

    function test_DepositWithdraw() public {
        assertEq(vault.balanceOf(alice), 500 * USD);
        vm.prank(alice);
        vault.withdraw(100 * USD);
        assertEq(vault.balanceOf(alice), 400 * USD);
        vm.prank(alice);
        vm.expectRevert(MandateVault.InsufficientBalance.selector);
        vault.withdraw(401 * USD);
    }

    // ------------------------------------------------------------ mandate creation

    function test_CreateMandateValidation() public {
        bytes32[] memory none = new bytes32[](0);
        MandateVault.MandateParams memory p = _params();
        p.agent = alice; // owner cannot be own agent
        vm.prank(alice);
        vm.expectRevert(MandateVault.InvalidMandate.selector);
        vault.createMandate(p, none);

        p = _params();
        p.approvalThreshold = p.perTxCap + 1;
        vm.prank(alice);
        vm.expectRevert(MandateVault.InvalidMandate.selector);
        vault.createMandate(p, none);

        p = _params();
        p.expiresAt = uint64(block.timestamp + 91 days);
        vm.prank(alice);
        vm.expectRevert(MandateVault.InvalidMandate.selector);
        vault.createMandate(p, none);

        p = _params();
        p.periodBudget = p.perTxCap - 1;
        vm.prank(alice);
        vm.expectRevert(MandateVault.InvalidMandate.selector);
        vault.createMandate(p, none);

        bytes32[] memory unknown = new bytes32[](1);
        unknown[0] = keccak256("nobody");
        vm.prank(alice);
        vm.expectRevert(MandateVault.UnknownPayee.selector);
        vault.createMandate(_params(), unknown);
    }

    // ------------------------------------------------------------ happy path

    function test_AgentPaysInvoiceUnderThreshold() public {
        uint256 m = _mandate();
        uint256 inv = _invoice(acme, 30 * USD);
        vm.prank(agent);
        (bool executed, uint256 req) = vault.agentPayInvoice(m, inv, acmeId, keccak256("inv-1"));
        assertTrue(executed);
        assertEq(req, 0);
        assertEq(usd.balanceOf(acme), 30 * USD);
        assertEq(vault.balanceOf(alice), 470 * USD);
        assertEq(vault.remainingBudget(m), 120 * USD);
        assertEq(uint8(book.getInvoice(inv).status), uint8(InvoiceBook.Status.Paid));
        assertEq(book.getInvoice(inv).paidBy, alice);
        assertEq(usd.allowance(address(vault), address(book)), 0);
    }

    function test_AgentDirectPay() public {
        uint256 m = _mandate();
        vm.prank(agent);
        (bool executed,) = vault.agentPay(m, acmeId, 2 * USD, keccak256("api-call-1"), "GPU minutes");
        assertTrue(executed);
        assertEq(usd.balanceOf(acme), 2 * USD);
    }

    // ------------------------------------------------------------ guardrails

    function test_OnlyAgentCanSpend() public {
        uint256 m = _mandate();
        uint256 inv = _invoice(acme, 10 * USD);
        vm.prank(bob);
        vm.expectRevert(MandateVault.NotAgent.selector);
        vault.agentPayInvoice(m, inv, acmeId, keccak256("x"));
        vm.prank(alice); // even the owner must use approve flow, not the agent path
        vm.expectRevert(MandateVault.NotAgent.selector);
        vault.agentPayInvoice(m, inv, acmeId, keccak256("x"));
    }

    function test_ConfirmationOfPayeeMismatch() public {
        uint256 m = _mandate();
        // look-alike merchant bills alice; agent's address book says it is paying acme-cloud
        uint256 inv = _invoice(shady, 10 * USD);
        vm.prank(agent);
        vm.expectRevert(MandateVault.PayeeMismatch.selector);
        vault.agentPayInvoice(m, inv, acmeId, keccak256("x"));
    }

    function test_UnverifiedPayeeBlocked() public {
        uint256 m = _mandate();
        uint256 inv = _invoice(shady, 10 * USD);
        vm.prank(agent);
        vm.expectRevert(MandateVault.PayeeNotVerified.selector);
        vault.agentPayInvoice(m, inv, shadyId, keccak256("x"));
    }

    function test_AllowlistEnforced() public {
        vm.prank(admin);
        registry.setVerified(shadyId, true);
        bytes32[] memory only = new bytes32[](1);
        only[0] = acmeId;
        vm.prank(alice);
        uint256 m = vault.createMandate(_params(), only);
        assertTrue(vault.payeeAllowed(m, acmeId));
        vm.prank(agent);
        vm.expectRevert(MandateVault.PayeeNotAllowed.selector);
        vault.agentPay(m, shadyId, 1 * USD, keccak256("x"), "");
        vm.prank(agent);
        vault.agentPay(m, acmeId, 1 * USD, keccak256("y"), "");
    }

    function test_PerTxCapIsHard() public {
        uint256 m = _mandate();
        uint256 inv = _invoice(acme, 101 * USD);
        vm.prank(agent);
        vm.expectRevert(MandateVault.OverPerTxCap.selector);
        vault.agentPayInvoice(m, inv, acmeId, keccak256("x"));
    }

    function test_IdempotentRef() public {
        uint256 m = _mandate();
        vm.startPrank(agent);
        vault.agentPay(m, acmeId, 1 * USD, keccak256("same"), "");
        vm.expectRevert(MandateVault.RefAlreadyUsed.selector);
        vault.agentPay(m, acmeId, 1 * USD, keccak256("same"), "");
        vm.stopPrank();
        assertEq(usd.balanceOf(acme), 1 * USD);
    }

    function test_InvoiceCannotBePaidTwice() public {
        uint256 m = _mandate();
        uint256 inv = _invoice(acme, 10 * USD);
        vm.startPrank(agent);
        vault.agentPayInvoice(m, inv, acmeId, keccak256("a"));
        vm.expectRevert(MandateVault.InvoiceNotOpen.selector);
        vault.agentPayInvoice(m, inv, acmeId, keccak256("b"));
        vm.stopPrank();
    }

    function test_InvoiceForSomeoneElse() public {
        uint256 m = _mandate();
        vm.prank(acme);
        uint256 inv = book.createInvoice(bob, 10 * USD, 0, "bob's bill");
        vm.prank(agent);
        vm.expectRevert(MandateVault.InvoiceNotForOwner.selector);
        vault.agentPayInvoice(m, inv, acmeId, keccak256("a"));
    }

    function test_RevokeIsInstant() public {
        uint256 m = _mandate();
        vm.prank(bob);
        vm.expectRevert(MandateVault.NotOwner.selector);
        vault.revokeMandate(m);
        vm.prank(alice);
        vault.revokeMandate(m);
        assertFalse(vault.isActive(m));
        vm.prank(agent);
        vm.expectRevert(MandateVault.MandateRevokedErr.selector);
        vault.agentPay(m, acmeId, 1 * USD, keccak256("x"), "");
    }

    function test_Expiry() public {
        uint256 m = _mandate();
        vm.warp(block.timestamp + 7 days);
        vm.prank(agent);
        vm.expectRevert(MandateVault.MandateExpired.selector);
        vault.agentPay(m, acmeId, 1 * USD, keccak256("x"), "");
    }

    function test_FreezeAllAgents() public {
        uint256 m1 = _mandate();
        uint256 m2 = _mandate();
        vm.prank(alice);
        vault.setFrozen(true);
        assertFalse(vault.isActive(m1));
        vm.startPrank(agent);
        vm.expectRevert(MandateVault.OwnerFrozen.selector);
        vault.agentPay(m1, acmeId, 1 * USD, keccak256("x"), "");
        vm.expectRevert(MandateVault.OwnerFrozen.selector);
        vault.agentPay(m2, acmeId, 1 * USD, keccak256("x"), "");
        vm.stopPrank();
        vm.prank(alice);
        vault.setFrozen(false);
        vm.prank(agent);
        vault.agentPay(m1, acmeId, 1 * USD, keccak256("x"), "");
    }

    function test_InsufficientVaultBalance() public {
        uint256 m = _mandate();
        vm.prank(alice);
        vault.withdraw(495 * USD);
        vm.prank(agent);
        vm.expectRevert(MandateVault.InsufficientBalance.selector);
        vault.agentPay(m, acmeId, 10 * USD, keccak256("x"), "");
    }

    // ------------------------------------------------------------ human approval

    function test_OverThresholdEscalatesThenApprove() public {
        uint256 m = _mandate();
        uint256 inv = _invoice(acme, 80 * USD);
        vm.prank(agent);
        (bool executed, uint256 req) = vault.agentPayInvoice(m, inv, acmeId, keccak256("big"));
        assertFalse(executed);
        assertEq(req, 1);
        assertEq(usd.balanceOf(acme), 0);
        assertEq(vault.balanceOf(alice), 420 * USD);
        assertEq(vault.reservedOf(alice), 80 * USD);

        vm.prank(alice);
        vm.expectRevert(MandateVault.InsufficientBalance.selector); // reserved funds can't be withdrawn
        vault.withdraw(421 * USD);

        vm.prank(bob);
        vm.expectRevert(MandateVault.NotOwner.selector);
        vault.approveRequest(req);

        vm.prank(alice);
        vault.approveRequest(req);
        assertEq(usd.balanceOf(acme), 80 * USD);
        assertEq(vault.reservedOf(alice), 0);
        assertEq(uint8(vault.getRequest(req).status), uint8(MandateVault.RequestStatus.Approved));
        assertEq(vault.getMandate(m).totalSpent, 80 * USD);

        vm.prank(alice);
        vm.expectRevert(MandateVault.RequestNotPending.selector);
        vault.approveRequest(req);
    }

    function test_RejectRefunds() public {
        uint256 m = _mandate();
        uint256 inv = _invoice(acme, 80 * USD);
        vm.prank(agent);
        (, uint256 req) = vault.agentPayInvoice(m, inv, acmeId, keccak256("big"));
        vm.prank(alice);
        vault.rejectRequest(req);
        assertEq(vault.balanceOf(alice), 500 * USD);
        assertEq(vault.reservedOf(alice), 0);
        assertEq(uint8(book.getInvoice(inv).status), uint8(InvoiceBook.Status.Open));
    }

    function test_ApproveFailsIfMerchantCancelled() public {
        uint256 m = _mandate();
        uint256 inv = _invoice(acme, 80 * USD);
        vm.prank(agent);
        (, uint256 req) = vault.agentPayInvoice(m, inv, acmeId, keccak256("big"));
        vm.prank(acme);
        book.cancel(inv);
        vm.prank(alice);
        vm.expectRevert(InvoiceBook.NotOpen.selector);
        vault.approveRequest(req);
        vm.prank(alice);
        vault.rejectRequest(req);
        assertEq(vault.balanceOf(alice), 500 * USD);
    }

    function test_BudgetOverflowEscalatesAndRollsOver() public {
        uint256 m = _mandate();
        vm.startPrank(agent);
        for (uint256 i; i < 3; ++i) {
            (bool ok,) = vault.agentPay(m, acmeId, 50 * USD, keccak256(abi.encode(i)), "");
            assertTrue(ok);
        }
        assertEq(vault.remainingBudget(m), 0);
        (bool executed, uint256 req) = vault.agentPay(m, acmeId, 10 * USD, keccak256("4"), "");
        assertFalse(executed);
        assertEq(uint8(vault.getRequest(req).reason), uint8(MandateVault.EscalationReason.OverPeriodBudget));
        vm.stopPrank();

        vm.warp(block.timestamp + 1 days);
        assertEq(vault.remainingBudget(m), 150 * USD);
        vm.prank(agent);
        (executed,) = vault.agentPay(m, acmeId, 10 * USD, keccak256("5"), "");
        assertTrue(executed);
    }

    function test_PendingQueueIsBounded() public {
        uint256 m = _mandate();
        vm.startPrank(agent);
        for (uint256 i; i < 5; ++i) {
            vault.agentPay(m, acmeId, 60 * USD, keccak256(abi.encode(i)), "");
        }
        vm.expectRevert(MandateVault.TooManyPending.selector);
        vault.agentPay(m, acmeId, 60 * USD, keccak256("6"), "");
        vm.stopPrank();
    }

    // ------------------------------------------------------------ fuzz

    /// Without owner approval the agent can never move more than periodBudget within one period,
    /// and never more than perTxCap in one call.
    function testFuzz_AutonomousSpendBounded(uint128[8] memory amounts) public {
        uint256 m = _mandate();
        uint256 autoSpent;
        vm.startPrank(agent);
        for (uint256 i; i < amounts.length; ++i) {
            uint128 a = uint128(bound(amounts[i], 1, 120 * USD));
            try vault.agentPay(m, acmeId, a, keccak256(abi.encode(i)), "") returns (bool executed, uint256) {
                if (executed) {
                    autoSpent += a;
                    assertLe(a, 50 * USD);
                }
            } catch (bytes memory err) {
                bytes4 sel = bytes4(err);
                if (sel == MandateVault.OverPerTxCap.selector) {
                    assertGt(a, 100 * USD);
                } else {
                    assertTrue(
                        sel == MandateVault.TooManyPending.selector || sel == MandateVault.InsufficientBalance.selector
                    );
                }
            }
        }
        vm.stopPrank();
        assertLe(autoSpent, 150 * USD);
        assertEq(usd.balanceOf(acme), autoSpent);
        assertEq(vault.balanceOf(alice) + vault.reservedOf(alice) + autoSpent, 500 * USD);
    }
}
