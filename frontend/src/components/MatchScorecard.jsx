import { useState } from "react";
import { History } from "lucide-react";

import Scorecard from "./Scorecard";
import useMatchHistory from "../hooks/useMatchHistory";
import InningsHighlights from "./InningsHighlights";

import {
  calculateBattingStats,
  calculateBowlingStats,
  calculateExtras,
} from "../utils/scorecard";

// Format the completed match result
function formatResult(result) {
  if (!result) return "";

  if (result.resultType === "TIE") {
    return "Match tied";
  }

  const unit =
    result.resultType === "WICKETS"
      ? result.margin === 1
        ? "wicket"
        : "wickets"
      : result.margin === 1
        ? "run"
        : "runs";

  return `${result.winner} won by ${result.margin} ${unit}`;
}

// Calculate live innings totals
function summarizeLiveInnings(balls) {
  const runs = balls.reduce(
    (total, ball) => total + ball.totalRuns,
    0
  );

  const wickets = balls.reduce(
    (total, ball) => total + ball.wickets,
    0
  );

  const legalBalls = balls.filter(
    (ball) => ball.isLegal
  ).length;

  return {
    runs,
    wickets,
    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
  };
}

function MatchScorecard({
  matchId,
  cycleNumber,
  inningsNumber,
  balls = [],
}) {
  const {
    history,
    nextCursor,
    selectedCycle,
    details,
    historyLoading,
    detailsLoading,
    historyError,
    detailsError,
    loadMore,
    selectMatch,
  } = useMatchHistory(matchId, cycleNumber);

  const [selectedInnings, setSelectedInnings] =
    useState(null);

  const isLive = selectedCycle === null;

  const liveInnings = [1, 2]
    .map((number) => {
      const inningsBalls = balls.filter(
        (ball) =>
          ball.cycleNumber === cycleNumber &&
          ball.inningsNumber === number
      );

      if (inningsBalls.length === 0) {
        return null;
      }

      return {
  id: inningsBalls[0].inningsId,
  inningsNumber: number,
  battingTeam: inningsBalls[0].battingTeam,
  balls: inningsBalls,
  ...summarizeLiveInnings(inningsBalls),
};
    })
    .filter(Boolean);

  const availableInnings = isLive
    ? liveInnings
    : details?.innings ?? [];

  const activeInnings =
    availableInnings.find(
      (innings) =>
        innings.inningsNumber ===
        (selectedInnings ?? (isLive ? inningsNumber : 1))
    ) ??
    availableInnings[availableInnings.length - 1] ??
    null;

  const scorecardBalls = activeInnings?.balls ?? [];

  const activeInningsId =
  activeInnings?.id ??
  activeInnings?.inningsId ??
  scorecardBalls[0]?.inningsId ??
  null;

  function handleMatchChange(event) {
    const value = event.target.value;

    selectMatch(
      value === "live" ? null : Number(value)
    );

    setSelectedInnings(null);
  }

  return (
    <div className="match-scorecard">
      {/* Match selection */}
      <section className="history-controls">
        <div className="feed-heading">
          <History size={20} aria-hidden="true" />
          <h2>Match History</h2>
        </div>

        <label htmlFor="scorecard-match">
          Select match
        </label>

        <select
          id="scorecard-match"
          value={selectedCycle ?? "live"}
          onChange={handleMatchChange}
        >
          <option value="live">
            Live Match
            {cycleNumber ? ` #${cycleNumber}` : ""}
          </option>

          {selectedCycle !== null &&
            !history.some(
              (item) =>
                item.cycleNumber === selectedCycle
            ) && (
              <option value={selectedCycle}>
                Match #{selectedCycle}
              </option>
            )}

          {history.map((item) => (
            <option
              key={item.cycleNumber}
              value={item.cycleNumber}
            >
              Match #{item.cycleNumber} —{" "}
              {formatResult(item.result)}
            </option>
          ))}
        </select>

        {historyLoading && (
          <p role="status">Loading match history...</p>
        )}

        {historyError && (
          <p role="alert">{historyError}</p>
        )}

        {!historyLoading &&
          !historyError &&
          history.length === 0 && (
            <p>No completed matches yet.</p>
          )}

        {nextCursor !== null && (
          <button
            type="button"
            className="history-load-more"
            onClick={loadMore}
            disabled={historyLoading}
          >
            Load older matches
          </button>
        )}
      </section>

      {/* Historical scorecard loading and errors */}
      {!isLive && detailsLoading && (
        <p role="status">Loading scorecard...</p>
      )}

      {!isLive && detailsError && (
        <p role="alert">{detailsError}</p>
      )}

      {/* Match result and innings totals */}
      {(isLive || details) && (
        <>
          <section className="history-match-summary">
            <h3>
              {isLive
                ? `Live Match #${cycleNumber ?? "--"}`
                : `Match #${details.cycleNumber}`}
            </h3>

            {availableInnings.map((innings) => (
              <div
                className="history-team-score"
                key={innings.inningsNumber}
              >
                <span>{innings.battingTeam}</span>

                <strong>
                  {innings.runs}/{innings.wickets}
                  {" "}
                  ({innings.overs})
                </strong>
              </div>
            ))}

            {!isLive && details.result && (
              <p className="history-match-result">
                {formatResult(details.result)}
              </p>
            )}
          </section>

          {/* Innings selection */}
          {availableInnings.length > 0 && (
            <div
              className="history-innings-tabs"
              role="group"
              aria-label="Select innings"
            >
              {availableInnings.map((innings) => (
                <button
                  type="button"
                  key={innings.inningsNumber}
                  className={
                    activeInnings?.inningsNumber ===
                    innings.inningsNumber
                      ? "active"
                      : ""
                  }
                  aria-pressed={
                    activeInnings?.inningsNumber ===
                    innings.inningsNumber
                  }
                  onClick={() =>
                    setSelectedInnings(
                      innings.inningsNumber
                    )
                  }
                >
                  {innings.battingTeam} Innings
                </button>
              ))}
            </div>
          )}

          {/* Reuse existing scorecard */}
          <Scorecard
            batters={calculateBattingStats(scorecardBalls)}
            bowlers={calculateBowlingStats(scorecardBalls)}
            extras={calculateExtras(scorecardBalls)}
          />
          <InningsHighlights
  key={`${matchId}:${activeInningsId}`}
  matchId={matchId}
  inningsId={activeInningsId}
/>
        </>
      )}
    </div>
  );
}

export default MatchScorecard;