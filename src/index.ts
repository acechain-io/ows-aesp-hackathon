// ============================================================================
// AESP-OWS Gateway — Main Exports
// ============================================================================
// Built on @yault/aesp (Agent Economic Sovereignty Protocol)
// Extends AESP's policy engine for Open Wallet Standard wallets.
// ============================================================================

// Re-export AESP core modules for consumers
export {
  PolicyEngine as AESPPolicyEngine,
  BudgetTracker as AESPBudgetTracker,
} from '@yault/aesp/policy';

export {
  ReviewManager as AESPReviewManager,
} from '@yault/aesp/review';

export {
  AESP_VERSION,
  AESP_PROTOCOL_VERSION,
} from '@yault/aesp';

export type {
  PolicyConditions as AESPPolicyConditions,
  AgentPolicy as AESPAgentPolicy,
} from '@yault/aesp/types';

// Gateway Types
export type {
  OWSWalletInfo,
  OWSAccountInfo,
  OWSSignResult,
  OWSSendResult,
  OWSApiKey,
  PolicyConditions,
  AgentPolicy,
  BudgetState,
  TransactionRecord,
  PaymentRequest,
  PolicyDecision,
  PaymentResult,
  X402PaymentRequired,
  X402FetchResult,
  MCPToolDefinition,
  MCPToolCall,
  MCPToolResult,
} from './types.js';

export { parseAmount, formatAmount, uuid } from './types.js';

// OWS Bridge
export { OWSBridge } from './ows-bridge.js';

// Policy Gate (extends AESP PolicyEngine for OWS)
export { PolicyGate, createDefaultPolicy, createStrictPolicy } from './policy-gate.js';

// x402 Client
export { X402Client } from './x402-client.js';
export type { X402Config } from './x402-client.js';

// MCP
export { AESPOWSServer } from './mcp/server.js';
export { MCP_TOOLS, getAllMCPTools } from './mcp/tools.js';
export type { MCPToolName } from './mcp/tools.js';

// Version
export const VERSION = '0.1.0';
export const PROTOCOL = 'AESP-OWS Gateway';
