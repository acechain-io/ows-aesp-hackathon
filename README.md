# AESP-OWS Gateway

**Policy-Gated AI Agent Payments over Open Wallet Standard**

> OWS Hackathon 2026 — Track 2: Agent Spend Governance & Identity | Track 3: Pay-Per-Call Services

[![Demo Video](https://img.shields.io/badge/Demo-YouTube-red?logo=youtube)](https://youtu.be/8E7efYhpEwo)

https://youtu.be/8E7efYhpEwo

---

## The Problem

AI agents are getting wallets. They can browse, negotiate, and transact autonomously. But autonomy without governance is a blank check — and no one should hand a blank check to a machine.

**Even in the age of AI, human sovereignty must not be surrendered.**

## The Solution

**AESP-OWS Gateway** places an 8-check policy engine between AI agents and their OWS wallets. Every transaction — from a $0.01 API call to a $100 transfer — must pass policy evaluation before the wallet signs anything. When a transaction exceeds policy limits, the system escalates to a human reviewer who can approve or deny in real time.

```
AI Agent ──→ AESP Policy Engine ──→ OWS Wallet ──→ Blockchain
                   │ (denied / escalated)
                   ▼
            Human Review Queue
            (dashboard, mobile, push notification)
```

Approval requests can be delivered to mobile devices, enabling users to approve or deny agent spending from anywhere — a phone notification while you're at lunch, a quick tap to authorize or block. The agent works for you, but you remain in control.

---

## Features

### 8-Check Policy Engine

Every payment request is evaluated against 8 rules before the OWS wallet signs:

| # | Check | What it does |
|---|-------|-------------|
| 1 | **Per-Transaction Limit** | Blocks any single payment above a threshold (e.g. $5) |
| 2 | **Daily Budget** | Caps total daily spending (e.g. $25/day) |
| 3 | **Weekly Budget** | Caps weekly spending (e.g. $100/week) |
| 4 | **Monthly Budget** | Caps monthly spending (e.g. $300/month) |
| 5 | **Chain Allowlist** | Only permits transactions on approved chains (e.g. Base, Solana) |
| 6 | **Address Allowlist** | Restricts destinations to known/trusted addresses |
| 7 | **Method Allowlist** | Controls what actions the agent can perform (transfer, x402, swap) |
| 8 | **Human Review Threshold** | Escalates high-value transactions for manual approval |

If any check fails, the transaction is **denied** or **escalated** to a human reviewer.

### x402 Micropayments

Agents can call pay-per-use APIs via the [x402 protocol](https://x402.org). The policy engine gates every micropayment — small calls auto-approve within budget, expensive ones get blocked.

```
Agent fetches https://api.example.com/market-data
  → Server returns HTTP 402 (Payment Required): $0.05
  → Policy engine: ✓ within limits
  → OWS wallet signs payment
  → Server returns data
```

### Human-in-the-Loop Review

When a payment exceeds policy limits, it enters a review queue. The human owner can:

- **Approve** — the transaction executes immediately
- **Deny** — the agent is informed and must find an alternative

This review flow is designed to extend beyond the dashboard. Approval requests can be pushed to **mobile devices** (phone, tablet, smartwatch) via push notifications, Telegram bots, or any messaging channel — so the human owner retains real-time control over agent spending without being tethered to a desktop.

### OWS Wallet Integration

All key management is handled by the [Open Wallet Standard](https://openwallet.sh). Private keys are encrypted at rest and never exposed to agent code. The gateway communicates with OWS through its SDK — the agent never touches raw keys.

### MCP Compatible

7 tools exposed via the [Model Context Protocol](https://modelcontextprotocol.io), compatible with Claude, LangChain, and any MCP-enabled agent framework:

| Tool | Description |
|------|-------------|
| `ows_create_wallet` | Create/retrieve an OWS wallet with a policy preset |
| `ows_check_balance` | Query wallet balance and budget usage |
| `ows_send_payment` | Send a policy-gated payment via OWS |
| `ows_sign_message` | Sign a message (policy-gated) |
| `ows_x402_fetch` | Fetch a URL with automatic x402 micropayment |
| `ows_get_policy` | View current policy configuration and budget state |
| `ows_request_approval` | Escalate a payment for human review |

### Built on @yault/aesp

This project extends [`@yault/aesp`](https://www.npmjs.com/package/@yault/aesp) (Agent Economic Sovereignty Protocol), adapting its `PolicyEngine` and `BudgetTracker` for OWS wallets. AESP policies can be imported and exported bidirectionally:

```typescript
import { PolicyGate } from '@yault/aesp-ows-gateway/policy';

const gate = new PolicyGate();
const policy = PolicyGate.fromAESPPolicy(aespConditions, agentId, 'My Agent', 'wallet-1');
gate.addPolicy(policy);
```

---

## Quick Start

```bash
# Install dependencies
npm install

# Run CLI demo (3 scenarios)
npm run demo

# Run web demo (React dashboard)
cd web && npm install && npm run dev
```

### CLI Demo

```bash
npm run demo:budget    # Budget enforcement — approve, deny, exhaust budget
npm run demo:x402      # x402 micropayments — auto-pay APIs, block expensive ones
npm run demo:review    # Human review — escalate, approve, deny
```

### Web Demo

A single-page React dashboard for screen recording:

```bash
cd web && npm run dev
# Opens http://localhost:5173
# Click "Start Demo" — 5 scenarios auto-run in 15 seconds
# Final step waits for you to click Approve/Deny
```

---

## Architecture

```
┌──────────────────────────────────────────┐
│       AESP-OWS Gateway (MCP Server)     │
│                                          │
│  ┌────────────┐  ┌───────────────────┐  │
│  │  Policy     │  │  Budget           │  │
│  │  Engine     │  │  Tracker          │  │
│  │  (8 checks) │  │  (daily/wk/mo)   │  │
│  └──────┬──────┘  └────────┬─────────┘  │
│         │                  │             │
│  ┌──────▼──────────────────▼──────────┐  │
│  │        OWS Bridge Layer            │  │
│  │   create wallet, sign, send        │  │
│  └──────────────┬─────────────────────┘  │
│  ┌──────────────▼─────────────────────┐  │
│  │      x402 Payment Client           │  │
│  │   auto-handle HTTP 402 responses   │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │      Human Review Queue            │  │
│  │   dashboard / mobile / push        │  │
│  └────────────────────────────────────┘  │
└──────────────────────────────────────────┘
                    │
                    ▼
             OWS Wallet (~/.ows/)
          encrypted keys, multi-chain
```

---

## Why This Matters

The autonomous economy is coming. AI agents will hold wallets, make payments, and transact on our behalf. But the history of finance teaches us that unchecked spending power — whether held by humans or machines — leads to disaster.

AESP-OWS Gateway is a statement: **agents can be autonomous and governed at the same time.** The policy engine doesn't slow the agent down — it keeps it on the rails. And when something doesn't fit the rules, the human is always one tap away from making the call.

This is not about limiting AI. It's about ensuring that as agents gain economic agency, the humans they serve never lose sovereignty over their own money.

---

## Built With

- [`@yault/aesp`](https://www.npmjs.com/package/@yault/aesp) — Agent Economic Sovereignty Protocol
- [`@open-wallet-standard/core`](https://www.npmjs.com/package/@open-wallet-standard/core) — Open Wallet Standard SDK
- [x402 Protocol](https://x402.org) — HTTP-native micropayments
- [Yallet](https://yault.xyz) — Digital sovereignty platform

## License

Apache-2.0
