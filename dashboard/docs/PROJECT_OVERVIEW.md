# QMS Finance — Project Overview

## What is QMS Finance?

QMS Finance is a developer-infrastructure dashboard for the QMS Testnet — a quantum-resistant EVM blockchain that uses Proof-of-Useful-Work (PoUW) consensus and ML-DSA-44 finality signatures.

The dashboard runs entirely in the browser as a static Next.js application. It connects to the public QMS Testnet RPC and QMSScan block explorer API and requires no backend server of its own.

## Why It Exists

The QMS Testnet is a technically distinctive network. Standard EVM tooling (Etherscan, MetaMask, Hardhat, Remix) works at the transaction level but does not expose QMS-specific features:

- Proof-of-Useful-Work consensus (QUBO problem solving)
- ML-DSA-44 hybrid finality signatures (FIPS 204)
- Finality gap and safe/finalized block progression

QMS Finance fills this gap by giving developers a single tool to explore blocks, deploy contracts, examine finality, track portfolios, and understand the post-quantum security layer.

## Who Uses It

- Smart contract developers building on QMS Testnet
- Developers evaluating QMS before mainnet
- Researchers studying post-quantum blockchain design
- Teams writing integrations who need live RPC and explorer data

## Value to the QMS Ecosystem

| Feature | Value |
|---|---|
| Solidity IDE + compiler | Developers can write, compile, and deploy without leaving the browser |
| Contract Interaction | Read and write any deployed contract without code |
| PoUW Explorer | Live visibility into the QUBO-based consensus mechanism |
| ML-DSA-44 Lab | Interactive demonstration of FIPS 204 post-quantum signing |
| Network Analytics | Real-time metrics unavailable in generic explorers |
| Portfolio Tracker | Native balance + ERC-20 balances for any address |
| Ecosystem Activity | Live feed of blocks, transactions, deployments, and finalized milestones |

## Project Status

Phase 1–8 implemented. The platform is production-ready for testnet use. All code is open and auditable. No backend, no credentials, no data collection.
