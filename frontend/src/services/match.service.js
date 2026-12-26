import { apiRequest } from "./api.service";

// Get available matches
export function getMatches() {
  return apiRequest("/api/matches");
}


// Get balls after the given sequence number
export function getBalls(matchId, since = 0) {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`
  );
}

// Get the current prediction window
export function getPredictionWindow(matchId, token) {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/predictions/window`,
    {
      headers: token
        ? { Authorization: `Bearer ${token}` }
        : {},
    }
  );
}

// Submit a prediction
export function submitPrediction(
  matchId,
  prediction,
  token
) {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(prediction),
    }
  );
}

// Get the live leaderboard
export function getLeaderboard(matchId) {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
  );
}

// Get recent fan chat messages
export function getChatMessages(matchId) {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/chat`
  );
}

// Send a fan chat message
export function sendChatMessage(matchId, text, token) {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text }),
    }
  );
}

// Ask a question about the live match
export function askMatch(matchId, question) {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/ask`,
    {
      method: "POST",
      body: JSON.stringify({ question }),
    }
  );
}

// Get completed match history with pagination
export function getMatchHistory(matchId, before = null) {
  const query =
    before === null
      ? ""
      : `?before=${encodeURIComponent(before)}`;

  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/history${query}`
  );
}

// Get detailed scorecard for a completed match
export function getMatchHistoryDetails(
  matchId,
  cycleNumber
) {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/history/${encodeURIComponent(cycleNumber)}`
  );
}

export async function getInningsSummary(matchId, inningsId) {
  return apiRequest(
    `/matches/${encodeURIComponent(matchId)}/innings/${encodeURIComponent(inningsId)}/summary`
  );
}