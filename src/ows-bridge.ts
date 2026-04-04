// ============================================================================
// OWS Bridge — Wraps @open-wallet-standard/core for the gateway
// ============================================================================
//
// Provides a clean async interface over OWS SDK.
// Falls back to simulated mode when OWS is not installed (for demo/hackathon).
// ============================================================================

import type {
  OWSWalletInfo,
  OWSAccountInfo,
  OWSSignResult,
  OWSSendResult,
  OWSApiKey,
} from './types.js';
import { uuid } from './types.js';

type OWSModule = typeof import('@open-wallet-standard/core');

export class OWSBridge {
  private ows: OWSModule | null = null;
  private simulated = false;
  private simulatedWallets: Map<string, OWSWalletInfo> = new Map();
  private simulatedBalances: Map<string, bigint> = new Map(); // address -> micro-USDC

  async init(): Promise<void> {
    try {
      this.ows = await import('@open-wallet-standard/core');
      console.log('[OWSBridge] Connected to OWS SDK');
    } catch {
      this.simulated = true;
      console.log('[OWSBridge] OWS SDK not available — running in simulated mode');
    }
  }

  isSimulated(): boolean {
    return this.simulated;
  }

  // --- Wallet Management ---

  async createWallet(name: string, passphrase?: string): Promise<OWSWalletInfo> {
    if (this.ows && !this.simulated) {
      const w = this.ows.createWallet(name, passphrase);
      return w;
    }
    // Simulated
    const wallet: OWSWalletInfo = {
      id: uuid(),
      name,
      accounts: [
        {
          chainId: 'eip155:8453', // Base
          address: `0x${randomHex(40)}`,
          derivationPath: "m/44'/60'/0'/0/0",
        },
        {
          chainId: 'solana:mainnet',
          address: randomBase58(44),
          derivationPath: "m/44'/501'/0'/0'",
        },
      ],
      createdAt: new Date().toISOString(),
    };
    this.simulatedWallets.set(name, wallet);
    // Give simulated wallet 100 USDC on each chain
    for (const acct of wallet.accounts) {
      this.simulatedBalances.set(acct.address, 100_000_000n); // 100 USDC
    }
    return wallet;
  }

  async getWallet(name: string): Promise<OWSWalletInfo | null> {
    if (this.ows && !this.simulated) {
      try {
        return this.ows.getWallet(name);
      } catch {
        return null;
      }
    }
    return this.simulatedWallets.get(name) ?? null;
  }

  async getOrCreateWallet(name: string, passphrase?: string): Promise<OWSWalletInfo> {
    const existing = await this.getWallet(name);
    if (existing) return existing;
    return this.createWallet(name, passphrase);
  }

  async listWallets(): Promise<OWSWalletInfo[]> {
    if (this.ows && !this.simulated) {
      return this.ows.listWallets();
    }
    return Array.from(this.simulatedWallets.values());
  }

  // --- Signing ---

  async signMessage(
    wallet: string,
    chain: string,
    message: string,
    passphrase?: string,
  ): Promise<OWSSignResult> {
    if (this.ows && !this.simulated) {
      return this.ows.signMessage(wallet, chain, message, passphrase);
    }
    return { signature: `0x${randomHex(128)}` };
  }

  async signTransaction(
    wallet: string,
    chain: string,
    txHex: string,
    passphrase?: string,
  ): Promise<OWSSignResult> {
    if (this.ows && !this.simulated) {
      return this.ows.signTransaction(wallet, chain, txHex, passphrase);
    }
    return { signature: `0x${randomHex(128)}` };
  }

  async signAndSend(
    wallet: string,
    chain: string,
    txHex: string,
    passphrase?: string,
    rpcUrl?: string,
  ): Promise<OWSSendResult> {
    if (this.ows && !this.simulated) {
      return this.ows.signAndSend(wallet, chain, txHex, passphrase, undefined, rpcUrl);
    }
    // Simulated: deduct from balance
    const w = this.simulatedWallets.get(wallet);
    if (w) {
      const acct = w.accounts.find((a) => a.chainId === chain);
      if (acct) {
        // We can't parse txHex in simulation, but the caller tracks amounts
      }
    }
    return { txHash: `0x${randomHex(64)}` };
  }

  // --- Policy & API Keys (OWS-native) ---

  async createPolicy(policyJson: string): Promise<void> {
    if (this.ows && !this.simulated) {
      this.ows.createPolicy(policyJson);
      return;
    }
    console.log('[OWSBridge] Simulated policy created');
  }

  async createApiKey(
    name: string,
    walletIds: string[],
    policyIds: string[],
    passphrase: string,
  ): Promise<OWSApiKey> {
    if (this.ows && !this.simulated) {
      return this.ows.createApiKey(name, walletIds, policyIds, passphrase) as OWSApiKey;
    }
    return {
      token: `ows_key_${randomHex(64)}`,
      id: uuid(),
      name,
    };
  }

  // --- Simulated Balance (for demo) ---

  getSimulatedBalance(address: string): bigint {
    return this.simulatedBalances.get(address) ?? 0n;
  }

  deductSimulatedBalance(address: string, amount: bigint): boolean {
    const bal = this.simulatedBalances.get(address) ?? 0n;
    if (bal < amount) return false;
    this.simulatedBalances.set(address, bal - amount);
    return true;
  }
}

// --- Helpers ---

function randomHex(len: number): string {
  const chars = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[(Math.random() * 16) | 0];
  return s;
}

function randomBase58(len: number): string {
  const chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[(Math.random() * chars.length) | 0];
  return s;
}
