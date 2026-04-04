// ============================================================================
// AESP-OWS Gateway — Shared Types
// ============================================================================

// --- OWS Types (mirrors @open-wallet-standard/core) ---

export interface OWSAccountInfo {
  chainId: string;        // CAIP-2 e.g. "eip155:1", "solana:mainnet"
  address: string;
  derivationPath: string;
}

export interface OWSWalletInfo {
  id: string;
  name: string;
  accounts: OWSAccountInfo[];
  createdAt: string;
}

export interface OWSSignResult {
  signature: string;
  recoveryId?: number;
}

export interface OWSSendResult {
  txHash: string;
}

export interface OWSApiKey {
  token: string;   // ows_key_...
  id: string;
  name: string;
}

// --- Policy Types ---

export interface PolicyConditions {
  maxAmountPerTx: string;
  maxAmountPerDay: string;
  maxAmountPerWeek: string;
  maxAmountPerMonth: string;
  allowedChains: string[];          // CAIP-2 chain IDs
  allowedAddresses: string[];       // destination addresses
  allowedMethods: string[];         // e.g. "transfer", "swap", "x402"
  requireReviewAbove: string;       // amount threshold for human review
  requireReviewForFirstPay: boolean;
}

export interface AgentPolicy {
  id: string;
  agentId: string;
  agentLabel: string;
  walletName: string;
  conditions: PolicyConditions;
  createdAt: string;
  expiresAt?: string;
}

export interface BudgetState {
  agentId: string;
  dailySpent: bigint;
  weeklySpent: bigint;
  monthlySpent: bigint;
  lastDailyReset: string;
  lastWeeklyReset: string;
  lastMonthlyReset: string;
  transactions: TransactionRecord[];
}

export interface TransactionRecord {
  id: string;
  amount: string;
  chain: string;
  method: string;
  to: string;
  timestamp: string;
  txHash?: string;
  status: 'approved' | 'denied' | 'pending_review' | 'settled';
}

// --- Gateway Request/Response ---

export interface PaymentRequest {
  agentId: string;
  walletName: string;
  chain: string;           // CAIP-2
  to: string;
  amount: string;          // human-readable e.g. "1.50" (USDC)
  method: string;          // "transfer", "x402", "swap"
  memo?: string;
  rpcUrl?: string;
}

export interface PolicyDecision {
  approved: boolean;
  reason: string;
  escalation?: 'none' | 'review' | 'biometric';
  budgetRemaining?: {
    daily: string;
    weekly: string;
    monthly: string;
  };
}

export interface PaymentResult {
  success: boolean;
  decision: PolicyDecision;
  txHash?: string;
  error?: string;
}

// --- x402 Types ---

export interface X402PaymentRequired {
  amount: string;
  currency: string;
  network: string;
  receiver: string;
  description?: string;
}

export interface X402FetchResult {
  response: {
    status: number;
    body: string;
  };
  payment?: {
    amount: string;
    txHash?: string;
  };
}

// --- MCP Types ---

export interface MCPToolProperty {
  type: string;
  description: string;
  enum?: string[];
}

export interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, MCPToolProperty>;
    required: string[];
  };
}

export interface MCPToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface MCPToolResult {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

// --- Helpers ---

/** Parse human-readable amount to 6-decimal bigint (USDC precision) */
export function parseAmount(amount: string): bigint {
  const parts = amount.split('.');
  const whole = parts[0] ?? '0';
  const frac = (parts[1] ?? '').padEnd(6, '0').slice(0, 6);
  return BigInt(whole) * 1_000_000n + BigInt(frac);
}

/** Format 6-decimal bigint back to human-readable (2 decimal places) */
export function formatAmount(amount: bigint): string {
  const whole = amount / 1_000_000n;
  const frac = (amount % 1_000_000n).toString().padStart(6, '0').slice(0, 2);
  return `${whole}.${frac}`;
}

/** Generate a simple UUID v4 */
export function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
