import { defineConfig } from "vitest/config";

// These tests need the Firestore emulator, so `npm run test:rules` runs them
// apart from the unit tests.
export default defineConfig({
  test: {
    environment: "node",
    include: ["firestore-tests/**/*.rules.ts"],
  },
});
