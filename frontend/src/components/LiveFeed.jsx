import { Radio, Bot } from "lucide-react";

// Generate delivery information from actual ball data
function getBallDescription(ball) {
  if (ball.wickets > 0) {
    return "WICKET";
  }

  if (ball.extraType === "WIDE") {
    return `Wide ball · ${ball.totalRuns} ${
      ball.totalRuns === 1 ? "run" : "runs"
    }`;
  }

  if (ball.extraType === "NO_BALL") {
    return `No-ball · ${ball.totalRuns} ${
      ball.totalRuns === 1 ? "run" : "runs"
    }`;
  }

  if (ball.batterRuns === 4) {
    return "FOUR";
  }

  if (ball.batterRuns === 6) {
    return "SIX";
  }

  if (ball.totalRuns === 0) {
    return "Dot ball";
  }

  return `${ball.totalRuns} ${
    ball.totalRuns === 1 ? "run" : "runs"
  }`;
}

// Generate delivery indicator and styling
function getBallIndicator(ball) {
  if (ball.wickets > 0) {
    return { label: "W", type: "wicket" };
  }

  if (ball.extraType === "WIDE") {
    return { label: "Wd", type: "extra" };
  }

  if (ball.extraType === "NO_BALL") {
    return { label: "Nb", type: "extra" };
  }

  if (ball.extraRuns > 0) {
    return { label: String(ball.totalRuns), type: "extra" };
  }

  if (ball.batterRuns === 4 || ball.batterRuns === 6) {
    return {
      label: String(ball.batterRuns),
      type: "boundary",
    };
  }

  return {
    label: String(ball.totalRuns),
    type: "normal",
  };
}

function LiveFeed({ balls = [] }) {
  return (
    <div className="live-feed">
      <div className="feed-heading">
        <Radio size={20} aria-hidden="true" />
        <h2>Ball-by-Ball Updates</h2>
      </div>

      {balls.length === 0 ? (
        <div className="feed-empty">
          <Radio size={32} aria-hidden="true" />
          <h3>Waiting for live updates</h3>
          <p>Ball-by-ball updates will appear here.</p>
        </div>
      ) : (
        <div className="ball-timeline">
          {balls.map((ball) => (
            <article className="ball-entry" key={ball.seq}>
              <div
  className={`delivery-indicator ${getBallIndicator(ball).type}`}
  aria-hidden="true"
>
  {getBallIndicator(ball).label}
</div>

              <div className="ball-content">
                <p className="ball-meta">
                  Ball #{ball.seq} · Over {ball.overNumber + 1}
                </p>

                <h3>{getBallDescription(ball)}</h3>

                <p className="delivery-players">
                  {ball.bowlerName || "Unknown bowler"} to{" "}
                  {ball.batterName || "Unknown batter"}
                </p>

                {ball.commentary && (
                  <div className="ai-commentary">
                    <div className="commentary-label">
                      <Bot size={15} aria-hidden="true" />
                      <span>AI Commentary</span>
                    </div>

                    <p>{ball.commentary}</p>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default LiveFeed;