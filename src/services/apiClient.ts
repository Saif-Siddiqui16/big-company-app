import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../config';

export const TOKEN_STORAGE_KEY = 'bigcompany_token';
export const USER_STORAGE_KEY = 'bigcompany_user';

// Create Centralized Axios Instance
const api = axios.create({
  baseURL: API_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// In-memory token cache for high-speed synchronous access
let cachedToken: string | null = null;

export const setAuthToken = async (token: string | null) => {
  cachedToken = token;
  if (token) {
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
    await AsyncStorage.removeItem(USER_STORAGE_KEY);
  }
};

export const getAuthToken = async (): Promise<string | null> => {
  if (cachedToken) return cachedToken;
  try {
    const stored = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
    cachedToken = stored;
    return stored;
  } catch (err) {
    console.error('[Auth Storage Error]', err);
    return null;
  }
};

// Request Interceptor: Injects Authorization Header & Logs to Terminal Console
api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await getAuthToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const timestamp = new Date().toISOString();
    console.log(`\x1b[36m[API Request ${timestamp}]\x1b[0m ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`);
    if (config.params) {
      console.log(`\x1b[90m  Params:\x1b[0m`, config.params);
    }
    if (config.data && config.method?.toLowerCase() !== 'get') {
      console.log(`\x1b[90m  Payload:\x1b[0m`, JSON.stringify(config.data));
    }

    return config;
  },
  (error) => {
    console.error('\x1b[31m[API Request Error]\x1b[0m', error.message || error);
    return Promise.reject(error);
  }
);

// Response Interceptor: Logs API Responses & Formats Errors in Terminal Console
api.interceptors.response.use(
  (response) => {
    console.log(
      `\x1b[32m[API Response ${response.status}]\x1b[0m ${response.config.method?.toUpperCase()} ${response.config.url}`
    );
    return response;
  },
  async (error: AxiosError<any>) => {
    const status = error.response?.status;
    const url = error.config?.url;
    const errorData = error.response?.data;

    // If 401 Unauthorized, clear cached credentials quietly without red/yellow LogBox noise
    if (status === 401) {
      await setAuthToken(null);
      return Promise.reject(error);
    }

    // Retry transient GET network drops once after 800ms (e.g. when returning from background)
    const config = error.config as (InternalAxiosRequestConfig & { _retriedOnce?: boolean }) | undefined;
    if (!error.response && config && config.method?.toLowerCase() === 'get' && !config._retriedOnce) {
      config._retriedOnce = true;
      await new Promise((resolve) => setTimeout(resolve, 800));
      return api(config);
    }

    console.warn(
      `\x1b[33m[API Error ${status || 'NETWORK_FAILURE'}]\x1b[0m ${error.config?.method?.toUpperCase()} ${url}:`,
      errorData?.error || errorData?.message || error.message
    );

    return Promise.reject(error);
  }
);

export default api;
