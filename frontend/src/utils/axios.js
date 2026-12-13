import axios from "axios";

const apiBaseUrl =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) || "";

const api = axios.create({
  baseURL: `${apiBaseUrl}/api`,
  withCredentials: true,
  headers: {
    "X-Requested-With": "QuickShow",
  },
});

// Keep access token strictly in memory only (no browser storage or URL exposure)
let inMemoryAccessToken = null;

const store = {
  setAccessToken: (token) => {
    inMemoryAccessToken = token || null;
  },

  getAccessToken: () => inMemoryAccessToken,

  clear: () => {
    inMemoryAccessToken = null;
  },
};

// Single-flight refresh promise shared by AuthContext and 401 interceptor
let refreshPromise = null;

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = api
      .post("/auth/refresh")
      .then((res) => {
        const newAT = res.data?.accessToken || null;
        store.setAccessToken(newAT);
        return newAT;
      })
      .catch((err) => {
        store.clear();
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = store.getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;
    const isAuthRefreshOrLogout =
      originalRequest?.url?.includes("/auth/refresh") ||
      originalRequest?.url?.includes("/auth/logout");

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthRefreshOrLogout
    ) {
      originalRequest._retry = true;
      const newAT = await refreshAccessToken();
      if (newAT) {
        originalRequest.headers.Authorization = `Bearer ${newAT}`;
        return api(originalRequest);
      }
    }

    return Promise.reject(error);
  }
);

export { api, store };
