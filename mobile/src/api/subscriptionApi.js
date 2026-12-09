import { apiClient } from './apiClient';

export const subscriptionApi = {
  async getPlans() {
    const { data } = await apiClient.get('/subscriptions/plans');
    return data;
  },

  async getMySubscription() {
    const { data } = await apiClient.get('/subscriptions/me');
    return data;
  },

  async createCheckoutSession(planCode) {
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
    const { data } = await apiClient.get('/subscriptions/payments');
    return data;
  },
};
