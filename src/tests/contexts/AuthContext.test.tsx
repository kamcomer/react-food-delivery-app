import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  signInWithCredential,
  signInWithPopup,
} from "firebase/auth";
import { vi } from "vitest";

import { AuthProvider, useAuth } from "../../contexts/AuthContext";
import { act, renderHook } from "../test-utils";

const mockAuth = vi.hoisted(() => ({
  currentUser: null as { uid: string; isAnonymous: boolean } | null,
}));

vi.mock("../../firebase/config", () => ({ auth: mockAuth }));

vi.mock("firebase/auth", () => {
  class GoogleAuthProvider {
    static credentialFromError = vi.fn();
  }
  return {
    GoogleAuthProvider,
    EmailAuthProvider: { credential: (email: string) => ({ email }) },
    createUserWithEmailAndPassword: vi.fn(),
    linkWithCredential: vi.fn(),
    linkWithPopup: vi.fn(),
    signInWithCredential: vi.fn(),
    signInWithPopup: vi.fn(),
    onAuthStateChanged: (_auth: unknown, callback: (user: unknown) => void) => {
      callback(mockAuth.currentUser);
      return () => undefined;
    },
  };
});

const renderAuth = () => renderHook(() => useAuth(), { wrapper: AuthProvider });

describe("AuthContext sign-up", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.currentUser = { uid: "guest-1", isAnonymous: true };
  });

  test("upgrades a guest in place when they sign up with email", async () => {
    const guest = mockAuth.currentUser;
    vi.mocked(linkWithCredential).mockImplementation((user) => {
      (user as { isAnonymous: boolean }).isAnonymous = false;
      return Promise.resolve({ user } as never);
    });
    const { result } = renderAuth();
    expect(result.current.isAnonymous).toBe(true);

    await act(() => result.current.signUpWithEmail("a@b.co", "Passw0rd!"));

    expect(linkWithCredential).toHaveBeenCalledWith(guest, { email: "a@b.co" });
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
    expect(result.current.user?.uid).toBe("guest-1");
    expect(result.current.isAnonymous).toBe(false);
  });

  test("creates a new user when there is no guest", async () => {
    mockAuth.currentUser = null;
    vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user: {} } as never);
    const { result } = renderAuth();

    await act(() => result.current.signUpWithEmail("a@b.co", "Passw0rd!"));

    expect(createUserWithEmailAndPassword).toHaveBeenCalled();
    expect(linkWithCredential).not.toHaveBeenCalled();
  });

  test("links Google to a guest", async () => {
    vi.mocked(linkWithPopup).mockResolvedValue({} as never);
    const { result } = renderAuth();

    await act(() => result.current.signInWithGoogle());

    expect(linkWithPopup).toHaveBeenCalled();
    expect(signInWithPopup).not.toHaveBeenCalled();
  });

  test("signs in when the Google account already has a user", async () => {
    const credential = { providerId: "google.com" };
    vi.mocked(linkWithPopup).mockRejectedValue(
      new FirebaseError("auth/credential-already-in-use", "in use")
    );
    vi.mocked(GoogleAuthProvider.credentialFromError).mockReturnValue(credential as never);
    const { result } = renderAuth();

    await act(() => result.current.signInWithGoogle());

    expect(signInWithCredential).toHaveBeenCalledWith(mockAuth, credential);
  });

  test("reports other Google errors", async () => {
    vi.mocked(linkWithPopup).mockRejectedValue(
      new FirebaseError("auth/popup-closed-by-user", "closed")
    );
    const { result } = renderAuth();

    await act(async () => {
      await expect(result.current.signInWithGoogle()).rejects.toThrow("closed");
    });
    expect(signInWithCredential).not.toHaveBeenCalled();
  });
});
