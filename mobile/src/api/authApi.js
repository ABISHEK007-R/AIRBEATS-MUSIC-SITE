import { apiClient } from './apiClient';

export const authApi = {
  async register(payload) {
    const { data } = await apiClient.post('/auth/register', payload);
    return data;
  },

  async login(payload) {
    const { data } = await apiClient.post('/auth/login', payload);
    return data;
  },

  async continueAsGuest() {
    const { data } = await apiClient.post('/auth/guest');
    return data;
  },

  async upgradeGuest(payload) {
    const { data } = await apiClient.post('/auth/upgrade-guest', payload);
    return data;
  },

  async logout(refreshToken) {
    await apiClient.post('/auth/logout', { refreshToken });
  },

  async forgotPassword(email) {
    const { data } = await apiClient.post('/auth/forgot-password', { email });
    return data;
  },

  async resetPassword(token, newPassword) {
    const { data } = await apiClient.post('/auth/reset-password', { token, newPassword });
    return data;
  },

  async me() {
    const { data } = await apiClient.get('/auth/me');
    return data;
  },

  async updateProfile(payload) {
    const { data } = await apiClient.patch('/users/me', payload);
    return data;
  },
};
