// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {PayeeRegistry} from "./PayeeRegistry.sol";

/// @title InvoiceBook
/// @notice On-chain invoices denominated in tUSD8. Only a registered payee can issue an invoice,
///         and payment always goes to the wallet bound to the payee handle at issue time.
///         Each invoice can be settled exactly once (idempotent settlement).
contract InvoiceBook is ReentrancyGuard, Ownable2Step {
    using SafeERC20 for IERC20;

    enum Status {
        None,
        Open,
        Paid,
        Cancelled
    }

    struct Invoice {
        bytes32 payeeId; // handle id in PayeeRegistry
        address merchant; // receiving wallet, snapshot at issue time
        address billTo; // who is expected to pay (0 = anyone)
        uint128 amount; // tUSD8 base units (6 decimals)
        uint64 createdAt;
        uint64 dueBy;
        Status status;
        address paidBy;
        uint64 paidAt;
        bytes32 memoHash; // keccak256(memo); full memo lives in the event log
    }

    IERC20 public immutable token;
    PayeeRegistry public immutable registry;
    uint256 public nextInvoiceId = 1;
    mapping(uint256 => Invoice) private _invoices;
    /// @notice Contracts (MandateVault) allowed to settle invoices on behalf of their depositors.
    mapping(address => bool) public trustedPayer;

    event InvoiceCreated(
        uint256 indexed id,
        bytes32 indexed payeeId,
        address indexed billTo,
        address merchant,
        uint256 amount,
        uint64 dueBy,
        string memo
    );
    event InvoicePaid(uint256 indexed id, address indexed payer, address indexed merchant, uint256 amount);
    event InvoiceCancelled(uint256 indexed id);
    event TrustedPayerSet(address indexed payer, bool trusted);

    error NotRegisteredPayee();
    error ZeroAmount();
    error NotOpen();
    error NotMerchant();
    error WrongPayer();
    error PayeeChanged();

    constructor(IERC20 token_, PayeeRegistry registry_, address initialOwner) Ownable(initialOwner) {
        token = token_;
        registry = registry_;
    }

    function createInvoice(address billTo, uint128 amount, uint64 dueBy, string calldata memo)
        external
        returns (uint256 id)
    {
        bytes32 payeeId = registry.handleOf(msg.sender);
        if (payeeId == bytes32(0)) revert NotRegisteredPayee();
        if (amount == 0) revert ZeroAmount();
        id = nextInvoiceId++;
        _invoices[id] = Invoice({
            payeeId: payeeId,
            merchant: msg.sender,
            billTo: billTo,
            amount: amount,
            createdAt: uint64(block.timestamp),
            dueBy: dueBy,
            status: Status.Open,
            paidBy: address(0),
            paidAt: 0,
            memoHash: keccak256(bytes(memo))
        });
        emit InvoiceCreated(id, payeeId, billTo, msg.sender, amount, dueBy, memo);
    }

    function cancel(uint256 id) external {
        Invoice storage inv = _invoices[id];
        if (inv.merchant != msg.sender) revert NotMerchant();
        if (inv.status != Status.Open) revert NotOpen();
        inv.status = Status.Cancelled;
        emit InvoiceCancelled(id);
    }

    /// @notice Settle an open invoice by pulling `amount` tUSD8 from msg.sender.
    /// @param onBehalfOf the account the invoice is billed to (msg.sender itself, or a vault owner when
    ///        called by MandateVault). Must equal billTo unless billTo is 0.
    function pay(uint256 id, address onBehalfOf) external nonReentrant {
        Invoice storage inv = _invoices[id];
        if (inv.status != Status.Open) revert NotOpen();
        if (inv.billTo != address(0) && inv.billTo != onBehalfOf) revert WrongPayer();
        if (onBehalfOf != msg.sender && !trustedPayer[msg.sender]) revert WrongPayer();
        // Confirmation of Payee at settlement time: the handle must still map to the snapshot wallet.
        if (registry.walletOf(inv.payeeId) != inv.merchant) revert PayeeChanged();
        inv.status = Status.Paid;
        inv.paidBy = onBehalfOf;
        inv.paidAt = uint64(block.timestamp);
        token.safeTransferFrom(msg.sender, inv.merchant, inv.amount);
        emit InvoicePaid(id, onBehalfOf, inv.merchant, inv.amount);
    }

    function setTrustedPayer(address payer, bool trusted) external onlyOwner {
        trustedPayer[payer] = trusted;
        emit TrustedPayerSet(payer, trusted);
    }

    function getInvoice(uint256 id) external view returns (Invoice memory) {
        return _invoices[id];
    }
}
