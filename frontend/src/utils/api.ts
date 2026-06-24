const isDev = import.meta.env.DEV;
const BASE_URL = isDev ? "http://localhost:8000" : "";

export const getWebSocketUrl = (path: string): string => {
  if (isDev) {
    return `ws://localhost:8000${path}`;
  }
  // In production, nginx reverse-proxies WebSocket connections on the same origin
  const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProtocol}//${window.location.host}${path}`;
};

class ApiError extends Error {
  status: number;
  info: any;
  constructor(message: string, status: number, info: any = null) {
    super(message);
    this.status = status;
    this.info = info;
  }
}

async function request(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem("auth_token");
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  // Bypass localtunnel security landing page for API calls
  headers.set("Bypass-Tunnel-Reminder", "true");

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  let data;
  const contentType = response.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const errorMsg = data?.detail || response.statusText || "Request failed";
    throw new ApiError(errorMsg, response.status, data);
  }

  return data;
}

export const api = {
  get: (path: string, options: RequestInit = {}) =>
    request(path, { ...options, method: "GET" }),
    
  post: (path: string, body?: any, options: RequestInit = {}) => {
    const headers = new Headers(options.headers || {});
    let finalBody = body;
    
    // Auto-detect JSON vs FormData
    if (body && !(body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
      finalBody = JSON.stringify(body);
    }
    
    return request(path, {
      ...options,
      method: "POST",
      headers,
      body: finalBody,
    });
  },

  put: (path: string, body?: any, options: RequestInit = {}) => {
    const headers = new Headers(options.headers || {});
    let finalBody = body;
    
    if (body && !(body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
      finalBody = JSON.stringify(body);
    }
    
    return request(path, {
      ...options,
      method: "PUT",
      headers,
      body: finalBody,
    });
  },

  patch: (path: string, body?: any, options: RequestInit = {}) => {
    const headers = new Headers(options.headers || {});
    let finalBody = body;
    
    if (body && !(body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
      finalBody = JSON.stringify(body);
    }
    
    return request(path, {
      ...options,
      method: "PATCH",
      headers,
      body: finalBody,
    });
  },

  delete: (path: string, options: RequestInit = {}) =>
    request(path, { ...options, method: "DELETE" }),
};
