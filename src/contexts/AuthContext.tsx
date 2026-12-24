import { FirebaseError } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User
} from 'firebase/auth';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useReducer,
  useState} from 'react';

import { auth } from '../firebase/config';

type AuthUser = User;

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAnonymous: boolean;
  isExternalAuthInProgress: boolean;
  signInAnonymous: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExternalAuthInProgress, setIsExternalAuthInProgress] = useState(false);

  // Linking upgrades the current Firebase user in place, so neither the user
  // reference nor onAuthStateChanged tells React that isAnonymous has changed.
  const [, refreshUser] = useReducer((revision: number) => revision + 1, 0);

  const isAuthenticated = user !== null;
  const isAnonymous = user?.isAnonymous ?? false;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setIsLoading(false);
    });

    return () => { unsubscribe(); };
  }, []);

  const signInAnonymous = async (): Promise<void> => {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<void> => {
    setIsExternalAuthInProgress(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } finally {
      setIsExternalAuthInProgress(false);
    }
  };

  const signUpWithEmail = async (
    email: string,
    password: string,
    displayName?: string
  ): Promise<void> => {
    setIsExternalAuthInProgress(true);
    try {
      // Upgrade a guest in place so the orders tied to their uid stay with them.
      const guest = auth.currentUser?.isAnonymous ? auth.currentUser : null;
      const result = guest
        ? await linkWithCredential(guest, EmailAuthProvider.credential(email, password))
        : await createUserWithEmailAndPassword(auth, email, password);
      if (displayName) {
        await updateProfile(result.user, { displayName });
      }
      refreshUser();
    } finally {
      setIsExternalAuthInProgress(false);
    }
  };

  const signInWithGoogle = async (): Promise<void> => {
    setIsExternalAuthInProgress(true);
    try {
      const provider = new GoogleAuthProvider();
      const guest = auth.currentUser?.isAnonymous ? auth.currentUser : null;
      if (!guest) {
        await signInWithPopup(auth, provider);
        return;
      }

      try {
        await linkWithPopup(guest, provider);
        refreshUser();
      } catch (err) {
        // This Google account already has a user, so sign in to it instead.
        const credential =
          err instanceof FirebaseError && err.code === 'auth/credential-already-in-use'
            ? GoogleAuthProvider.credentialFromError(err)
            : null;
        if (!credential) throw err;
        await signInWithCredential(auth, credential);
      }
    } finally {
      setIsExternalAuthInProgress(false);
    }
  };

  const signOut = async (): Promise<void> => {
    await firebaseSignOut(auth);
  };

  const value: AuthContextValue = {
    user,
    isLoading,
    isAuthenticated,
    isAnonymous,
    isExternalAuthInProgress,
    signInAnonymous,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
