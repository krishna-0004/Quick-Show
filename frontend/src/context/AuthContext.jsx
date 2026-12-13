import { createContext, useContext, useState, useEffect } from "react";
import { api, store, refreshAccessToken } from "../utils/axios.js";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        // Hydrate in-memory access token via httpOnly refresh cookie (single-flight)
        const token = await refreshAccessToken();
        if (token) {
          const res = await api.get("/auth/me");
          if (active) setUser(res.data.user);
        } else if (active) {
          setUser(null);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []);

  const login = async (token, navigate) => {
    store.setAccessToken(token);
    const { data } = await api.get("/auth/me");
    setUser(data.user);

    if (navigate) {
      if (data.user.role === "admin") {
        navigate("/admin");
      } else {
        navigate("/");
      }
    }
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (err) {
      console.error("Logout error:", err);
    } finally {
      setUser(null);
      store.clear();
    }
  };

  const isAdmin = () => user?.role === "admin";
  const isUser = () => user?.role === "user";

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, api, isAdmin, isUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
