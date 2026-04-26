// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { Ownable2Step, Ownable } from "@openzeppelin/contracts/access/Ownable2Step.sol";
import { FHE, euint64 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";
import { ERC7984 } from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title ChamaCash (CHAMA)
/// @notice Confidential ERC-7984 token used as the savings currency for Chama
/// rotating savings circles. Anyone can claim a fixed amount for free from the
/// public faucet, throttled per-address by a cooldown.
///
/// Decimals: 6 (same as USDC). 1 CHAMA = 1_000_000 base units.
contract ChamaCash is ZamaEthereumConfig, ERC7984, Ownable2Step {
    /// 1,000 CHAMA per claim (with 6 decimals = 1e9 base units)
    uint64 public constant CLAIM_AMOUNT = 1_000_000_000;

    /// Cooldown between claims per address
    uint256 public constant CLAIM_COOLDOWN = 1 hours;

    mapping(address => uint256) public lastClaim;

    event Claimed(address indexed user, uint64 amount);

    constructor(
        address initialOwner
    )
        ERC7984("ChamaCash", "CHAMA", "")
        Ownable(initialOwner)
    {}

    /// @notice Free faucet — mints CLAIM_AMOUNT CHAMA to the caller, once per
    /// CLAIM_COOLDOWN. Public; anyone can call.
    function claim() external {
        require(
            block.timestamp >= lastClaim[msg.sender] + CLAIM_COOLDOWN,
            "claim cooldown"
        );
        lastClaim[msg.sender] = block.timestamp;
        _mint(msg.sender, FHE.asEuint64(CLAIM_AMOUNT));
        emit Claimed(msg.sender, CLAIM_AMOUNT);
    }

    /// @notice Returns the unix timestamp when `user` can claim again, or 0 if available now.
    function nextClaimAvailable(address user) external view returns (uint256) {
        uint256 next = lastClaim[user] + CLAIM_COOLDOWN;
        return next > block.timestamp ? next : 0;
    }

    /// @notice Owner-only mint, used for seeding demo accounts on testnet.
    /// Will typically be renounced after deployment so supply is faucet-only.
    function mintTo(address to, uint64 amount) external onlyOwner {
        _mint(to, FHE.asEuint64(amount));
    }
}
