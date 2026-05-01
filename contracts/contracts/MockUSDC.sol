// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockUSDC
/// @notice Plain 6-decimal ERC-20 used for local hardhat tests and Sepolia
/// demos where we don't want to depend on Circle's faucet. The real USDC
/// address can be passed straight to ChamaConfidentialUSDC instead — this
/// mock only exists to make the wrap/unwrap flow testable end-to-end.
contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "USDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Open faucet — anyone can mint to themselves. Test/demo only.
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
