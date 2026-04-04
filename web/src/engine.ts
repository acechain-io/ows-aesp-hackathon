// ============================================================================
// Browser Engine — Self-contained AESP-OWS gateway for web demo
// ============================================================================
// Reimplements the core logic in-browser without Node.js dependencies.
// No OWS SDK needed — always runs in simulated mode.
// ============================================================================

// --- Types ---

export interface WalletInfo {
  id: string;
  name: string;
  accounts: { chainId: string; address: string }[];
}

export interface PolicyConditions {
  maxAmountPerTx: string;
  maxAmountPerDay: string;
  maxAmountPerWeek: string;
  maxAmountPerMonth: string;
  allowedChains: string[];
  allowedMethods: string[];
  requireReviewAbove: string;
  requireReviewForFirstPay: boolean;
}

export interface TransactionRecord {
  id: string;
  amount: string;
  chain: string;
  method: string;
  to: string;
  timestamp: string;
  txHash: string;
  status: 'approved' | 'denied' | 'pending_review' | 'settled';
}

export interface BudgetState {
  dailySpent: number;
  weeklySpent: number;
  monthlySpent: number;
  dailyLimit: number;
  weeklyLimit: number;
  monthlyLimit: number;
  transactions: TransactionRecord[];
}

export interface PolicyDecision {
  approved: boolean;
  reason: string;
  escalation: 'none' | 'review';
}

export interface PendingReview {
  reviewId: string;
  to: string;
  amount: string;
  chain: string;
  reason: string;
}

export interface X402Endpoint {
  url: string;
  label: string;
  price: string;
  description: string;
}

export interface X402Result {
  paid: boolean;
  blocked: boolean;
  amount: string;
  data?: string;
  reason?: string;
}

// --- Helpers ---

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function randomHex(len: number): string {
  const c = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < len; i++) s += c[(Math.random() * 16) | 0];
  return s;
}

function parseAmt(s: string): number {
  return parseFloat(s) || 0;
}

// --- Engine ---

export class DemoEngine {
  wallet: WalletInfo | null = null;
  policy: PolicyConditions | null = null;
  budget: BudgetState = {
    dailySpent: 0, weeklySpent: 0, monthlySpent: 0,
    dailyLimit: 0, weeklyLimit: 0, monthlyLimit: 0,
    transactions: [],
  };
  pendingReviews: PendingReview[] = [];
  private agentId: string;
  private firstPayDone = false;

  constructor(agentId?: string) {
    this.agentId = agentId ?? `agent-${uid()}`;
  }

  getAgentId(): string {
    return this.agentId;
  }

  // --- Wallet ---

  createWallet(name: string, preset: 'default' | 'strict' = 'default'): WalletInfo {
    this.wallet = {
      id: uid(),
      name,
      accounts: [
        { chainId: 'eip155:8453', address: `0x${randomHex(40)}` },
        { chainId: 'solana:mainnet', address: randomHex(44) },
      ],
    };

    this.policy = preset === 'strict'
      ? {
          maxAmountPerTx: '1.00',
          maxAmountPerDay: '5.00',
          maxAmountPerWeek: '20.00',
          maxAmountPerMonth: '50.00',
          allowedChains: ['eip155:84532'],
          allowedMethods: ['x402'],
          requireReviewAbove: '2.00',
          requireReviewForFirstPay: true,
        }
      : {
          maxAmountPerTx: '5.00',
          maxAmountPerDay: '25.00',
          maxAmountPerWeek: '100.00',
          maxAmountPerMonth: '300.00',
          allowedChains: ['eip155:8453', 'eip155:84532', 'solana:mainnet'],
          allowedMethods: ['transfer', 'x402', 'swap'],
          requireReviewAbove: '10.00',
          requireReviewForFirstPay: true,
        };

    this.budget = {
      dailySpent: 0, weeklySpent: 0, monthlySpent: 0,
      dailyLimit: parseAmt(this.policy.maxAmountPerDay),
      weeklyLimit: parseAmt(this.policy.maxAmountPerWeek),
      monthlyLimit: parseAmt(this.policy.maxAmountPerMonth),
      transactions: [],
    };
    this.firstPayDone = false;
    this.pendingReviews = [];

    return this.wallet;
  }

