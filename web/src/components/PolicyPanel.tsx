import type { PolicyConditions } from '../engine';

const CHAIN_NAMES: Record<string, string> = {
  'eip155:8453': 'Base',
  'eip155:84532': 'Base Sepolia',
  'eip155:1': 'Ethereum',
  'solana:mainnet': 'Solana',
};

export function PolicyPanel({ policy }: { policy: PolicyConditions | null }) {
  if (!policy) {
    return (
      <div className="policy-panel">
        <div className="panel-title">Policy Engine</div>
        <div className="policy-empty">No policy loaded. Create a wallet to start.</div>
      </div>
    );
  }

  return (
    <div className="policy-panel">
      <div className="panel-title">8-Check Policy Engine</div>
      <div className="policy-grid">
        <PolicyRow n={1} label="Per-Tx Limit" value={`$${policy.maxAmountPerTx}`} />
        <PolicyRow n={2} label="Daily Budget" value={`$${policy.maxAmountPerDay}`} />
        <PolicyRow n={3} label="Weekly Budget" value={`$${policy.maxAmountPerWeek}`} />
        <PolicyRow n={4} label="Monthly Budget" value={`$${policy.maxAmountPerMonth}`} />
        <PolicyRow
          n={5}
          label="Chains"
          value={policy.allowedChains.map(c => CHAIN_NAMES[c] ?? c).join(', ')}
        />
        <PolicyRow n={6} label="Methods" value={policy.allowedMethods.join(', ')} />
        <PolicyRow n={7} label="Review Above" value={`$${policy.requireReviewAbove}`} />
        <PolicyRow
          n={8}
          label="First Pay Review"
          value={policy.requireReviewForFirstPay ? 'Required' : 'Disabled'}
        />
      </div>
    </div>
  );
}

function PolicyRow({ n, label, value }: { n: number; label: string; value: string }) {
  return (
    <div className="policy-row">
      <span className="policy-n">#{n}</span>
      <span className="policy-label">{label}</span>
      <span className="policy-value">{value}</span>
    </div>
  );
}
