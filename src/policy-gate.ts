// ============================================================================
// Policy Gate — AESP policy engine adapted for OWS transactions
// ============================================================================
//
// Extends @yault/aesp PolicyEngine & BudgetTracker for OWS wallet integration.
// Maps AESP's PolicyConditions to OWS-native policy rules.
//
// 8-check policy evaluation:
//   1. Per-transaction amount limit
//   2. Daily budget limit
//   3. Weekly budget limit
//   4. Monthly budget limit
//   5. Chain allowlist
//   6. Destination address allowlist
//   7. Method allowlist
//   8. Human review threshold
// ============================================================================

// Import AESP types for compatibility / re-export
import type {
  PolicyConditions as AESPPolicyConditions,
  AgentPolicy as AESPAgentPolicy,
  BudgetTransaction as AESPBudgetTransaction,
} from '@yault/aesp/types';

import type {
  AgentPolicy,
  PolicyConditions,
  PolicyDecision,
  PaymentRequest,
  BudgetState,
  TransactionRecord,
} from './types.js';
import { parseAmount, formatAmount, uuid } from './types.js';

// Re-export AESP core for consumers
export type { AESPPolicyConditions, AESPAgentPolicy, AESPBudgetTransaction };

export class PolicyGate {
  private policies: Map<string, AgentPolicy> = new Map();
  private budgets: Map<string, BudgetState> = new Map();
  private pendingReviews: Map<string, { request: PaymentRequest; resolve: (approved: boolean) => void }> = new Map();

  // --- Policy Management ---

  addPolicy(policy: AgentPolicy): void {
    this.policies.set(policy.id, policy);
    // Initialize budget tracker
    if (!this.budgets.has(policy.agentId)) {
      const now = new Date().toISOString();
      this.budgets.set(policy.agentId, {
        agentId: policy.agentId,
        dailySpent: 0n,
        weeklySpent: 0n,
        monthlySpent: 0n,
        lastDailyReset: now,
        lastWeeklyReset: now,
        lastMonthlyReset: now,
        transactions: [],
      });
    }
  }

  getPolicy(agentId: string): AgentPolicy | undefined {
    for (const p of this.policies.values()) {
      if (p.agentId === agentId) return p;
    }
    return undefined;
  }

  removePolicy(policyId: string): void {
    this.policies.delete(policyId);
  }

  // --- Core Evaluation ---

