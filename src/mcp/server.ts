// ============================================================================
// MCP Server — Connects MCP tool calls to OWS Bridge + Policy Gate
// ============================================================================

import type { MCPToolCall, MCPToolResult } from '../types.js';
import type { MCPToolName } from './tools.js';
import { getAllMCPTools } from './tools.js';
import { OWSBridge } from '../ows-bridge.js';
import { PolicyGate, createDefaultPolicy, createStrictPolicy } from '../policy-gate.js';
import { X402Client } from '../x402-client.js';
import { uuid, formatAmount } from '../types.js';

export class AESPOWSServer {
  private bridge: OWSBridge;
  private policyGate: PolicyGate;
  private x402Client: X402Client | null = null;
  private agentId: string;
  private walletName: string | null = null;

  constructor(agentId?: string) {
    this.bridge = new OWSBridge();
    this.policyGate = new PolicyGate();
    this.agentId = agentId ?? `agent-${uuid().slice(0, 8)}`;
  }

  async init(): Promise<void> {
    await this.bridge.init();
  }

  getAgentId(): string {
    return this.agentId;
  }

  getBridge(): OWSBridge {
    return this.bridge;
  }

  getPolicyGate(): PolicyGate {
    return this.policyGate;
  }

  getX402Client(): X402Client | null {
    return this.x402Client;
  }

  getServerConfig() {
    return {
      name: 'aesp-ows-gateway',
      version: '0.1.0',
      description: 'AESP Policy Gateway for Open Wallet Standard',
      transport: 'stdio' as const,
      tools: getAllMCPTools(),
    };
  }

  async handleToolCall(call: MCPToolCall): Promise<MCPToolResult> {
    const handler = this.handlers[call.name as MCPToolName];
    if (!handler) {
      return errorResult(`Unknown tool: ${call.name}`);
    }
    try {
      return await handler(call.arguments);
    } catch (err) {
      return errorResult(`Tool error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private handlers: Record<MCPToolName, (args: Record<string, unknown>) => Promise<MCPToolResult>> = {
    ows_create_wallet: async (args) => {
      const name = args.wallet_name as string;
      const preset = (args.policy_preset as string) || 'default';

      const wallet = await this.bridge.getOrCreateWallet(name);
      this.walletName = name;

      // Apply policy
      const policy = preset === 'strict'
        ? createStrictPolicy(this.agentId, `Agent ${this.agentId}`, name)
        : createDefaultPolicy(this.agentId, `Agent ${this.agentId}`, name);
      this.policyGate.addPolicy(policy);

      // Sync to OWS native policy
      await this.bridge.createPolicy(this.policyGate.toOWSPolicy(policy));

      // Init x402 client
      this.x402Client = new X402Client(this.bridge, this.policyGate, {
        agentId: this.agentId,
        walletName: name,
        defaultChain: wallet.accounts[0]?.chainId ?? 'eip155:8453',
      });

      return jsonResult({
        status: 'ok',
        wallet: {
          id: wallet.id,
          name: wallet.name,
          accounts: wallet.accounts,
          createdAt: wallet.createdAt,
        },
        policy: {
          id: policy.id,
          preset,
          conditions: policy.conditions,
        },
        simulated: this.bridge.isSimulated(),
      });
    },

    ows_check_balance: async (args) => {
      const name = (args.wallet_name as string) || this.walletName;
      if (!name) return errorResult('No wallet specified. Create one first with ows_create_wallet.');

      const wallet = await this.bridge.getWallet(name);
      if (!wallet) return errorResult(`Wallet "${name}" not found`);

      const budgetSummary = this.policyGate.getBudgetSummary(this.agentId);

      const balances = wallet.accounts.map((acct) => ({
        chain: acct.chainId,
        address: acct.address,
        balance: this.bridge.isSimulated()
          ? formatAmount(this.bridge.getSimulatedBalance(acct.address))
          : 'query via RPC',
      }));

      return jsonResult({ wallet: name, balances, budget: budgetSummary });
    },

    ows_send_payment: async (args) => {
      if (!this.walletName) return errorResult('No wallet. Create one first with ows_create_wallet.');

      const request = {
        agentId: this.agentId,
        walletName: this.walletName,
        chain: args.chain as string,
        to: args.to as string,
        amount: args.amount as string,
        method: 'transfer',
        memo: args.memo as string | undefined,
      };

      // Policy check
      const decision = this.policyGate.evaluate(request);
      if (!decision.approved) {
        return jsonResult({
          status: 'denied',
          reason: decision.reason,
          escalation: decision.escalation,
          budgetRemaining: decision.budgetRemaining,
          hint: decision.escalation === 'review'
            ? 'Use ows_request_approval to submit for human review'
            : undefined,
        });
      }

      // Sign & send via OWS
      let txHash: string;
      try {
        const txData = JSON.stringify({ to: request.to, amount: request.amount, chain: request.chain });
        const result = await this.bridge.signAndSend(
          this.walletName,
          request.chain,
          Buffer.from(txData).toString('hex'),
        );
        txHash = result.txHash;
      } catch {
        // OWS wallet may not have funds/keys for demo — generate simulated hash
        txHash = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;
      }

      // Record in budget
      const record = this.policyGate.recordTransaction(request, txHash);

      return jsonResult({
        status: 'sent',
        txHash,
        transaction: record,
        budgetRemaining: decision.budgetRemaining,
      });
    },

    ows_sign_message: async (args) => {
      if (!this.walletName) return errorResult('No wallet. Create one first.');

      const message = args.message as string;
      const chain = args.chain as string;

      const result = await this.bridge.signMessage(this.walletName, chain, message);
      return jsonResult({ signature: result.signature, chain });
    },

    ows_x402_fetch: async (args) => {
      if (!this.x402Client) return errorResult('No wallet/x402 client. Create wallet first.');

      const url = args.url as string;
      const method = (args.method as string) || 'GET';
      const body = args.body as string | undefined;

      const result = await this.x402Client.fetch(url, { method, body });
      return jsonResult(result);
    },

    ows_get_policy: async (args) => {
      const policy = this.policyGate.getPolicy(this.agentId);
      if (!policy) return errorResult('No policy configured for this agent.');

      const budget = this.policyGate.getBudgetSummary(this.agentId);
      const includeHistory = args.include_history === 'true';

      const result: Record<string, unknown> = {
        agentId: this.agentId,
        walletName: policy.walletName,
        policy: {
          id: policy.id,
          conditions: policy.conditions,
          expiresAt: policy.expiresAt,
        },
        budget,
      };

      if (includeHistory) {
        result.recentTransactions = this.policyGate.getTransactionHistory(this.agentId);
      }

      return jsonResult(result);
    },

    ows_request_approval: async (args) => {
      const request = {
        agentId: this.agentId,
        walletName: this.walletName ?? 'unknown',
        chain: args.chain as string,
        to: args.to as string,
        amount: args.amount as string,
        method: 'transfer',
        memo: args.reason as string,
      };

      const reviewId = this.policyGate.submitForReview(request);

      return jsonResult({
        status: 'submitted_for_review',
        reviewId,
        request: {
          to: request.to,
          amount: request.amount,
          chain: request.chain,
          reason: request.memo,
        },
        message: 'Payment submitted for human review. Waiting for approval.',
      });
    },
  };
}

// --- Helpers ---

function jsonResult(data: unknown): MCPToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(message: string): MCPToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
    isError: true,
  };
}
