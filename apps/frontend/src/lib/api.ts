import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  try {
    const pin = sessionStorage.getItem('rhythm_panel_pin');
    if (pin) {
      config.headers['x-panel-pin'] = pin;
    }
  } catch {
    // ignore storage access issues
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const message =
      err.response?.data?.error ?? err.message ?? 'Unknown error';
    return Promise.reject(new Error(message));
  }
);

export default api;