  evaluate(request: PaymentRequest): PolicyDecision {
    const policy = this.getPolicy(request.agentId);
    if (!policy) {
      return { approved: false, reason: 'No policy found for agent', escalation: 'none' };
    }

    // Check expiry
    if (policy.expiresAt && new Date(policy.expiresAt) < new Date()) {
      return { approved: false, reason: 'Agent policy has expired', escalation: 'none' };
    }

    const cond = policy.conditions;
    const amount = parseAmount(request.amount);
    const budget = this.getBudget(request.agentId);

    // Reset expired budget periods
    this.resetExpiredPeriods(budget);

    // CHECK 1: Per-transaction limit
    const maxPerTx = parseAmount(cond.maxAmountPerTx);
    if (amount > maxPerTx) {
      return {
        approved: false,
        reason: `Amount ${request.amount} exceeds per-transaction limit of ${cond.maxAmountPerTx}`,
        escalation: 'review',
      };
    }

    // CHECK 2: Daily budget
    const maxDaily = parseAmount(cond.maxAmountPerDay);
    if (budget.dailySpent + amount > maxDaily) {
      return {
        approved: false,
        reason: `Would exceed daily budget: ${formatAmount(budget.dailySpent)} + ${request.amount} > ${cond.maxAmountPerDay}`,
        escalation: 'review',
        budgetRemaining: this.getRemainingBudget(budget, cond),
      };
    }

    // CHECK 3: Weekly budget
    const maxWeekly = parseAmount(cond.maxAmountPerWeek);
    if (budget.weeklySpent + amount > maxWeekly) {
      return {
        approved: false,
        reason: `Would exceed weekly budget: ${formatAmount(budget.weeklySpent)} + ${request.amount} > ${cond.maxAmountPerWeek}`,
        escalation: 'review',
        budgetRemaining: this.getRemainingBudget(budget, cond),
      };
    }

    // CHECK 4: Monthly budget
    const maxMonthly = parseAmount(cond.maxAmountPerMonth);
    if (budget.monthlySpent + amount > maxMonthly) {
      return {
        approved: false,
        reason: `Would exceed monthly budget: ${formatAmount(budget.monthlySpent)} + ${request.amount} > ${cond.maxAmountPerMonth}`,
        escalation: 'review',
        budgetRemaining: this.getRemainingBudget(budget, cond),
      };
    }

    // CHECK 5: Chain allowlist
    if (cond.allowedChains.length > 0 && !cond.allowedChains.includes(request.chain)) {
      return {
        approved: false,
        reason: `Chain ${request.chain} not in allowlist: [${cond.allowedChains.join(', ')}]`,
        escalation: 'none',
      };
    }

    // CHECK 6: Address allowlist (empty = allow all)
    if (cond.allowedAddresses.length > 0 && !cond.allowedAddresses.includes(request.to)) {
      return {
        approved: false,
        reason: `Destination ${request.to} not in address allowlist`,
        escalation: 'review',
      };
    }

    // CHECK 7: Method allowlist
    if (cond.allowedMethods.length > 0 && !cond.allowedMethods.includes(request.method)) {
      return {
        approved: false,
        reason: `Method "${request.method}" not allowed. Permitted: [${cond.allowedMethods.join(', ')}]`,
        escalation: 'none',
      };
    }

    // CHECK 8: Human review threshold
    const reviewThreshold = parseAmount(cond.requireReviewAbove);
    if (reviewThreshold > 0n && amount >= reviewThreshold) {
      return {
        approved: false,
        reason: `Amount ${request.amount} >= review threshold ${cond.requireReviewAbove}, requires human approval`,
        escalation: 'review',
        budgetRemaining: this.getRemainingBudget(budget, cond),
      };
    }

    // CHECK for first payment review
    if (cond.requireReviewForFirstPay && budget.transactions.length === 0) {
      return {
        approved: false,
        reason: 'First payment requires human review',
        escalation: 'review',
        budgetRemaining: this.getRemainingBudget(budget, cond),
      };
    }

    // All checks passed
    return {
      approved: true,
      reason: 'All policy checks passed',
      escalation: 'none',
      budgetRemaining: this.getRemainingBudget(budget, cond),
    };
  }

  // --- Budget Tracking ---

  recordTransaction(request: PaymentRequest, txHash?: string): TransactionRecord {
    const budget = this.getBudget(request.agentId);
    const amount = parseAmount(request.amount);

    budget.dailySpent += amount;
    budget.weeklySpent += amount;
    budget.monthlySpent += amount;

    const record: TransactionRecord = {
      id: uuid(),
      amount: request.amount,
      chain: request.chain,
      method: request.method,
      to: request.to,
      timestamp: new Date().toISOString(),
      txHash,
      status: 'settled',
    };
    budget.transactions.push(record);
    return record;
  }

  getBudgetSummary(agentId: string): {
    dailySpent: string;
    weeklySpent: string;
    monthlySpent: string;
    transactionCount: number;
    remaining?: { daily: string; weekly: string; monthly: string };
  } {
    const budget = this.getBudget(agentId);
    this.resetExpiredPeriods(budget);
    const policy = this.getPolicy(agentId);
    const result: ReturnType<PolicyGate['getBudgetSummary']> = {
      dailySpent: formatAmount(budget.dailySpent),
      weeklySpent: formatAmount(budget.weeklySpent),
      monthlySpent: formatAmount(budget.monthlySpent),
      transactionCount: budget.transactions.length,
    };
    if (policy) {
      result.remaining = {
        daily: formatAmount(parseAmount(policy.conditions.maxAmountPerDay) - budget.dailySpent),
        weekly: formatAmount(parseAmount(policy.conditions.maxAmountPerWeek) - budget.weeklySpent),
        monthly: formatAmount(parseAmount(policy.conditions.maxAmountPerMonth) - budget.monthlySpent),
      };
    }
    return result;
  }

