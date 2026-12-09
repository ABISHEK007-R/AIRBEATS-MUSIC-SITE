import { apiClient } from './apiClient';
import { guestFallbackStore } from '../services/guestFallbackStore';

export const subscriptionApi = {
  async getPlans() {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.getPlans();
    }
    const { data } = await apiClient.get('/subscriptions/plans');
    return data;
  },

  async getMySubscription() {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.getMySubscription();
    }
    const { data } = await apiClient.get('/subscriptions/me');
    return data;
  },

  async createCheckoutSession(planCode) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      const err = new Error(
        'Create a free account or sign in from the Account tab to subscribe with Stripe.'
      );
      err.response = { status: 400, data: { message: err.message } };
      throw err;
    }
    const idempotencyKey = `mob_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const { data } = await apiClient.post(
      '/subscriptions/checkout',
      { planCode },
      { headers: { 'Idempotency-Key': idempotencyKey } }
    );
    return data;
  },

  async verifySession(sessionId) {
    const { data } = await apiClient.get('/subscriptions/verify-session', {
      params: { sessionId },
    });
    return data;
  },

  async getPayments() {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return [];
    }
    const { data } = await apiClient.get('/subscriptions/payments');
    return data;
  },
};
