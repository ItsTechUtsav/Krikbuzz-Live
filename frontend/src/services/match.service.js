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