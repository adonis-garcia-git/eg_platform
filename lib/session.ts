import { nanoid } from "nanoid";

const SESSION_KEY = "eg-qa-session-id";

export function getSessionId(): string {
  if (typeof window === "undefined") {
    return nanoid();
  }

  const existing = localStorage.getItem(SESSION_KEY);
  if (existing) return existing;

  const id = nanoid();
  localStorage.setItem(SESSION_KEY, id);
  return id;
}
