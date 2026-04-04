// ============================================================================
// MCP Tool Definitions — 7 tools for AI agents to interact with OWS+AESP
// ============================================================================

import type { MCPToolDefinition } from '../types.js';

export type MCPToolName =
  | 'ows_create_wallet'
  | 'ows_check_balance'
  | 'ows_send_payment'
  | 'ows_sign_message'
  | 'ows_x402_fetch'
  | 'ows_get_policy'
  | 'ows_request_approval';

export const MCP_TOOLS: Record<MCPToolName, MCPToolDefinition> = {
  ows_create_wallet: {
    name: 'ows_create_wallet',
    description:
      'Create or retrieve an OWS wallet for this agent. The wallet is policy-gated — all transactions must pass AESP policy checks before signing.',
    inputSchema: {
      type: 'object',
      properties: {
        wallet_name: { type: 'string', description: 'Name for the wallet (e.g. "agent-shopping")' },
        policy_preset: {
          type: 'string',
          description: 'Policy preset to apply',
          enum: ['default', 'strict'],
        },
      },
      required: ['wallet_name'],
    },
  },

  ows_check_balance: {
    name: 'ows_check_balance',
    description:
      'Check the balance of an OWS wallet, including current budget usage and remaining daily/weekly/monthly allowances.',
    inputSchema: {
      type: 'object',
      properties: {
        wallet_name: { type: 'string', description: 'Wallet name to check' },
      },
      required: ['wallet_name'],
    },
  },

  ows_send_payment: {
    name: 'ows_send_payment',
    description:
      'Send a payment from the OWS wallet. The payment must pass all 8 AESP policy checks (per-tx limit, daily/weekly/monthly budget, chain allowlist, address allowlist, method allowlist, human review threshold). If denied, returns the reason and escalation path.',
    inputSchema: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'Destination address' },
        amount: { type: 'string', description: 'Amount in USDC (e.g. "1.50")' },
        chain: { type: 'string', description: 'CAIP-2 chain ID (e.g. "eip155:8453" for Base)' },
        memo: { type: 'string', description: 'Optional transaction memo' },
      },
      required: ['to', 'amount', 'chain'],
    },
  },

  ows_sign_message: {
    name: 'ows_sign_message',
    description:
      'Sign a message with the OWS wallet. Subject to policy checks.',
    inputSchema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'Message to sign' },
        chain: { type: 'string', description: 'CAIP-2 chain ID' },
      },
      required: ['message', 'chain'],
    },
  },

  ows_x402_fetch: {
    name: 'ows_x402_fetch',
    description:
      'Fetch a URL with automatic x402 micropayment support. If the server requires payment (HTTP 402), the agent auto-pays from its OWS wallet after AESP policy approval. Returns the response data and payment details.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL to fetch (may be x402-gated)' },
        method: { type: 'string', description: 'HTTP method (default: GET)' },
        body: { type: 'string', description: 'Request body for POST/PUT' },
      },
      required: ['url'],
    },
  },

  ows_get_policy: {
    name: 'ows_get_policy',
    description:
      'View the current agent policy configuration, budget usage, remaining allowances, and recent transaction history.',
    inputSchema: {
      type: 'object',
      properties: {
        include_history: { type: 'string', description: 'Include recent transaction history (true/false)', enum: ['true', 'false'] },
      },
      required: [],
    },
  },

  ows_request_approval: {
    name: 'ows_request_approval',
    description:
      'Submit a payment request for human review. Use when a payment exceeds policy limits and requires manual approval.',
    inputSchema: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'Destination address' },
        amount: { type: 'string', description: 'Amount in USDC' },
        chain: { type: 'string', description: 'CAIP-2 chain ID' },
        reason: { type: 'string', description: 'Why this payment is needed' },
      },
      required: ['to', 'amount', 'chain', 'reason'],
    },
  },
};

export function getAllMCPTools(): MCPToolDefinition[] {
  return Object.values(MCP_TOOLS);
}
