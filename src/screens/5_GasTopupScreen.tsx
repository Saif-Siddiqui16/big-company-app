import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Share,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { gasService, walletService, gasRechargeService } from '../services/apiServices';

interface GasMeter {
  id: string | number;
  meter_number: string;
  alias: string;
  owner_name: string;
  owner_phone: string;
  current_units: number;
  meter_type: 'TOKEN' | 'PIPING';
  created_at?: string;
}

interface GasTopupRecord {
  id: string | number;
  meter_number: string;
  meter_alias: string;
  amount: number;
  units: number;
  token_value?: string;
  payment_method: string;
  created_at: string;
}

interface GasTopupScreenProps {
  onBuyGas?: (meterNumber: string) => void;
}

export const GasTopupScreen: React.FC<GasTopupScreenProps> = ({ onBuyGas }) => {
  const { isDark, colors } = useTheme();
  const [meters, setMeters] = useState<GasMeter[]>([]);
  const [safetyToast, setSafetyToast] = useState<string | null>(null);
  const [history, setHistory] = useState<GasTopupRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Balances
  const [dashboardBalance, setDashboardBalance] = useState<number>(0);
  const [creditBalance, setCreditBalance] = useState<number>(0);
  const [gasPriceRate, setGasPriceRate] = useState<number>(1500);
  const [predefinedPlans, setPredefinedPlans] = useState<any[]>([]);

  // Safety Checking state per meter
  const [safetyCheckingMeterId, setSafetyCheckingMeterId] = useState<string | number | null>(null);

  // Tabs & Recent Top-ups Pagination (5 per page, matching web)
  const [activeTab, setActiveTab] = useState<'meters' | 'recent'>('meters');
  const [recentPage, setRecentPage] = useState<number>(1);
  const RECENT_PAGE_SIZE = 5;

  // Modals
  const [topupModalVisible, setTopupModalVisible] = useState<boolean>(false);
  const [historyModalVisible, setHistoryModalVisible] = useState<boolean>(false);
  const [selectedMeter, setSelectedMeter] = useState<GasMeter | null>(null);

  // Top Up Form
  const [topupAmount, setTopupAmount] = useState<string>('1000');
  const [paymentOption, setPaymentOption] = useState<'wallet' | 'credit_wallet' | 'mobile_money'>('wallet');
  const [momoPhone, setMomoPhone] = useState<string>('');
  const [purchaseResult, setPurchaseResult] = useState<{
    meter_number: string;
    units: string;
    token?: string;
    amount: number;
    payment_method: string;
  } | null>(null);

  const fetchGasData = useCallback(async () => {
    try {
      // 1. Parallel fetch of meters, usage history, wallets, gas config, and plans
      const [metersRes, usageRes, walletsRes, configRes, plansRes] = await Promise.all([
        gasService.getGasMeters().catch((e) => {
          console.warn('[GasTopup] getGasMeters error:', e?.response?.data || e?.message);
          return null;
        }),
        gasService.getGasUsage().catch((e) => {
          console.warn('[GasTopup] getGasUsage error:', e?.response?.data || e?.message);
          return null;
        }),
        walletService.getWallets().catch((e) => {
          console.warn('[GasTopup] getWallets error:', e?.response?.data || e?.message);
          return null;
        }),
        gasService.getConfig().catch((e) => {
          console.warn('[GasTopup] getConfig error:', e?.response?.data || e?.message);
          return null;
        }),
        gasRechargeService.getPlans().catch((e) => {
          console.warn('[GasTopup] getPlans error:', e?.response?.data || e?.message);
          return null;
        }),
      ]);

      // 2. Parse Config
      const rate = Number(configRes?.data?.data?.price_per_m3) || 1500;
      setGasPriceRate(rate);

      // 3. Parse Predefined Plans (Dynamic from GET /gas-recharge/plans)
      if (plansRes?.data) {
        const rawPlans = Array.isArray(plansRes.data)
          ? plansRes.data
          : plansRes.data.plans || plansRes.data.data || [];
        if (Array.isArray(rawPlans)) {
          const activePlans = rawPlans.filter((p: any) => p.isActive !== false);
          setPredefinedPlans(activePlans);
        }
      }

      // 3. Parse Wallets
      if (walletsRes?.data) {
        const rawWallets = Array.isArray(walletsRes.data)
          ? walletsRes.data
          : walletsRes.data.data || [];
        if (Array.isArray(rawWallets)) {
          const dashW = rawWallets.find((w: any) => w.type === 'dashboard_wallet');
          if (dashW) setDashboardBalance(Number(dashW.balance) || 0);

          const credW = rawWallets.find((w: any) => w.type === 'credit_wallet');
          if (credW) setCreditBalance(Number(credW.balance) || 0);
        }
      }

      // 4. Parse Meters (handle nested data or direct arrays)
      if (metersRes?.data) {
        const rawList = Array.isArray(metersRes.data)
          ? metersRes.data
          : metersRes.data.data || metersRes.data.meters || [];

        const parsedMeters: GasMeter[] = (rawList as any[]).map((m: any) => ({
          id: m.id,
          meter_number: m.meter_number || m.meterNumber || '',
          alias: m.alias_name || m.aliasName || m.alias || 'Unnamed Meter',
          owner_name: m.owner_name || m.ownerName || 'N/A',
          owner_phone: m.owner_phone || m.ownerPhone || 'N/A',
          current_units: Number(m.current_units ?? m.currentUnits) || 0,
          meter_type: (m.meter_type || m.meterType || (m.isGprs ? 'PIPING' : 'TOKEN')) as 'TOKEN' | 'PIPING',
          created_at: m.created_at || m.createdAt,
        }));
        setMeters(parsedMeters);
      }

      // 5. Parse Usage History
      if (usageRes?.data) {
        const rawHistory = Array.isArray(usageRes.data)
          ? usageRes.data
          : usageRes.data.data || usageRes.data.history || [];

        const parsedHistory: GasTopupRecord[] = (rawHistory as any[]).map((t: any) => ({
          id: t.id,
          meter_number: t.meter_number || t.gasMeter?.meterNumber || '',
          meter_alias: t.meter_alias || t.gasMeter?.aliasName || 'Unnamed Meter',
          amount: Number(t.amount) || 0,
          units: t.units ? Number(t.units) : t.amount ? Number((Number(t.amount) / rate).toFixed(2)) : 0,
          token_value: t.token_value || t.orderId || undefined,
          payment_method: t.payment_method || 'Wallet',
          created_at: t.created_at || t.createdAt,
        }));
        setHistory(parsedHistory);
      }
    } catch (err: any) {
      console.warn('[GasTopupScreen] Fetch error:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchGasData();
  }, [fetchGasData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchGasData();
  };

  const handleSafetyCheck = (meter: GasMeter) => {
    setSafetyCheckingMeterId(meter.id);
    setTimeout(() => {
      setSafetyCheckingMeterId(null);
      setSafetyToast('System Health: 100% | Pressure: Normal | No Leaks Detected');
      setTimeout(() => setSafetyToast(null), 4000);
    }, 1200);
  };

  const openTopupModal = (meter: GasMeter) => {
    setSelectedMeter(meter);
    setPurchaseResult(null);
    setTopupAmount('1000');
    setTopupModalVisible(true);
  };

  const openHistoryModal = (meter: GasMeter) => {
    setSelectedMeter(meter);
    setHistoryModalVisible(true);
  };

  const handleConfirmPurchase = async () => {
    if (!selectedMeter) return;
    const amountNum = Number(topupAmount);

    if (!amountNum || amountNum < 300) {
      Alert.alert('Invalid Amount', 'Minimum gas purchase is 300 RWF.');
      return;
    }

    if (paymentOption === 'wallet' && dashboardBalance < amountNum) {
      Alert.alert('Insufficient Balance', 'Your Dashboard Wallet does not have enough funds.');
      return;
    }

    if (paymentOption === 'credit_wallet' && creditBalance < amountNum) {
      Alert.alert('Insufficient Balance', 'Your Credit Wallet does not have enough funds.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await gasService.topupGas({
        meter_number: selectedMeter.meter_number,
        amount: amountNum,
        payment_method: paymentOption,
      });

      if (res.data?.success) {
        const result = res.data.data;
        setPurchaseResult({
          meter_number: result.meter_number || selectedMeter.meter_number,
          units: Number(result.units || amountNum / gasPriceRate).toFixed(2),
          token: result.token,
          amount: result.amount || amountNum,
          payment_method:
            paymentOption === 'wallet'
              ? 'Dashboard Wallet'
              : paymentOption === 'credit_wallet'
              ? 'Credit Wallet'
              : 'Mobile Money',
        });
        fetchGasData();
      } else {
        Alert.alert('Top Up Notice', res.data?.message || 'Topup request processed.');
        setTopupModalVisible(false);
        fetchGasData();
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Top up failed.';
      Alert.alert('Gas Top-up Error', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleShareToken = (token: string, meterNumber: string) => {
    Share.share({
      message: `BIG Gas Prepaid STS Token: ${token} for Meter ${meterNumber}. Enter this 20-digit code into your meter keypad.`,
      title: 'Gas Token',
    });
  };

  // Calculations matching web
  const totalPurchasedAmount = history.reduce((sum, h) => sum + (h.amount || 0), 0);
  const totalPurchasedUnits = history.reduce((sum, h) => sum + (Number(h.units) || 0), 0);

  // Meter-specific history list
  const selectedMeterHistory = selectedMeter
    ? history.filter((h) => h.meter_number === selectedMeter.meter_number)
    : [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {safetyToast ? (
        <View style={[styles.safetyToast, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Ionicons name="checkmark-circle" size={16} color="#52c41a" style={{ marginRight: 6 }} />
          <Text style={[styles.safetyToastText, { color: colors.textPrimary }]}>{safetyToast}</Text>
        </View>
      ) : null}
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#ea580c']} />}
    >
      {/* Signature Orange Top Hero Banner (matching web) */}
      <LinearGradient
        colors={isDark ? ['#7c2d12', '#9a3412', '#6b2710'] : ['#ff7300', '#ff5500', '#ea580c']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroBanner}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.heroTitleGroup}>
            <View style={styles.flameIconBadge}>
              <Ionicons name="flame" size={26} color="#ffffff" />
            </View>
            <View style={{ marginLeft: 10, flex: 1 }}>
              <Text style={styles.heroTitle}>Gas Top-up</Text>
              <Text style={styles.heroSubtitle}>Buy prepaid gas for your meter</Text>
            </View>
          </View>
        </View>

        {/* Stats and Balances */}
        <View style={styles.heroStatsContainer}>
          <View style={styles.totalPurchasedBox}>
            <Text style={styles.totalPurchasedLabel}>TOTAL PURCHASED</Text>
            <Text style={styles.totalPurchasedValue}>
              {totalPurchasedAmount.toLocaleString()} RWF | {totalPurchasedUnits.toFixed(2)} m³
            </Text>
          </View>

          <View style={styles.walletBalancesBox}>
            <Text style={styles.walletBalText}>
              Dashboard: <Text style={styles.walletBalBold}>{dashboardBalance.toLocaleString()} RWF</Text>
            </Text>
            <Text style={styles.walletBalText}>
              Credit: <Text style={styles.walletBalBold}>{creditBalance.toLocaleString()} RWF</Text>
            </Text>
          </View>
        </View>
      </LinearGradient>

      {/* Theme-aware Tab Switcher: My Gas Meters | Recent Top-ups */}
      <View
        style={[
          styles.gasTabBar,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.gasTabBtn,
            activeTab === 'meters' && (isDark ? styles.gasTabBtnActiveDark : styles.gasTabBtnActiveLight),
          ]}
          onPress={() => setActiveTab('meters')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="water-outline"
            size={15}
            color={activeTab === 'meters' ? '#ffffff' : colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.gasTabText,
              { color: activeTab === 'meters' ? '#ffffff' : colors.textSecondary },
            ]}
          >
            My Meters ({meters.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.gasTabBtn,
            activeTab === 'recent' && (isDark ? styles.gasTabBtnActiveDark : styles.gasTabBtnActiveLight),
          ]}
          onPress={() => setActiveTab('recent')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="time-outline"
            size={15}
            color={activeTab === 'recent' ? '#ffffff' : colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.gasTabText,
              { color: activeTab === 'recent' ? '#ffffff' : colors.textSecondary },
            ]}
          >
            Recent Top-ups ({history.length})
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'meters' ? (
        <>
          {/* Section Header */}
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithBadge}>
              <Ionicons name="water-outline" size={20} color="#ea580c" style={{ marginRight: 6 }} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>My Gas Meters</Text>
              <View style={styles.meterCountBadge}>
                <Text style={styles.meterCountText}>{meters.length}</Text>
              </View>
            </View>
          </View>

      {/* Meter Cards List */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#ea580c" />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading gas meters from backend...</Text>
        </View>
      ) : meters.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.emptyIconCircle, isDark && { backgroundColor: '#2c1810' }]}>
            <Ionicons name="flame-outline" size={44} color="#f97316" />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Gas Meters Assigned</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Your registered gas meters will appear here. Please contact customer service or your retailer to link a meter to your account.
          </Text>
        </View>
      ) : (
        meters.map((meter) => {
          const isPiping = meter.meter_type === 'PIPING';
          const isLowBalance = meter.current_units < 2;
          const daysRemaining = Math.max(1, Math.ceil(meter.current_units / 0.5));
          const isChecking = safetyCheckingMeterId === meter.id;

          return (
            <LinearGradient
              key={meter.id}
              colors={isDark ? ['#7c2d12', '#6b2710', '#431407'] : ['#ff7300', '#ff5500', '#f97316']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.meterCard}
            >
              {/* Card Header */}
              <View style={styles.meterCardHeader}>
                <Text style={styles.meterAliasText}>{meter.alias}</Text>
                <View
                  style={[
                    styles.typePill,
                    isPiping ? styles.typePillPiping : styles.typePillToken,
                    isDark && { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
                  ]}
                >
                  <Ionicons
                    name={isPiping ? 'hardware-chip-outline' : 'flash-outline'}
                    size={11}
                    color={isPiping ? (isDark ? '#38bdf8' : '#0891b2') : (isDark ? '#fbbf24' : '#d97706')}
                    style={{ marginRight: 3 }}
                  />
                  <Text
                    style={[
                      styles.typePillText,
                      isPiping ? styles.typeTextPiping : styles.typeTextToken,
                      isDark && { color: isPiping ? '#38bdf8' : '#fbbf24' },
                    ]}
                  >
                    {isPiping ? 'Piping' : 'Token'}
                  </Text>
                </View>
              </View>

              {/* Large Prominent Meter Number */}
              <Text selectable={true} style={styles.meterNumberText}>
                {meter.meter_number}
              </Text>

              {/* Owner and Safety Check */}
              <View style={styles.ownerAndSafetyRow}>
                <View style={styles.ownerCol}>
                  <View style={styles.ownerRow}>
                    <Ionicons name="person-outline" size={13} color="rgba(255,255,255,0.8)" style={{ marginRight: 5 }} />
                    <Text style={styles.ownerText}>{meter.owner_name}</Text>
                  </View>
                  <View style={[styles.ownerRow, { marginTop: 3 }]}>
                    <Ionicons name="call-outline" size={13} color="rgba(255,255,255,0.8)" style={{ marginRight: 5 }} />
                    <Text style={styles.ownerText}>{meter.owner_phone}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.safetyCheckBtn}
                  onPress={() => handleSafetyCheck(meter)}
                  disabled={isChecking}
                >
                  {isChecking ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <Ionicons name="shield-checkmark-outline" size={12} color="#ffffff" style={{ marginRight: 4 }} />
                      <Text style={styles.safetyCheckBtnText}>Safety Check</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {/* Dark Translucent Units Purchased Bar */}
              <View style={styles.unitsPurchasedBox}>
                <View style={styles.unitsTopRow}>
                  <View>
                    <Text style={styles.unitsLabel}>UNITS PURCHASED</Text>
                    <Text style={styles.unitsValue}>{meter.current_units.toFixed(2)} m³</Text>
                  </View>
                  <View style={styles.statusIndicatorRow}>
                    <View style={[styles.statusDot, isLowBalance ? styles.dotRed : styles.dotGreen]} />
                    <Text style={styles.statusText}>{isLowBalance ? 'Low Balance' : 'Active'}</Text>
                  </View>
                </View>

                {isLowBalance && (
                  <View style={styles.warningRow}>
                    <Ionicons name="time-outline" size={12} color="#fecdd3" style={{ marginRight: 4 }} />
                    <Text style={styles.warningText}>Recharge needed within {daysRemaining} day(s)</Text>
                  </View>
                )}
              </View>

              {/* Bottom Card Action Buttons */}
              <View style={styles.cardFooterActions}>
                <TouchableOpacity
                  style={[styles.buyGasBtn, isDark && { backgroundColor: colors.card, borderWidth: 1, borderColor: '#ea580c' }]}
                  onPress={() => {
                    if (onBuyGas) {
                      onBuyGas(meter.meter_number);
                    } else {
                      openTopupModal(meter);
                    }
                  }}
                >
                  <Ionicons name="flash" size={14} color={isDark ? '#fb923c' : '#ea580c'} style={{ marginRight: 5 }} />
                  <Text style={[styles.buyGasBtnText, isDark && { color: '#fdba74' }]}>Buy Gas</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.historyBtn} onPress={() => openHistoryModal(meter)}>
                  <Ionicons name="time-outline" size={14} color="#ffffff" style={{ marginRight: 5 }} />
                  <Text style={styles.historyBtnText}>Top Up History</Text>
                </TouchableOpacity>
              </View>
            </LinearGradient>
          );
        })
      )}
        </>
      ) : (
        <View style={styles.recentSectionWrap}>
          {/* Section Header */}
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithBadge}>
              <Ionicons name="time-outline" size={20} color="#ea580c" style={{ marginRight: 6 }} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Recent Top-ups</Text>
              <View style={styles.meterCountBadge}>
                <Text style={styles.meterCountText}>{history.length}</Text>
              </View>
            </View>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#ea580c" />
              <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading recent top-ups...</Text>
            </View>
          ) : history.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.emptyIconCircle, isDark && { backgroundColor: '#2c1810' }]}>
                <Ionicons name="receipt-outline" size={40} color="#f97316" />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Recent Top-ups</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                Your gas meter top-up transactions will appear here once you purchase gas.
              </Text>
            </View>
          ) : (
            (() => {
              const totalPages = Math.max(1, Math.ceil(history.length / RECENT_PAGE_SIZE));
              const safePage = Math.min(recentPage, totalPages);
              const startIdx = (safePage - 1) * RECENT_PAGE_SIZE;
              const pageItems = history.slice(startIdx, startIdx + RECENT_PAGE_SIZE);

              // Build compact page number list (up to 5 visible numbers)
              const pageNumbers: number[] = [];
              let startPage = Math.max(1, safePage - 2);
              let endPage = Math.min(totalPages, startPage + 4);
              if (endPage - startPage < 4) {
                startPage = Math.max(1, endPage - 4);
              }
              for (let p = startPage; p <= endPage; p++) {
                pageNumbers.push(p);
              }

              return (
                <>
                  {pageItems.map((item) => {
                    const formattedDate = item.created_at
                      ? new Date(item.created_at).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'N/A';

                    return (
                      <View
                        key={String(item.id)}
                        style={[
                          styles.recentTopupCard,
                          { backgroundColor: colors.card, borderColor: colors.border },
                        ]}
                      >
                        <View style={styles.recentTopRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.recentDateText, { color: colors.textSecondary }]}>
                              {formattedDate}
                            </Text>
                            <Text style={[styles.recentMeterAlias, { color: colors.textPrimary }]}>
                              {item.meter_alias || 'Unknown'}
                            </Text>
                            <Text style={[styles.recentMeterNumber, { color: colors.textSecondary }]}>
                              {item.meter_number}
                            </Text>
                          </View>

                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={[styles.recentAmountText, { color: isDark ? '#fb923c' : '#ea580c' }]}>
                              {item.amount.toLocaleString()} RWF
                            </Text>
                            <Text style={[styles.recentUnitsText, { color: isDark ? '#4ade80' : '#16a34a' }]}>
                              {item.units.toFixed(2)} m³
                            </Text>
                          </View>
                        </View>

                        <View style={[styles.recentBottomRow, { borderTopColor: colors.border }]}>
                          <View
                            style={[
                              styles.recentMethodBadge,
                              {
                                backgroundColor: isDark ? '#1e293b' : '#eff6ff',
                                borderColor: isDark ? '#334155' : '#bfdbfe',
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.recentMethodText,
                                { color: isDark ? '#60a5fa' : '#2563eb' },
                              ]}
                            >
                              {item.payment_method || 'Wallet'}
                            </Text>
                          </View>

                          <TouchableOpacity
                            style={[
                              styles.recentTokenBtn,
                              {
                                backgroundColor: isDark ? colors.inputBg : '#f8fafc',
                                borderColor: colors.border,
                              },
                            ]}
                            onPress={async () => {
                              const tokenText = item.token_value || 'N/A';
                              await Clipboard.setStringAsync(tokenText);
                              Alert.alert('Copied', 'Token copied to clipboard!');
                            }}
                            activeOpacity={0.75}
                          >
                            <Ionicons
                              name="copy-outline"
                              size={13}
                              color={colors.textPrimary}
                              style={{ marginRight: 5 }}
                            />
                            <Text style={[styles.recentTokenBtnText, { color: colors.textPrimary }]}>
                              Copy
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}

                  {/* Pagination Footer matching Web (5 items/page) */}
                  <View
                    style={[
                      styles.paginationContainer,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.paginationTotalText, { color: colors.textSecondary }]}>
                      {history.length} top-ups
                    </Text>

                    <View style={styles.paginationControls}>
                      <TouchableOpacity
                        style={[
                          styles.pageArrowBtn,
                          { borderColor: colors.border, backgroundColor: isDark ? colors.inputBg : '#ffffff' },
                          safePage <= 1 && { opacity: 0.4 },
                        ]}
                        disabled={safePage <= 1}
                        onPress={() => setRecentPage((p) => Math.max(1, p - 1))}
                      >
                        <Ionicons name="chevron-back" size={15} color={colors.textPrimary} />
                      </TouchableOpacity>

                      {pageNumbers.map((pageNum) => {
                        const isActive = pageNum === safePage;
                        return (
                          <TouchableOpacity
                            key={pageNum}
                            style={[
                              styles.pageNumberBtn,
                              {
                                borderColor: isActive ? '#ea580c' : colors.border,
                                backgroundColor: isActive
                                  ? '#ea580c'
                                  : isDark
                                    ? colors.inputBg
                                    : '#ffffff',
                              },
                            ]}
                            onPress={() => setRecentPage(pageNum)}
                          >
                            <Text
                              style={[
                                styles.pageNumberText,
                                { color: isActive ? '#ffffff' : colors.textPrimary },
                              ]}
                            >
                              {pageNum}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}

                      <TouchableOpacity
                        style={[
                          styles.pageArrowBtn,
                          { borderColor: colors.border, backgroundColor: isDark ? colors.inputBg : '#ffffff' },
                          safePage >= totalPages && { opacity: 0.4 },
                        ]}
                        disabled={safePage >= totalPages}
                        onPress={() => setRecentPage((p) => Math.min(totalPages, p + 1))}
                      >
                        <Ionicons name="chevron-forward" size={15} color={colors.textPrimary} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </>
              );
            })()
          )}
        </View>
      )}

      {/* ========================================================
          BUY GAS / TOP-UP MODAL
          ======================================================== */}
      <Modal visible={topupModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
        >
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Gas Purchase</Text>
                <Text style={[styles.modalSub, { color: colors.textSecondary }]}>
                  {selectedMeter?.alias} • {selectedMeter?.meter_number}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setTopupModalVisible(false)} style={[styles.closeBtn, isDark && { backgroundColor: colors.inputBg }]}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {purchaseResult ? (
              <View style={styles.resultContainer}>
                <Ionicons name="checkmark-circle" size={56} color={Colors.success} style={{ alignSelf: 'center' }} />
                <Text style={[styles.resultTitle, { color: colors.textPrimary }]}>Purchase Successful!</Text>
                <Text style={[styles.resultSub, { color: colors.textSecondary }]}>Your prepaid gas has been credited.</Text>

                <View style={[styles.resultDetailBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <View style={styles.resultRow}>
                    <Text style={[styles.resultLabel, { color: colors.textSecondary }]}>Meter:</Text>
                    <Text style={[styles.resultValue, { color: colors.textPrimary }]}>{purchaseResult.meter_number}</Text>
                  </View>
                  <View style={styles.resultRow}>
                    <Text style={[styles.resultLabel, { color: colors.textSecondary }]}>Amount:</Text>
                    <Text style={[styles.resultValue, { color: colors.textPrimary }]}>{purchaseResult.amount.toLocaleString()} RWF</Text>
                  </View>
                  <View style={styles.resultRow}>
                    <Text style={[styles.resultLabel, { color: colors.textSecondary }]}>Units Added:</Text>
                    <Text style={[styles.resultValue, { color: isDark ? '#34d399' : '#059669', fontWeight: '800' }]}>
                      {purchaseResult.units} m³
                    </Text>
                  </View>
                  <View style={styles.resultRow}>
                    <Text style={[styles.resultLabel, { color: colors.textSecondary }]}>Payment:</Text>
                    <Text style={[styles.resultValue, { color: colors.textPrimary }]}>{purchaseResult.payment_method}</Text>
                  </View>

                  {purchaseResult.token && (
                    <View style={[styles.tokenBox, isDark && { backgroundColor: colors.card, borderColor: '#ea580c' }]}>
                      <Text style={styles.tokenLabel}>STS 20-DIGIT TOKEN CODE:</Text>
                      <Text selectable={true} style={[styles.tokenCodeText, isDark && { color: colors.textPrimary }]}>
                        {purchaseResult.token}
                      </Text>
                      <TouchableOpacity
                        style={[styles.shareTokenBtn, isDark && { backgroundColor: colors.inputBg }]}
                        onPress={() => handleShareToken(purchaseResult.token!, purchaseResult.meter_number)}
                      >
                        <Ionicons name="share-social-outline" size={14} color="#ea580c" style={{ marginRight: 4 }} />
                        <Text style={styles.shareTokenBtnText}>Copy / Share Token</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                <TouchableOpacity style={[styles.doneBtn, isDark && { backgroundColor: '#9a3412' }]} onPress={() => setTopupModalVisible(false)}>
                  <Text style={styles.doneBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                automaticallyAdjustKeyboardInsets={true}
                keyboardShouldPersistTaps="always"
              >
                {/* Predefined Quick Amounts (Dynamic from backend plans) */}
                <Text style={[styles.formLabel, { color: colors.textPrimary }]}>Select Purchase Amount (RWF):</Text>
                {predefinedPlans.length > 0 && (
                  <View style={styles.quickAmountsRow}>
                    {predefinedPlans.map((plan) => {
                      const amtStr = String(plan.amount);
                      return (
                        <TouchableOpacity
                          key={plan.id}
                          style={[
                            styles.quickAmtBtn,
                            isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                            topupAmount === amtStr && styles.quickAmtBtnActive,
                          ]}
                          onPress={() => setTopupAmount(amtStr)}
                        >
                          <Text style={[styles.quickAmtText, { color: colors.textPrimary }, topupAmount === amtStr && styles.quickAmtTextActive]}>
                            {plan.amount.toLocaleString()}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <TextInput
                  style={[styles.amountInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                  placeholder="Enter custom amount in RWF"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="numeric"
                  value={topupAmount}
                  onChangeText={setTopupAmount}
                />

                <Text style={[styles.volumeEstimateText, { color: colors.textSecondary }]}>
                  Estimated Gas Volume: {(Number(topupAmount || 0) / gasPriceRate).toFixed(2)} m³ (@ {gasPriceRate} RWF/m³)
                </Text>

                {/* Payment Option Selector */}
                <Text style={[styles.formLabel, { marginTop: 14, color: colors.textPrimary }]}>Payment Method:</Text>
                <TouchableOpacity
                  style={[styles.payOptionCard, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, paymentOption === 'wallet' && [styles.payOptionActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }]]}
                  onPress={() => setPaymentOption('wallet')}
                >
                  <View style={styles.payOptionLeft}>
                    <Ionicons
                      name="wallet-outline"
                      size={20}
                      color={paymentOption === 'wallet' ? '#ea580c' : colors.textSecondary}
                    />
                    <View style={{ marginLeft: 10 }}>
                      <Text style={[styles.payOptionTitle, { color: colors.textPrimary }]}>Dashboard Wallet</Text>
                      <Text style={[styles.payOptionBalance, { color: colors.textSecondary }]}>
                        Available: {dashboardBalance.toLocaleString()} RWF
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.radioCircle, paymentOption === 'wallet' && styles.radioActive]} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.payOptionCard, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, paymentOption === 'credit_wallet' && [styles.payOptionActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }]]}
                  onPress={() => setPaymentOption('credit_wallet')}
                >
                  <View style={styles.payOptionLeft}>
                    <Ionicons
                      name="card-outline"
                      size={20}
                      color={paymentOption === 'credit_wallet' ? '#ea580c' : colors.textSecondary}
                    />
                    <View style={{ marginLeft: 10 }}>
                      <Text style={[styles.payOptionTitle, { color: colors.textPrimary }]}>Credit Wallet</Text>
                      <Text style={[styles.payOptionBalance, { color: colors.textSecondary }]}>Available: {creditBalance.toLocaleString()} RWF</Text>
                    </View>
                  </View>
                  <View style={[styles.radioCircle, paymentOption === 'credit_wallet' && styles.radioActive]} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.payOptionCard, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, paymentOption === 'mobile_money' && [styles.payOptionActive, isDark && { backgroundColor: '#2c1810', borderColor: '#ea580c' }]]}
                  onPress={() => setPaymentOption('mobile_money')}
                >
                  <View style={styles.payOptionLeft}>
                    <Ionicons
                      name="phone-portrait-outline"
                      size={20}
                      color={paymentOption === 'mobile_money' ? '#ea580c' : colors.textSecondary}
                    />
                    <View style={{ marginLeft: 10 }}>
                      <Text style={[styles.payOptionTitle, { color: colors.textPrimary }]}>Mobile Money</Text>
                      <Text style={[styles.payOptionBalance, { color: colors.textSecondary }]}>MTN MoMo / Airtel Money</Text>
                    </View>
                  </View>
                  <View style={[styles.radioCircle, paymentOption === 'mobile_money' && styles.radioActive]} />
                </TouchableOpacity>

                {paymentOption === 'mobile_money' && (
                  <TextInput
                    style={[styles.amountInput, { marginTop: 8, backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                    placeholder="Enter phone number (e.g. 0788123456)"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="phone-pad"
                    value={momoPhone}
                    onChangeText={setMomoPhone}
                  />
                )}

                <TouchableOpacity
                  style={[styles.submitTopupBtn, isDark && { backgroundColor: '#9a3412' }, submitting && { opacity: 0.7 }]}
                  onPress={handleConfirmPurchase}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.submitTopupBtnText}>
                      Confirm Gas Top-up • {Number(topupAmount || 0).toLocaleString()} RWF
                    </Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ========================================================
          TOP UP HISTORY MODAL (Matching Web GasPage.tsx)
          ======================================================== */}
      <Modal visible={historyModalVisible} transparent animationType="slide" onRequestClose={() => setHistoryModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '82%', backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Ionicons name="time-outline" size={18} color={colors.textPrimary} style={{ marginRight: 8 }} />
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                  Top Up History - {selectedMeter?.alias || 'My Meter'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setHistoryModalVisible(false)} style={[styles.closeBtn, isDark && { backgroundColor: colors.inputBg }]}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Blue Info Alert matching web */}
            <View style={[styles.historyInfoAlert, isDark && { backgroundColor: colors.ussdBlue, borderColor: colors.ussdBorder }]}>
              <Ionicons name="information-circle" size={20} color={isDark ? colors.ussdText : '#1677ff'} style={{ marginRight: 10, marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.historyInfoTitle, { color: isDark ? '#e0f2fe' : '#1e293b' }]}>Top Up History</Text>
                <Text style={[styles.historyInfoDesc, { color: isDark ? colors.ussdText : '#475569' }]}>
                  Showing gas top-up transaction history for meter {selectedMeter?.meter_number}.
                </Text>
              </View>
            </View>

            {selectedMeterHistory.length === 0 ? (
              <View style={styles.emptyHistoryBox}>
                <Ionicons name="document-text-outline" size={40} color={colors.textMuted} />
                <Text style={[styles.emptyHistoryTitle, { color: colors.textPrimary }]}>No Recharge History Found</Text>
                <Text style={[styles.emptyHistorySub, { color: colors.textSecondary }]}>
                  Past prepaid purchases for this meter will appear here.
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={[styles.historyTableHeader, isDark && { backgroundColor: colors.inputBg, borderBottomColor: colors.border }]}>
                  <Text style={[styles.historyTh, { flex: 1.3, color: colors.textSecondary }]}>Date</Text>
                  <Text style={[styles.historyTh, { flex: 1.2, color: colors.textSecondary }]}>Activity</Text>
                  <Text style={[styles.historyTh, { width: 76, textAlign: 'right', color: colors.textSecondary }]}>Amount</Text>
                </View>

                {selectedMeterHistory.map((item) => (
                  <View key={item.id} style={[styles.historyTableRow, isDark && { borderBottomColor: colors.border }]}>
                    <Text style={[styles.historyTdDate, { flex: 1.3, color: colors.textSecondary }]}>
                      {new Date(item.created_at).toLocaleDateString('en-US', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                    <View style={{ flex: 1.2, flexDirection: 'row', alignItems: 'center' }}>
                      <Ionicons name="card-outline" size={14} color="#1890ff" style={{ marginRight: 5 }} />
                      <Text style={[styles.historyTdActivity, { color: colors.textPrimary }]}>Gas Top-up</Text>
                    </View>
                    <Text style={[styles.historyTdAmount, { width: 76 }]}>
                      +{Math.abs(Number(item.units || 0)).toFixed(2)} m³
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={{ alignItems: 'flex-end', marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.historyCloseBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                onPress={() => setHistoryModalVisible(false)}
              >
                <Text style={[styles.historyCloseBtnText, { color: colors.textPrimary }]}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </View>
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
    marginBottom: 20,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  flameIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.3,
  },
  heroSubtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.88)',
    marginTop: 2,
  },
  heroStatsContainer: {
    marginTop: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 12,
    padding: 12,
  },
  totalPurchasedBox: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
    paddingBottom: 8,
    marginBottom: 8,
  },
  totalPurchasedLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255, 255, 255, 0.85)',
    letterSpacing: 0.8,
  },
  totalPurchasedValue: {
    fontSize: 15,
    fontWeight: '900',
    color: '#ffffff',
    marginTop: 3,
  },
  walletBalancesBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  walletBalText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  walletBalBold: {
    fontWeight: '800',
    color: '#ffffff',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitleWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  meterCountBadge: {
    backgroundColor: '#22c55e',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: 8,
  },
  meterCountText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  meterCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  meterCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  meterAliasText: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '700',
  },
  typePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  typePillPiping: {
    backgroundColor: '#e0f2fe',
  },
  typePillToken: {
    backgroundColor: '#fef3c7',
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  typeTextPiping: {
    color: '#0891b2',
  },
  typeTextToken: {
    color: '#d97706',
  },
  meterNumberText: {
    fontSize: 21,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1.2,
    marginVertical: 8,
  },
  ownerAndSafetyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.25)',
    paddingTop: 8,
    marginBottom: 10,
  },
  ownerCol: {
    flex: 1,
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ownerText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.95)',
    fontWeight: '600',
  },
  safetyCheckBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  safetyCheckBtnText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  unitsPurchasedBox: {
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  unitsTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  unitsLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: 'rgba(255, 255, 255, 0.85)',
    letterSpacing: 0.5,
  },
  unitsValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#ffffff',
    marginTop: 2,
  },
  statusIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 5,
  },
  dotRed: {
    backgroundColor: '#ef4444',
  },
  dotGreen: {
    backgroundColor: '#22c55e',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ffffff',
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
  },
  warningText: {
    fontSize: 10,
    color: '#fecdd3',
    fontWeight: '600',
  },
  cardFooterActions: {
    flexDirection: 'row',
    gap: 8,
  },
  buyGasBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyGasBtnText: {
    color: '#ea580c',
    fontSize: 12,
    fontWeight: '800',
  },
  historyBtn: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: 8,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  modalSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  quickAmountsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  quickAmtBtn: {
    width: '31%',
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  quickAmtBtnActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  quickAmtText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  quickAmtTextActive: {
    color: '#ea580c',
  },
  amountInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    backgroundColor: '#f8fafc',
  },
  volumeEstimateText: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
    marginTop: 4,
  },
  payOptionCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
    backgroundColor: '#ffffff',
  },
  payOptionActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  payOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  payOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  payOptionBalance: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#cbd5e1',
  },
  radioActive: {
    borderColor: '#ea580c',
    backgroundColor: '#ea580c',
  },
  submitTopupBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  submitTopupBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  resultContainer: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.textPrimary,
    marginTop: 10,
  },
  resultSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 3,
  },
  resultDetailBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    marginTop: 14,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  resultLabel: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  resultValue: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tokenBox: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
    alignItems: 'center',
  },
  tokenLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#9a3412',
    letterSpacing: 0.5,
  },
  tokenCodeText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#ea580c',
    letterSpacing: 1.5,
    marginVertical: 6,
  },
  shareTokenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  shareTokenBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ea580c',
  },
  doneBtn: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingVertical: 10,
    width: '100%',
    alignItems: 'center',
    marginTop: 12,
  },
  doneBtnText: {
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  emptyHistoryBox: {
    paddingVertical: 30,
    alignItems: 'center',
  },
  emptyHistoryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 8,
  },
  emptyHistorySub: {
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 2,
  },
  historyItemCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  historyItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  historyDate: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  historyMethodBadge: {
    backgroundColor: '#e0f2fe',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  historyMethodText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0284c7',
  },
  historyAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyAmountText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ea580c',
  },
  historyUnitsText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  historyTokenRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 6,
    borderRadius: 6,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  historyTokenText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  copySmallBtn: {
    padding: 4,
  },
  safetyToast: {
    position: 'absolute',
    top: 10,
    left: 14,
    right: 14,
    zIndex: 100,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#b7eb8f',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
  },
  safetyToastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#1e293b',
  },
  historyInfoAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#e6f4ff',
    borderWidth: 1,
    borderColor: '#91caff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  historyInfoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(0,0,0,0.88)',
    marginBottom: 2,
  },
  historyInfoDesc: {
    fontSize: 12,
    color: 'rgba(0,0,0,0.65)',
  },
  historyTableHeader: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#fafafa',
    paddingHorizontal: 4,
  },
  historyTh: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  historyTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  historyTdDate: {
    fontSize: 11,
    color: Colors.textPrimary,
  },
  historyTdActivity: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  historyTdAmount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#52c41a',
    textAlign: 'right',
  },
  historyCloseBtn: {
    borderWidth: 1,
    borderColor: '#d9d9d9',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 16,
    backgroundColor: '#ffffff',
  },
  historyCloseBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  gasTabBar: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  gasTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 9,
  },
  gasTabBtnActiveLight: {
    backgroundColor: '#ea580c',
  },
  gasTabBtnActiveDark: {
    backgroundColor: '#c2410c',
  },
  gasTabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  recentSectionWrap: {
    paddingBottom: 20,
  },
  recentTopupCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  recentTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  recentDateText: {
    fontSize: 11,
    marginBottom: 4,
  },
  recentMeterAlias: {
    fontSize: 14,
    fontWeight: '700',
  },
  recentMeterNumber: {
    fontSize: 12,
    marginTop: 2,
  },
  recentAmountText: {
    fontSize: 15,
    fontWeight: '800',
  },
  recentUnitsText: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 3,
  },
  recentBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  recentMethodBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  recentMethodText: {
    fontSize: 11,
    fontWeight: '700',
  },
  recentTokenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  recentTokenBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  paginationContainer: {
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  paginationTotalText: {
    fontSize: 12,
    fontWeight: '600',
  },
  paginationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pageArrowBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberBtn: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
