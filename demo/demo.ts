#!/usr/bin/env npx tsx
// ============================================================================
// AESP-OWS Gateway — Interactive Demo
// ============================================================================
// Runs all 3 scenarios sequentially with colored output.
// Usage: npm run demo
// ============================================================================

import { runBudgetDemo } from './scenario-budget.js';
import { runX402Demo } from './scenario-x402.js';
import { runReviewDemo } from './scenario-review.js';

const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';
const CYAN = '\x1b[36m';
const YELLOW = '\x1b[33m';

function banner(text: string) {
  const line = '═'.repeat(70);
  console.log(`\n${CYAN}${line}${RESET}`);
  console.log(`${CYAN}║${RESET} ${BOLD}${text}${RESET}`);
  console.log(`${CYAN}${line}${RESET}\n`);
}

async function main() {
  console.log(`
${BOLD}╔══════════════════════════════════════════════════════════════════════╗
║                                                                      ║
║   ${CYAN}AESP-OWS Gateway${RESET}${BOLD} — Policy-Gated AI Agent Payments                 ║
║                                                                      ║
║   Track 2: Agent Spend Governance & Identity                         ║
║   OWS Hackathon • April 2026                                         ║
║                                                                      ║
╚══════════════════════════════════════════════════════════════════════╝${RESET}
`);

  console.log(`${DIM}This demo shows how AESP enforces spending policies on OWS wallets,${RESET}`);
  console.log(`${DIM}preventing AI agents from overspending while enabling autonomous payments.${RESET}\n`);

  // Scenario 1: Budget Enforcement
  banner('SCENARIO 1: Budget Enforcement');
  console.log(`${YELLOW}An AI agent tries to make payments. The policy engine enforces`);
  console.log(`per-transaction limits, daily budgets, and blocks overspending.${RESET}\n`);
  await runBudgetDemo();

  // Scenario 2: x402 Micropayments
  banner('SCENARIO 2: x402 Pay-Per-Call Micropayments');
  console.log(`${YELLOW}An AI agent fetches data from x402-gated APIs. Small payments`);
  console.log(`are auto-approved; large ones get blocked by policy.${RESET}\n`);
  await runX402Demo();

  // Scenario 3: Human Review
  banner('SCENARIO 3: Human-in-the-Loop Review');
  console.log(`${YELLOW}A payment exceeds the review threshold. The system escalates`);
  console.log(`to a human reviewer before the transaction can proceed.${RESET}\n`);
  await runReviewDemo();

  console.log(`
${BOLD}╔══════════════════════════════════════════════════════════════════════╗
║                                                                      ║
║   ${CYAN}Demo Complete!${RESET}${BOLD}                                                     ║
║                                                                      ║
║   Key Takeaways:                                                     ║
║   • 8-check policy engine gates every OWS wallet transaction         ║
║   • Budget tracking (daily/weekly/monthly) prevents overspending     ║
║   • x402 micropayments auto-approved within policy limits            ║
║   • Human review escalation for high-value transactions              ║
║   • All signing done via OWS — keys never exposed to agent           ║
║                                                                      ║
╚══════════════════════════════════════════════════════════════════════╝${RESET}
`);
}

main().catch(console.error);
