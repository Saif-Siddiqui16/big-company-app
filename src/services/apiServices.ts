import api from './apiClient';
import { API_ENDPOINTS } from '../config';

// ==========================================
// 1. AUTH SERVICES
// ==========================================
export const authService = {
  login: (data: { phone?: string; email?: string; pin?: string; password?: string; role: string }) =>
    api.post(API_ENDPOINTS.AUTH.LOGIN, data),

  register: (data: {
    first_name: string;
    last_name?: string;
    phone: string;
    email: string;
    password?: string;
    pin: string;
    role: string;
  }) => api.post(API_ENDPOINTS.AUTH.REGISTER, data),

  forgotPassword: (data: { email?: string; phone?: string; method: 'email' | 'phone'; role: string }) =>
    api.post(API_ENDPOINTS.AUTH.FORGOT_PASSWORD, data),

  updatePin: (newPin: string, oldPin?: string) =>
    api.put(API_ENDPOINTS.AUTH.UPDATE_PIN, { new_pin: newPin, old_pin: oldPin }),

  updatePassword: (oldPassword: string, newPassword: string) =>
    api.put(API_ENDPOINTS.AUTH.UPDATE_PASSWORD, { old_password: oldPassword, new_password: newPassword }),

  logout: () =>
    api.post(API_ENDPOINTS.AUTH.LOGOUT, {}),
};

// ==========================================
// 2. RETAILER DISCOVERY & LINKING
// ==========================================
export const retailerService = {
  getAvailableRetailers: (params?: { province?: string; district?: string; sector?: string; search?: string }) =>
    api.get(API_ENDPOINTS.RETAILERS.AVAILABLE, { params }),

  sendLinkRequest: (retailerId: number | string, message?: string) =>
    api.post(API_ENDPOINTS.RETAILERS.LINK_REQUEST, { retailerId: Number(retailerId), message }),

  getMyLinkRequests: () =>
    api.get(API_ENDPOINTS.RETAILERS.LINK_REQUESTS),

  cancelLinkRequest: (requestId: number | string) =>
    api.delete(API_ENDPOINTS.RETAILERS.CANCEL_REQUEST(requestId)),
};

// ==========================================
// 3. SHOP & PRODUCTS
// ==========================================
export const shopService = {
  getCategories: () =>
    api.get(API_ENDPOINTS.SHOP.CATEGORIES),

  getProducts: (params?: { retailerId?: string | number; category?: string; search?: string; limit?: number }) =>
    api.get(API_ENDPOINTS.SHOP.PRODUCTS, { params }),

  createOrder: (payload: {
    retailerId: number | string;
    items: Array<{ productId: number | string; quantity: number; price: number }>;
    paymentMethod: 'wallet' | 'credit_wallet' | 'mobile_money';
    phone?: string;
    gasRewardWalletId?: string | null;
    total: number;
    metadata?: any;
  }) => api.post(API_ENDPOINTS.SHOP.CREATE_ORDER, payload),

  // Cross-platform Cart Sync
  getCart: () => api.get('/store/cart'),
  updateCartItem: (payload: { productId: number | string; retailerId?: number | string; quantity: number }) =>
    api.put('/store/cart', payload),
  clearCart: () => api.delete('/store/cart'),
};

// ==========================================
// 4. ORDERS & TRACKING
// ==========================================
export const ordersService = {
  getMyOrders: (params?: { status?: string; limit?: number; page?: number }) =>
    api.get(API_ENDPOINTS.ORDERS.MY_ORDERS, { params }),

  getOrderDetails: (id: string | number) =>
    api.get(API_ENDPOINTS.ORDERS.DETAILS(id)),

  cancelOrder: (id: string | number, reason: string) =>
    api.post(API_ENDPOINTS.ORDERS.CANCEL(id), { reason }),

  confirmDelivery: (id: string | number) =>
    api.post(API_ENDPOINTS.ORDERS.CONFIRM_DELIVERY(id), {}),
};

// ==========================================
// 5. WALLET & CARDS & LOANS
// ==========================================
export const walletService = {
  getWallets: () =>
    api.get(API_ENDPOINTS.WALLET.WALLETS),

  topupWallet: (data: { amount: number; payment_method: string; phone?: string }) =>
    api.post(API_ENDPOINTS.WALLET.TOPUP, data),

  requestRefund: (data: { amount: number; phone: string; reason?: string }) =>
    api.post(API_ENDPOINTS.WALLET.REFUND_REQUEST, data),

  getTransactions: (params?: { limit?: number; offset?: number; wallet_type?: string }) =>
    api.get(API_ENDPOINTS.WALLET.TRANSACTIONS, { params }),

  // NFC Cards
  getMyCards: () =>
    api.get(API_ENDPOINTS.NFC.MY_CARDS),

  linkCard: (uid: string, pin: string, nickname?: string) =>
    api.post(API_ENDPOINTS.NFC.LINK, { uid, pin, nickname }),

  unlinkCard: (cardId: string | number) =>
    api.delete(API_ENDPOINTS.NFC.UNLINK(cardId)),

  setCardPin: (cardId: string | number, oldPin: string, newPin: string) =>
    api.put(API_ENDPOINTS.NFC.UPDATE_PIN(cardId), { old_pin: oldPin, new_pin: newPin }),

  // Micro Loans
  getActiveLoan: () =>
    api.get(API_ENDPOINTS.LOANS.ACTIVE),

  getLoansList: () =>
    api.get(API_ENDPOINTS.LOANS.LIST),

  applyForLoan: (data: { loan_product_id: string; amount: number; purpose?: string }) =>
    api.post(API_ENDPOINTS.LOANS.APPLY, data),

  repayLoan: (loanId: string | number, data: { amount: number; payment_method: string }) =>
    api.post(API_ENDPOINTS.LOANS.REPAY(loanId), data),
};

