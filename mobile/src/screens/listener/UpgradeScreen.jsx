import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { subscriptionApi } from '../../api/subscriptionApi';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../theme/colors';

export function UpgradeScreen() {
  const { isPremium, refreshProfile } = useAuth();
  const [plans, setPlans] = useState([]);
  const [currentSub, setCurrentSub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState(null);

  const loadBilling = useCallback(async () => {
    try {
      const [planList, mySub] = await Promise.all([
        subscriptionApi.getPlans(),
        subscriptionApi.getMySubscription(),
      ]);
      setPlans(planList);
      setCurrentSub(mySub);
    } catch {
      Alert.alert('Error', 'Unable to load subscription plans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const handleCheckout = async (planCode) => {
    setBusyPlan(planCode);
    try {
      const session = await subscriptionApi.createCheckoutSession(planCode);
      await WebBrowser.openBrowserAsync(session.checkoutUrl);
      await refreshProfile();
      await loadBilling();
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to start Stripe Checkout.';
      Alert.alert('Checkout Notice', msg);
    } finally {
      setBusyPlan(null);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>AirBeats Premium</Text>
        <Text style={styles.subtitle}>
          Current Plan: {currentSub?.planName || 'AirBeats Free'} ({currentSub?.maxAudioKbps || 128} kbps)
        </Text>

        {plans.map((plan) => {
          const isFree = plan.priceCents === 0;
          const isCurrent = currentSub?.planCode === plan.planCode || (isPremium && !isFree && currentSub?.planCode === plan.planCode);
          return (
            <View key={plan.planCode} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.planName}>{plan.name}</Text>
                <Text style={styles.price}>
                  {isFree
                    ? 'Free'
                    : `$${(plan.priceCents / 100).toFixed(2)}/${plan.billingInterval === 'ANNUAL' ? 'yr' : 'mo'}`}
                </Text>
              </View>
              <Text style={styles.desc}>{plan.description}</Text>
              <Text style={styles.specs}>
                • {plan.maxAudioKbps} kbps Audio • {plan.adFree ? 'Ad-Free' : 'Ad-Supported'} •{' '}
                {plan.allowsOffline ? 'Offline Ready' : 'Online Only'}
              </Text>

              {!isFree && (
                <TouchableOpacity
                  style={[styles.upgradeBtn, isCurrent && styles.disabledBtn]}
                  onPress={() => handleCheckout(plan.planCode)}
                  disabled={Boolean(busyPlan) || isCurrent}
                >
                  {busyPlan === plan.planCode ? (
                    <ActivityIndicator color={COLORS.bg} />
                  ) : (
                    <Text style={styles.upgradeText}>
                      {isCurrent ? 'Active Plan' : 'Upgrade with Stripe'}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 16, gap: 14 },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  subtitle: { color: COLORS.primary, fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planName: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  price: { color: COLORS.premiumGold, fontSize: 16, fontWeight: '800' },
  desc: { color: COLORS.textMuted, fontSize: 13 },
  specs: { color: COLORS.textSubtle, fontSize: 12 },
  upgradeBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  disabledBtn: { opacity: 0.5 },
  upgradeText: { color: COLORS.bg, fontWeight: '800', fontSize: 14 },
});
