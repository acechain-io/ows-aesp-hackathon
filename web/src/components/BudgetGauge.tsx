interface GaugeProps {
  label: string;
  spent: number;
  limit: number;
}

function Gauge({ label, spent, limit }: GaugeProps) {
  const pct = limit > 0 ? Math.min(100, (spent / limit) * 100) : 0;
  const color = pct < 50 ? 'var(--green)' : pct < 80 ? 'var(--amber)' : 'var(--red)';
  const remaining = Math.max(0, limit - spent);

  return (
    <div className="gauge">
      <div className="gauge-header">
        <span className="gauge-label">{label}</span>
        <span className="gauge-values">
          ${spent.toFixed(2)} / ${limit.toFixed(2)}
        </span>
      </div>
      <div className="gauge-track">
        <div
          className="gauge-fill"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <div className="gauge-footer">
        <span style={{ color }}>Remaining: ${remaining.toFixed(2)}</span>
      </div>
    </div>
  );
}

export interface BudgetGaugeProps {
  dailySpent: number;
  dailyLimit: number;
  weeklySpent: number;
  weeklyLimit: number;
  monthlySpent: number;
  monthlyLimit: number;
}

export function BudgetGauge(props: BudgetGaugeProps) {
  return (
    <div className="budget-gauges">
      <Gauge label="Daily" spent={props.dailySpent} limit={props.dailyLimit} />
      <Gauge label="Weekly" spent={props.weeklySpent} limit={props.weeklyLimit} />
      <Gauge label="Monthly" spent={props.monthlySpent} limit={props.monthlyLimit} />
    </div>
  );
}
