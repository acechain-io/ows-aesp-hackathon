import { useState } from 'react';

interface SendPaymentPanelProps {
  onSend: (to: string, amount: string, chain: string) => void;
  disabled: boolean;
}

const PRESET_PAYMENTS = [
  { label: '$1.00 to merchant', to: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30', amount: '1.00', chain: 'eip155:8453' },
  { label: '$4.50 for data', to: '0x1234567890abcdef1234567890abcdef12345678', amount: '4.50', chain: 'eip155:8453' },
  { label: '$8.00 big purchase', to: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', amount: '8.00', chain: 'eip155:8453' },
  { label: '$1.00 on Ethereum', to: '0xcccccccccccccccccccccccccccccccccccccccc', amount: '1.00', chain: 'eip155:1' },
  { label: '$12.00 large tx', to: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', amount: '12.00', chain: 'eip155:8453' },
];

const CHAIN_LABELS: Record<string, string> = {
  'eip155:8453': 'Base',
  'eip155:84532': 'Base Sepolia',
  'eip155:1': 'Ethereum',
  'solana:mainnet': 'Solana',
};

export function SendPaymentPanel({ onSend, disabled }: SendPaymentPanelProps) {
  const [to, setTo] = useState('0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30');
  const [amount, setAmount] = useState('2.00');
  const [chain, setChain] = useState('eip155:8453');

  return (
    <div className="send-panel">
      <div className="panel-title">Send Payment</div>

      {/* Quick presets */}
      <div className="send-presets">
        {PRESET_PAYMENTS.map((p, i) => (
          <button
            key={i}
            className="btn btn-preset"
            disabled={disabled}
            onClick={() => onSend(p.to, p.amount, p.chain)}
          >
            {p.label}
            <span className="preset-chain">{CHAIN_LABELS[p.chain] ?? p.chain}</span>
          </button>
        ))}
      </div>

      {/* Custom payment */}
      <div className="send-custom">
        <div className="send-row">
          <label>Amount (USDC)</label>
          <input
            type="text"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="2.00"
            className="send-input"
          />
        </div>
        <div className="send-row">
          <label>Chain</label>
          <select value={chain} onChange={e => setChain(e.target.value)} className="send-input">
            <option value="eip155:8453">Base</option>
            <option value="eip155:84532">Base Sepolia</option>
            <option value="eip155:1">Ethereum (blocked)</option>
            <option value="solana:mainnet">Solana</option>
          </select>
        </div>
        <div className="send-row">
          <label>To</label>
          <input
            type="text"
            value={to}
            onChange={e => setTo(e.target.value)}
            placeholder="0x..."
            className="send-input send-input-addr"
          />
        </div>
        <button
          className="btn btn-send"
          disabled={disabled || !amount}
          onClick={() => onSend(to, amount, chain)}
        >
          Send Payment
        </button>
      </div>
    </div>
  );
}