  getTransactionHistory(agentId: string, limit = 20): TransactionRecord[] {
    const budget = this.getBudget(agentId);
    return budget.transactions.slice(-limit);
  }

  // --- Human Review ---

  submitForReview(request: PaymentRequest): string {
    const reviewId = uuid();
    this.pendingReviews.set(reviewId, {
      request,
      resolve: () => {},
    });
    return reviewId;
  }

  getPendingReviews(): Array<{ reviewId: string; request: PaymentRequest }> {
    return Array.from(this.pendingReviews.entries()).map(([reviewId, { request }]) => ({
      reviewId,
      request,
    }));
  }

  approveReview(reviewId: string): boolean {
    const review = this.pendingReviews.get(reviewId);
    if (!review) return false;
    review.resolve(true);
    this.pendingReviews.delete(reviewId);
    return true;
  }

  denyReview(reviewId: string): boolean {
    const review = this.pendingReviews.get(reviewId);
    if (!review) return false;
    review.resolve(false);
    this.pendingReviews.delete(reviewId);
    return true;
  }

  // --- OWS Policy Sync ---

  /** Generate an OWS-native policy JSON from AESP policy */
  toOWSPolicy(policy: AgentPolicy): string {
    const rules: Array<Record<string, unknown>> = [];

    if (policy.conditions.allowedChains.length > 0) {
      rules.push({
        type: 'allowed_chains',
        chain_ids: policy.conditions.allowedChains,
      });
    }

    if (policy.expiresAt) {
      rules.push({
        type: 'expires_at',
        timestamp: policy.expiresAt,
      });
    }

    return JSON.stringify({
      id: `aesp-${policy.id}`,
      name: `AESP Policy: ${policy.agentLabel}`,
      version: 1,
      created_at: policy.createdAt,
      rules,
      action: 'deny',
    });
  }

  // --- AESP Interop ---

