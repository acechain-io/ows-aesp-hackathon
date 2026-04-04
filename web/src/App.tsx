import { useState, useCallback, useRef } from 'react';
import { DemoEngine } from './engine';
import { TransactionLog, type LogEntry } from './components/TransactionLog';
import { BudgetGauge } from './components/BudgetGauge';
import { PolicyPanel } from './components/PolicyPanel';
import { ReviewPanel } from './components/ReviewPanel';
import { X402Panel } from './components/X402Panel';
import { SendPaymentPanel } from './components/SendPaymentPanel';

type Tab = 'budget' | 'x402' | 'review';

export function App() {
  const [tab, setTab] = useState<Tab>('budget');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [, forceUpdate] = useState(0);
  const engineRef = useRef<DemoEngine | null>(null);
  const [walletReady, setWalletReady] = useState(false);
  const [running, setRunning] = useState(false);

  const rerender = useCallback(() => forceUpdate(n => n + 1), []);
  const engine = engineRef.current;

  const addLog = useCallback((entry: Omit<LogEntry, 'id'>) => {
    setLogs(prev => [...prev, { ...entry, id: Math.random().toString(36).slice(2) }]);
  }, []);

  const switchTab = useCallback((t: Tab) => {
    setTab(t);
    setLogs([]);
    setWalletReady(false);
    engineRef.current = null;
    setRunning(false);
  }, []);

  // --- Manual Wallet Setup (for interactive mode) ---
  const setupWallet = useCallback((name: string, agentId: string, preset: 'default' | 'strict' = 'default', disableFirstPay = true) => {
    const eng = new DemoEngine(agentId);
    engineRef.current = eng;
    eng.createWallet(name, preset);
    if (disableFirstPay) eng.disableFirstPayReview();
    setWalletReady(true);
    rerender();
    addLog({ type: 'info', amount: '0', label: `Wallet "${name}" created with ${preset} policy` });
  }, [addLog, rerender]);

  // --- Manual Send (for Budget tab) ---
  const handleManualSend = useCallback((to: string, amount: string, chain: string) => {
    if (!engine) return;
    const chainLabel = chain === 'eip155:8453' ? 'Base' : chain === 'eip155:1' ? 'Ethereum' : chain === 'solana:mainnet' ? 'Solana' : chain;
    const result = engine.sendPayment(to, amount, chain);
    if (result.decision.approved) {
      addLog({
        type: 'approved', amount, to, chain: chainLabel, method: 'transfer',
        txHash: result.tx?.txHash,
        reason: `Daily remaining: $${engine.getDailyRemaining().toFixed(2)}`,
      });
    } else if (result.decision.escalation === 'review') {
      addLog({
        type: 'pending_review', amount, to, chain: chainLabel, method: 'transfer',
        reason: result.decision.reason,
      });
    } else {
      addLog({
        type: 'denied', amount, to, chain: chainLabel, method: 'transfer',
        reason: result.decision.reason,
      });
    }
    rerender();
  }, [engine, addLog, rerender]);

  // --- Scenario: Budget (auto-run) ---
  const runBudget = useCallback(async () => {
    setRunning(true);
    setLogs([]);
    const eng = new DemoEngine('budget-agent');
    engineRef.current = eng;

    // Create wallet
    eng.createWallet('shopping-agent', 'default');
    eng.disableFirstPayReview();
    setWalletReady(true);
    rerender();
    addLog({ type: 'info', amount: '0', label: 'Wallet "shopping-agent" created with default policy' });
    await delay(600);

    // Step 1: $2.00
    const r1 = eng.sendPayment('0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30', '2.00', 'eip155:8453');
    addLog({
      type: 'approved', amount: '2.00', to: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
      chain: 'Base', method: 'transfer', txHash: r1.tx?.txHash,
      reason: `Daily remaining: $${eng.getDailyRemaining().toFixed(2)}`,
    });
    rerender();
    await delay(800);

    // Step 2: $4.50
    const r2 = eng.sendPayment('0x1234567890abcdef1234567890abcdef12345678', '4.50', 'eip155:8453');
    addLog({
      type: 'approved', amount: '4.50', to: '0x1234567890abcdef1234567890abcdef12345678',
      chain: 'Base', method: 'transfer', txHash: r2.tx?.txHash,
      reason: `Daily remaining: $${eng.getDailyRemaining().toFixed(2)}`,
    });
    rerender();
    await delay(800);

    // Step 3: $8.00 — per-tx limit
    const r3 = eng.sendPayment('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '8.00', 'eip155:8453');
    addLog({
      type: 'denied', amount: '8.00', to: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      chain: 'Base', method: 'transfer', reason: r3.decision.reason,
    });
    rerender();
    await delay(800);

    // Step 4: Wrong chain
    const r4 = eng.sendPayment('0xcccccccccccccccccccccccccccccccccccccccc', '1.00', 'eip155:1');
    addLog({
      type: 'denied', amount: '1.00', to: '0xcccccccccccccccccccccccccccccccccccccccc',
      chain: 'Ethereum', method: 'transfer', reason: r4.decision.reason,
    });
    rerender();
    await delay(800);

    // Step 5: Exhaust budget
    for (const amt of ['4.50', '4.50', '4.50', '4.50', '1.00']) {
      const rN = eng.sendPayment('0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', amt, 'eip155:8453');
      addLog({
        type: rN.decision.approved ? 'approved' : 'denied',
        amount: amt,
        to: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        chain: 'Base',
        method: 'transfer',
        txHash: rN.tx?.txHash,
        reason: rN.decision.approved
          ? `Daily remaining: $${eng.getDailyRemaining().toFixed(2)}`
          : rN.decision.reason,
      });
      rerender();
      await delay(500);
    }

    setRunning(false);
  }, [addLog, rerender]);

  // --- Scenario: x402 ---
  const runX402 = useCallback(async () => {
    setRunning(true);
    setLogs([]);
    const eng = new DemoEngine('x402-agent');
    engineRef.current = eng;
    eng.createWallet('research-agent', 'default');
    eng.disableFirstPayReview();
    setWalletReady(true);
    rerender();
    addLog({ type: 'info', amount: '0', label: 'Wallet "research-agent" created for x402 micropayments' });
    await delay(400);
    // Auto-run all endpoints
    for (const ep of DemoEngine.X402_ENDPOINTS) {
      await delay(800);
      const result = eng.x402Fetch(ep.url);
      if (result.paid) {
        addLog({
          type: 'x402_paid', amount: result.amount,
          to: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
          chain: 'Base', method: 'x402',
          label: ep.label,
          data: result.data,
          reason: `Paid $${result.amount} — auto-approved by policy`,
        });
      } else {
        addLog({
          type: 'x402_blocked', amount: result.amount,
          chain: 'Base', method: 'x402',
          label: ep.label,
          reason: result.reason,
        });
      }
      rerender();
    }
    setRunning(false);
  }, [addLog, rerender]);

  // x402 manual fetch
  const handleX402Fetch = useCallback((url: string) => {
    if (!engine) return;
    const ep = DemoEngine.X402_ENDPOINTS.find(e => e.url === url);
    const result = engine.x402Fetch(url);
    if (result.paid) {
      addLog({
        type: 'x402_paid', amount: result.amount,
        to: '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD30',
        chain: 'Base', method: 'x402',
        label: ep?.label,
        data: result.data,
        reason: `Paid $${result.amount}`,
      });
    } else {
      addLog({
        type: 'x402_blocked', amount: result.amount,
        chain: 'Base', method: 'x402',
        label: ep?.label,
        reason: result.reason,
      });
    }
    rerender();
  }, [engine, addLog, rerender]);

  // --- Scenario: Review ---
  const runReview = useCallback(async () => {
    setRunning(true);
    setLogs([]);
    const eng = new DemoEngine('review-agent');
    engineRef.current = eng;
    eng.createWallet('autonomous-buyer', 'default');
    setWalletReady(true);
    rerender();
    addLog({ type: 'info', amount: '0', label: 'Wallet created with first-payment review ENABLED' });
    await delay(600);

    // First payment — triggers review
    const r1 = eng.sendPayment('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '1.00', 'eip155:8453');
    addLog({
      type: 'pending_review', amount: '1.00',
      to: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      chain: 'Base', method: 'transfer',
      reason: r1.decision.reason,
    });
    rerender();
    await delay(500);

    // Submit for review
    eng.submitForReview(
      '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '1.00', 'eip155:8453',
      'Initial payment to verify API service',
    );
    addLog({
      type: 'info', amount: '1.00',
      label: 'Payment submitted for human review. Approve or deny below.',
    });
    rerender();
    setRunning(false);
  }, [addLog, rerender]);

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

    // After approval, try auto payment
    setTimeout(() => {
      const r2 = engine.sendPayment('0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', '3.00', 'eip155:8453');
      addLog({
        type: r2.decision.approved ? 'approved' : 'denied',
        amount: '3.00',
        to: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        chain: 'Base', method: 'transfer',
        txHash: r2.tx?.txHash,
        reason: r2.decision.approved ? 'Auto-approved (first-pay review complete)' : r2.decision.reason,
      });
      rerender();

      // Large payment — exceeds per-tx
      setTimeout(() => {
        const r3 = engine.sendPayment('0xcccccccccccccccccccccccccccccccccccccccc', '12.00', 'eip155:8453');
        addLog({
          type: 'pending_review', amount: '12.00',
          to: '0xcccccccccccccccccccccccccccccccccccccccc',
          chain: 'Base', method: 'transfer',
          reason: r3.decision.reason,
        });
        engine.submitForReview(
          '0xcccccccccccccccccccccccccccccccccccccccc', '12.00', 'eip155:8453',
          'Large purchase — exceeds per-tx limit',
        );
        rerender();
      }, 800);
    }, 800);
  }, [engine, addLog, rerender]);

  const handleDeny = useCallback((reviewId: string) => {
    if (!engine) return;
    engine.denyReview(reviewId);
    addLog({
      type: 'denied', amount: '—',
      reason: 'Denied by human reviewer',
    });
    rerender();
  }, [engine, addLog, rerender]);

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

      <nav className="tabs">
        <button className={`tab ${tab === 'budget' ? 'active' : ''}`} onClick={() => switchTab('budget')}>
          <span className="tab-icon">$</span> Budget Enforcement
        </button>
        <button className={`tab ${tab === 'x402' ? 'active' : ''}`} onClick={() => switchTab('x402')}>
          <span className="tab-icon">402</span> x402 Micropayments
        </button>
        <button className={`tab ${tab === 'review' ? 'active' : ''}`} onClick={() => switchTab('review')}>
          <span className="tab-icon">!</span> Human Review
        </button>
      </nav>

      <div className="dashboard">
        <div className="main-area">
          {/* Scenario description + run button */}
          <div className="scenario-header">
            {tab === 'budget' && (
              <>
                <div className="scenario-desc">
                  Try sending payments manually — the policy engine enforces per-tx limits ($5),
                  daily budgets ($25), and chain allowlists in real-time.
                </div>
                {!walletReady ? (
                  <button className="btn btn-run" onClick={() => setupWallet('shopping-agent', 'budget-agent', 'default', true)}>
                    Setup Wallet
                  </button>
                ) : (
                  <button className="btn btn-auto" onClick={runBudget} disabled={running}>
                    {running ? 'Running...' : 'Auto-Run Demo'}
                  </button>
                )}
              </>
            )}
            {tab === 'x402' && (
              <>
                <div className="scenario-desc">
                  Agent fetches data from x402-gated APIs. Small payments auto-approved;
                  large ones blocked by policy.
                </div>
                <div className="scenario-actions">
                  <button className="btn btn-run" onClick={runX402} disabled={running}>
                    {running ? 'Running...' : 'Auto-Run All'}
                  </button>
                </div>
              </>
            )}
            {tab === 'review' && (
              <>
                <div className="scenario-desc">
                  Payment exceeds review threshold. System escalates to human reviewer.
                  You control the approve/deny buttons.
                </div>
                <button className="btn btn-run" onClick={runReview} disabled={running}>
                  {running ? 'Running...' : 'Start Scenario'}
                </button>
              </>
            )}
          </div>

          {/* Budget tab: manual payment panel */}
          {tab === 'budget' && walletReady && (
            <SendPaymentPanel onSend={handleManualSend} disabled={running} />
          )}

          {/* Review tab: review panel in main area for visibility */}
          {tab === 'review' && (engine?.pendingReviews?.length ?? 0) > 0 && (
            <ReviewPanel
              reviews={engine?.pendingReviews ?? []}
              onApprove={handleApprove}
              onDeny={handleDeny}
            />
          )}

          {/* Transaction log */}
          <TransactionLog entries={logs} />

          {/* x402 manual panel */}
          {tab === 'x402' && walletReady && (
            <X402Panel
              endpoints={DemoEngine.X402_ENDPOINTS}
              onFetch={handleX402Fetch}
              disabled={running}
            />
          )}
        </div>

        {/* Side panel */}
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

          {/* Review panel also in sidebar for reference */}
          {tab === 'review' && (
            <ReviewPanel
              reviews={engine?.pendingReviews ?? []}
              onApprove={handleApprove}
              onDeny={handleDeny}
            />
          )}

          {engine && (
            <div className="stats-panel">
              <div className="panel-title">Agent Info</div>
              <div className="stat-row">
                <span>Agent ID</span>
                <span className="mono">{engine.getAgentId()}</span>
              </div>
              <div className="stat-row">
                <span>Wallet</span>
                <span className="mono">{engine.wallet?.name ?? '—'}</span>
              </div>
              <div className="stat-row">
                <span>Transactions</span>
                <span>{engine.budget.transactions.length}</span>
              </div>
              <div className="stat-row">
                <span>Mode</span>
                <span className="badge-sim">Simulated</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
