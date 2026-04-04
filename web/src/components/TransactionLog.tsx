import { useRef, useEffect } from 'react';

export interface LogEntry {
  id: string;
  type: 'approved' | 'denied' | 'pending_review' | 'info' | 'x402_paid' | 'x402_blocked';
  amount: string;
  to?: string;
  chain?: string;
  method?: string;
  reason?: string;
  txHash?: string;
  data?: string;
  label?: string;
}

const ICONS: Record<LogEntry['type'], string> = {
  approved: '\u2713',
  denied: '\u2717',
  pending_review: '\u23f8',
  info: '\u2139',
  x402_paid: '\u2713',
  x402_blocked: '\u2717',
};

const COLORS: Record<LogEntry['type'], string> = {
  approved: 'var(--green)',
  denied: 'var(--red)',
  pending_review: 'var(--amber)',
  info: 'var(--blue)',
  x402_paid: 'var(--green)',
  x402_blocked: 'var(--red)',
};

const LABELS: Record<LogEntry['type'], string> = {
  approved: 'APPROVED',
  denied: 'DENIED',
  pending_review: 'REVIEW',
  info: 'INFO',
  x402_paid: 'PAID',
  x402_blocked: 'BLOCKED',
};

export function TransactionLog({ entries }: { entries: LogEntry[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries.length]);

  if (entries.length === 0) {
    return (
      <div className="tx-log empty">
        <div className="tx-log-empty">No transactions yet. Start a scenario above.</div>
      </div>
    );
  }

  return (
    <div className="tx-log">
      {entries.map((entry, i) => (
        <div
          key={entry.id}
          className="tx-entry"
          style={{
            borderLeftColor: COLORS[entry.type],
            animationDelay: `${i * 0.05}s`,
          }}
        >
          <div className="tx-icon" style={{ color: COLORS[entry.type] }}>
            {ICONS[entry.type]}
          </div>
          <div className="tx-body">
            <div className="tx-header">
              <span className="tx-status" style={{ color: COLORS[entry.type] }}>
                {LABELS[entry.type]}
              </span>
              <span className="tx-amount">${entry.amount}</span>
              {entry.method && <span className="tx-method">{entry.method}</span>}
              {entry.chain && <span className="tx-chain">{entry.chain}</span>}
            </div>
            {entry.to && (
              <div className="tx-detail">
                <span className="tx-label">To:</span> {entry.to.slice(0, 12)}...{entry.to.slice(-4)}
              </div>
            )}
            {entry.reason && (
              <div className="tx-detail tx-reason">{entry.reason}</div>
            )}
            {entry.txHash && (
              <div className="tx-detail tx-hash">tx: {entry.txHash.slice(0, 18)}...</div>
            )}
            {entry.data && (
              <div className="tx-data">{entry.data}</div>
            )}
            {entry.label && (
              <div className="tx-detail">{entry.label}</div>
            )}
          </div>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