  // --- Policy Evaluation (8 checks) ---

  evaluate(to: string, amount: string, chain: string, method: string): PolicyDecision {
    const p = this.policy!;
    const amt = parseAmt(amount);

    // Check 1: Per-tx limit
    if (amt > parseAmt(p.maxAmountPerTx)) {
      return { approved: false, reason: `Amount $${amount} exceeds per-tx limit of $${p.maxAmountPerTx}`, escalation: 'review' };
    }

    // Check 2: Daily
    if (this.budget.dailySpent + amt > parseAmt(p.maxAmountPerDay)) {
      return { approved: false, reason: `Would exceed daily budget: $${this.budget.dailySpent.toFixed(2)} + $${amount} > $${p.maxAmountPerDay}`, escalation: 'review' };
    }

    // Check 3: Weekly
    if (this.budget.weeklySpent + amt > parseAmt(p.maxAmountPerWeek)) {
      return { approved: false, reason: `Would exceed weekly budget`, escalation: 'review' };
    }

    // Check 4: Monthly
    if (this.budget.monthlySpent + amt > parseAmt(p.maxAmountPerMonth)) {
      return { approved: false, reason: `Would exceed monthly budget`, escalation: 'review' };
    }

    // Check 5: Chain
    if (p.allowedChains.length > 0 && !p.allowedChains.includes(chain)) {
      return { approved: false, reason: `Chain ${chain} not in allowlist`, escalation: 'none' };
    }

    // Check 6: Method
    if (p.allowedMethods.length > 0 && !p.allowedMethods.includes(method)) {
      return { approved: false, reason: `Method "${method}" not allowed`, escalation: 'none' };
    }

    // Check 7: Review threshold
    const reviewThreshold = parseAmt(p.requireReviewAbove);
    if (reviewThreshold > 0 && amt >= reviewThreshold) {
      return { approved: false, reason: `Amount $${amount} >= review threshold $${p.requireReviewAbove}`, escalation: 'review' };
    }

    // Check 8: First payment review
    if (p.requireReviewForFirstPay && !this.firstPayDone) {
      return { approved: false, reason: 'First payment requires human review', escalation: 'review' };
    }

    return { approved: true, reason: 'All 8 policy checks passed', escalation: 'none' };
  }

  // --- Send Payment ---

  sendPayment(to: string, amount: string, chain: string, method = 'transfer'): {
    decision: PolicyDecision;
    tx?: TransactionRecord;
  } {
    const decision = this.evaluate(to, amount, chain, method);
    if (!decision.approved) {
      return { decision };
    }

    const amt = parseAmt(amount);
    this.budget.dailySpent += amt;
    this.budget.weeklySpent += amt;
    this.budget.monthlySpent += amt;

    const tx: TransactionRecord = {
      id: uid(),
      amount,
      chain,
      method,
      to,
      timestamp: new Date().toISOString(),
      txHash: `0x${randomHex(64)}`,
      status: 'settled',
    };
    this.budget.transactions.push(tx);
    return { decision, tx };
  }

  // --- x402 ---

  static readonly X402_ENDPOINTS: X402Endpoint[] = [
    { url: 'https://api.example.com/weather', label: 'Weather API', price: '0.01', description: 'Current weather data' },
    { url: 'https://api.example.com/market-data', label: 'Market Data', price: '0.05', description: 'Crypto price feeds' },
    { url: 'https://api.example.com/premium-analysis', label: 'Premium Analysis', price: '0.50', description: 'AI market analysis' },
    { url: 'https://api.example.com/research', label: 'Research Report', price: '2.00', description: 'Full DeFi landscape report' },
    { url: 'https://api.example.com/expensive-model', label: 'GPT-5 Inference', price: '15.00', description: 'High-cost model inference' },
  ];

