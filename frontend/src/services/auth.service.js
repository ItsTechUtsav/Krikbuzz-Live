import { apiRequest } from "./api.service";

// Register a new fan
export function signup(credentials) {
  return apiRequest("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
}

// Login an existing user
export function login(credentials) {
  return apiRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
}