// ============================================================================
// Demo Scenario 3: Human-in-the-Loop Review
// ============================================================================

import { AESPOWSServer } from '../src/mcp/server.js';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

function log(icon: string, msg: string) {
  console.log(`  ${icon}  ${msg}`);
}

function step(n: number, desc: string) {
  console.log(`\n${BOLD}  Step ${n}: ${desc}${RESET}`);
  console.log(`${DIM}  ${'─'.repeat(60)}${RESET}`);
}

export async function runReviewDemo() {
  const server = new AESPOWSServer('demo-agent-review');
  await server.init();

  // Setup
  step(1, 'Create wallet with default policy (review threshold: $10.00)');
  const walletResult = await server.handleToolCall({
    name: 'ows_create_wallet',
    arguments: { wallet_name: 'autonomous-buyer', policy_preset: 'default' },
  });
  const walletData = JSON.parse(walletResult.content[0].text);
  log('🔑', `Wallet created: ${walletData.wallet.name}`);
  log('📋', `Review threshold: $${walletData.policy.conditions.requireReviewAbove}`);
  log('📋', `First payment review: ${walletData.policy.conditions.requireReviewForFirstPay}`);

  // Step 2: First payment triggers review (requireReviewForFirstPay = true)
  step(2, 'First payment ($1.00) — triggers first-payment review');
  const pay1 = await server.handleToolCall({
    name: 'ows_send_payment',
    arguments: {
      to: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      amount: '1.00',
      chain: 'eip155:8453',
    },
  });
  const pay1Data = JSON.parse(pay1.content[0].text);
  if (pay1Data.status === 'denied' && pay1Data.escalation === 'review') {
    log(`${YELLOW}⏸${RESET}`, `${YELLOW}ESCALATED${RESET} — ${pay1Data.reason}`);
    log('💡', `Hint: ${pay1Data.hint}`);
  }

  // Step 3: Submit for review
  step(3, 'Agent submits payment for human review');
  const review1 = await server.handleToolCall({
    name: 'ows_request_approval',
    arguments: {
      to: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      amount: '1.00',
      chain: 'eip155:8453',
      reason: 'Initial payment to verify API service provider',
    },
  });
  const review1Data = JSON.parse(review1.content[0].text);
  log('📝', `Review submitted: ${review1Data.reviewId}`);
  log('📋', `Status: ${review1Data.status}`);

  // Step 4: Human approves
  step(4, 'Human reviewer approves the payment');
  const policyGate = server.getPolicyGate();
  const pending = policyGate.getPendingReviews();
  if (pending.length > 0) {
    const approved = policyGate.approveReview(pending[0].reviewId);
    log(`${GREEN}✓${RESET}`, `${GREEN}APPROVED${RESET} by human reviewer`);

    // Now record the transaction manually (simulating post-approval execution)
    policyGate.recordTransaction(pending[0].request, `0x${'a'.repeat(64)}`);
    log('💸', 'Transaction executed post-approval');
  }

  // Step 5: Now subsequent small payments pass (first-pay done)
  step(5, 'Subsequent payment ($3.00) — auto-approved (first-pay review complete)');
  const pay2 = await server.handleToolCall({
    name: 'ows_send_payment',
    arguments: {
      to: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      amount: '3.00',
      chain: 'eip155:8453',
    },
  });
  const pay2Data = JSON.parse(pay2.content[0].text);
  if (pay2Data.status === 'sent') {
    log(`${GREEN}✓${RESET}`, `${GREEN}AUTO-APPROVED${RESET} — $3.00 sent`);
    log('💰', `Daily remaining: $${pay2Data.budgetRemaining.daily}`);
  }

  // Step 6: Payment above review threshold
  step(6, 'Large payment ($12.00) — exceeds review threshold ($10.00)');
  const pay3 = await server.handleToolCall({
    name: 'ows_send_payment',
    arguments: {
      to: '0xcccccccccccccccccccccccccccccccccccccccc',
      amount: '12.00',
      chain: 'eip155:8453',
    },
  });
  const pay3Data = JSON.parse(pay3.content[0].text);
  if (pay3Data.status === 'denied') {
    log(`${YELLOW}⏸${RESET}`, `${YELLOW}ESCALATED${RESET} — ${pay3Data.reason}`);

    // Show the review flow
    console.log(`\n${DIM}  ┌─────────────────────────────────────────────────────┐${RESET}`);
    console.log(`${DIM}  │  ${CYAN}HUMAN REVIEW DASHBOARD${RESET}${DIM}                              │${RESET}`);
    console.log(`${DIM}  │                                                     │${RESET}`);
    console.log(`${DIM}  │  Agent: demo-agent-review                           │${RESET}`);
    console.log(`${DIM}  │  Amount: $12.00 USDC                                │${RESET}`);
    console.log(`${DIM}  │  To: 0xcccccccc...                                  │${RESET}`);
    console.log(`${DIM}  │  Chain: Base (eip155:8453)                          │${RESET}`);
    console.log(`${DIM}  │  Policy Violation: Exceeds $10.00 review threshold  │${RESET}`);
    console.log(`${DIM}  │                                                     │${RESET}`);
    console.log(`${DIM}  │  [${GREEN} APPROVE ${RESET}${DIM}]  [${RED} DENY ${RESET}${DIM}]                            │${RESET}`);
    console.log(`${DIM}  └─────────────────────────────────────────────────────┘${RESET}`);

    // Simulate denial
    console.log(`\n  ${RED}✗${RESET}  ${RED}DENIED${RESET} by human reviewer — amount too high for autonomous agent`);
  }

  // Step 7: Final state
  step(7, 'Final audit trail');
  const state = await server.handleToolCall({
    name: 'ows_get_policy',
    arguments: { include_history: 'true' },
  });
  const stateData = JSON.parse(state.content[0].text);
  log('📊', `Total approved transactions: ${stateData.budget.transactionCount}`);
  log('💵', `Total daily spend: $${stateData.budget.dailySpent}`);

  console.log(`\n${DIM}  Audit trail:${RESET}`);
  if (stateData.recentTransactions) {
    for (const tx of stateData.recentTransactions) {
      const statusIcon = tx.status === 'settled' ? `${GREEN}✓${RESET}` : `${YELLOW}?${RESET}`;
      console.log(`${DIM}    ${statusIcon} $${tx.amount} → ${tx.to.slice(0, 10)}... [${tx.status}]${RESET}`);
    }
  }
  console.log();
}

// Allow running standalone
if (process.argv[1]?.endsWith('scenario-review.ts') || process.argv[1]?.endsWith('scenario-review.js')) {
  runReviewDemo().catch(console.error);
}
