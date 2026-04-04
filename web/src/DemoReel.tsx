import { useState, useCallback, useRef } from 'react';
import { DemoEngine } from './engine';
import { TransactionLog, type LogEntry } from './components/TransactionLog';
import { BudgetGauge } from './components/BudgetGauge';
import { PolicyPanel } from './components/PolicyPanel';
import { ReviewPanel } from './components/ReviewPanel';

export function DemoReel() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [, forceUpdate] = useState(0);
  const engineRef = useRef<DemoEngine | null>(null);
  const [phase, setPhase] = useState<'idle' | 'running' | 'review' | 'done'>('idle');
  const [step, setStep] = useState('');

  const rerender = useCallback(() => forceUpdate(n => n + 1), []);
  const engine = engineRef.current;

  const addLog = useCallback((entry: Omit<LogEntry, 'id'>) => {
    setLogs(prev => [...prev, { ...entry, id: Math.random().toString(36).slice(2) }]);
  }, []);

  const handleApprove = useCallback((reviewId: string) => {
    if (!engine) return;
    const tx = engine.approveReview(reviewId);
    if (tx) {
      addLog({
        type: 'approved', amount: tx.amount,
        to: tx.to, chain: 'Base', method: 'transfer',
        txHash: tx.txHash,
        reason: 'Approved by human reviewer',
      });
    }
    rerender();
    setPhase('done');
    setStep('All scenarios complete');
  }, [engine, addLog, rerender]);

  const handleDeny = useCallback((reviewId: string) => {
    if (!engine) return;
    engine.denyReview(reviewId);
    addLog({ type: 'denied', amount: '—', reason: 'Denied by human reviewer' });
    rerender();
    setPhase('done');
    setStep('All scenarios complete');
  }, [engine, addLog, rerender]);

  const runAll = useCallback(async () => {
    setPhase('running');
    setLogs([]);
    const eng = new DemoEngine('aesp-agent');
    engineRef.current = eng;
    eng.createWallet('agent-wallet', 'default');
    eng.disableFirstPayReview();
    rerender();

    // 1. Small payment — approved
    setStep('1/5 — Small payment within policy');
    await delay(400);
    const r1 = eng.sendPayment('0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30', '2.00', 'eip155:8453');
    addLog({
      type: 'approved', amount: '2.00',
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
      chain: 'Base', method: 'transfer', txHash: r1.tx?.txHash,
      reason: 'Within all policy limits',
    });
    rerender();
    await delay(1500);

    // 2. Too large — denied
    setStep('2/5 — Large payment blocked by policy');
    const r2 = eng.sendPayment('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '8.00', 'eip155:8453');
    addLog({
      type: 'denied', amount: '8.00',
      to: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      chain: 'Base', method: 'transfer',
      reason: r2.decision.reason,
    });
    rerender();
    await delay(1500);

    // 3. Wrong chain — denied
    setStep('3/5 — Wrong chain blocked');
    const r3 = eng.sendPayment('0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', '1.00', 'eip155:1');
    addLog({
      type: 'denied', amount: '1.00',
      to: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      chain: 'Ethereum', method: 'transfer',
      reason: r3.decision.reason,
    });
    rerender();
    await delay(1500);

    // 4. x402 micropayment — auto-approved
    setStep('4/5 — x402 micropayment auto-approved');
    const x4 = eng.x402Fetch('https://api.example.com/market-data');
    addLog({
      type: 'x402_paid', amount: x4.amount,
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
      chain: 'Base', method: 'x402',
      label: 'Market Data API',
      data: x4.data,
      reason: 'Paid $0.05 via x402 protocol',
    });
    rerender();
    await delay(1500);

    // 5. Large payment — escalate to human review
    setStep('5/5 — Escalated to human review');
    const r5 = eng.sendPayment('0xcccccccccccccccccccccccccccccccccccccccc', '12.00', 'eip155:8453');
    addLog({
      type: 'pending_review', amount: '12.00',
      to: '0xcccccccccccccccccccccccccccccccccccccccc',
      chain: 'Base', method: 'transfer',
      reason: r5.decision.reason,
    });
    eng.submitForReview(
      '0xcccccccccccccccccccccccccccccccccccccccc', '12.00', 'eip155:8453',
      'Large purchase requires human approval',
    );
    rerender();
    setPhase('review');
  }, [addLog, rerender]);

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <h1 className="logo">AESP<span className="logo-accent">-OWS</span> Gateway</h1>
          <div className="subtitle">Policy-Gated AI Agent Payments over Open Wallet Standard</div>
        </div>
        <div className="header-right">
          <div className="header-badge">Track 2: Agent Spend Governance</div>
          <div className="header-badge accent">OWS Hackathon 2026</div>
        </div>
      </header>

      {/* Step indicator */}
      <div className="step-bar">
        {phase === 'idle' && (
          <button className="btn btn-run btn-run-big" onClick={runAll}>
            Start Demo
          </button>
        )}
        {phase !== 'idle' && (
          <div className="step-text">{step}</div>
        )}
      </div>

      <div className="dashboard">
        <div className="main-area">
          {/* Review panel — sticky at top */}
          {phase === 'review' && (engine?.pendingReviews?.length ?? 0) > 0 && (
            <ReviewPanel
              reviews={engine?.pendingReviews ?? []}
              onApprove={handleApprove}
              onDeny={handleDeny}
            />
          )}

          <TransactionLog entries={logs} />
        </div>

        <div className="side-area">
          <PolicyPanel policy={engine?.policy ?? null} />

          {engine && (
            <BudgetGauge
              dailySpent={engine.budget.dailySpent}
              dailyLimit={engine.budget.dailyLimit}
              weeklySpent={engine.budget.weeklySpent}
              weeklyLimit={engine.budget.weeklyLimit}
              monthlySpent={engine.budget.monthlySpent}
              monthlyLimit={engine.budget.monthlyLimit}
            />
          )}

          {engine && (
            <div className="stats-panel">
              <div className="panel-title">Agent Info</div>
              <div className="stat-row">
                <span>Agent ID</span>
                <span className="mono">aesp-agent</span>
              </div>
              <div className="stat-row">
                <span>Wallet</span>
                <span className="mono">agent-wallet</span>
              </div>
              <div className="stat-row">
                <span>Transactions</span>
                <span>{engine.budget.transactions.length}</span>
              </div>
              <div className="stat-row">
                <span>OWS SDK</span>
                <span className="badge-sim">Simulated</span>
              </div>
            </div>
          )}

          {/* Review also in sidebar */}
          {phase === 'review' && (
            <ReviewPanel
              reviews={engine?.pendingReviews ?? []}
              onApprove={handleApprove}
              onDeny={handleDeny}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
