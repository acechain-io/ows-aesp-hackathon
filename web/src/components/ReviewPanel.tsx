import type { PendingReview } from '../engine';

interface ReviewPanelProps {
  reviews: PendingReview[];
  onApprove: (reviewId: string) => void;
  onDeny: (reviewId: string) => void;
}

export function ReviewPanel({ reviews, onApprove, onDeny }: ReviewPanelProps) {
  if (reviews.length === 0) {
    return (
      <div className="review-panel">
        <div className="panel-title">Human Review Queue</div>
        <div className="review-empty">No pending reviews</div>
      </div>
    );
  }

  return (
    <div className="review-panel">
      <div className="panel-title">
        Human Review Queue
        <span className="review-badge">{reviews.length}</span>
      </div>
      {reviews.map((r) => (
        <div key={r.reviewId} className="review-card">
          <div className="review-info">
            <div className="review-amount">${r.amount} USDC</div>
            <div className="review-detail">
              <span>To:</span> {r.to.slice(0, 12)}...
            </div>
            <div className="review-detail">
              <span>Chain:</span> {r.chain}
            </div>
            <div className="review-reason">{r.reason}</div>
          </div>
          <div className="review-actions">
            <button className="btn btn-approve" onClick={() => onApprove(r.reviewId)}>
              Approve
            </button>
            <button className="btn btn-deny" onClick={() => onDeny(r.reviewId)}>
              Deny
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
