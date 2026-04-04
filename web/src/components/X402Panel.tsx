import { DemoEngine, type X402Endpoint } from '../engine';

interface X402PanelProps {
  endpoints: X402Endpoint[];
  onFetch: (url: string) => void;
  disabled: boolean;
}

export function X402Panel({ endpoints, onFetch, disabled }: X402PanelProps) {
  return (
    <div className="x402-panel">
      <div className="panel-title">x402 Pay-Per-Call APIs</div>
      <div className="x402-desc">
        Click "Fetch" to call each API. Payment is auto-handled via x402 protocol.
      </div>
      <div className="x402-list">
        {endpoints.map((ep) => {
          const priceNum = parseFloat(ep.price);
          const priceColor = priceNum <= 0.1 ? 'var(--green)' : priceNum <= 2 ? 'var(--amber)' : 'var(--red)';
          return (
            <div key={ep.url} className="x402-item">
              <div className="x402-info">
                <div className="x402-label">{ep.label}</div>
                <div className="x402-url">{ep.url}</div>
                <div className="x402-description">{ep.description}</div>
              </div>
              <div className="x402-right">
                <span className="x402-price" style={{ color: priceColor }}>
                  ${ep.price}
                </span>
                <button
                  className="btn btn-fetch"
                  onClick={() => onFetch(ep.url)}
                  disabled={disabled}
                >
                  Fetch
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
