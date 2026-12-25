import { useState, useEffect, useCallback, useRef } from "react";

import {
  getPredictionWindow,
  submitPrediction,
  getLeaderboard,
} from "../services/match.service";

// Identify a prediction window uniquely
function getWindowKey(window) {
  if (!window) return null;

  return `${window.inningsId}:${window.over}`;
}

export function usePredictions(matchId, token, enabled) {
  const [predictionWindow, setPredictionWindow] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const requestId = useRef(0);
  const submittingRef = useRef(false);
  const windowKeyRef = useRef(null);
  const sessionVersion = useRef(0);

  // Fetch the current prediction window and leaderboard
  const refresh = useCallback(async () => {
    if (!matchId || !enabled) return;

    const currentRequest = ++requestId.current;

    try {
      const [windowData, leaderboardData] = await Promise.all([
        getPredictionWindow(matchId, token),
        getLeaderboard(matchId),
      ]);

      // Ignore outdated responses
      if (currentRequest !== requestId.current) return;

      const nextWindow = windowData.window ?? null;
      const nextWindowKey = getWindowKey(nextWindow);

      // Clear old messages when the prediction window changes
      if (windowKeyRef.current !== nextWindowKey) {
        setSuccess("");
        setError("");
      }

      windowKeyRef.current = nextWindowKey;

      setPredictionWindow(nextWindow);
      setLeaderboard(leaderboardData.leaderboard ?? []);
    } catch (err) {
      if (currentRequest !== requestId.current) return;

      setPredictionWindow(null);
      setError(err.message);
    } finally {
      if (currentRequest === requestId.current) {
        setIsLoading(false);
      }
    }
  }, [matchId, token, enabled]);

  // Invalidate requests from the previous effect or session
const invalidateRequests = useCallback(() => {
  requestId.current++;
  sessionVersion.current++;
}, []);

  // Refresh while the Predictions tab is active
  useEffect(() => {
    if (!matchId || !enabled) return;

    let interval;

    const initialTimer = setTimeout(() => {
      setPredictionWindow(null);
      setIsLoading(true);
      setSuccess("");
      setError("");

      windowKeyRef.current = null;

      refresh();

      interval = setInterval(refresh, 3000);
    }, 0);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);

      // Invalidate pending requests
      invalidateRequests();
    };
  }, [matchId, enabled, refresh, invalidateRequests]);

  // Submit the selected prediction bucket
  async function predict(bucket) {
    if (submittingRef.current) return false;

    setError("");
    setSuccess("");

    if (!token) {
      setError("Please log in to submit a prediction.");
      return false;
    }

    if (
      !predictionWindow ||
      predictionWindow.status !== "OPEN"
    ) {
      setError("Predictions are closed for this over.");
      return false;
    }

    if (predictionWindow.selectedBucket !== null) {
      setError("You have already predicted for this over.");
      return false;
    }

    const submittedWindowKey = getWindowKey(predictionWindow);
    const currentSession = sessionVersion.current;

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await submitPrediction(
        matchId,
        {
          innings: predictionWindow.innings,
          over: predictionWindow.over,
          bucket,
        },
        token
      );

      if (currentSession !== sessionVersion.current) {
        return true;
      }

      if (windowKeyRef.current === submittedWindowKey) {
        setSuccess(
          `Prediction submitted: ${bucket} runs for over ${predictionWindow.displayOver}.`
        );
      }

      await refresh();

      return true;
    } catch (err) {
      if (currentSession !== sessionVersion.current) {
        return false;
      }

      setError(err.message);

      // Refresh if the prediction window has changed
      if (err.status === 409) {
        await refresh();
      }

      return false;
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return {
    predictionWindow,
    leaderboard,
    isLoading,
    isSubmitting,
    error,
    success,
    predict,
  };
}