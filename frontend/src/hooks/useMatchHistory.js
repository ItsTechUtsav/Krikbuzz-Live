import { useEffect, useState, useRef } from "react";

import {
  getMatchHistory,
  getMatchHistoryDetails,
} from "../services/match.service";

export default function useMatchHistory(
  matchId,
  cycleNumber,
  enabled = true
) {
  const [history, setHistory] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);

  const [selectedCycle, setSelectedCycle] = useState(null);
  const [details, setDetails] = useState(null);

  const [historyLoading, setHistoryLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [historyError, setHistoryError] = useState("");
  const [detailsError, setDetailsError] = useState("");

  const historyRequestRef = useRef(0);
  const detailsRequestRef = useRef(0);
  const loadingMoreRef = useRef(false);

  // Load latest completed matches
  useEffect(() => {
    if (!matchId || !enabled) return;

    const requestId = ++historyRequestRef.current;

    async function loadHistory() {
      setHistoryLoading(true);
      setHistoryError("");

      try {
        const data = await getMatchHistory(matchId);

        if (requestId !== historyRequestRef.current) return;

        setHistory(data.history ?? []);
        setNextCursor(data.nextCursor ?? null);
      } catch (error) {
        if (requestId !== historyRequestRef.current) return;

        setHistoryError(error.message);
      } finally {
        if (requestId === historyRequestRef.current) {
          setHistoryLoading(false);
        }
      }
    }

    const timer = setTimeout(loadHistory, 0);

    return () => {
      clearTimeout(timer);
      historyRequestRef.current += 1;
      loadingMoreRef.current = false;
    };
  }, [matchId, cycleNumber, enabled]);

  // Load older completed matches
  async function loadMore() {
    if (
      !matchId ||
      !enabled ||
      nextCursor === null ||
      historyLoading ||
      loadingMoreRef.current
    ) {
      return;
    }

    loadingMoreRef.current = true;

    const requestId = ++historyRequestRef.current;

    setHistoryLoading(true);
    setHistoryError("");

    try {
      const data = await getMatchHistory(
        matchId,
        nextCursor
      );

      if (requestId !== historyRequestRef.current) return;

      setHistory((previous) => {
        const matches = new Map(
          previous.map((match) => [
            match.cycleNumber,
            match,
          ])
        );

        for (const match of data.history ?? []) {
          matches.set(match.cycleNumber, match);
        }

        return Array.from(matches.values()).sort(
          (a, b) => b.cycleNumber - a.cycleNumber
        );
      });

      setNextCursor(data.nextCursor ?? null);
    } catch (error) {
      if (requestId !== historyRequestRef.current) return;

      setHistoryError(error.message);
    } finally {
      if (requestId === historyRequestRef.current) {
        setHistoryLoading(false);
        loadingMoreRef.current = false;
      }
    }
  }

  // Load selected historical scorecard
  useEffect(() => {
    if (
      !matchId ||
      !enabled ||
      selectedCycle === null
    ) {
      return;
    }

    const requestId = ++detailsRequestRef.current;

    async function loadDetails() {
      setDetailsLoading(true);
      setDetailsError("");
      setDetails(null);

      try {
        const data = await getMatchHistoryDetails(
          matchId,
          selectedCycle
        );

        if (requestId !== detailsRequestRef.current) return;

        setDetails(data);
      } catch (error) {
        if (requestId !== detailsRequestRef.current) return;

        setDetailsError(error.message);
      } finally {
        if (requestId === detailsRequestRef.current) {
          setDetailsLoading(false);
        }
      }
    }

    const timer = setTimeout(loadDetails, 0);

    return () => {
      clearTimeout(timer);
      detailsRequestRef.current += 1;
    };
  }, [matchId, selectedCycle, enabled]);

  // Select a completed match or return to live match
  function selectMatch(cycle) {
    detailsRequestRef.current += 1;

    setSelectedCycle(cycle);
    setDetails(null);
    setDetailsError("");
    setDetailsLoading(cycle !== null);
  }

  return {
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
  };
}