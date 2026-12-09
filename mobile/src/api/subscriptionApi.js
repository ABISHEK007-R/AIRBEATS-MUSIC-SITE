import { apiClient } from './apiClient';

export const subscriptionApi = {
  async getPlans() {
    const { data } = await apiClient.get('/subscriptions/plans');
    return data;
  },
};