  /**
   * Import an AESP PolicyConditions object (from @yault/aesp) into this gateway.
   * Maps AESP field names to our format.
   */
  static fromAESPPolicy(
    aespConditions: AESPPolicyConditions,
    agentId: string,
    agentLabel: string,
    walletName: string,
  ): AgentPolicy {
    return {
      id: uuid(),
      agentId,
      agentLabel,
      walletName,
      conditions: {
        maxAmountPerTx: String(aespConditions.maxAmountPerTx),
        maxAmountPerDay: String(aespConditions.maxAmountPerDay),
        maxAmountPerWeek: String(aespConditions.maxAmountPerWeek),
        maxAmountPerMonth: String(aespConditions.maxAmountPerMonth),
        allowedChains: aespConditions.allowListChains ?? [],
        allowedAddresses: aespConditions.allowListAddresses ?? [],
        allowedMethods: aespConditions.allowListMethods ?? [],
        requireReviewAbove: '10.00',
        requireReviewForFirstPay: aespConditions.requireReviewBeforeFirstPay ?? true,
      },
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Export our policy conditions back to AESP format (for @yault/aesp PolicyEngine).
   */
  toAESPConditions(agentId: string): AESPPolicyConditions | null {
    const policy = this.getPolicy(agentId);
    if (!policy) return null;
    const c = policy.conditions;
    return {
      maxAmountPerTx: c.maxAmountPerTx,
      maxAmountPerDay: c.maxAmountPerDay,
      maxAmountPerWeek: c.maxAmountPerWeek,
      maxAmountPerMonth: c.maxAmountPerMonth,
      allowListAddresses: c.allowedAddresses,
      allowListChains: c.allowedChains,
      allowListMethods: c.allowedMethods,
      minBalanceAfter: '0',
      requireReviewBeforeFirstPay: c.requireReviewForFirstPay,
    };
  }

  // --- Internals ---

  private getBudget(agentId: string): BudgetState {
    let budget = this.budgets.get(agentId);
    if (!budget) {
      const now = new Date().toISOString();
      budget = {
        agentId,
        dailySpent: 0n,
        weeklySpent: 0n,
        monthlySpent: 0n,
        lastDailyReset: now,
        lastWeeklyReset: now,
        lastMonthlyReset: now,
        transactions: [],
      };
      this.budgets.set(agentId, budget);
    }
    return budget;
  }

  private resetExpiredPeriods(budget: BudgetState): void {
    const now = new Date();
    const lastDaily = new Date(budget.lastDailyReset);
    const lastWeekly = new Date(budget.lastWeeklyReset);
    const lastMonthly = new Date(budget.lastMonthlyReset);

    if (now.toDateString() !== lastDaily.toDateString()) {
      budget.dailySpent = 0n;
      budget.lastDailyReset = now.toISOString();
    }

    const weekMs = 7 * 24 * 60 * 60 * 1000;
    if (now.getTime() - lastWeekly.getTime() > weekMs) {
      budget.weeklySpent = 0n;
      budget.lastWeeklyReset = now.toISOString();
    }

    if (now.getMonth() !== lastMonthly.getMonth() || now.getFullYear() !== lastMonthly.getFullYear()) {
      budget.monthlySpent = 0n;
      budget.lastMonthlyReset = now.toISOString();
    }
  }

  private getRemainingBudget(
    budget: BudgetState,
    cond: PolicyConditions,
  ): { daily: string; weekly: string; monthly: string } {
    const dRem = parseAmount(cond.maxAmountPerDay) - budget.dailySpent;
    const wRem = parseAmount(cond.maxAmountPerWeek) - budget.weeklySpent;
    const mRem = parseAmount(cond.maxAmountPerMonth) - budget.monthlySpent;
    return {
      daily: formatAmount(dRem > 0n ? dRem : 0n),
      weekly: formatAmount(wRem > 0n ? wRem : 0n),
      monthly: formatAmount(mRem > 0n ? mRem : 0n),
    };
  }
}

// --- Default Policy Presets ---

export function createDefaultPolicy(agentId: string, agentLabel: string, walletName: string): AgentPolicy {
  return {
    id: uuid(),
    agentId,
    agentLabel,
    walletName,
    conditions: {
      maxAmountPerTx: '5.00',        // max $5 per transaction
      maxAmountPerDay: '25.00',      // max $25/day
      maxAmountPerWeek: '100.00',    // max $100/week
      maxAmountPerMonth: '300.00',   // max $300/month
      allowedChains: ['eip155:8453', 'eip155:84532', 'solana:mainnet'], // Base, Base Sepolia, Solana
      allowedAddresses: [],          // any destination
      allowedMethods: ['transfer', 'x402', 'swap'],
      requireReviewAbove: '10.00',   // review above $10
      requireReviewForFirstPay: true,
    },
    createdAt: new Date().toISOString(),
  };
}

export function createStrictPolicy(agentId: string, agentLabel: string, walletName: string): AgentPolicy {
  return {
    id: uuid(),
    agentId,
    agentLabel,
    walletName,
    conditions: {
      maxAmountPerTx: '1.00',
      maxAmountPerDay: '5.00',
      maxAmountPerWeek: '20.00',
      maxAmountPerMonth: '50.00',
      allowedChains: ['eip155:84532'], // Base Sepolia only
      allowedAddresses: [],
      allowedMethods: ['x402'],        // micropayments only
      requireReviewAbove: '2.00',
      requireReviewForFirstPay: true,
    },
    createdAt: new Date().toISOString(),
  };
}
