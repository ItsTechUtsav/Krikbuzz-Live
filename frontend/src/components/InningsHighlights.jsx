import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { getInningsSummary } from "../services/match.service";

export default function InningsHighlights({
  matchId,
  inningsId,
}) {
  const [result, setResult] = useState(null);

  const requestKey = `${matchId}:${inningsId}`;

  useEffect(() => {
    if (!matchId || !inningsId) return;

    let cancelled = false;
    let timer;

    let missingSummaryChecks = 0;
let pendingSummaryChecks = 0;

const MAX_MISSING_CHECKS = 6;
const MAX_PENDING_CHECKS = 20;

    async function loadSummary() {
      try {
        const data = await getInningsSummary(
          matchId,
          inningsId
        );

        if (cancelled) return;

        setResult({
          key: requestKey,
          data,
          error: null,
        });

        // Check again while the innings is in progress
// or its AI summary is being generated
// Keep checking until the live innings finishes
if (data.inningsStatus === "IN_PROGRESS") {
  timer = setTimeout(loadSummary, 5000);
}

// Wait for AI generation with a bounded polling limit
else if (data.summary?.status === "PENDING") {
  pendingSummaryChecks += 1;

  if (pendingSummaryChecks < MAX_PENDING_CHECKS) {
    timer = setTimeout(loadSummary, 3000);
  } else {
    setResult({
      key: requestKey,
      data,
      error: null,
      timedOut: true,
    });
  }
}

// Allow time for the background summary record to appear
else if (
  data.inningsStatus === "COMPLETED" &&
  !data.summary
) {
  missingSummaryChecks += 1;

  if (missingSummaryChecks < MAX_MISSING_CHECKS) {
    timer = setTimeout(loadSummary, 5000);
  }
}
      } catch {
        if (cancelled) return;

        setResult({
          key: requestKey,
          data: null,
          error: "Unable to load innings highlights.",
        });
      }
    }

    loadSummary();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [matchId, inningsId, requestKey]);

  if (!matchId || !inningsId) return null;

  const current =
    result?.key === requestKey ? result : null;

  const summary = current?.data?.summary;
  const inningsStatus = current?.data?.inningsStatus;

  return (
    <section
      className="innings-highlights"
      aria-label="AI innings highlights"
    >
      <div className="innings-highlights-heading">
        <Sparkles size={18} aria-hidden="true" />
        <h3>AI Innings Highlights</h3>
      </div>

      <div aria-live="polite">
        {!current ? (
          <p>Loading innings highlights...</p>
        ) : current.error ? (
          <p role="alert">{current.error}</p>
        ) : inningsStatus === "IN_PROGRESS" ? (
          <p>
            Highlights will be available after the
            innings ends.
          </p>
        ) : summary?.status === "PENDING" ? (
  <p>
    {current.timedOut
      ? "Highlights are taking longer than expected. Reopen the scorecard to check again."
      : "Generating innings highlights..."}
  </p>
        ) : summary?.status === "COMPLETED" ? (
          <ul className="innings-highlights-list">
            {summary.highlights.map((highlight, index) => (
              <li key={index}>{highlight}</li>
            ))}
          </ul>
        ) : summary?.status === "FAILED" ? (
          <p>
            AI highlights are temporarily unavailable.
          </p>
        ) : (
          <p>No AI highlights available for this innings.</p>
        )}
      </div>
    </section>
  );
}