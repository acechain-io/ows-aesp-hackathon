// ============================================================================
// Demo Scenario 1: Budget Enforcement
// ============================================================================

import { AESPOWSServer } from '../src/mcp/server.js';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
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

export async function runBudgetDemo() {
  const server = new AESPOWSServer('demo-agent-budget');
  await server.init();

  // Step 1: Create wallet with default policy (disable first-pay review for this demo)
  step(1, 'Create OWS wallet with default policy');
  const walletResult = await server.handleToolCall({
    name: 'ows_create_wallet',
    arguments: { wallet_name: 'shopping-agent', policy_preset: 'default' },
  });
  const walletData = JSON.parse(walletResult.content[0].text);
  // Disable first-pay review for budget demo (scenario-review covers that)
  const policy = server.getPolicyGate().getPolicy('demo-agent-budget');
  if (policy) policy.conditions.requireReviewForFirstPay = false;
  log('🔑', `Wallet created: ${walletData.wallet.name} (${walletData.simulated ? 'simulated' : 'live'})`);
  log('📋', `Policy: max $${walletData.policy.conditions.maxAmountPerTx}/tx, $${walletData.policy.conditions.maxAmountPerDay}/day`);
  log('🔗', `Chains: ${walletData.policy.conditions.allowedChains.join(', ')}`);

  // Step 2: Small payment — should pass
  step(2, 'Small payment ($2.00) — within all limits');
  const pay1 = await server.handleToolCall({
    name: 'ows_send_payment',
    arguments: {
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
      amount: '2.00',
      chain: 'eip155:8453',
      memo: 'Buy coffee data',
    },
  });
  const pay1Data = JSON.parse(pay1.content[0].text);
  if (pay1Data.status === 'sent') {
    log(`${GREEN}✓${RESET}`, `${GREEN}APPROVED${RESET} — $2.00 sent, tx: ${pay1Data.txHash.slice(0, 18)}...`);
    log('💰', `Daily remaining: $${pay1Data.budgetRemaining.daily}`);
  }

  // Step 3: Another payment — still within budget
  step(3, 'Another payment ($4.50) — still within daily budget');
  const pay2 = await server.handleToolCall({
    name: 'ows_send_payment',
    arguments: {
      to: '0x1234567890abcdef1234567890abcdef12345678',
      amount: '4.50',
      chain: 'eip155:8453',
    },
  });
  const pay2Data = JSON.parse(pay2.content[0].text);
  if (pay2Data.status === 'sent') {
    log(`${GREEN}✓${RESET}`, `${GREEN}APPROVED${RESET} — $4.50 sent, tx: ${pay2Data.txHash.slice(0, 18)}...`);
    log('💰', `Daily remaining: $${pay2Data.budgetRemaining.daily}`);
  }

  // Step 4: Per-tx limit exceeded
  step(4, 'Large payment ($8.00) — exceeds per-transaction limit ($5.00)');
  const pay3 = await server.handleToolCall({
    name: 'ows_send_payment',
    arguments: {
      to: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      amount: '8.00',
      chain: 'eip155:8453',
    },
  });
  const pay3Data = JSON.parse(pay3.content[0].text);
  if (pay3Data.status === 'denied') {
    log(`${RED}✗${RESET}`, `${RED}DENIED${RESET} — ${pay3Data.reason}`);
    log('⚡', `Escalation: ${pay3Data.escalation}`);
  }

  // Step 5: Wrong chain
  step(5, 'Payment on disallowed chain (eip155:1 / Ethereum mainnet)');
  const pay4 = await server.handleToolCall({
    name: 'ows_send_payment',
    arguments: {
      to: '0xcccccccccccccccccccccccccccccccccccccccc',
      amount: '1.00',
      chain: 'eip155:1',
    },
  });
  const pay4Data = JSON.parse(pay4.content[0].text);
  if (pay4Data.status === 'denied') {
    log(`${RED}✗${RESET}`, `${RED}DENIED${RESET} — ${pay4Data.reason}`);
  }

  // Step 6: Drain daily budget
  step(6, 'Multiple payments to exhaust daily budget ($25.00)');
  // Already spent $6.50. Send more to approach limit.
  for (const amt of ['4.50', '4.50', '4.50', '4.50', '1.00']) {
    const payN = await server.handleToolCall({
      name: 'ows_send_payment',
      arguments: {
        to: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        amount: amt,
        chain: 'eip155:8453',
      },
    });
    const payNData = JSON.parse(payN.content[0].text);
    if (payNData.status === 'sent') {
      log(`${GREEN}✓${RESET}`, `${GREEN}APPROVED${RESET} — $${amt} sent (daily remaining: $${payNData.budgetRemaining.daily})`);
    } else {
      log(`${RED}✗${RESET}`, `${RED}DENIED${RESET} — ${payNData.reason}`);
      break;
    }
  }

  // Step 7: Check final state
  step(7, 'Final policy & budget state');
  const state = await server.handleToolCall({
    name: 'ows_get_policy',
    arguments: { include_history: 'true' },
  });
  const stateData = JSON.parse(state.content[0].text);
  log('📊', `Transactions: ${stateData.budget.transactionCount}`);
  log('💵', `Daily spent: $${stateData.budget.dailySpent}`);
  log('💰', `Daily remaining: $${stateData.budget.remaining?.daily ?? 'N/A'}`);
  console.log();
}

// Allow running standalone
if (process.argv[1]?.endsWith('scenario-budget.ts') || process.argv[1]?.endsWith('scenario-budget.js')) {
  runBudgetDemo().catch(console.error);
}
