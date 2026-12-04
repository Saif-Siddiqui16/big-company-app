import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Share,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { gasRechargeService, gasService, walletService } from '../services/apiServices';

interface GasMeter {
  id: string | number;
  meter_number: string;
  alias_name?: string;
  owner_name?: string;
  meter_type?: string;
  isGprs?: boolean;
}

interface PredefinedPlan {
  id: string | number;
  amount: number;
  name?: string;
  isActive?: boolean;
}

interface RechargeHistoryItem {
  id: number;
  meter_number: string;
  meter_type: string;
  amount: number;
  token_value: string | null;
  api_reference: string | null;
  status: string;
  payment_method: string;
  created_at: string;
}

interface GasMeterRechargeScreenProps {
  initialMeterNumber?: string | null;
}

export const GasMeterRechargeScreen: React.FC<GasMeterRechargeScreenProps> = ({
  initialMeterNumber,
}) => {
  const { isDark, colors } = useTheme();
  const [currentStep, setCurrentStep] = useState<0 | 1>(0);
  const [activeTab, setActiveTab] = useState<'recharge' | 'history'>('recharge');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Balances & Config
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [creditBalance, setCreditBalance] = useState<number>(0);
  const [gasPriceRate, setGasPriceRate] = useState<number>(1500);
  const [minRechargeVolume, setMinRechargeVolume] = useState<number>(0.1);

  // Registered Meters & Plans
  const [registeredMeters, setRegisteredMeters] = useState<GasMeter[]>([]);
  const [predefinedPlans, setPredefinedPlans] = useState<PredefinedPlan[]>([]);
  const [history, setHistory] = useState<RechargeHistoryItem[]>([]);

  // Form Fields
  // Meter Types on Web: 'LORA_NB' (Zamuka Gas Meter) vs 'GPRS' (Tekana Gas Meter)
  const [meterType, setMeterType] = useState<'LORA_NB' | 'GPRS'>('LORA_NB');
  const [meterNumber, setMeterNumber] = useState<string>('');
  const [selectedAmount, setSelectedAmount] = useState<number | null>(null);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'credit_wallet' | 'mobile_money'>('wallet');
  const [mobileNetwork, setMobileNetwork] = useState<'mtn' | 'airtel'>('mtn');
  const [smsPhone, setSmsPhone] = useState<string>('');
  const [momoPhone, setMomoPhone] = useState<string>('');

  // Result State
  const [rechargeResult, setRechargeResult] = useState<{
    transactionId: number | string;
    meterNumber: string;
    meterType: 'TOKEN' | 'PIPING';
    amount: number;
    units?: number;
    token?: string;
    apiReference?: string;
    message?: string;
    isPending?: boolean;
  } | null>(null);

  const fetchInitialData = useCallback(async () => {
    try {
      const [walletsRes, metersRes, configRes, plansRes, historyRes] = await Promise.all([
        walletService.getWallets().catch((e) => {
          console.warn('[GasRecharge] Wallets error:', e?.message);
          return null;
        }),
        gasService.getGasMeters().catch((e) => {
          console.warn('[GasRecharge] Meters error:', e?.message);
          return null;
        }),
        gasService.getConfig().catch((e) => {
          console.warn('[GasRecharge] Config error:', e?.message);
          return null;
        }),
        gasRechargeService.getPlans().catch((e) => {
          console.warn('[GasRecharge] Plans error:', e?.message);
          return null;
        }),
        gasRechargeService.getHistory({ limit: 25 }).catch((e) => {
          console.warn('[GasRecharge] History error:', e?.message);
          return null;
        }),
      ]);

      // 1. Wallets
      if (walletsRes?.data) {
        const rawWallets = Array.isArray(walletsRes.data)
          ? walletsRes.data
          : walletsRes.data.data || [];
        if (Array.isArray(rawWallets)) {
          const dashW = rawWallets.find((w: any) => w.type === 'dashboard_wallet');
          if (dashW) setWalletBalance(Number(dashW.balance) || 0);

          const credW = rawWallets.find((w: any) => w.type === 'credit_wallet');
          if (credW) setCreditBalance(Number(credW.balance) || 0);
        }
      }

      // 2. Registered Meters
      if (metersRes?.data) {
        const rawMeters = Array.isArray(metersRes.data)
          ? metersRes.data
          : metersRes.data.data || metersRes.data.meters || [];
        if (Array.isArray(rawMeters)) {
          const parsed = rawMeters.map((m: any) => ({
            id: m.id,
            meter_number: m.meter_number || m.meterNumber || '',
            alias_name: m.alias_name || m.aliasName || 'My Meter',
            owner_name: m.owner_name || m.ownerName || 'N/A',
            meter_type: m.meter_type || m.meterType,
            isGprs: m.isGprs || m.meter_type === 'PIPING',
          }));
          setRegisteredMeters(parsed);

          // Only pre-fill if redirected from Buy Gas (initialMeterNumber); otherwise leave blank like web
          if (initialMeterNumber) {
            const matched = parsed.find((m) => m.meter_number === initialMeterNumber);
            setMeterNumber(initialMeterNumber);
            if (matched?.isGprs || matched?.meter_type === 'PIPING') {
              setMeterType('GPRS');
            } else {
              setMeterType('LORA_NB');
            }
          }
        }
      }

      // 3. Config
      if (configRes?.data?.data?.price_per_m3) {
        setGasPriceRate(Number(configRes.data.data.price_per_m3) || 1500);
        if (configRes.data.data.min_recharge_volume) {
          setMinRechargeVolume(Number(configRes.data.data.min_recharge_volume) || 0.1);
        }
      }

      // 4. Predefined Plans (Dynamically from GET /gas-recharge/plans)
      if (plansRes?.data) {
        const rawPlans = Array.isArray(plansRes.data)
          ? plansRes.data
          : plansRes.data.plans || plansRes.data.data || [];
        if (Array.isArray(rawPlans)) {
          const activePlans = rawPlans.filter((p: any) => p.isActive !== false);
          setPredefinedPlans(activePlans);
          if (activePlans.length > 0) {
            setSelectedAmount((prev) => (prev === null ? activePlans[0].amount : prev));
          }
        }
      }

      // 5. History
      if (historyRes?.data?.success && Array.isArray(historyRes.data.data)) {
        setHistory(historyRes.data.data);
      }
    } catch (err: any) {
      console.warn('[GasMeterRechargeScreen] Error fetching data:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [initialMeterNumber]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchInitialData();
  };

  const getEffectiveAmount = (): number => {
    if (selectedAmount !== null) return selectedAmount;
    return Number(customAmount) || 0;
  };

  const calculateVolume = (): number => {
    const amt = getEffectiveAmount();
    return Math.floor((amt / gasPriceRate) * 10) / 10;
  };

  const handleSelectMeterCard = (meter: GasMeter) => {
    setMeterNumber(meter.meter_number);
    if (meter.isGprs) {
      setMeterType('GPRS');
    } else {
      setMeterType('LORA_NB');
    }
  };

  const handleSubmitRecharge = async () => {
    if (!meterNumber.trim()) {
      Alert.alert('Required', 'Please select or enter a valid Meter Number.');
      return;
    }

    const amt = getEffectiveAmount();
    if (amt <= 0) {
      Alert.alert('Invalid Amount', 'Please select or enter a recharge amount.');
      return;
    }

    const volume = calculateVolume();
    if (volume < minRechargeVolume && amt > 10) {
      Alert.alert(
        'Minimum Volume',
        `Minimum recharge volume is ${minRechargeVolume} m³. Please increase your amount.`
      );
      return;
    }

    if (paymentMethod === 'wallet' && walletBalance < amt) {
      Alert.alert(
        'Insufficient Balance',
        `Your Dashboard Wallet balance is ${walletBalance.toLocaleString()} RWF. Required: ${amt.toLocaleString()} RWF.`
      );
      return;
    }

    if (paymentMethod === 'credit_wallet' && creditBalance < amt) {
      Alert.alert(
        'Insufficient Balance',
        `Your Credit Wallet balance is ${creditBalance.toLocaleString()} RWF. Required: ${amt.toLocaleString()} RWF.`
      );
      return;
    }

    if (paymentMethod === 'mobile_money' && !momoPhone.trim()) {
      Alert.alert('Required Phone', `Please enter your ${mobileNetwork.toUpperCase()} phone number.`);
      return;
    }

    if ((paymentMethod === 'wallet' || paymentMethod === 'credit_wallet') && !smsPhone.trim()) {
      Alert.alert('SMS Phone Required', 'Please enter a phone number to receive the token SMS.');
      return;
    }

    try {
      setSubmitting(true);
      const payload: any = {
        meterNumber: meterNumber.trim(),
        meterType: 'TOKEN',
        amount: amt,
        isVendByUnit: false,
        paymentMethod: paymentMethod,
        phone: paymentMethod === 'mobile_money' ? momoPhone.trim() : smsPhone.trim(),
        provider: meterType === 'LORA_NB' ? 'stronpower' : 'zhongyi',
      };

      if (paymentMethod === 'mobile_money') {
        payload.mobileNetwork = mobileNetwork;
      }

      const response = await gasRechargeService.initiateRecharge(payload);

      if (response.data?.success) {
        if (response.data.status === 'PENDING_PAYMENT') {
          setRechargeResult({
            transactionId: response.data.transactionId || `TX-${Date.now()}`,
            meterNumber: payload.meterNumber,
            meterType: 'TOKEN',
            amount: amt,
            units: volume,
            apiReference: response.data.apiReference,
            message:
              response.data.message ||
              'Payment initiated. Please approve the prompt on your phone to complete the recharge.',
            isPending: true,
          });
          setCurrentStep(1);
          fetchInitialData();
          return;
        }

        const data = response.data.data || {};
        setRechargeResult({
          transactionId: data.transactionId || response.data.transactionId || Date.now(),
          meterNumber: data.meterNumber || payload.meterNumber,
          meterType: (data.meterType || (meterType === 'GPRS' ? 'PIPING' : 'TOKEN')) as 'TOKEN' | 'PIPING',
          amount: data.amount || amt,
          units: data.units || volume,
          token: data.token,
          apiReference: data.apiReference,
          message: data.message,
        });

        setCurrentStep(1);
        fetchInitialData();
      } else {
        Alert.alert('Recharge Notice', response.data?.message || 'Recharge request processed.');
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Recharge failed.';
      Alert.alert('Recharge Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleShareToken = (token: string, mNumber: string) => {
    Share.share({
      message: `BIG Gas STS Token: ${token} for Meter ${mNumber}. Type these digits into your meter keypad.`,
      title: 'Gas Token',
    });
  };

  const handleResetForm = () => {
    setCurrentStep(0);
    setRechargeResult(null);
    setCustomAmount('');
    setSelectedAmount(1000);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      automaticallyAdjustKeyboardInsets={true}
      keyboardShouldPersistTaps="always"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#ea580c']} />}
    >
      {/* ── HERO BANNER (MATCHING WEB DARK/NAVY GRADIENT) ── */}
      <LinearGradient
        colors={['#1a1a2e', '#16213e', '#0f3460']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroBanner}
      >
        <View style={styles.heroRow}>
          <View style={styles.flameIconBox}>
            <Text style={{ fontSize: 24 }}>🔥</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.heroTitle}>Piped Gas Meter Recharge</Text>
            <Text style={styles.heroSub}>Recharge LoRa / NB-IoT & GPRS Piped Gas Meters instantly</Text>
          </View>
          <View style={styles.walletPill}>
            <Text style={styles.walletPillLabel}>Wallet Balance</Text>
            <Text style={styles.walletPillAmount}>
              {walletBalance.toLocaleString()} <Text style={{ fontSize: 11, opacity: 0.8 }}>RWF</Text>
            </Text>
          </View>
        </View>
      </LinearGradient>

      {/* ── TOP SEGMENT TABS ── */}
      <View style={[styles.tabContainer, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'recharge' && [styles.tabButtonActive, isDark && { backgroundColor: colors.inputBg }]]}
          onPress={() => setActiveTab('recharge')}
        >
          <Ionicons
            name="flash-outline"
            size={16}
            color={activeTab === 'recharge' ? '#ea580c' : colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text style={[styles.tabText, { color: colors.textSecondary }, activeTab === 'recharge' && styles.tabTextActive]}>
            Recharge Meter
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'history' && [styles.tabButtonActive, isDark && { backgroundColor: colors.inputBg }]]}
          onPress={() => setActiveTab('history')}
        >
          <Ionicons
            name="time-outline"
            size={16}
            color={activeTab === 'history' ? '#ea580c' : colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text style={[styles.tabText, { color: colors.textSecondary }, activeTab === 'history' && styles.tabTextActive]}>
            Recent Recharges ({history.length})
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'recharge' ? (
        currentStep === 0 ? (
          <View>
            <View style={[styles.formCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {/* 1. SELECT REGISTERED METER CARDS */}
              {registeredMeters.length > 0 && (
                <View style={styles.sectionBlock}>
                  <Text style={[styles.fieldTitle, { color: colors.textPrimary }]}>Select Registered Meter</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.metersScrollList}
                  >
                    {registeredMeters.map((m) => {
                      const isSelected = meterNumber === m.meter_number;
                      return (
                        <TouchableOpacity
                          key={m.id}
                          style={[
                            styles.meterCardItem,
                            isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                            isSelected && [styles.meterCardItemActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                          ]}
                          onPress={() => handleSelectMeterCard(m)}
                        >
                          <Text style={{ fontSize: 18, marginBottom: 4 }}>🔥</Text>
                          <Text numberOfLines={1} style={[styles.meterCardAlias, { color: colors.textPrimary }, isSelected && styles.meterCardAliasActive]}>
                            {m.alias_name || 'My Meter'}
                          </Text>
                          <Text style={[styles.meterCardNum, { color: colors.textSecondary }]}>{m.meter_number}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  <Text style={[styles.helpText, { color: colors.textMuted }]}>Click a card to auto-fill the meter number below.</Text>
                </View>
              )}

              {/* 2. METER TYPE DROPDOWN (ZAMUKA VS TEKANA) */}
              <View style={styles.sectionBlock}>
                <Text style={[styles.fieldTitle, { color: colors.textPrimary }]}>Meter Type</Text>
                <View style={styles.meterTypeSelectorRow}>
                  <TouchableOpacity
                    style={[
                      styles.meterTypeOption,
                      isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                      meterType === 'LORA_NB' && [styles.meterTypeOptionActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                    ]}
                    onPress={() => setMeterType('LORA_NB')}
                  >
                    <Ionicons
                      name="flash-outline"
                      size={16}
                      color={meterType === 'LORA_NB' ? '#ea580c' : colors.textSecondary}
                      style={{ marginRight: 6 }}
                    />
                    <View>
                      <Text style={[styles.meterTypeOptionTitle, { color: colors.textPrimary }, meterType === 'LORA_NB' && styles.meterTypeTextActive]}>
                        Zamuka Gas Meter
                      </Text>
                      <Text style={[styles.meterTypeOptionSub, { color: colors.textSecondary }]}>LoRa / NB-IoT Keypad</Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.meterTypeOption,
                      isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                      meterType === 'GPRS' && [styles.meterTypeOptionActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                    ]}
                    onPress={() => setMeterType('GPRS')}
                  >
                    <Ionicons
                      name="hardware-chip-outline"
                      size={16}
                      color={meterType === 'GPRS' ? '#ea580c' : colors.textSecondary}
                      style={{ marginRight: 6 }}
                    />
                    <View>
                      <Text style={[styles.meterTypeOptionTitle, { color: colors.textPrimary }, meterType === 'GPRS' && styles.meterTypeTextActive]}>
                        Tekana Gas Meter
                      </Text>
                      <Text style={[styles.meterTypeOptionSub, { color: colors.textSecondary }]}>GPRS Remote Piped</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>

              {/* 3. METER NUMBER INPUT */}
              <View style={styles.sectionBlock}>
                <Text style={[styles.fieldTitle, { color: colors.textPrimary }]}>
                  <Text style={{ color: '#ef4444' }}>* </Text>
                  {meterType === 'GPRS' ? 'Gas Meter Number (IMEI)' : 'Meter Number'}
                </Text>
                <View style={[styles.inputContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <Ionicons name="flame-outline" size={18} color="#ea580c" style={{ marginRight: 8 }} />
                  <TextInput
                    style={[styles.textInput, { color: colors.textPrimary }]}
                    placeholder={meterType === 'GPRS' ? 'Enter IMEI number' : 'e.g. 2510170000349'}
                    placeholderTextColor={Colors.textMuted}
                    value={meterNumber}
                    onChangeText={setMeterNumber}
                    keyboardType="numeric"
                  />
                </View>

                {!meterNumber && registeredMeters.length > 0 && (
                  <View style={[styles.infoAlert, isDark && { backgroundColor: colors.ussdBlue, borderColor: colors.ussdBorder }]}>
                    <Ionicons name="information-circle-outline" size={16} color={isDark ? colors.ussdText : '#0284c7'} style={{ marginRight: 6 }} />
                    <Text style={[styles.infoAlertText, isDark && { color: colors.ussdText }]}>Please select a registered meter from the list above.</Text>
                  </View>
                )}
              </View>

              {/* 4. RECHARGE AMOUNT GRID (PREDEFINED PLANS FROM BACKEND) */}
              <View style={styles.sectionBlock}>
                <View style={styles.plansHeaderRow}>
                  <Text style={[styles.fieldTitle, { color: colors.textPrimary }]}>Recharge Amount (RWF)</Text>
                  {getEffectiveAmount() > 0 && (
                    <Text style={styles.volumeEstimateBadge}>≈ {calculateVolume()} m³ of Gas</Text>
                  )}
                </View>

                <View style={styles.plansGrid}>
                  {predefinedPlans.map((plan) => {
                    const isSelected = selectedAmount === plan.amount;
                    return (
                      <TouchableOpacity
                        key={plan.id}
                        style={[
                          styles.planCard,
                          isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                          isSelected && [styles.planCardActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                        ]}
                        onPress={() => {
                          setSelectedAmount(plan.amount);
                          setCustomAmount('');
                        }}
                      >
                        <Text style={[styles.planAmountText, { color: colors.textPrimary }, isSelected && styles.planAmountTextActive]}>
                          {plan.amount.toLocaleString()} RWF
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={[styles.helpText, { color: colors.textMuted }]}>Please select one of the allowed amounts above.</Text>
              </View>

              {/* 5. PAYMENT METHOD */}
              <View style={styles.sectionBlock}>
                <Text style={[styles.fieldTitle, { color: colors.textPrimary }]}>Payment Method</Text>

                {/* Wallet Balance */}
                <TouchableOpacity
                  style={[
                    styles.payMethodRow,
                    isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                    paymentMethod === 'wallet' && [styles.payMethodRowActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                  ]}
                  onPress={() => setPaymentMethod('wallet')}
                >
                  <View style={styles.payMethodLeft}>
                    <Ionicons
                      name="wallet-outline"
                      size={20}
                      color={paymentMethod === 'wallet' ? '#1d4ed8' : colors.textSecondary}
                    />
                    <Text style={[styles.payMethodTitle, { color: colors.textPrimary }]}>Wallet Balance</Text>
                    <View style={[styles.tagBlue, isDark && { backgroundColor: '#1e3a5f' }]}>
                      <Text style={[styles.tagBlueText, isDark && { color: '#93c5fd' }]}>{walletBalance.toLocaleString()} RWF</Text>
                    </View>
                  </View>
                  <View style={[styles.radioCircle, paymentMethod === 'wallet' && styles.radioCircleActive]} />
                </TouchableOpacity>

                {/* Credit Balance */}
                <TouchableOpacity
                  style={[
                    styles.payMethodRow,
                    isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                    paymentMethod === 'credit_wallet' && [styles.payMethodRowActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                  ]}
                  onPress={() => setPaymentMethod('credit_wallet')}
                >
                  <View style={styles.payMethodLeft}>
                    <Ionicons
                      name="card-outline"
                      size={20}
                      color={paymentMethod === 'credit_wallet' ? '#be185d' : colors.textSecondary}
                    />
                    <Text style={[styles.payMethodTitle, { color: colors.textPrimary }]}>Credit Balance</Text>
                    <View style={[styles.tagMagenta, isDark && { backgroundColor: '#3b122b' }]}>
                      <Text style={[styles.tagMagentaText, isDark && { color: '#f9a8d4' }]}>{creditBalance.toLocaleString()} RWF</Text>
                    </View>
                  </View>
                  <View style={[styles.radioCircle, paymentMethod === 'credit_wallet' && styles.radioCircleActive]} />
                </TouchableOpacity>

                {/* Mobile Money */}
                <TouchableOpacity
                  style={[
                    styles.payMethodRow,
                    isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                    paymentMethod === 'mobile_money' && [styles.payMethodRowActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                  ]}
                  onPress={() => setPaymentMethod('mobile_money')}
                >
                  <View style={styles.payMethodLeft}>
                    <Ionicons
                      name="phone-portrait-outline"
                      size={20}
                      color={paymentMethod === 'mobile_money' ? '#15803d' : colors.textSecondary}
                    />
                    <Text style={[styles.payMethodTitle, { color: colors.textPrimary }]}>Mobile Money</Text>
                  </View>
                  <View style={[styles.radioCircle, paymentMethod === 'mobile_money' && styles.radioCircleActive]} />
                </TouchableOpacity>

                {/* Network Selector if Mobile Money */}
                {paymentMethod === 'mobile_money' && (
                  <View style={styles.networkSelectorContainer}>
                    <Text style={[styles.subFieldLabel, { color: colors.textSecondary }]}>Select Network:</Text>
                    <View style={styles.networkRow}>
                      <TouchableOpacity
                        style={[
                          styles.networkBtn,
                          isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                          mobileNetwork === 'mtn' && [styles.networkBtnActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                        ]}
                        onPress={() => setMobileNetwork('mtn')}
                      >
                        <Text style={[styles.networkBtnText, { color: colors.textSecondary }, mobileNetwork === 'mtn' && styles.networkBtnTextActive]}>
                          MTN Mobile Money
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.networkBtn,
                          isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                          mobileNetwork === 'airtel' && [styles.networkBtnActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }],
                        ]}
                        onPress={() => setMobileNetwork('airtel')}
                      >
                        <Text style={[styles.networkBtnText, { color: colors.textSecondary }, mobileNetwork === 'airtel' && styles.networkBtnTextActive]}>
                          Airtel Money
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>

              {/* 6. PHONE NUMBER INPUT (SMS PHONE OR MOMO PHONE) */}
              <View style={styles.sectionBlock}>
                {paymentMethod === 'mobile_money' ? (
                  <View>
                    <Text style={[styles.fieldTitle, { color: colors.textPrimary }]}>
                      {mobileNetwork === 'mtn' ? 'MTN' : 'Airtel'} Phone Number
                    </Text>
                    <View style={[styles.inputContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                      <Ionicons name="call-outline" size={18} color={colors.textSecondary} style={{ marginRight: 8 }} />
                      <TextInput
                        style={[styles.textInput, { color: colors.textPrimary }]}
                        placeholder="e.g. 0788123456"
                        placeholderTextColor={Colors.textMuted}
                        keyboardType="phone-pad"
                        maxLength={10}
                        value={momoPhone}
                        onChangeText={setMomoPhone}
                      />
                    </View>
                  </View>
                ) : (
                  <View>
                    <Text style={[styles.fieldTitle, { color: colors.textPrimary }]}>
                      <Text style={{ color: '#ef4444' }}>* </Text>SMS Phone Number
                    </Text>
                    <View style={[styles.inputContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                      <Ionicons name="chatbox-ellipses-outline" size={18} color={colors.textSecondary} style={{ marginRight: 8 }} />
                      <TextInput
                        style={[styles.textInput, { color: colors.textPrimary }]}
                        placeholder="e.g. 0788123456"
                        placeholderTextColor={Colors.textMuted}
                        keyboardType="phone-pad"
                        value={smsPhone}
                        onChangeText={setSmsPhone}
                      />
                    </View>
                    <Text style={[styles.helpText, { color: colors.textMuted }]}>Enter a phone number to receive the token SMS.</Text>
                  </View>
                )}
              </View>

              {/* 7. RECHARGE SUMMARY CALLOUT */}
              {getEffectiveAmount() > 0 && (
                <View style={[styles.summaryCallout, isDark && { backgroundColor: colors.ussdBlue, borderColor: colors.ussdBorder }]}>
                  <Ionicons name="information-circle" size={18} color={isDark ? colors.ussdText : '#0284c7'} style={{ marginRight: 8 }} />
                  <Text style={[styles.summaryCalloutText, { color: isDark ? '#e0f2fe' : '#0f172a' }]}>
                    Recharging{' '}
                    <Text style={{ fontWeight: '800' }}>
                      {meterType === 'LORA_NB' ? 'Zamuka Gas' : 'Tekana Gas'} Meter
                    </Text>{' '}
                    with{' '}
                    <Text style={{ fontWeight: '800', color: '#ea580c' }}>
                      {getEffectiveAmount().toLocaleString()} RWF
                    </Text>
                  </Text>
                </View>
              )}

              {/* 8. SUBMIT BUTTON */}
              <TouchableOpacity
                style={[styles.submitBtn, isDark && { backgroundColor: '#9a3412' }, submitting && { opacity: 0.7 }]}
                onPress={handleSubmitRecharge}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.submitBtnText}>⚡ Recharge Gas Meter</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* ── HOW IT WORKS SECTION (MATCHING WEB) ── */}
            <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.infoHeaderRow}>
                <Ionicons name="help-circle-outline" size={18} color={colors.textPrimary} style={{ marginRight: 6 }} />
                <Text style={[styles.infoCardTitle, { color: colors.textPrimary }]}>How It Works</Text>
              </View>

              <View style={[styles.infoItem, isDark && { borderBottomColor: colors.border }]}>
                <Text style={[styles.infoItemHeader, { color: colors.textPrimary }]}>⚡ Token-Based Prepaid</Text>
                <Text style={[styles.infoItemBody, { color: colors.textSecondary }]}>
                  The system generates a 20-digit STS token after payment. Enter the token into your meter keypad to load
                  gas credit.
                </Text>
              </View>

              <View style={[styles.infoItem, { borderBottomWidth: 0 }]}>
                <Text style={[styles.infoItemHeader, { color: colors.textPrimary }]}>🔧 Piping Gas Meter</Text>
                <Text style={[styles.infoItemBody, { color: colors.textSecondary }]}>
                  The system credits your piping meter directly via the network. No token is required — credit appears
                  on your meter automatically.
                </Text>
              </View>
            </View>
          </View>
        ) : (
          /* Step 1: RECHARGE RESULT / RECEIPT */
          <View style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.resultHeader}>
              <Ionicons name="checkmark-circle" size={60} color="#16a34a" />
              <Text style={[styles.resultTitle, { color: colors.textPrimary }]}>Recharge Successful!</Text>
              <Text style={[styles.resultSub, { color: colors.textSecondary }]}>Gas Meter Recharge Receipt</Text>
            </View>

            <View style={[styles.receiptContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Transaction ID:</Text>
                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>#{rechargeResult?.transactionId}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Meter Number:</Text>
                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>{rechargeResult?.meterNumber}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Meter Type:</Text>
                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>
                  {rechargeResult?.meterType === 'TOKEN' ? 'Token-Based Prepaid' : 'Piping Gas Meter'}
                </Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Amount Paid:</Text>
                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>{rechargeResult?.amount.toLocaleString()} RWF</Text>
              </View>
              {rechargeResult?.units !== undefined && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Gas Units:</Text>
                  <Text style={[styles.receiptValue, { color: '#16a34a', fontWeight: '800' }]}>
                    {rechargeResult.units} m³
                  </Text>
                </View>
              )}

              {/* Token Block */}
              {rechargeResult?.token ? (
                <View style={[styles.receiptTokenBox, isDark && { backgroundColor: colors.card, borderColor: '#ea580c' }]}>
                  <Text style={styles.receiptTokenLabel}>⚡ ENTER THIS TOKEN INTO YOUR METER</Text>
                  <Text selectable={true} style={[styles.receiptTokenCode, isDark && { color: colors.textPrimary }]}>
                    {rechargeResult.token}
                  </Text>
                  <TouchableOpacity
                    style={[styles.shareBtn, isDark && { backgroundColor: colors.inputBg }]}
                    onPress={() => handleShareToken(rechargeResult.token!, rechargeResult.meterNumber)}
                  >
                    <Ionicons name="share-social-outline" size={14} color="#ea580c" style={{ marginRight: 4 }} />
                    <Text style={styles.shareBtnText}>Copy / Share Token</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={[styles.receiptPipingBox, isDark && { backgroundColor: colors.primaryLight, borderColor: colors.primaryDark }]}>
                  <Text style={[styles.receiptPipingLabel, isDark && { color: '#6ee7b7' }]}>✅ PIPING METER RECHARGED</Text>
                  <Text style={[styles.receiptPipingText, isDark && { color: '#a7f3d0' }]}>
                    Your meter has been credited automatically. No token entry required.
                  </Text>
                </View>
              )}
            </View>

            <TouchableOpacity style={[styles.doneBtn, isDark && { backgroundColor: '#9a3412' }]} onPress={handleResetForm}>
              <Text style={styles.doneBtnText}>Recharge Another Meter</Text>
            </TouchableOpacity>
          </View>
        )
      ) : (
        /* ── TAB 2: RECENT RECHARGES TABLE ── */
        <View style={[styles.historyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.historyCardHeader, isDark && { borderBottomColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="time-outline" size={18} color={colors.textPrimary} style={{ marginRight: 6 }} />
              <Text style={[styles.historyCardTitle, { color: colors.textPrimary }]}>Recent Recharges ({history.length})</Text>
            </View>
            <TouchableOpacity onPress={handleRefresh} style={[styles.refreshIconBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
              <Ionicons name="refresh-outline" size={16} color="#ea580c" />
              <Text style={styles.refreshText}>Refresh</Text>
            </TouchableOpacity>
          </View>

          {history.length === 0 ? (
            <View style={styles.emptyHistoryBox}>
              <Ionicons name="document-text-outline" size={44} color="#94a3b8" />
              <Text style={[styles.noHistoryText, { color: colors.textSecondary }]}>No recharge transactions yet.</Text>
            </View>
          ) : (
            history.map((item) => (
              <View key={item.id} style={[styles.historyTableRow, isDark && { borderBottomColor: colors.border }]}>
                <View style={{ flex: 1.2 }}>
                  <Text style={[styles.historyDateText, { color: colors.textSecondary }]}>
                    {new Date(item.created_at).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                  <Text style={[styles.historyMeterNum, { color: colors.textPrimary }]}>{item.meter_number}</Text>
                  <View
                    style={[
                      styles.historyTypePill,
                      item.meter_type === 'TOKEN' ? styles.pillBlue : styles.pillGreen,
                    ]}
                  >
                    <Text
                      style={[
                        styles.historyTypePillText,
                        item.meter_type === 'TOKEN' ? styles.textBlue : styles.textGreen,
                      ]}
                    >
                      {item.meter_type === 'TOKEN' ? '⚡ Token' : '🔧 Piping'}
                    </Text>
                  </View>
                </View>

                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={[styles.historyAmountText, { color: colors.textPrimary }]}>{item.amount.toLocaleString()} RWF</Text>
                  {item.token_value && (
                    <TouchableOpacity
                      style={styles.tokenCopyBadge}
                      onPress={() => handleShareToken(item.token_value!, item.meter_number)}
                    >
                      <Text style={styles.tokenCopyBadgeText}>
                        {item.token_value.slice(0, 8)}...
                      </Text>
                      <Ionicons name="copy-outline" size={11} color="#ea580c" style={{ marginLeft: 3 }} />
                    </TouchableOpacity>
                  )}
                </View>

                <View style={{ flex: 0.9, alignItems: 'flex-end' }}>
                  {(() => {
                    const st = String(item.status || '').toUpperCase();
                    const isFailed = st === 'FAILED' || st === 'CANCELLED';
                    const isPending = st === 'PENDING' || st === 'PENDING_PAYMENT';
                    const badgeBg = isFailed
                      ? isDark ? '#450a0a' : '#fef2f2'
                      : isPending
                        ? isDark ? '#431407' : '#fff7ed'
                        : isDark ? '#052e16' : '#f0fdf4';
                    const badgeColor = isFailed
                      ? isDark ? '#fca5a5' : '#dc2626'
                      : isPending
                        ? isDark ? '#fbbf24' : '#d97706'
                        : isDark ? '#4ade80' : '#16a34a';
                    const iconName = isFailed
                      ? 'close-circle'
                      : isPending
                        ? 'time-outline'
                        : 'checkmark-circle';
                    return (
                      <View style={[styles.statusSuccessBadge, { backgroundColor: badgeBg }]}>
                        <Ionicons name={iconName} size={11} color={badgeColor} style={{ marginRight: 3 }} />
                        <Text
                          numberOfLines={1}
                          style={[styles.statusSuccessText, { color: badgeColor }]}
                        >
                          {st === 'PENDING_PAYMENT' ? 'PENDING' : st}
                        </Text>
                      </View>
                    );
                  })()}
                </View>
              </View>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heroBanner: {
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 9,
  },
  tabButtonActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  tabTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  emptyHistoryBox: {
    paddingVertical: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flameIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 107, 53, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#ffffff',
  },
  heroSub: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.65)',
    marginTop: 2,
  },
  walletPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'flex-end',
  },
  walletPillLabel: {
    fontSize: 9,
    color: 'rgba(255, 255, 255, 0.65)',
  },
  walletPillAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
    marginTop: 1,
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  sectionBlock: {
    marginBottom: 16,
  },
  fieldTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 8,
  },
  metersScrollList: {
    flexDirection: 'row',
    gap: 10,
    paddingBottom: 6,
  },
  meterCardItem: {
    width: 140,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  meterCardItemActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  meterCardAlias: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  meterCardAliasActive: {
    color: '#ea580c',
  },
  meterCardNum: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 2,
  },
  helpText: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 4,
  },
  meterTypeSelectorRow: {
    flexDirection: 'row',
    gap: 10,
  },
  meterTypeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  meterTypeOptionActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  meterTypeOptionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1e293b',
  },
  meterTypeTextActive: {
    color: '#ea580c',
  },
  meterTypeOptionSub: {
    fontSize: 9,
    color: '#64748b',
    marginTop: 1,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    backgroundColor: '#f8fafc',
  },
  textInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  infoAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 8,
    padding: 8,
    marginTop: 8,
  },
  infoAlertText: {
    fontSize: 11,
    color: '#0369a1',
  },
  plansHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  volumeEstimateBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#16a34a',
  },
  plansGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  planCard: {
    width: '31%',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  planCardActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  planAmountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  planAmountTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  payMethodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  payMethodRowActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  payMethodLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  payMethodTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    marginLeft: 8,
    marginRight: 8,
  },
  tagBlue: {
    backgroundColor: '#eff6ff',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  tagBlueText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  tagMagenta: {
    backgroundColor: '#fdf2f8',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#fbcfe8',
  },
  tagMagentaText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#be185d',
  },
  radioCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
  },
  radioCircleActive: {
    borderColor: '#ea580c',
    backgroundColor: '#ea580c',
  },
  networkSelectorContainer: {
    marginTop: 4,
    marginBottom: 4,
    paddingLeft: 8,
  },
  subFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginBottom: 6,
  },
  networkRow: {
    flexDirection: 'row',
    gap: 8,
  },
  networkBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 6,
    paddingVertical: 6,
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  networkBtnActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  networkBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  networkBtnTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  summaryCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  summaryCalloutText: {
    fontSize: 12,
    color: '#0369a1',
    flex: 1,
  },
  submitBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  infoCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  infoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 8,
    marginBottom: 10,
  },
  infoCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  infoItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  infoItemHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1e293b',
    marginBottom: 3,
  },
  infoItemBody: {
    fontSize: 11,
    color: '#64748b',
    lineHeight: 16,
  },
  historyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  historyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 8,
    marginBottom: 10,
  },
  historyCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  refreshIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  refreshText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ea580c',
    marginLeft: 3,
  },
  noHistoryText: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    paddingVertical: 14,
  },
  historyTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  historyDateText: {
    fontSize: 10,
    color: '#64748b',
  },
  historyMeterNum: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 1,
  },
  historyTypePill: {
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  pillBlue: {
    backgroundColor: '#eff6ff',
  },
  pillGreen: {
    backgroundColor: '#f0fdf4',
  },
  historyTypePillText: {
    fontSize: 9,
    fontWeight: '700',
  },
  textBlue: {
    color: '#2563eb',
  },
  textGreen: {
    color: '#16a34a',
  },
  historyAmountText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ea580c',
  },
  tokenCopyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginTop: 3,
  },
  tokenCopyBadgeText: {
    fontSize: 9,
    color: '#ea580c',
    fontWeight: '700',
  },
  statusSuccessBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusSuccessText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#16a34a',
  },
  resultCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  resultHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 8,
  },
  resultSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  receiptContainer: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  receiptLabel: {
    fontSize: 12,
    color: '#64748b',
  },
  receiptValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  receiptTokenBox: {
    backgroundColor: '#eff6ff',
    borderWidth: 1.5,
    borderColor: '#3b82f6',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
    alignItems: 'center',
  },
  receiptTokenLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1d4ed8',
    letterSpacing: 0.5,
  },
  receiptTokenCode: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1d4ed8',
    letterSpacing: 2,
    marginVertical: 6,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  shareBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ea580c',
  },
  receiptPipingBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 8,
    padding: 10,
    marginTop: 12,
    alignItems: 'center',
  },
  receiptPipingLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#16a34a',
  },
  receiptPipingText: {
    fontSize: 11,
    color: '#15803d',
    textAlign: 'center',
    marginTop: 3,
  },
  doneBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 10,
    paddingVertical: 12,
    width: '100%',
    alignItems: 'center',
  },
  doneBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
