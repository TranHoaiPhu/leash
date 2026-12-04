// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {LeashBase} from "./LeashBase.t.sol";
import {InvoiceBook} from "../src/InvoiceBook.sol";

contract InvoiceBookTest is LeashBase {
    function test_DirectPayIsIdempotent() public {
        uint256 id = _invoice(acme, 40 * USD);
        vm.startPrank(alice);
        usd.approve(address(book), type(uint256).max);
        book.pay(id, alice);
        assertEq(usd.balanceOf(acme), 40 * USD);
        vm.expectRevert(InvoiceBook.NotOpen.selector);
        book.pay(id, alice);
        vm.stopPrank();
        InvoiceBook.Invoice memory inv = book.getInvoice(id);
        assertEq(uint8(inv.status), uint8(InvoiceBook.Status.Paid));
        assertEq(inv.paidBy, alice);
    }

    function test_OnlyRegisteredPayeeCanInvoice() public {
        vm.prank(bob);
        vm.expectRevert(InvoiceBook.NotRegisteredPayee.selector);
        book.createInvoice(alice, 1, 0, "");
    }

    function test_WrongPayerAndSpoofedOnBehalf() public {
        uint256 id = _invoice(acme, 1 * USD);
        usd.mint(bob, 10 * USD);
        vm.startPrank(bob);
        usd.approve(address(book), type(uint256).max);
        vm.expectRevert(InvoiceBook.WrongPayer.selector);
        book.pay(id, bob);
        vm.expectRevert(InvoiceBook.WrongPayer.selector); // bob is not a trusted payer
        book.pay(id, alice);
        vm.stopPrank();
    }

    function test_CancelOnlyByMerchant() public {
        uint256 id = _invoice(acme, 1 * USD);
        vm.prank(bob);
        vm.expectRevert(InvoiceBook.NotMerchant.selector);
        book.cancel(id);
        vm.prank(acme);
        book.cancel(id);
        vm.prank(alice);
        vm.expectRevert(InvoiceBook.NotOpen.selector);
        book.pay(id, alice);
    }

    function test_OnlyOwnerSetsTrustedPayer() public {
        vm.prank(bob);
        vm.expectRevert();
        book.setTrustedPayer(bob, true);
    }
}
