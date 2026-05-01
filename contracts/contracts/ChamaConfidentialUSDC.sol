// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { IERC20 } from "@openzeppelin/contracts/interfaces/IERC20.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";
import { ERC7984 } from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {
    ERC7984ERC20Wrapper
} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";

/// @title ChamaConfidentialUSDC (cUSDC)
/// @notice ERC-7984 wrapper that lets users deposit a public ERC-20 stablecoin
/// (USDC, USDT, etc.) and receive an encrypted-balance equivalent. Chama pools
/// configured with this token's address accept and pay out cUSDC; recipients
/// can hold cUSDC indefinitely or unwrap back to the underlying stable.
///
/// Wrapping is synchronous: `wrap(to, amount)` pulls underlying via approve.
/// Unwrapping is two-phase: `unwrap(from, to, amount)` queues, then
/// `finalizeUnwrap(...)` settles after the relayer publishes a decryption
/// proof of the encrypted amount. UI must keep both transactions in flight.
contract ChamaConfidentialUSDC is ZamaEthereumConfig, ERC7984ERC20Wrapper {
    constructor(IERC20 underlying_)
        ERC7984("Chama Confidential USDC", "cUSDC", "")
        ERC7984ERC20Wrapper(underlying_)
    {}
}
