import { TrendingUp, Lock } from "lucide-react";

const buckets = ["0-5", "6-10", "11+"];

function Predictions({
  over = null,
  isLocked = true,
  selectedBucket = null,
  onPredict,
  compact = false,
  fanEntry = null,
}) {
  return (
    <div
      className={`predictions ${
        compact ? "predictions-compact" : ""
      }`}
    >
      {!compact && (
        <div className="feed-heading">
          <TrendingUp size={20} aria-hidden="true" />
          <h2>Predict the Next Over</h2>
        </div>
      )}

      <div className="prediction-card">
        <div className="prediction-header">
          <h3>
            {compact && (
              <TrendingUp size={14} aria-hidden="true" />
            )}

            {compact ? "PREDICT OVER " : "Over "}
            {over ?? "--"}
          </h3>

          <span className="prediction-status">
            {isLocked && (
              <Lock size={14} aria-hidden="true" />
            )}
            {isLocked ? "Locked" : "Open"}
            {compact && " · 1 Prediction/Fan"}
          </span>
        </div>

        <p>
          {compact
            ? `How many runs in Over ${over ?? "--"}?`
            : "How many runs will be scored in the next over?"}
        </p>

        <div className="prediction-options">
          {buckets.map((bucket) => (
            <button
              key={bucket}
              type="button"
              className={`prediction-option ${
                selectedBucket === bucket ? "selected" : ""
              }`}
              disabled={
                isLocked ||
                selectedBucket !== null ||
                !onPredict
              }
              aria-pressed={selectedBucket === bucket}
              onClick={() => onPredict?.(bucket)}
            >
              {bucket} runs

              {compact && selectedBucket === bucket && (
                <small className="prediction-choice">
                  Your choice ✓
                </small>
              )}
            </button>
          ))}
        </div>

        <div className="prediction-rules">
          {compact ? (
            <span>
  10 pts correct / 3 pts adjacent
  {fanEntry &&
    ` | Leaderboard: #${fanEntry.rank} (${fanEntry.points} pts)`}
</span>
          ) : (
            <>
              <span>10 points for a correct prediction</span>
              <span>3 points for an adjacent prediction</span>
              <span>One prediction per fan per over</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default Predictions;