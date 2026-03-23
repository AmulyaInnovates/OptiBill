import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { authAPI } from "../services/api";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [loading, setLoading] = useState(true);

  const storeSession = useCallback((newToken, userData) => {
    localStorage.setItem("token", newToken);
    setToken(newToken);
    setUser(userData);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem("token");
      if (!storedToken) {
        setLoading(false);
        return;
      }
      try {
        const res = await authAPI.getMe();
        setUser(res.data.user);
      } catch {
        clearSession();
      } finally {
        setLoading(false);
      }
    };
    initAuth();
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    const res = await authAPI.login({ email: String(email || "").trim(), password });
    storeSession(res.data.token, res.data.user);
    return res.data;
  }, [storeSession]);

  const register = useCallback(async (formData) => {
    const normalized = {
      ...formData,
      name: String(formData.name || "").trim(),
      email: String(formData.email || "").trim(),
      businessName: String(formData.businessName || "").trim(),
      phone: String(formData.phone || "").trim(),
      address: String(formData.address || "").trim(),
      gstin: formData.gstin ? String(formData.gstin).trim().toUpperCase() : "",
    };

    const res = await authAPI.register(normalized);
    storeSession(res.data.token, res.data.user);
    return res.data;
  }, [storeSession]);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const updateProfile = useCallback(async (profileData) => {
    const payload = {
      phone: String(profileData.phone || "").trim(),
      address: String(profileData.address || "").trim(),
      gstin: profileData.gstin ? String(profileData.gstin).trim().toUpperCase() : "",
      defaultTaxRate: Number(profileData.defaultTaxRate) || 0,
      defaultNote: String(profileData.defaultNote || "").trim(),
    };

    const res = await authAPI.updateMe(payload);
    setUser(res.data.user);
    return res.data;
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, updateProfile, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
