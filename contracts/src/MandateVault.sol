// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {PayeeRegistry} from "./PayeeRegistry.sol";
import {InvoiceBook} from "./InvoiceBook.sol";

/// @title MandateVault
/// @notice Lets a human (or business) delegate stablecoin spending to an AI agent through a
///         *mandate*: a scoped session key with a per-payment cap, a rolling budget, an expiry,
///         a payee allowlist, and a human-approval threshold. Everything the agent does is
///         enforced and logged on-chain, and the owner can revoke a mandate or freeze all
///         agents in one transaction.
/// @dev Funds stay in this vault under the owner's balance; the agent key never holds tUSD8.
contract MandateVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------- types

    struct MandateParams {
        address agent; // session key the agent signs with
        uint128 perTxCap; // hard cap per payment; above this the call reverts
        uint128 periodBudget; // rolling budget per period
        uint64 periodLength; // seconds, e.g. 1 days
        uint64 expiresAt; // unix time after which the session key is dead
        uint128 approvalThreshold; // payments above this wait for the owner's approval
        bool verifiedPayeesOnly; // only payees attested in PayeeRegistry
        string label; // e.g. "SaaS bill-pay agent"
    }

    struct Mandate {
        address owner;
        address agent;
        uint128 perTxCap;
        uint128 periodBudget;
        uint64 periodLength;
        uint64 expiresAt;
        uint128 approvalThreshold;
        bool verifiedPayeesOnly;
        bool restricted; // true when an allowlist is set
        bool revoked;
        uint64 periodStart;
        uint128 spentInPeriod;
        uint128 totalSpent;
        uint32 pendingCount;
        string label;
    }

    enum RequestStatus {
        None,
        Pending,
        Approved,
        Rejected
    }

    enum EscalationReason {
        OverApprovalThreshold,
        OverPeriodBudget
    }

    struct Request {
        uint256 mandateId;
        uint256 invoiceId; // 0 for a direct payment
        bytes32 payeeId;
        uint128 amount;
        bytes32 ref;
        uint64 createdAt;
        EscalationReason reason;
        RequestStatus status;
    }

    // ---------------------------------------------------------------- storage

    uint32 public constant MAX_PENDING_PER_MANDATE = 5;
    uint64 public constant MAX_MANDATE_DURATION = 90 days;

    IERC20 public immutable token;
    PayeeRegistry public immutable registry;
    InvoiceBook public immutable invoices;

    mapping(address owner => uint256) public balanceOf; // spendable
    mapping(address owner => uint256) public reservedOf; // locked by pending requests
    mapping(address owner => bool) public frozen; // kill switch for all of an owner's agents

    uint256 public nextMandateId = 1;
    uint256 public nextRequestId = 1;
    mapping(uint256 => Mandate) private _mandates;
    mapping(uint256 => mapping(bytes32 => bool)) public payeeAllowed;
    mapping(uint256 => mapping(bytes32 => bool)) public refUsed; // idempotency keys per mandate
    mapping(uint256 => Request) private _requests;
    mapping(address => uint256[]) private _mandatesOf;
    mapping(address => uint256[]) private _requestsOf;

    // ---------------------------------------------------------------- events

    event Deposited(address indexed owner, uint256 amount);
    event Withdrawn(address indexed owner, uint256 amount);
    /// @dev Full parameters are readable via getMandate(); the event carries the audit essentials.
    event MandateCreated(
        uint256 indexed mandateId,
        address indexed owner,
        address indexed agent,
        uint64 expiresAt,
        bytes32[] allowedPayees,
        string label
    );
    event MandateRevoked(uint256 indexed mandateId, address indexed owner);
    event FrozenSet(address indexed owner, bool frozen);
    event PaymentExecuted(
        uint256 indexed mandateId,
        uint256 indexed invoiceId,
        bytes32 indexed payeeId,
        address to,
        uint256 amount,
        bytes32 ref,
        uint256 requestId,
        string memo
    );
    event PaymentEscalated(
        uint256 indexed requestId,
        uint256 indexed mandateId,
        bytes32 indexed payeeId,
        uint256 invoiceId,
        uint256 amount,
        bytes32 ref,
        EscalationReason reason
    );
    event RequestApproved(uint256 indexed requestId, address indexed owner);
    event RequestRejected(uint256 indexed requestId, address indexed owner);

    // ---------------------------------------------------------------- errors

    error ZeroAmount();
    error InsufficientBalance();
    error InvalidMandate();
    error NotOwner();
    error NotAgent();
    error MandateRevokedErr();
    error MandateExpired();
    error OwnerFrozen();
    error RefAlreadyUsed();
    error PayeeNotAllowed();
    error PayeeNotVerified();
    error PayeeMismatch();
    error UnknownPayee();
    error OverPerTxCap();
    error InvoiceNotOpen();
    error InvoiceNotForOwner();
    error TooManyPending();
    error RequestNotPending();

    constructor(IERC20 token_, PayeeRegistry registry_, InvoiceBook invoices_) {
        token = token_;
        registry = registry_;
        invoices = invoices_;
    }

    // ---------------------------------------------------------------- owner: funds

    function deposit(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = token.balanceOf(address(this)) - before; // fee-on-transfer safe
        balanceOf[msg.sender] += received;
        emit Deposited(msg.sender, received);
    }

    function withdraw(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (balanceOf[msg.sender] < amount) revert InsufficientBalance();
        balanceOf[msg.sender] -= amount;
        token.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    // ---------------------------------------------------------------- owner: mandates

    function createMandate(MandateParams calldata p, bytes32[] calldata allowedPayees) external returns (uint256 id) {
        if (
            p.agent == address(0) || p.agent == msg.sender || p.perTxCap == 0 || p.periodBudget < p.perTxCap
                || p.periodLength == 0 || p.expiresAt <= block.timestamp
                || p.expiresAt > block.timestamp + MAX_MANDATE_DURATION || p.approvalThreshold > p.perTxCap
        ) revert InvalidMandate();

        id = nextMandateId++;
        Mandate storage m = _mandates[id];
        m.owner = msg.sender;
        m.agent = p.agent;
        m.perTxCap = p.perTxCap;
        m.periodBudget = p.periodBudget;
        m.periodLength = p.periodLength;
        m.expiresAt = p.expiresAt;
        m.approvalThreshold = p.approvalThreshold;
        m.verifiedPayeesOnly = p.verifiedPayeesOnly;
        m.restricted = allowedPayees.length > 0;
        m.periodStart = uint64(block.timestamp);
        m.label = p.label;
        for (uint256 i; i < allowedPayees.length; ++i) {
            if (registry.walletOf(allowedPayees[i]) == address(0)) revert UnknownPayee();
            payeeAllowed[id][allowedPayees[i]] = true;
        }
        _mandatesOf[msg.sender].push(id);
        emit MandateCreated(id, msg.sender, p.agent, p.expiresAt, allowedPayees, p.label);
    }

    /// @notice Instantly and permanently kill a mandate's session key.
    function revokeMandate(uint256 id) external {
        Mandate storage m = _mandates[id];
        if (m.owner != msg.sender) revert NotOwner();
        m.revoked = true;
        emit MandateRevoked(id, msg.sender);
    }

    /// @notice Emergency stop for every agent acting for msg.sender.
    function setFrozen(bool value) external {
        frozen[msg.sender] = value;
        emit FrozenSet(msg.sender, value);
    }

    // ---------------------------------------------------------------- agent: pay

    /// @notice Agent settles an on-chain invoice billed to the mandate owner.
    /// @param expectedPayeeId the payee the agent *believes* it is paying (from its own trusted
    ///        address book, never from invoice text). Reverts on mismatch: Confirmation of Payee.
    /// @param ref idempotency key chosen by the agent; a retried call with the same ref reverts
    ///        instead of paying twice.
    /// @return executed true if paid now, false if escalated to the owner
    /// @return requestId non-zero when escalated
    function agentPayInvoice(uint256 mandateId, uint256 invoiceId, bytes32 expectedPayeeId, bytes32 ref)
        external
        nonReentrant
        returns (bool executed, uint256 requestId)
    {
        Mandate storage m = _mandates[mandateId];
        InvoiceBook.Invoice memory inv = invoices.getInvoice(invoiceId);
        if (inv.status != InvoiceBook.Status.Open) revert InvoiceNotOpen();
        if (inv.billTo != address(0) && inv.billTo != m.owner) revert InvoiceNotForOwner();
        if (inv.payeeId != expectedPayeeId) revert PayeeMismatch();
        return _agentSpend(m, mandateId, invoiceId, inv.payeeId, inv.amount, ref, "");
    }

    /// @notice Agent pays a registered payee directly (e.g. per-call API or x402-style service fee).
    function agentPay(uint256 mandateId, bytes32 payeeId, uint128 amount, bytes32 ref, string calldata memo)
        external
        nonReentrant
        returns (bool executed, uint256 requestId)
    {
        if (amount == 0) revert ZeroAmount();
        return _agentSpend(_mandates[mandateId], mandateId, 0, payeeId, amount, ref, memo);
    }

    // ---------------------------------------------------------------- owner: approvals

    function approveRequest(uint256 requestId) external nonReentrant {
        Request storage r = _requests[requestId];
        if (r.status != RequestStatus.Pending) revert RequestNotPending();
        Mandate storage m = _mandates[r.mandateId];
        if (m.owner != msg.sender) revert NotOwner();
        r.status = RequestStatus.Approved;
        m.pendingCount -= 1;
        reservedOf[m.owner] -= r.amount;
        _rollPeriod(m);
        m.spentInPeriod += r.amount;
        m.totalSpent += r.amount;
        emit RequestApproved(requestId, msg.sender);
        _settle(m, r.mandateId, r.invoiceId, r.payeeId, r.amount, r.ref, requestId, "");
    }

    function rejectRequest(uint256 requestId) external {
        Request storage r = _requests[requestId];
        if (r.status != RequestStatus.Pending) revert RequestNotPending();
        Mandate storage m = _mandates[r.mandateId];
        if (m.owner != msg.sender) revert NotOwner();
        r.status = RequestStatus.Rejected;
        m.pendingCount -= 1;
        reservedOf[m.owner] -= r.amount;
        balanceOf[m.owner] += r.amount;
        emit RequestRejected(requestId, msg.sender);
    }

    // ---------------------------------------------------------------- views

    function getMandate(uint256 id) external view returns (Mandate memory) {
        return _mandates[id];
    }

    function getRequest(uint256 id) external view returns (Request memory) {
        return _requests[id];
    }

    function mandatesOf(address owner) external view returns (uint256[] memory) {
        return _mandatesOf[owner];
    }

    function requestsOf(address owner) external view returns (uint256[] memory) {
        return _requestsOf[owner];
    }

    /// @notice Budget left in the current period (accounts for a period that has already rolled over).
    function remainingBudget(uint256 id) external view returns (uint256) {
        Mandate storage m = _mandates[id];
        if (block.timestamp >= uint256(m.periodStart) + m.periodLength) return m.periodBudget;
        return m.spentInPeriod >= m.periodBudget ? 0 : m.periodBudget - m.spentInPeriod;
    }

    /// @notice Whether a mandate's session key can currently act at all.
    function isActive(uint256 id) public view returns (bool) {
        Mandate storage m = _mandates[id];
        return m.owner != address(0) && !m.revoked && block.timestamp < m.expiresAt && !frozen[m.owner];
    }

    // ---------------------------------------------------------------- internals

    function _agentSpend(
        Mandate storage m,
        uint256 mandateId,
        uint256 invoiceId,
        bytes32 payeeId,
        uint128 amount,
        bytes32 ref,
        string memory memo
    ) private returns (bool executed, uint256 requestId) {
        if (m.agent != msg.sender || m.owner == address(0)) revert NotAgent();
        if (m.revoked) revert MandateRevokedErr();
        if (block.timestamp >= m.expiresAt) revert MandateExpired();
        if (frozen[m.owner]) revert OwnerFrozen();
        if (refUsed[mandateId][ref]) revert RefAlreadyUsed();
        if (registry.walletOf(payeeId) == address(0)) revert UnknownPayee();
        if (m.restricted && !payeeAllowed[mandateId][payeeId]) revert PayeeNotAllowed();
        if (m.verifiedPayeesOnly && !registry.isVerified(payeeId)) revert PayeeNotVerified();
        if (amount > m.perTxCap) revert OverPerTxCap();
        if (balanceOf[m.owner] < amount) revert InsufficientBalance();

        refUsed[mandateId][ref] = true;
        _rollPeriod(m);

        bool overThreshold = amount > m.approvalThreshold;
        bool overBudget = uint256(m.spentInPeriod) + amount > m.periodBudget;
        if (overThreshold || overBudget) {
            if (m.pendingCount >= MAX_PENDING_PER_MANDATE) revert TooManyPending();
            m.pendingCount += 1;
            balanceOf[m.owner] -= amount;
            reservedOf[m.owner] += amount;
            requestId = nextRequestId++;
            EscalationReason reason =
                overThreshold ? EscalationReason.OverApprovalThreshold : EscalationReason.OverPeriodBudget;
            _requests[requestId] = Request({
                mandateId: mandateId,
                invoiceId: invoiceId,
                payeeId: payeeId,
                amount: amount,
                ref: ref,
                createdAt: uint64(block.timestamp),
                reason: reason,
                status: RequestStatus.Pending
            });
            _requestsOf[m.owner].push(requestId);
            emit PaymentEscalated(requestId, mandateId, payeeId, invoiceId, amount, ref, reason);
            return (false, requestId);
        }

        balanceOf[m.owner] -= amount;
        m.spentInPeriod += amount;
        m.totalSpent += amount;
        _settle(m, mandateId, invoiceId, payeeId, amount, ref, 0, memo);
        return (true, 0);
    }

    /// @dev Funds for `amount` must already be removed from balanceOf / reservedOf by the caller.
    function _settle(
        Mandate storage m,
        uint256 mandateId,
        uint256 invoiceId,
        bytes32 payeeId,
        uint128 amount,
        bytes32 ref,
        uint256 requestId,
        string memory memo
    ) private {
        address to = registry.walletOf(payeeId);
        if (invoiceId != 0) {
            token.forceApprove(address(invoices), amount);
            invoices.pay(invoiceId, m.owner); // reverts if no longer open or payee wallet changed
            token.forceApprove(address(invoices), 0);
        } else {
            token.safeTransfer(to, amount);
        }
        emit PaymentExecuted(mandateId, invoiceId, payeeId, to, amount, ref, requestId, memo);
    }

    function _rollPeriod(Mandate storage m) private {
        if (block.timestamp >= uint256(m.periodStart) + m.periodLength) {
            uint256 elapsed = (block.timestamp - m.periodStart) / m.periodLength;
            m.periodStart = uint64(uint256(m.periodStart) + elapsed * m.periodLength);
            m.spentInPeriod = 0;
        }
    }
}
