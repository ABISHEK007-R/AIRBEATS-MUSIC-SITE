import { Platform } from 'react-native';

const configuredUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || '').trim().replace(/\/+$/, '');

const defaultLocalUrl =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:8080/api/v1'
    : 'http://localhost:8080/api/v1';

export const ENV = {
  HAS_REMOTE_BACKEND: Boolean(configuredUrl),
  API_BASE_URL: configuredUrl || defaultLocalUrl,
};
