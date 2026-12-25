import { FirebaseError } from "firebase/app";

const CANCELLED_CODES = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];

// Returns null when the customer closed the Google window themselves.
export const getGoogleAuthError = (error: unknown): string | null => {
  const code = error instanceof FirebaseError ? error.code : "";
  if (CANCELLED_CODES.includes(code)) return null;
  if (code === "auth/popup-blocked") {
    return "Your browser blocked the Google window. Allow pop-ups for this site and try again.";
  }
  console.error("Google sign-in failed:", error);
  return "Google sign-in isn't available right now. Please try again later or use your email.";
};
