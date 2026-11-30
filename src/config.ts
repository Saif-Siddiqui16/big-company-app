/**
 * ===========================================
 * CENTRALIZED API CONFIGURATION FOR MOBILE APP
 * ===========================================
 * 
 * Takes reference from .env (EXPO_PUBLIC_API_URL or API_URL).
 * If you need to point to a different backend (e.g. local or staging),
 * simply update EXPO_PUBLIC_API_URL in your .env file or change it here.
 */

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  process.env.API_URL ||
  "https://api.big.co.rw";

export const API_ENDPOINTS = {
  // Auth
  AUTH: {
    LOGIN: "/store/auth/login",
    REGISTER: "/store/auth/register",
    FORGOT_PASSWORD: "/store/auth/forgot-password",
    LOGOUT: "/store/auth/logout",
    UPDATE_PIN: "/store/auth/update-pin",
    UPDATE_PASSWORD: "/store/auth/update-password",
  },

  // Retailer Discovery & Linkage
  RETAILERS: {
    AVAILABLE: "/store/retailers/available",
    LINK_REQUEST: "/store/retailers/link-request",
    LINK_REQUESTS: "/store/retailers/link-requests",
    CANCEL_REQUEST: (id: string | number) => `/store/retailers/link-request/${id}`,
  },

  // Shop & Products
  SHOP: {
    CATEGORIES: "/store/categories",
    PRODUCTS: "/store/products",
    CREATE_ORDER: "/store/orders",
  },

  // Orders
  ORDERS: {
    MY_ORDERS: "/store/customers/me/orders",
    DETAILS: (id: string | number) => `/store/orders/${id}`,
    CANCEL: (id: string | number) => `/store/orders/${id}/cancel`,
    CONFIRM_DELIVERY: (id: string | number) => `/store/orders/${id}/confirm-delivery`,
  },

  // Wallet
  WALLET: {
    WALLETS: "/store/wallets",
    TOPUP: "/store/wallets/topup",
    REFUND_REQUEST: "/store/wallets/refund-request",
    TRANSACTIONS: "/store/wallets/transactions",
  },

  // NFC Cards
  NFC: {
    MY_CARDS: "/nfc/cards",
    LINK: "/nfc/cards/link",
    UNLINK: (id: string | number) => `/nfc/cards/${id}`,
    UPDATE_PIN: (id: string | number) => `/nfc/cards/${id}/pin`,
    UPDATE_NICKNAME: (id: string | number) => `/nfc/cards/${id}/nickname`,
    SET_PRIMARY: (id: string | number) => `/nfc/cards/${id}/primary`,
  },

  // Micro Loans & Credit
  LOANS: {
    LIST: "/store/loans",
    ACTIVE: "/store/loans/active",
    APPLY: "/store/loans/apply",
    REPAY: (id: string | number) => `/store/loans/${id}/repay`,
    TRANSACTIONS: "/store/loans/transactions",
  },

  // Gas Top-up
  GAS: {
    CONFIG: "/store/gas/config",
    METERS: "/store/gas/meters",
    LOOKUP: (meterNumber: string) => `/store/gas/meters/lookup/${meterNumber}`,
    REMOVE_METER: (id: string | number) => `/store/gas/meters/${id}`,
    TOPUP: "/store/gas/topup",
    USAGE: "/store/gas/usage",
  },

  // Gas Meter Recharge (STS Tokens & Piping)
  GAS_RECHARGE: {
    INITIATE: "/gas-recharge/initiate",
    HISTORY: "/gas-recharge/history",
    TRANSACTION: (id: string | number) => `/gas-recharge/transaction/${id}`,
    PLANS: "/gas-recharge/plans",
  },

  // Rewards
  REWARDS: {
    BALANCE: "/store/gas/rewards/balance",
    HISTORY: "/store/gas/rewards/history",
    LEADERBOARD: "/store/gas/rewards/leaderboard",
    SEND_TO_METER: "/rewards/send-to-meter",
    REDEEM: "/store/rewards/redeem",
    REFERRAL_CODE: "/store/rewards/referral-code",
    APPLY_REFERRAL: "/rewards/referral",
  },

  // Customer Profile
  PROFILE: {
    ME: "/store/customers/me",
    STATS: "/store/customers/me/stats",
    ACTIVITY: "/store/customers/me/activity",
    PREFERENCES: "/store/customers/me/preferences",
  },
};
