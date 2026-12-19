// Frontend API Service Layer connecting to Node.js / Express backend
// With resilient fallback to offline/localStorage mode if backend server is not reachable
import { API_CONFIG } from '../config/api';

const API_BASE = API_CONFIG.BASE_URL;

const getAuthHeaders = () => {
  try {
    const customerAuth = JSON.parse(localStorage.getItem('phum_yeung_customer_auth') || '{}');
    if (customerAuth?.token) {
      return { Authorization: `Bearer ${customerAuth.token}` };
    }
    const auth = JSON.parse(localStorage.getItem('phum_yeung_auth') || '{}');
    if (auth?.token) {
      return { Authorization: `Bearer ${auth.token}` };
    }
  } catch {
    // Ignore error
  }
  return {};
};

const request = async (endpoint, options = {}) => {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...getAuthHeaders(),
    ...options.headers
  };

  try {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs || 20000; // 20s timeout (safe for Gmail SMTP & cloud cold-starts)
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const data = await response.json();

    if (!response.ok) {
      const hasCustomerToken = Boolean(headers.Authorization && localStorage.getItem('phum_yeung_customer_auth'));
      const isAuthCredentialEndpoint =
        endpoint.includes('/login') ||
        endpoint.includes('/register') ||
        endpoint.includes('/forgot-password') ||
        endpoint.includes('/reset-password');
      if (
        response.status === 401 &&
        !isAuthCredentialEndpoint &&
        hasCustomerToken &&
        (data?.sessionRevoked || data?.tokenExpired || data?.tokenInvalid) &&
        typeof window !== 'undefined'
      ) {
        localStorage.removeItem('phum_yeung_customer_auth');
        window.dispatchEvent(new CustomEvent('phum:customer-auth-expired'));
        if (!window.location.pathname.includes('/auth')) {
          window.location.href = '/auth';
        }
      }
      return {
        ...data,
        success: false,
        status: response.status,
        error: data.message || 'Unable to complete your request. Please try again.',
      };
    }
    return {
      ...data,
      success: data.success !== undefined ? data.success : true,
      responseCode: data.responseCode,
      errorCode: data.errorCode,
      isPaid: data.isPaid,
      isRateLimited: data.isRateLimited,
      data: data.data !== undefined ? data.data : data,
      message: data.message || data.responseMessage
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('abort');
    return {
      success: false,
      error: isTimeout
        ? 'The request took too long. Please try again.'
        : 'Unable to connect right now. Please check your internet connection and try again.',
      isTimeout,
      isOffline: !isTimeout
    };
  }
};

export const apiService = {
  // Categories
  getCategories: async () => request('/categories'),

  // Dishes (Customer read-only)
  getDishes: async () => request('/dishes'),
  getDish: async (id) => request(`/dishes/${id}`),

  // Orders (Customer)
  getOrder: async (orderId) => request(`/orders/${orderId}`),
  getMyOrders: async () => request('/orders/my-orders'),
  createOrder: async (orderData) => request('/orders', { method: 'POST', body: JSON.stringify(orderData) }),

  // Promos (Customer validate-only)
  validatePromo: async (code) => request(`/promos/validate/${encodeURIComponent(code)}`),

  // Settings (Customer read-only)
  getSettings: async () => request('/settings'),

  // Customer Auth
  getCustomerMe: async () => request('/auth/me'),
  registerCustomer: async (customerData) =>
    request('/auth/customer/register', { method: 'POST', body: JSON.stringify(customerData) }),
  verifyCode: async (email, code) =>
    request('/auth/customer/verify', { method: 'POST', body: JSON.stringify({ email, code }) }),
  resendCode: async (email) =>
    request('/auth/customer/resend', { method: 'POST', body: JSON.stringify({ email }) }),
    forgotPassword: async (email) =>
    request('/auth/customer/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: async (email, code, newPassword) =>
    request('/auth/customer/reset-password', { method: 'POST', body: JSON.stringify({ email, code, newPassword }) }),
  googleLogin: async (data) =>
    request('/auth/customer/google', { method: 'POST', body: JSON.stringify(typeof data === 'string' ? { credential: data } : data) }),
  customerLogin: async (identifier, password) =>
    request('/auth/customer/login', { method: 'POST', body: JSON.stringify({ identifier, email: identifier, password }) }),
  updateCustomerProfile: async (profileData) =>
    request('/auth/profile', { method: 'PUT', body: JSON.stringify(profileData) }),
  getCustomerSessions: async () =>
    request('/auth/customer/sessions'),
  revokeCustomerSession: async (sessionId) =>
    request(`/auth/customer/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }),

  // Customer Notifications
  getNotifications: async () =>
    request('/notifications'),
  markNotificationRead: async (id) =>
    request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PUT' }),
  markAllNotificationsRead: async () =>
    request('/notifications/read-all', { method: 'PUT' }),

  // Bakong KHQR Payment
  generateBakongKHQR: async (paymentData) =>
    request('/payments/bakong/generate', { method: 'POST', body: JSON.stringify(paymentData) }),
  checkBakongTransaction: async (md5) =>
    request('/payments/bakong/check-md5', { method: 'POST', body: JSON.stringify({ md5 }) })
};
