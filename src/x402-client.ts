// ============================================================================
// x402 Client — Policy-gated micropayment fetch
// ============================================================================
//
// Wraps HTTP fetch to handle x402 (402 Payment Required) responses.
// Before signing any payment, runs the request through AESP PolicyGate.
// ============================================================================

import type { OWSBridge } from './ows-bridge.js';
import type { PolicyGate } from './policy-gate.js';
import type { X402FetchResult, PaymentRequest } from './types.js';

export interface X402Config {
  agentId: string;
  walletName: string;
  defaultChain: string;  // CAIP-2 chain for payments
}

export class X402Client {
  constructor(
    private bridge: OWSBridge,
    private policyGate: PolicyGate,
    private config: X402Config,
  ) {}

  /**
   * Fetch a URL with automatic x402 payment handling.
   * If the server returns 402, parses payment requirements,
   * checks policy, signs payment via OWS, and retries.
   */
  async fetch(url: string, init?: RequestInit): Promise<X402FetchResult> {
    // First attempt
    const firstResponse = await this.doFetch(url, init);

    if (firstResponse.status !== 402) {
      return {
        response: {
          status: firstResponse.status,
          body: await firstResponse.text(),
        },
      };
    }

    // Parse 402 payment requirements
    const paymentInfo = this.parse402Response(firstResponse);
    if (!paymentInfo) {
      return {
        response: {
          status: 402,
          body: 'Payment required but could not parse payment info',
        },
      };
    }

    // Build payment request for policy check
    const paymentRequest: PaymentRequest = {
      agentId: this.config.agentId,
      walletName: this.config.walletName,
      chain: paymentInfo.network || this.config.defaultChain,
      to: paymentInfo.receiver,
      amount: paymentInfo.amount,
      method: 'x402',
      memo: `x402 payment for ${url}`,
    };

    // Policy check
    const decision = this.policyGate.evaluate(paymentRequest);
    if (!decision.approved) {
      return {
        response: {
          status: 402,
          body: `Payment denied by policy: ${decision.reason}`,
        },
        payment: { amount: paymentInfo.amount },
      };
    }

    // Sign payment via OWS wallet
    const signature = await this.bridge.signMessage(
      this.config.walletName,
      this.config.defaultChain,
      JSON.stringify({
        to: paymentInfo.receiver,
        amount: paymentInfo.amount,
        url,
        timestamp: Date.now(),
      }),
    );

    // Retry with payment header
    const paidResponse = await this.doFetch(url, {
      ...init,
      headers: {
        ...(init?.headers as Record<string, string>),
        'X-PAYMENT': Buffer.from(JSON.stringify({
          x402Version: 1,
          scheme: 'exact',
          network: paymentInfo.network || this.config.defaultChain,
          payload: { signature: signature.signature },
        })).toString('base64'),
      },
    });

    // Record transaction
    const txRecord = this.policyGate.recordTransaction(paymentRequest, signature.signature);

    // Deduct simulated balance
    if (this.bridge.isSimulated()) {
      const wallet = await this.bridge.getWallet(this.config.walletName);
      if (wallet) {
        const acct = wallet.accounts.find(a => a.chainId === this.config.defaultChain);
        if (acct) {
          const { parseAmount } = await import('./types.js');
          this.bridge.deductSimulatedBalance(acct.address, parseAmount(paymentInfo.amount));
        }
      }
    }

    return {
      response: {
        status: paidResponse.status,
        body: await paidResponse.text(),
      },
      payment: {
        amount: paymentInfo.amount,
        txHash: txRecord.txHash,
      },
    };
  }

  private async doFetch(url: string, init?: RequestInit): Promise<Response> {
    // Use simulated endpoints for known demo URLs
    if (this.simulatedEndpoints.has(url)) {
      return this.simulatedFetch(url, init);
    }
    return globalThis.fetch(url, init);
  }

  private parse402Response(response: Response): {
    amount: string;
    receiver: string;
    network?: string;
  } | null {
    const header = response.headers.get('X-PAYMENT-REQUIRED') ||
                   response.headers.get('PAYMENT-REQUIRED');
    if (!header) return null;

    try {
      const decoded = JSON.parse(Buffer.from(header, 'base64').toString());
      return {
        amount: decoded.maxAmountRequired || decoded.amount || '0.01',
        receiver: decoded.receiver || decoded.payTo || '0x0000000000000000000000000000000000000000',
        network: decoded.network,
      };
    } catch {
      return { amount: '0.01', receiver: '0x0000' };
    }
  }

  // --- Simulated x402 server for demo ---

  private simulatedEndpoints: Map<string, { amount: string; data: string }> = new Map([
    ['https://api.example.com/weather', { amount: '0.01', data: '{"temp": 72, "condition": "sunny", "city": "San Francisco"}' }],
    ['https://api.example.com/market-data', { amount: '0.05', data: '{"BTC": 98500, "ETH": 3850, "SOL": 185}' }],
    ['https://api.example.com/premium-analysis', { amount: '0.50', data: '{"analysis": "Strong bullish signal detected on BTC/USD pair"}' }],
    ['https://api.example.com/research', { amount: '2.00', data: '{"report": "Comprehensive DeFi landscape Q2 2026 analysis with 50 protocols reviewed"}' }],
    ['https://api.example.com/expensive-model', { amount: '15.00', data: '{"result": "High-cost inference result"}' }],
  ]);

  private paidUrls: Set<string> = new Set();

  private async simulatedFetch(url: string, init?: RequestInit): Promise<Response> {
    const endpoint = this.simulatedEndpoints.get(url);
    if (!endpoint) {
      return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404 });
    }

    // Check if payment header present
    const headers = init?.headers as Record<string, string> | undefined;
    if (headers?.['X-PAYMENT'] || this.paidUrls.has(url)) {
      this.paidUrls.add(url);
      return new Response(endpoint.data, {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Return 402
    const paymentRequired = Buffer.from(JSON.stringify({
      maxAmountRequired: endpoint.amount,
      receiver: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
      network: 'eip155:8453',
      currency: 'USDC',
    })).toString('base64');

    return new Response('Payment Required', {
      status: 402,
      headers: {
        'X-PAYMENT-REQUIRED': paymentRequired,
        'Content-Type': 'text/plain',
      },
    });
  }
}
