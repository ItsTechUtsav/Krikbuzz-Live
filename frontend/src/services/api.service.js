import { API_BASE_URL } from "../config/api";

// Send a request to the backend API
export async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  // Safely parse the API response
  const data = await response.json().catch(() => null);

  // Preserve HTTP status for frontend error handling
  if (!response.ok) {
    const error = new Error(
      data?.message ||
      `Request failed (HTTP ${response.status})`
    );

    error.status = response.status;

    throw error;
  }

  if (data === null) {
    throw new Error("Invalid response from server");
  }

  return data;
}