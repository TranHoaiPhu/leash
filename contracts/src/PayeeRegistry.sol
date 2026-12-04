// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title PayeeRegistry
/// @notice Confirmation-of-Payee directory for Aevum. Merchants claim a human-readable handle
///         (e.g. "acme-cloud") bound to one receiving wallet. A verifier attests real-world identity.
///         Payers and agents pay a *handle*, and contracts check that the handle still maps to the
///         wallet that will receive funds. Inspired by the ERC-8004 identity registry idea; not a
///         full ERC-8004 implementation.
contract PayeeRegistry is Ownable2Step {
    struct Payee {
        address wallet;
        uint64 registeredAt;
        bool verified;
        string handle;
        string displayName;
        string metadataURI;
    }

    mapping(bytes32 handleId => Payee) private _payees;
    mapping(address wallet => bytes32 handleId) public handleOf;
    mapping(address account => bool) public isVerifier;

    event PayeeRegistered(
        bytes32 indexed handleId, address indexed wallet, string handle, string displayName, string metadataURI
    );
    event PayeeVerified(bytes32 indexed handleId, address indexed verifier, bool verified);
    event VerifierSet(address indexed account, bool allowed);

    error InvalidHandle();
    error HandleTaken();
    error WalletAlreadyRegistered();
    error UnknownPayee();
    error NotVerifier();

    constructor(address initialOwner) Ownable(initialOwner) {
        isVerifier[initialOwner] = true;
        emit VerifierSet(initialOwner, true);
    }

    function handleId(string memory handle) public pure returns (bytes32) {
        return keccak256(bytes(handle));
    }

    /// @notice Register msg.sender as the receiving wallet for `handle`.
    /// @dev Handles are 3-32 chars of [a-z0-9-], so look-alike Unicode tricks are impossible.
    function register(string calldata handle, string calldata displayName, string calldata metadataURI)
        external
        returns (bytes32 id)
    {
        if (!_validHandle(bytes(handle))) revert InvalidHandle();
        if (handleOf[msg.sender] != bytes32(0)) revert WalletAlreadyRegistered();
        id = handleId(handle);
        if (_payees[id].wallet != address(0)) revert HandleTaken();
        _payees[id] = Payee({
            wallet: msg.sender,
            registeredAt: uint64(block.timestamp),
            verified: false,
            handle: handle,
            displayName: displayName,
            metadataURI: metadataURI
        });
        handleOf[msg.sender] = id;
        emit PayeeRegistered(id, msg.sender, handle, displayName, metadataURI);
    }

    function setVerified(bytes32 id, bool verified) external {
        if (!isVerifier[msg.sender]) revert NotVerifier();
        if (_payees[id].wallet == address(0)) revert UnknownPayee();
        _payees[id].verified = verified;
        emit PayeeVerified(id, msg.sender, verified);
    }

    function setVerifier(address account, bool allowed) external onlyOwner {
        isVerifier[account] = allowed;
        emit VerifierSet(account, allowed);
    }

    function getPayee(bytes32 id) external view returns (Payee memory) {
        return _payees[id];
    }

    function walletOf(bytes32 id) external view returns (address) {
        return _payees[id].wallet;
    }

    function isVerified(bytes32 id) external view returns (bool) {
        return _payees[id].verified;
    }

    /// @notice Confirmation of Payee: does `wallet` really belong to `id`?
    function confirm(bytes32 id, address wallet)
        external
        view
        returns (bool matches, bool verified, string memory displayName)
    {
        Payee storage p = _payees[id];
        return (p.wallet != address(0) && p.wallet == wallet, p.verified, p.displayName);
    }

    function _validHandle(bytes memory h) private pure returns (bool) {
        if (h.length < 3 || h.length > 32) return false;
        if (h[0] == "-" || h[h.length - 1] == "-") return false;
        for (uint256 i; i < h.length; ++i) {
            bytes1 c = h[i];
            bool ok = (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c == "-";
            if (!ok) return false;
        }
        return true;
    }
}