  private static readonly X402_RESPONSES: Record<string, string> = {
    'https://api.example.com/weather': '{"temp": 72, "condition": "sunny", "city": "San Francisco"}',
    'https://api.example.com/market-data': '{"BTC": "$98,500", "ETH": "$3,850", "SOL": "$185"}',
    'https://api.example.com/premium-analysis': '{"analysis": "Strong bullish signal on BTC/USD pair, support at $96k"}',
    'https://api.example.com/research': '{"report": "Comprehensive DeFi Q2 2026: 50 protocols, $180B TVL, 340% YoY growth"}',
    'https://api.example.com/expensive-model': '{"result": "High-cost inference result from GPT-5"}',
  };

  x402Fetch(url: string): X402Result {
    const endpoint = DemoEngine.X402_ENDPOINTS.find(e => e.url === url);
    if (!endpoint) return { paid: false, blocked: true, amount: '0', reason: 'Unknown endpoint' };

    const decision = this.evaluate(
      '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
      endpoint.price,
      'eip155:8453',
      'x402',
    );

    if (!decision.approved) {
      return { paid: false, blocked: true, amount: endpoint.price, reason: decision.reason };
    }

    // Record payment
    const amt = parseAmt(endpoint.price);
    this.budget.dailySpent += amt;
    this.budget.weeklySpent += amt;
    this.budget.monthlySpent += amt;

    const tx: TransactionRecord = {
      id: uid(),
      amount: endpoint.price,
      chain: 'eip155:8453',
      method: 'x402',
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
      timestamp: new Date().toISOString(),
      txHash: `0x${randomHex(64)}`,
      status: 'settled',
    };
    this.budget.transactions.push(tx);

    return {
      paid: true,
      blocked: false,
      amount: endpoint.price,
      data: DemoEngine.X402_RESPONSES[url] ?? '{}',
    };
  }

  // --- Human Review ---

  submitForReview(to: string, amount: string, chain: string, reason: string): string {
    const reviewId = uid();
    this.pendingReviews.push({ reviewId, to, amount, chain, reason });
    return reviewId;
  }

  approveReview(reviewId: string): TransactionRecord | null {
    const idx = this.pendingReviews.findIndex(r => r.reviewId === reviewId);
    if (idx < 0) return null;
    const review = this.pendingReviews.splice(idx, 1)[0];

    this.firstPayDone = true;
    const amt = parseAmt(review.amount);
    this.budget.dailySpent += amt;
    this.budget.weeklySpent += amt;
    this.budget.monthlySpent += amt;

    const tx: TransactionRecord = {
      id: uid(),
      amount: review.amount,
      chain: review.chain,
      method: 'transfer',
      to: review.to,
      timestamp: new Date().toISOString(),
      txHash: `0x${randomHex(64)}`,
      status: 'settled',
    };
    this.budget.transactions.push(tx);
    return tx;
  }

  denyReview(reviewId: string): boolean {
    const idx = this.pendingReviews.findIndex(r => r.reviewId === reviewId);
    if (idx < 0) return false;
    this.pendingReviews.splice(idx, 1);
    return true;
  }

  // --- Helpers ---

  disableFirstPayReview(): void {
    if (this.policy) this.policy.requireReviewForFirstPay = false;
    this.firstPayDone = true;
  }

  resetBudget(): void {
    this.budget.dailySpent = 0;
    this.budget.weeklySpent = 0;
    this.budget.monthlySpent = 0;
    this.budget.transactions = [];
    this.firstPayDone = false;
    this.pendingReviews = [];
  }

  getDailyRemaining(): number {
    return Math.max(0, this.budget.dailyLimit - this.budget.dailySpent);
  }

  getWeeklyRemaining(): number {
    return Math.max(0, this.budget.weeklyLimit - this.budget.weeklySpent);
  }

  getMonthlyRemaining(): number {
    return Math.max(0, this.budget.monthlyLimit - this.budget.monthlySpent);
  }
}
