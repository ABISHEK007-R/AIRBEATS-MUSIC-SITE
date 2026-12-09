import { Platform } from 'react-native';

const defaultLocalUrl =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:8080/api/v1'
    : 'http://localhost:8080/api/v1';

export const ENV = {
  API_BASE_URL: (process.env.EXPO_PUBLIC_API_BASE_URL || defaultLocalUrl).replace(/\/+$/, ''),
};