// ==========================================
// 6. GAS TOP-UP & METERS
// ==========================================
export const gasService = {
  getGasMeters: () =>
    api.get(API_ENDPOINTS.GAS.METERS),

  lookupMeter: (meterNumber: string) =>
    api.get(API_ENDPOINTS.GAS.LOOKUP(meterNumber)),

  addGasMeter: (data: { meter_number: string; meter_type: string; alias_name: string; owner_name?: string; owner_phone?: string }) =>
    api.post(API_ENDPOINTS.GAS.METERS, data),

  removeGasMeter: (id: string | number) =>
    api.delete(API_ENDPOINTS.GAS.REMOVE_METER(id)),

  topupGas: (data: { meter_number: string; amount: number; payment_method: string; card_id?: number | null }) =>
    api.post(API_ENDPOINTS.GAS.TOPUP, data),

  getGasUsage: () =>
    api.get(API_ENDPOINTS.GAS.USAGE),

  getConfig: () =>
    api.get(API_ENDPOINTS.GAS.CONFIG),
};

// ==========================================
// 7. GAS METER RECHARGE (STS TOKENS & PIPING)
// ==========================================
export const gasRechargeService = {
  initiateRecharge: (data: {
    meterNumber: string;
    meterType: 'TOKEN' | 'PIPING';
    amount: number;
    paymentMethod: 'wallet' | 'credit_wallet' | 'mobile_money';
    phone?: string;
    cardId?: number;
    token?: string;
    provider?: string;
    isVendByUnit?: boolean;
    mobileNetwork?: string | null;
  }) => api.post(API_ENDPOINTS.GAS_RECHARGE.INITIATE, data, { timeout: 90000 }),

  getHistory: (params?: { limit?: number; offset?: number; meterNumber?: string }) =>
    api.get(API_ENDPOINTS.GAS_RECHARGE.HISTORY, { params }),

  getTransaction: (id: string | number) =>
    api.get(API_ENDPOINTS.GAS_RECHARGE.TRANSACTION(id)),

  getPlans: () =>
    api.get(API_ENDPOINTS.GAS_RECHARGE.PLANS),
};

// ==========================================
// 8. REWARDS & REFERRALS
// ==========================================
export const rewardsService = {
  getBalance: () =>
    api.get(API_ENDPOINTS.REWARDS.BALANCE),

  getHistory: (limit?: number) =>
    api.get(API_ENDPOINTS.REWARDS.HISTORY, { params: { limit } }),

  getLeaderboard: (period: 'week' | 'month' | 'all' = 'all') =>
    api.get(API_ENDPOINTS.REWARDS.LEADERBOARD, { params: { period } }),

  sendToMeter: (data: { meterId: string; amount: number; meterType?: string; phone?: string }) =>
    api.post(API_ENDPOINTS.REWARDS.SEND_TO_METER, data),

  redeemRewards: (points: number) =>
    api.post(API_ENDPOINTS.REWARDS.REDEEM, { points }),

  getReferralCode: () =>
    api.get(API_ENDPOINTS.REWARDS.REFERRAL_CODE),

  applyReferralCode: (code: string) =>
    api.post(API_ENDPOINTS.REWARDS.APPLY_REFERRAL, { code }),
};

// ==========================================
// 9. PROFILE & PREFERENCES
// ==========================================
export const profileService = {
  getProfile: () =>
    api.get(API_ENDPOINTS.PROFILE.ME),

  updateProfile: (data: { full_name?: string; phone?: string; email?: string; address?: string; landmark?: string }) =>
    api.put(API_ENDPOINTS.PROFILE.ME, data),

  getStats: () =>
    api.get(API_ENDPOINTS.PROFILE.STATS),

  getActivity: () =>
    api.get(API_ENDPOINTS.PROFILE.ACTIVITY),

  getPreferences: () =>
    api.get(API_ENDPOINTS.PROFILE.PREFERENCES),

  updatePreferences: (data: any) =>
    api.put(API_ENDPOINTS.PROFILE.PREFERENCES, data),
};
