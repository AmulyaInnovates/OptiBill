import axios from "axios";

const BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:5219/api";

const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const responseType = error.response?.headers?.["content-type"] || "";
    const isBinaryPayload = error.response?.data instanceof ArrayBuffer;

    if (isBinaryPayload && responseType.includes("application/json")) {
      try {
        const decoded = new TextDecoder("utf-8").decode(new Uint8Array(error.response.data));
        error.response.data = JSON.parse(decoded);
      } catch {
        // Keep original payload when JSON parsing fails.
      }
    }

    if (error.response?.status === 401) {
      const requestUrl = String(error.config?.url || "");
      const isAuthAttempt = requestUrl.includes("/auth/login") || requestUrl.includes("/auth/register");

      if (!isAuthAttempt) {
        localStorage.removeItem("token");
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
      }
    }

    return Promise.reject(error);
  }
);

export const authAPI = {
  register: (data) => api.post("/auth/register", data),
  login: (data) => api.post("/auth/login", data),
  getMe: () => api.get("/auth/me"),
  updateMe: (data) => api.put("/auth/me", data),
};

export const invoiceAPI = {
  create: (data) => api.post("/invoices", data),
  getAll: (params) => api.get("/invoices", { params }),
  getById: (id) => api.get(`/invoices/${id}`),
  updateStatus: async (id, status) => {
    try {
      return await api.patch(`/invoices/${id}/status`, { status });
    } catch (err) {
      // Support older servers that expose PUT instead of PATCH.
      if (err.response?.status === 404 || err.response?.status === 405) {
        return api.put(`/invoices/${id}/status`, { status });
      }
      throw err;
    }
  },
  delete: (id) => api.delete(`/invoices/${id}`),
  downloadPDF: (id) =>
    api.get(`/invoices/${id}/pdf`, {
      responseType: "arraybuffer",
      timeout: 60000,
    }),
};

export default api;
