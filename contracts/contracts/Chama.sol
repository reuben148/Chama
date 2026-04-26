// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { FHE, euint64 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";
import { ERC7984 } from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title Chama — confidential rotating savings circle (ROSCA)
/// @notice Each cycle, every member contributes a fixed amount in ChamaCash
/// (ERC-7984). Contributions aggregate into an encrypted pot that is then
/// transferred to the cycle's designated recipient via `confidentialTransfer`.
/// The aggregation primitive is FHE-native so V2 can ship variable-amount
/// chamas with no architectural changes.
///
/// V1 scope: 2..20 members, sequential rotation (join order = receive order),
/// claim-driven cycle advancement, no slashing for late contributions.
/// `cyclePeriodSeconds` is metadata for UI countdowns and is not enforced
/// on-chain in V1.
contract Chama is ZamaEthereumConfig {
    enum State {
        Recruiting,
        Active,
        Complete
    }

    struct Group {
        string name;
        address organizer;
        uint8 memberLimit;
        uint64 contributionAmount;
        uint32 cyclePeriodSeconds;
        uint32 startTime;
        uint8 currentCycleIndex;
        uint8 contributionsThisCycle;
        State state;
        address[] members;
        uint8[] rotationOrder;
        mapping(uint8 => mapping(address => bool)) hasContributed;
        mapping(uint8 => euint64) potBalance;
        mapping(uint8 => bool) potClaimed;
    }

    ERC7984 public immutable token;

    mapping(uint256 => Group) private _groups;
    uint256 public nextGroupId;

    uint8 public constant MIN_MEMBERS = 2;
    uint8 public constant MAX_MEMBERS = 20;

    event GroupCreated(
        uint256 indexed groupId,
        address indexed organizer,
        string name,
        uint8 memberLimit,
        uint64 contributionAmount,
        uint32 cyclePeriodSeconds
    );
    event MemberJoined(uint256 indexed groupId, address indexed member, uint8 slot);
    event GroupLocked(uint256 indexed groupId, uint32 startTime);
    event ContributionMade(uint256 indexed groupId, address indexed member, uint8 cycle);
    event PotClaimed(uint256 indexed groupId, address indexed recipient, uint8 cycle);
    event GroupComplete(uint256 indexed groupId);

    constructor(ERC7984 token_) {
        token = token_;
    }

    // =========================================================================
    // Mutating actions
    // =========================================================================

    /// @notice Create a new chama. The organizer is auto-joined as member 0.
    function createGroup(
        string calldata name,
        uint8 memberLimit,
        uint64 contributionAmount,
        uint32 cyclePeriodSeconds
    ) external returns (uint256 groupId) {
        require(
            memberLimit >= MIN_MEMBERS && memberLimit <= MAX_MEMBERS,
            "bad member limit"
        );
        require(contributionAmount > 0, "bad contribution");
        require(cyclePeriodSeconds > 0, "bad period");

        groupId = nextGroupId++;
        Group storage g = _groups[groupId];
        g.name = name;
        g.organizer = msg.sender;
        g.memberLimit = memberLimit;
        g.contributionAmount = contributionAmount;
        g.cyclePeriodSeconds = cyclePeriodSeconds;
        g.state = State.Recruiting;
        g.members.push(msg.sender);

        emit GroupCreated(
            groupId,
            msg.sender,
            name,
            memberLimit,
            contributionAmount,
            cyclePeriodSeconds
        );
        emit MemberJoined(groupId, msg.sender, 0);
    }

    /// @notice Claim a slot in a recruiting chama. First-come, first-serve.
    function joinGroup(uint256 groupId) external {
        Group storage g = _groups[groupId];
        require(g.state == State.Recruiting, "not recruiting");
        require(g.members.length < g.memberLimit, "full");
        require(!_isMember(g, msg.sender), "already member");

        uint8 slot = uint8(g.members.length);
        g.members.push(msg.sender);

        emit MemberJoined(groupId, msg.sender, slot);
    }

    /// @notice Lock the chama once full and transition to Active. Sets the
    /// rotation order (V1: sequential) and starts cycle 0.
    function lockGroup(uint256 groupId) external {
        Group storage g = _groups[groupId];
        require(msg.sender == g.organizer, "not organizer");
        require(g.state == State.Recruiting, "not recruiting");
        require(g.members.length == g.memberLimit, "not full");

        g.state = State.Active;
        g.startTime = uint32(block.timestamp);

        // V1: sequential rotation (join order = receive order).
        for (uint8 i = 0; i < g.memberLimit; i++) {
            g.rotationOrder.push(i);
        }

        emit GroupLocked(groupId, g.startTime);
    }

    /// @notice Contribute the fixed amount for the current cycle. Caller must
    /// have authorized this contract as ERC-7984 operator on the chamacash
    /// token. The amount is pulled via `confidentialTransferFrom` and added
    /// into the encrypted pot for the cycle.
    function contribute(uint256 groupId) external {
        Group storage g = _groups[groupId];
        require(g.state == State.Active, "not active");
        require(_isMember(g, msg.sender), "not member");

        uint8 cycle = g.currentCycleIndex;
        require(!g.hasContributed[cycle][msg.sender], "already contributed");

        g.hasContributed[cycle][msg.sender] = true;
        g.contributionsThisCycle++;

        // Wrap the fixed contribution amount as a ciphertext for the pull and
        // for the encrypted aggregate. The amount is public group config; the
        // encryption is the V2-ready primitive (variable-amount chamas).
        euint64 amt = FHE.asEuint64(g.contributionAmount);
        FHE.allowThis(amt);
        FHE.allowTransient(amt, address(token));
        token.confidentialTransferFrom(msg.sender, address(this), amt);

        // Aggregate into the encrypted pot for this cycle.
        if (g.contributionsThisCycle == 1) {
            g.potBalance[cycle] = amt;
        } else {
            g.potBalance[cycle] = FHE.add(g.potBalance[cycle], amt);
        }
        FHE.allowThis(g.potBalance[cycle]);
        // Allow the cycle's recipient to user-decrypt the running pot.
        address recipient = g.members[g.rotationOrder[cycle]];
        FHE.allow(g.potBalance[cycle], recipient);

        emit ContributionMade(groupId, msg.sender, cycle);
    }

    /// @notice Claim the pot for the current cycle. Only callable by the
    /// designated recipient, only after all members have contributed.
    /// Transfers the encrypted pot via `confidentialTransfer` and advances to
    /// the next cycle. When the final cycle settles, the chama enters
    /// `Complete`.
    function claimPot(uint256 groupId) external {
        Group storage g = _groups[groupId];
        require(g.state == State.Active, "not active");

        uint8 cycle = g.currentCycleIndex;
        address recipient = g.members[g.rotationOrder[cycle]];
        require(msg.sender == recipient, "not recipient");
        require(!g.potClaimed[cycle], "already claimed");
        require(g.contributionsThisCycle == g.memberLimit, "cycle not complete");

        g.potClaimed[cycle] = true;

        // Push pot to recipient. ERC-7984 grants the holder ACL on receipt so
        // the recipient can later user-decrypt their token balance.
        FHE.allowTransient(g.potBalance[cycle], address(token));
        token.confidentialTransfer(recipient, g.potBalance[cycle]);

        emit PotClaimed(groupId, recipient, cycle);

        if (cycle + 1 == g.memberLimit) {
            g.state = State.Complete;
            emit GroupComplete(groupId);
        } else {
            g.currentCycleIndex = cycle + 1;
            g.contributionsThisCycle = 0;
        }
    }

    // =========================================================================
    // Views
    // =========================================================================

    function getGroupInfo(uint256 groupId)
        external
        view
        returns (
            string memory name,
            address organizer,
            uint8 memberLimit,
            uint64 contributionAmount,
            uint32 cyclePeriodSeconds,
            uint32 startTime,
            uint8 currentCycleIndex,
            uint8 contributionsThisCycle,
            State state,
            uint256 memberCount
        )
    {
        Group storage g = _groups[groupId];
        return (
            g.name,
            g.organizer,
            g.memberLimit,
            g.contributionAmount,
            g.cyclePeriodSeconds,
            g.startTime,
            g.currentCycleIndex,
            g.contributionsThisCycle,
            g.state,
            g.members.length
        );
    }

    function getMembers(uint256 groupId) external view returns (address[] memory) {
        return _groups[groupId].members;
    }

    function getRotationOrder(uint256 groupId) external view returns (uint8[] memory) {
        return _groups[groupId].rotationOrder;
    }

    function getCurrentRecipient(uint256 groupId) external view returns (address) {
        Group storage g = _groups[groupId];
        if (g.state != State.Active) return address(0);
        return g.members[g.rotationOrder[g.currentCycleIndex]];
    }

    function hasContributed(uint256 groupId, uint8 cycle, address member)
        external
        view
        returns (bool)
    {
        return _groups[groupId].hasContributed[cycle][member];
    }

    function getPotHandle(uint256 groupId, uint8 cycle) external view returns (euint64) {
        return _groups[groupId].potBalance[cycle];
    }

    function isPotClaimed(uint256 groupId, uint8 cycle) external view returns (bool) {
        return _groups[groupId].potClaimed[cycle];
    }

    // =========================================================================
    // Internals
    // =========================================================================

    function _isMember(Group storage g, address who) internal view returns (bool) {
        uint256 n = g.members.length;
        for (uint256 i = 0; i < n; i++) {
            if (g.members[i] == who) return true;
        }
        return false;
    }
}
