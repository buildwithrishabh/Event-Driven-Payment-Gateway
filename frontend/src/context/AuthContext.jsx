import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  getProfile,
  login as loginRequest,
  logoutSession,
  refreshSession,
  register as registerRequest,
  setTokenRefreshHandler,
} from "../lib/api.js";
import { clearSessionPayments } from "../lib/paymentStore.js";

const AuthContext = createContext(null);

/**
 * Auth model
 * ----------
 * The dashboard authenticates with Email + Password using a short-lived JWT
 * accessToken kept strictly in React memory and an HttpOnly refreshToken cookie
 * managed by the backend (/v1/auth/refresh & /v1/auth/logout).
 */
export function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState("");
  const [merchant, setMerchant] = useState(null);
  const [status, setStatus] = useState("checking"); // idle | checking | connected | error
  const [error, setError] = useState(null);

  const loadProfile = useCallback(async (token) => {
    const { data } = await getProfile(token);
    setMerchant(data);
    return data;
  }, []);

  const reloadProfile = useCallback(async () => {
    if (!accessToken) return null;
    return loadProfile(accessToken);
  }, [accessToken, loadProfile]);

  const login = useCallback(
    async ({ email, password }) => {
      setError(null);
      try {
        const { data } = await loginRequest({ email, password });
        setAccessToken(data.accessToken);
        const profile = await loadProfile(data.accessToken);
        setStatus("connected");
        return profile;
      } catch (err) {
        setAccessToken("");
        setMerchant(null);
        setError(err.message);
        throw err;
      }
    },
    [loadProfile],
  );

  const register = useCallback(async (payload) => {
    const { data } = await registerRequest(payload);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutSession();
    } catch {
      // Clear local session state even if network logout fails
    }
    setAccessToken("");
    setMerchant(null);
    setStatus("idle");
    setError(null);
    clearSessionPayments();
  }, []);

  /** Refresh access token via HttpOnly cookie and reload merchant profile. */
  const refresh = useCallback(async () => {
    try {
      const { data } = await refreshSession();
      setAccessToken(data.accessToken);
      const profile = await loadProfile(data.accessToken);
      setStatus("connected");
      return profile;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAccessToken("");
        setMerchant(null);
        setStatus("idle");
      }
      throw err;
    }
  }, [loadProfile]);

  // Keep in-memory accessToken in sync when api.js silently refreshes an expired token
  useEffect(() => {
    setTokenRefreshHandler((nextToken) => {
      if (nextToken) {
        setAccessToken(nextToken);
      } else {
        setAccessToken("");
        setMerchant(null);
        setStatus("idle");
      }
    });
    return () => setTokenRefreshHandler(null);
  }, []);

  // Attempt silent session restore via HttpOnly refresh cookie on boot.
  useEffect(() => {
    let cancelled = false;
    setStatus("checking");
    refreshSession()
      .then(async ({ data }) => {
        if (cancelled) return;
        setAccessToken(data.accessToken);
        await loadProfile(data.accessToken);
        if (!cancelled) setStatus("connected");
      })
      .catch((err) => {
        if (cancelled) return;
        setAccessToken("");
        setMerchant(null);
        if (err instanceof ApiError && err.status === 401) {
          setStatus("idle");
          setError(null);
        } else {
          setStatus("error");
          setError(err.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadProfile]);

  const value = useMemo(
    () => ({
      accessToken,
      merchant,
      status,
      error,
      isConnected: status === "connected" && Boolean(merchant && accessToken),
      isAdmin: status === "connected" && Boolean(merchant && accessToken && merchant.role === "ADMIN"),
      login,
      register,
      logout,
      disconnect: logout,
      refresh,
      reloadProfile,
    }),
    [accessToken, merchant, status, error, login, register, logout, refresh, reloadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
