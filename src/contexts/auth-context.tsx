import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";

const TOKEN_KEY = "blueprint_token";
const USER_KEY = "blueprint_user";

function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function isJwtExpired(token: string) {
  try {
    const payloadPart = token.split(".")[1];
    if (!payloadPart) return true;
    const base64 = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (!payload.exp) return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

type User = {
  id: number;
  email: string;
  name?: string;
  role: "admin" | "client";
};

type AuthState = {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isClient: boolean;
};

type AuthContextValue = AuthState & {
  login: (token: string, user: User) => void;
  logout: () => void;
  setUser: (user: User) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    isLoading: true,
    isAuthenticated: false,
    isAdmin: false,
    isClient: false,
  });

  const loadStored = useCallback(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    const userJson = localStorage.getItem(USER_KEY);
    if (token && userJson) {
      try {
        if (isJwtExpired(token)) {
          clearStoredAuth();
          setState((s) => ({ ...s, isLoading: false }));
          return;
        }

        const user = JSON.parse(userJson) as User;
        setState({
          user,
          token,
          isLoading: false,
          isAuthenticated: true,
          isAdmin: user.role === "admin",
          isClient: user.role === "client",
        });
        return;
      } catch {
        clearStoredAuth();
      }
    }
    setState((s) => ({ ...s, isLoading: false }));
  }, []);

  useEffect(() => {
    loadStored();
  }, [loadStored]);

  const login = useCallback((token: string, user: User) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setState({
      user,
      token,
      isLoading: false,
      isAuthenticated: true,
      isAdmin: user.role === "admin",
      isClient: user.role === "client",
    });
  }, []);

  const logout = useCallback(() => {
    clearStoredAuth();
    setState({
      user: null,
      token: null,
      isLoading: false,
      isAuthenticated: false,
      isAdmin: false,
      isClient: false,
    });
  }, []);

  useEffect(() => {
    window.addEventListener("blueprint-auth:unauthorized", logout);
    return () => window.removeEventListener("blueprint-auth:unauthorized", logout);
  }, [logout]);

  const setUser = useCallback((user: User) => {
    setState((s) => ({
      ...s,
      user,
      isAdmin: user.role === "admin",
      isClient: user.role === "client",
    }));
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }, []);

  const value: AuthContextValue = {
    ...state,
    login,
    logout,
    setUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
