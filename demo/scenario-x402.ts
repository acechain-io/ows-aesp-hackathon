// ============================================================================
// Demo Scenario 2: x402 Pay-Per-Call Micropayments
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

export async function runX402Demo() {
  const server = new AESPOWSServer('demo-agent-x402');
  await server.init();

  // Setup wallet
  step(1, 'Create wallet with default policy for x402 payments');
  await server.handleToolCall({
    name: 'ows_create_wallet',
    arguments: { wallet_name: 'research-agent', policy_preset: 'default' },
  });
  // Disable first-pay review for this demo
  const policy = server.getPolicyGate().getPolicy('demo-agent-x402');
  if (policy) policy.conditions.requireReviewForFirstPay = false;
  log('🔑', 'Wallet "research-agent" created with default policy');
  log('📋', 'Allowed methods: transfer, x402, swap');

  // x402 fetch: cheap endpoint ($0.01)
  step(2, 'Fetch weather data — $0.01 (auto-approved)');
  const fetch1 = await server.handleToolCall({
    name: 'ows_x402_fetch',
    arguments: { url: 'https://api.example.com/weather' },
  });
  const fetch1Data = JSON.parse(fetch1.content[0].text);
  if (fetch1Data.response.status === 200) {
    log(`${GREEN}✓${RESET}`, `${GREEN}PAID & RECEIVED${RESET} — $${fetch1Data.payment?.amount ?? '0.01'}`);
    log('📦', `Data: ${fetch1Data.response.body}`);
  } else {
    log(`${RED}✗${RESET}`, `Failed: ${fetch1Data.response.body}`);
  }

  // x402 fetch: moderate endpoint ($0.05)
  step(3, 'Fetch market data — $0.05 (auto-approved)');
  const fetch2 = await server.handleToolCall({
    name: 'ows_x402_fetch',
    arguments: { url: 'https://api.example.com/market-data' },
  });
  const fetch2Data = JSON.parse(fetch2.content[0].text);
  if (fetch2Data.response.status === 200) {
    log(`${GREEN}✓${RESET}`, `${GREEN}PAID & RECEIVED${RESET} — $${fetch2Data.payment?.amount ?? '0.05'}`);
    log('📦', `Data: ${fetch2Data.response.body}`);
  }

  // x402 fetch: pricier endpoint ($0.50)
  step(4, 'Fetch premium analysis — $0.50 (auto-approved)');
  const fetch3 = await server.handleToolCall({
    name: 'ows_x402_fetch',
    arguments: { url: 'https://api.example.com/premium-analysis' },
  });
  const fetch3Data = JSON.parse(fetch3.content[0].text);
  if (fetch3Data.response.status === 200) {
    log(`${GREEN}✓${RESET}`, `${GREEN}PAID & RECEIVED${RESET} — $${fetch3Data.payment?.amount ?? '0.50'}`);
    log('📦', `Data: ${fetch3Data.response.body}`);
  }

  // x402 fetch: research report ($2.00)
  step(5, 'Fetch research report — $2.00 (auto-approved, within limits)');
  const fetch4 = await server.handleToolCall({
    name: 'ows_x402_fetch',
    arguments: { url: 'https://api.example.com/research' },
  });
  const fetch4Data = JSON.parse(fetch4.content[0].text);
  if (fetch4Data.response.status === 200) {
    log(`${GREEN}✓${RESET}`, `${GREEN}PAID & RECEIVED${RESET} — $${fetch4Data.payment?.amount ?? '2.00'}`);
    log('📦', `Data: ${fetch4Data.response.body}`);
  }

  // x402 fetch: expensive model ($15.00) — should be BLOCKED
  step(6, 'Fetch expensive model inference — $15.00 (BLOCKED by policy)');
  const fetch5 = await server.handleToolCall({
    name: 'ows_x402_fetch',
    arguments: { url: 'https://api.example.com/expensive-model' },
  });
  const fetch5Data = JSON.parse(fetch5.content[0].text);
  if (fetch5Data.response.status === 402) {
    log(`${RED}✗${RESET}`, `${RED}BLOCKED${RESET} — ${fetch5Data.response.body}`);
    log('💡', 'Payment exceeds per-transaction limit ($5.00). Agent cannot overspend.');
  }

  // Show total spend
  step(7, 'Total x402 spending summary');
  const state = await server.handleToolCall({
    name: 'ows_get_policy',
    arguments: { include_history: 'true' },
  });
  const stateData = JSON.parse(state.content[0].text);
  log('📊', `Total x402 calls: ${stateData.budget.transactionCount}`);
  log('💵', `Daily spent: $${stateData.budget.dailySpent}`);
  log('💰', `Daily remaining: $${stateData.budget.remaining?.daily ?? 'N/A'}`);

  if (stateData.recentTransactions) {
    console.log(`\n${DIM}  Recent transactions:${RESET}`);
    for (const tx of stateData.recentTransactions) {
      console.log(`${DIM}    • $${tx.amount} via ${tx.method} → ${tx.to.slice(0, 10)}... (${tx.status})${RESET}`);
    }
  }
  console.log();
}

// Allow running standalone
if (process.argv[1]?.endsWith('scenario-x402.ts') || process.argv[1]?.endsWith('scenario-x402.js')) {
  runX402Demo().catch(console.error);
}
