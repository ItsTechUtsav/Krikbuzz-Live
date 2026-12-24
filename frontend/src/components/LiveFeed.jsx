import { Radio, Bot } from "lucide-react";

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
              <div className="timeline-dot"></div>

              <div className="ball-content">
                <p className="ball-meta">
                  Ball #{ball.seq}
                </p>

                <h3>
                  {ball.totalRuns} runs
                </h3>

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