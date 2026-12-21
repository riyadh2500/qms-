// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * PQSmartAccount — Hybrid Post-Quantum Smart Account
 *
 * EXPERIMENTAL: ML-DSA-44 signatures are verified off-chain (browser) using
 * noble/post-quantum. The on-chain contract stores the keccak256 commitment of
 * the ML-DSA-44 public key and enforces nonce, deadline, chainId, and ECDSA
 * owner authorization. Full on-chain ML-DSA-44 verification is not feasible
 * at current QMS Testnet gas limits (block limit: 36M gas; a pure-Solidity
 * ML-DSA-44 verifier requires 50–200M gas).
 *
 * Security model:
 *   - Owner (ECDSA EOA) controls execution.
 *   - ML-DSA-44 public key hash is registered on-chain as a commitment.
 *   - Every execute() call requires the caller to submit the ML-DSA-44
 *     signature over the operation hash as calldata (stored in tx history).
 *   - The contract records the sig hash on-chain so observers can verify
 *     the browser-side signature independently.
 *   - Nonce prevents replay. Deadline prevents stale operations.
 *   - ChainId separation prevents cross-chain replay.
 */
contract PQSmartAccount {
    address public owner;
    bytes32 public mlDsa44PubKeyHash;   // keccak256 of the 1312-byte ML-DSA-44 public key
    uint256 public nonce;
    uint256 public immutable chainId;

    event PublicKeyRegistered(bytes32 indexed pubKeyHash, uint256 indexed at);
    event OperationExecuted(
        uint256 indexed nonce,
        address indexed target,
        bool success,
        bytes32 sigHash,     // keccak256(mlDsa44Signature) — stored for off-chain audit
        uint256 at
    );
    event OwnershipTransferred(address indexed previous, address indexed next);

    error NotOwner();
    error DeadlineExpired();
    error NonceMismatch(uint256 expected, uint256 got);
    error WrongChain(uint256 expected, uint256 got);
    error NoPubKeyRegistered();
    error ExecutionFailed();
    error ZeroAddress();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address _owner) {
        if (_owner == address(0)) revert ZeroAddress();
        owner = _owner;
        chainId = block.chainid;
    }

    /**
     * Register or update the ML-DSA-44 public key commitment.
     * Only the owner can call this.
     * @param pubKeyHash keccak256(mlDsa44PublicKeyBytes)
     */
    function registerPublicKey(bytes32 pubKeyHash) external onlyOwner {
        mlDsa44PubKeyHash = pubKeyHash;
        emit PublicKeyRegistered(pubKeyHash, block.timestamp);
    }

    /**
     * Compute the operation hash that must be signed with the ML-DSA-44 key.
     * This is the canonical domain-separated hash the browser must sign.
     */
    function getOperationHash(
        uint256 _nonce,
        uint256 _deadline,
        address _target,
        bytes calldata _calldata
    ) public view returns (bytes32) {
        return keccak256(abi.encode(
            block.chainid,
            address(this),
            _nonce,
            _deadline,
            _target,
            _calldata
        ));
    }

    /**
     * Execute a call authorized by:
     *   1. The ECDSA owner calling this function (msg.sender check).
     *   2. A valid nonce (replay protection).
     *   3. A deadline (stale operation protection).
     *   4. The correct chainId (cross-chain replay protection).
     *   5. An ML-DSA-44 signature (browser-verified, stored on-chain as hash).
     *
     * IMPORTANT: The contract does NOT verify the ML-DSA-44 signature itself —
     * full on-chain ML-DSA-44 verification is not feasible at current gas limits.
     * The signature bytes are stored as a keccak256 commitment in the event log.
     * Anyone can re-verify the signature off-chain using the public key and event data.
     *
     * @param _nonce       Must equal current nonce.
     * @param _deadline    Unix timestamp (seconds). Must be > block.timestamp.
     * @param _target      Address to call.
     * @param _calldata    Encoded function call.
     * @param _mlDsaSig    ML-DSA-44 signature bytes (2420 bytes). Browser-verified.
     */
    function execute(
        uint256 _nonce,
        uint256 _deadline,
        address _target,
        bytes calldata _calldata,
        bytes calldata _mlDsaSig
    ) external onlyOwner returns (bool) {
        if (block.chainid != chainId)         revert WrongChain(chainId, block.chainid);
        if (_nonce != nonce)                  revert NonceMismatch(nonce, _nonce);
        if (block.timestamp > _deadline)      revert DeadlineExpired();
        if (mlDsa44PubKeyHash == bytes32(0))  revert NoPubKeyRegistered();

        // Store the signature commitment for off-chain audit
        bytes32 sigHash = keccak256(_mlDsaSig);

        // Increment nonce before call to prevent reentrancy-based replay
        nonce++;

        // Execute the target call
        (bool success, ) = _target.call(_calldata);

        emit OperationExecuted(_nonce, _target, success, sigHash, block.timestamp);

        if (!success) revert ExecutionFailed();
        return true;
    }

    /**
     * Transfer ownership. Two-step not implemented here for simplicity;
     * owner should use a fresh address they control.
     */
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    receive() external payable {}
}
