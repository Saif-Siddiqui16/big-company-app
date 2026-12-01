import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Share,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { rewardsService, gasService, profileService } from '../services/apiServices';

interface GasMeterItem {
  id: string | number;
  meterNumber: string;
  meter_number?: string;
  type?: string;
  meter_type?: string;
  model?: string;
}

interface RewardTransactionItem {
  id: string | number;
  type: string;
  points: number;
  description: string;
  created_at: string;
  meter_id?: string;
  order_amount?: number;
  order_id?: string;
}

export const RewardsScreen: React.FC = () => {
  const { isDark, colors } = useTheme();
  // Tabs: 'overview' | 'history' (matching the Web Portal)
  const [activeTab, setActiveTab] = useState<'overview' | 'history'>('overview');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Rewards State (Matching Web data schema)
  const [gasRewardBalance, setGasRewardBalance] = useState<number>(0);
  const [lifetimeGas, setLifetimeGas] = useState<number>(0);
  const [gasRewardWalletId, setGasRewardWalletId] = useState<string>('');
  const [referralCode, setReferralCode] = useState<string>('');
  const [history, setHistory] = useState<RewardTransactionItem[]>([]);
  const [registeredMeters, setRegisteredMeters] = useState<GasMeterItem[]>([]);

  // Send to Meter Modal State
  const [sendToMeterModalVisible, setSendToMeterModalVisible] = useState(false);
  const [sendMeterType, setSendMeterType] = useState<'LORA_NB' | 'GPRS'>('LORA_NB');
  const [sendMeterNumber, setSendMeterNumber] = useState('');
  const [sendAmount, setSendAmount] = useState('');
  const [sendPhone, setSendPhone] = useState('');

  // STS Token Dialog Modal State
  const [tokenModalVisible, setTokenModalVisible] = useState(false);
  const [generatedToken, setGeneratedToken] = useState('');
  const [tokenAmountSent, setTokenAmountSent] = useState('');
  const [tokenTargetMeter, setTokenTargetMeter] = useState('');

  // Share / Copy Link feedback
  const [copiedLink, setCopiedLink] = useState(false);

  const consumerWebLink = referralCode
    ? `https://big.co.rw/consumer?ref=${referralCode}`
    : 'https://big.co.rw/consumer';

  const fetchRewardsData = useCallback(async () => {
    try {
      // 1. Fetch Real Balance directly from /store/gas/rewards/balance
      try {
        const balanceRes = await rewardsService.getBalance();
        if (balanceRes.data?.success && balanceRes.data?.data) {
          const totalUnits = Number(balanceRes.data.data.total_units ?? 0);
          setGasRewardBalance(totalUnits);
          setLifetimeGas(totalUnits);
        } else if (balanceRes.data) {
          const totalUnits = Number(
            balanceRes.data.total_units ?? (balanceRes.data.points ? balanceRes.data.points * 0.01 : 0)
          );
          setGasRewardBalance(totalUnits);
          setLifetimeGas(totalUnits);
        }
      } catch (e) {
        console.warn('[RewardsScreen] Balance fetch error:', e);
      }

      // 2. Fetch User Profile to get exact Reward Wallet ID
      try {
        const profileRes = await profileService.getProfile();
        if (profileRes.data?.success && profileRes.data?.data) {
          const profileData = profileRes.data.data;
          const rId = profileData.gas_reward_wallet_id || profileData.phone || profileData.phone_number || '';
          if (rId) {
            setGasRewardWalletId(rId);
            setSendPhone((prev) => (prev ? prev : rId));
          }
        }
      } catch (e) {
        console.warn('[RewardsScreen] Profile fetch error:', e);
      }

      // 3. Fetch Referral Code
      try {
        const refRes = await rewardsService.getReferralCode();
        if (refRes.data?.success && refRes.data?.data?.referral_code) {
          setReferralCode(refRes.data.data.referral_code);
        } else if (refRes.data?.referral_code || refRes.data?.code) {
          setReferralCode(refRes.data.referral_code || refRes.data.code);
        }
      } catch (e) {
        console.warn('[RewardsScreen] Referral fetch error:', e);
      }

      // 4. Fetch History directly from /store/gas/rewards/history
      try {
        const histRes = await rewardsService.getHistory(50);
        if (histRes.data?.success && histRes.data?.data?.transactions) {
          const rawList = histRes.data.data.transactions;
          const mapped: RewardTransactionItem[] = rawList.map((item: any) => {
            let fType = item.type || 'earned';
            if (item.type === 'purchase_reward' || item.type === 'purchase') fType = 'purchase';
            if (item.type === 'sent' || item.type === 'redemption') fType = 'sent';
            return {
              id: item.id?.toString() || String(Math.random()),
              type: fType,
              points: item.points || 0,
              description: item.description || 'Gas reward',
              created_at: item.created_at || new Date().toISOString(),
              meter_id: item.meter_id,
              order_amount: item.order_amount,
              order_id: item.order_id,
            };
          });
          setHistory(mapped);
        } else if (Array.isArray(histRes.data?.transactions)) {
          setHistory(histRes.data.transactions);
        } else if (Array.isArray(histRes.data)) {
          setHistory(histRes.data);
        }
      } catch (e) {
        console.warn('[RewardsScreen] History fetch error:', e);
      }

      // 5. Fetch Registered Gas Meters for easy selection in modal
      try {
        const metersRes = await gasService.getGasMeters();
        const rawMeters = metersRes.data?.data || metersRes.data;
        if (Array.isArray(rawMeters)) {
          setRegisteredMeters(rawMeters);
          if (rawMeters.length > 0 && !sendMeterNumber) {
            const firstMeter = rawMeters[0];
            const num = firstMeter.meterNumber || firstMeter.meter_number || '';
            const mType = (firstMeter.type || firstMeter.meter_type || '').toUpperCase();
            if (num) setSendMeterNumber(num);
            if (mType.includes('GPRS')) setSendMeterType('GPRS');
            else setSendMeterType('LORA_NB');
          }
        }
      } catch (e) {
        console.warn('[RewardsScreen] Gas meters fetch error:', e);
      }
    } catch (err: any) {
      console.warn('[RewardsScreen] Overall fetch failed:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sendMeterNumber]);

  useEffect(() => {
    fetchRewardsData();
  }, [fetchRewardsData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchRewardsData();
  };

  const handleShareLink = async () => {
    try {
      await Share.share({
        title: 'Join Big Innovation Group Ltd',
        message: `Earn free cooking gas with every purchase at BIG stores! Use my link to join: ${consumerWebLink}`,
        url: consumerWebLink,
      });
    } catch (e) {
      console.log('Share dismissed or cancelled:', e);
    }
  };

  const handleCopyLink = () => {
    setCopiedLink(true);
    Alert.alert(
      'Link Ready to Share',
      `${consumerWebLink}\n\nShare this link with your friends and family to earn free gas rewards!`,
      [
        {
          text: 'Share Now',
          onPress: handleShareLink,
        },
        {
          text: 'OK',
          onPress: () => {
            setTimeout(() => setCopiedLink(false), 2000);
          },
        },
      ]
    );
  };

  const handleSendToMeterSubmit = async () => {
    const vol = parseFloat(sendAmount);

    if (isNaN(vol) || vol <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid gas amount.');
      return;
    }
    if (vol < 0.1) {
      Alert.alert('Minimum Transfer Amount', 'Minimum transfer amount is 0.1 M³.');
      return;
    }
    const decimals = vol.toString().split('.')[1];
    if (decimals && decimals.length > 1) {
      Alert.alert('Precision Error', 'Only one decimal precision is allowed (e.g. 0.1, 0.4 M³).');
      return;
    }
    if (vol > gasRewardBalance) {
      Alert.alert(
        'Insufficient Balance',
        `Transfer amount cannot exceed your available reward balance (${gasRewardBalance.toFixed(4)} M³).`
      );
      return;
    }
    if (!sendMeterNumber.trim()) {
      Alert.alert('Validation Error', 'Please enter a recipient meter number.');
      return;
    }
    if (!sendPhone.trim()) {
      Alert.alert('Validation Error', 'Please enter an SMS phone number to receive the confirmation.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await rewardsService.sendToMeter({
        meterId: sendMeterNumber.trim(),
        amount: vol,
        meterType: sendMeterType,
        phone: sendPhone.trim(),
      });

      if (res.data?.success) {
        const { token, amount, meterNumber } = res.data.data || {};
        setSendToMeterModalVisible(false);
        setSendAmount('');

        if (token) {
          setGeneratedToken(token);
          setTokenAmountSent(`${vol} M³`);
          setTokenTargetMeter(meterNumber || sendMeterNumber.trim());
          setTokenModalVisible(true);
        } else {
          Alert.alert(
            'Reward Sent Successfully!',
            res.data.message || `Successfully sent ${vol} M³ to Meter ${sendMeterNumber.trim()}.`
          );
        }

        // Refresh live data
        fetchRewardsData();
      } else {
        Alert.alert('Transfer Error', res.data?.error || 'Failed to send rewards to meter.');
      }
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        'Failed to send gas rewards to meter.';
      Alert.alert('Transfer Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return dateString;
      return date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateString;
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#6366f1']} />}
    >
      {/* 1. Header Hero Card (Spacious Mobile Layout - Zero Overlap) */}
      <LinearGradient colors={isDark ? ['#312e81', '#4c1d95', '#3730a3'] : ['#4f46e5', '#7c3aed', '#6366f1']} style={styles.heroCard}>
        {/* Top Header: Title & Subtitle */}
        <View style={styles.heroHeader}>
          <View style={styles.fireIconWrap}>
            <Ionicons name="flame" size={24} color="#fbbf24" />
          </View>
          <View style={styles.heroTitleWrap}>
            <Text style={styles.heroTitle}>Gas Rewards</Text>
            <Text style={styles.heroSubtitle}>Earn free gas with every purchase</Text>
          </View>
        </View>

        {/* Center Balance Display - Glass Showcase */}
        <View style={styles.balanceShowcaseBox}>
          <View style={styles.balanceInfoCol}>
            <Text style={styles.balanceLabel}>AVAILABLE GAS REWARDS</Text>
            <View style={styles.balanceValueRow}>
              <Text style={styles.balanceValue}>{gasRewardBalance.toFixed(4)}</Text>
              <Text style={styles.balanceUnitBadge}>M³</Text>
            </View>
            <Text style={styles.balanceSub}>Cubic Meters</Text>
          </View>
        </View>

        {/* Action & Reward ID Row */}
        <View style={styles.heroActionRow}>
          {/* Reward ID Pill */}
          <View style={styles.rewardIdPill}>
            <Text style={styles.rewardIdLabel}>Your Reward ID</Text>
            <Text style={styles.rewardIdValue}>{gasRewardWalletId || '...'}</Text>
          </View>

          {/* Send to Meter Button */}
          <TouchableOpacity
            style={[
              styles.sendToMeterBtn,
              isDark && { backgroundColor: colors.card, borderWidth: 1, borderColor: '#6366f1' },
              gasRewardBalance < 0.1 && styles.sendToMeterBtnDisabled,
            ]}
            activeOpacity={0.85}
            disabled={gasRewardBalance < 0.1}
            onPress={() => setSendToMeterModalVisible(true)}
          >
            <Ionicons name="paper-plane" size={14} color={isDark ? '#a5b4fc' : '#4f46e5'} style={{ marginRight: 6 }} />
            <Text style={[styles.sendToMeterBtnText, isDark && { color: '#e0e7ff' }]}>Send to Meter</Text>
          </TouchableOpacity>
        </View>

        {/* Hero Lifetime Footnote */}
        <View style={styles.heroFootDivider} />
        <Text style={styles.heroFootText}>
          Lifetime: {lifetimeGas.toFixed(4)} M³ earned
        </Text>
      </LinearGradient>

      {/* 2. Tabs Row: Overview vs History (Matching Web 1:1) */}
      <View style={[styles.tabBar, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'overview' && [styles.tabBtnActive, isDark && { backgroundColor: colors.inputBg }]]}
          onPress={() => setActiveTab('overview')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="gift-outline"
            size={16}
            color={activeTab === 'overview' ? '#4f46e5' : colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text style={[styles.tabBtnText, { color: colors.textSecondary }, activeTab === 'overview' && styles.tabBtnTextActive]}>
            Overview
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'history' && [styles.tabBtnActive, isDark && { backgroundColor: colors.inputBg }]]}
          onPress={() => setActiveTab('history')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="time-outline"
            size={16}
            color={activeTab === 'history' ? '#4f46e5' : colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text style={[styles.tabBtnText, { color: colors.textSecondary }, activeTab === 'history' && styles.tabBtnTextActive]}>
            History
          </Text>
        </TouchableOpacity>
      </View>

      {/* 3. TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <View style={styles.tabContentContainer}>
          {/* Section: How to Earn Gas Rewards */}
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>How to Earn Gas Rewards</Text>

            {/* Card 1: Shop and get free gas (Yellow Theme) */}
            <View style={[styles.howToEarnCard, isDark ? { backgroundColor: '#2a1c08', borderColor: '#78350f' } : { backgroundColor: '#fff7e6', borderColor: '#ffd591' }]}>
              <View style={[styles.howToIconBox, { backgroundColor: isDark ? '#451a03' : '#ffe7ba' }]}>
                <Ionicons name="cart-outline" size={24} color="#ff7300" />
              </View>
              <View style={styles.howToTextBox}>
                <Text style={[styles.howToTitle, { color: colors.textPrimary }]}>Shop and get free gas</Text>
                <Text style={[styles.howToSub, { color: colors.textSecondary }]}>Earn gas rewards as you shop with BIG stores</Text>
              </View>
              <Ionicons name="flame" size={20} color="#ff7300" />
            </View>

            {/* Card 2: Share your gas rewards with friends (Purple Theme) */}
            <View style={[styles.howToEarnCard, isDark ? { backgroundColor: '#241438', borderColor: '#581c87' } : { backgroundColor: '#f9f0ff', borderColor: '#d3adf7' }]}>
              <View style={[styles.howToIconBox, { backgroundColor: isDark ? '#3b0764' : '#efdbff' }]}>
                <Ionicons name="gift-outline" size={24} color={isDark ? '#c084fc' : '#722ed1'} />
              </View>
              <View style={styles.howToTextBox}>
                <Text style={[styles.howToTitle, { color: colors.textPrimary }]}>Share your gas rewards with your friends</Text>
                <Text style={[styles.howToSub, { color: colors.textSecondary }]}>
                  While shopping, enter your friend's Reward Wallet ID to share your purchase rewards with them
                </Text>
              </View>
              <Ionicons name="share-social-outline" size={20} color={isDark ? '#c084fc' : '#722ed1'} />
            </View>

            {/* Card 3: Share your experience with friends (Blue Theme) */}
            <View style={[styles.howToEarnCard, isDark ? { backgroundColor: colors.ussdBlue, borderColor: colors.ussdBorder } : { backgroundColor: '#e6f7ff', borderColor: '#91d5ff' }]}>
              <View style={[styles.howToIconBox, { backgroundColor: isDark ? '#1e3a5f' : '#bae7ff' }]}>
                <Ionicons name="chatbubble-ellipses-outline" size={24} color={isDark ? '#7dd3fc' : '#1890ff'} />
              </View>
              <View style={styles.howToTextBox}>
                <Text style={[styles.howToTitle, { color: colors.textPrimary }]}>Share your experience with friends</Text>
                <Text style={[styles.howToSub, { color: colors.textSecondary }]}>
                  Inform friends and family, this information should be known by all
                </Text>
              </View>
              <Ionicons name="people-outline" size={20} color={isDark ? '#7dd3fc' : '#1890ff'} />
            </View>

            {/* Card 4: Invite friends (Green Theme) */}
            <View style={[styles.howToEarnCard, isDark ? { backgroundColor: colors.primaryLight, borderColor: colors.primaryDark } : { backgroundColor: '#f6ffed', borderColor: '#b7eb8f' }]}>
              <View style={[styles.howToIconBox, { backgroundColor: isDark ? '#065f46' : '#d9f7be' }]}>
                <Ionicons name="person-add-outline" size={24} color={isDark ? '#34d399' : '#52c41a'} />
              </View>
              <View style={styles.howToTextBox}>
                <Text style={[styles.howToTitle, { color: colors.textPrimary }]}>Invite friends</Text>
                <Text style={[styles.howToSub, { color: colors.textSecondary }]}>Copy the link and share with friends to sign up</Text>
              </View>
              <Ionicons name="link-outline" size={20} color={isDark ? '#34d399' : '#52c41a'} />
            </View>
          </View>

          {/* Section: Share Big Innovation Group Ltd */}
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.shareHeaderRow}>
              <Ionicons name="share-social" size={18} color="#4f46e5" style={{ marginRight: 6 }} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Share Big Innovation Group Ltd</Text>
            </View>
            <Text style={[styles.sharePromptText, { color: colors.textSecondary }]}>
              Copy the link and share with friends and family to sign up!
            </Text>

            <View style={styles.shareInputContainer}>
              <View style={[styles.shareLinkBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <Text style={[styles.shareLinkText, { color: colors.textPrimary }]} numberOfLines={1} ellipsizeMode="middle">
                  {consumerWebLink}
                </Text>
              </View>

              <View style={styles.shareActionsRow}>
                <TouchableOpacity
                  style={[styles.shareActionBtn, styles.copyBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                  onPress={handleCopyLink}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={copiedLink ? 'checkmark-circle' : 'copy-outline'}
                    size={15}
                    color={colors.textSecondary}
                    style={{ marginRight: 4 }}
                  />
                  <Text style={[styles.copyBtnText, { color: colors.textPrimary }]}>{copiedLink ? 'Copied' : 'Copy'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.shareActionBtn, styles.nativeShareBtn, isDark && { backgroundColor: '#3730a3' }]}
                  onPress={handleShareLink}
                  activeOpacity={0.85}
                >
                  <Ionicons name="share-social-outline" size={15} color="#ffffff" style={{ marginRight: 4 }} />
                  <Text style={styles.nativeShareBtnText}>Share</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* 4. TAB 2: HISTORY */}
      {activeTab === 'history' && (
        <View style={styles.tabContentContainer}>
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.historyHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Reward Transactions</Text>
              <Text style={[styles.historyCountText, { color: colors.textSecondary }]}>{history.length} records</Text>
            </View>

            {loading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="small" color="#4f46e5" />
                <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading history...</Text>
              </View>
            ) : history.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="time-outline" size={48} color="#cbd5e1" />
                <Text style={[styles.emptyStateTitle, { color: colors.textPrimary }]}>No history yet</Text>
                <Text style={[styles.emptyStateSub, { color: colors.textSecondary }]}>
                  Start earning points by buying gas or referring friends!
                </Text>
              </View>
            ) : (
              history.map((tx, idx) => {
                const isEarned = (tx.points || 0) >= 0;
                const gasAmount = (Math.abs(tx.points || 0) * 0.01).toFixed(4);

                return (
                  <View key={tx.id || idx} style={[styles.historyItemCard, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <View style={styles.historyTopRow}>
                      <View style={styles.historyDateCol}>
                        <Text style={[styles.historyDate, { color: colors.textMuted }]}>{formatDate(tx.created_at)}</Text>
                        <Text style={[styles.historyDesc, { color: colors.textPrimary }]}>{tx.description}</Text>
                      </View>
                      <View style={styles.historyAmountCol}>
                        <Text
                          style={[
                            styles.historyGasAmount,
                            { color: isEarned ? '#16a34a' : '#dc2626' },
                          ]}
                        >
                          {isEarned ? '+' : '-'} {gasAmount} M³
                        </Text>
                      </View>
                    </View>

                    <View style={styles.historyDetailsRow}>
                      <View style={[styles.detailBadge, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Meter: </Text>
                        <Text style={[styles.detailVal, { color: colors.textPrimary }]}>{tx.meter_id || 'N/A'}</Text>
                      </View>

                      <View style={[styles.detailBadge, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Order: </Text>
                        <Text style={[styles.detailVal, { color: colors.textPrimary }]}>
                          {tx.order_amount ? `${Number(tx.order_amount).toLocaleString()} RWF` : 'N/A'}
                        </Text>
                      </View>

                      <View style={[styles.detailBadge, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Ref: </Text>
                        <Text style={[styles.detailVal, { color: colors.textPrimary }]}>{tx.order_id || 'N/A'}</Text>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </View>
      )}

      {/* 5. Modal: Send Gas Rewards to Meter */}
      <Modal visible={sendToMeterModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="paper-plane" size={18} color="#4f46e5" style={{ marginRight: 8 }} />
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Send Gas Rewards to Meter</Text>
              </View>
              <TouchableOpacity onPress={() => setSendToMeterModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              automaticallyAdjustKeyboardInsets={true}
              keyboardShouldPersistTaps="always"
              style={{ maxHeight: 480 }}
            >
              {/* Balance Alert Box */}
              <View style={[styles.balanceAlertBox, isDark && { backgroundColor: colors.ussdBlue, borderColor: colors.ussdBorder }]}>
                <Ionicons name="information-circle" size={18} color={isDark ? colors.ussdText : '#1890ff'} style={{ marginRight: 8 }} />
                <Text style={[styles.balanceAlertText, isDark && { color: '#e0f2fe' }]}>
                  Available Balance: <Text style={{ fontWeight: '700' }}>{gasRewardBalance.toFixed(4)} M³</Text>
                </Text>
              </View>

              {/* Meter Type Selector */}
              <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>Meter Type</Text>
              <View style={styles.meterTypeRow}>
                <TouchableOpacity
                  style={[
                    styles.meterTypeOption,
                    isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                    sendMeterType === 'LORA_NB' && [styles.meterTypeOptionActive, isDark && { backgroundColor: '#1e1b4b', borderColor: '#6366f1' }],
                  ]}
                  onPress={() => setSendMeterType('LORA_NB')}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="radio-button-on"
                    size={16}
                    color={sendMeterType === 'LORA_NB' ? '#4f46e5' : '#94a3b8'}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={[
                      styles.meterTypeText,
                      { color: colors.textPrimary },
                      sendMeterType === 'LORA_NB' && styles.meterTypeTextActive,
                    ]}
                  >
                    Zamuka Gas Meter (LORA)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.meterTypeOption,
                    isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                    sendMeterType === 'GPRS' && [styles.meterTypeOptionActive, isDark && { backgroundColor: '#1e1b4b', borderColor: '#6366f1' }],
                  ]}
                  onPress={() => setSendMeterType('GPRS')}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="radio-button-on"
                    size={16}
                    color={sendMeterType === 'GPRS' ? '#4f46e5' : '#94a3b8'}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={[
                      styles.meterTypeText,
                      { color: colors.textPrimary },
                      sendMeterType === 'GPRS' && styles.meterTypeTextActive,
                    ]}
                  >
                    Tekana Gas Meter (GPRS)
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Quick Select from Registered Meters (if any) */}
              {registeredMeters.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={[styles.quickSelectLabel, { color: colors.textSecondary }]}>Quick Select Registered Meter:</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.registeredChipsRow}>
                    {registeredMeters.map((m, idx) => {
                      const num = m.meterNumber || m.meter_number || '';
                      const isSelected = sendMeterNumber === num;
                      return (
                        <TouchableOpacity
                          key={m.id || idx}
                          style={[
                            styles.regMeterChip,
                            isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                            isSelected && [styles.regMeterChipActive, isDark && { backgroundColor: '#1e1b4b', borderColor: '#6366f1' }],
                          ]}
                          onPress={() => {
                            setSendMeterNumber(num);
                            const mType = (m.type || m.meter_type || '').toUpperCase();
                            if (mType.includes('GPRS')) setSendMeterType('GPRS');
                            else setSendMeterType('LORA_NB');
                          }}
                        >
                          <Ionicons
                            name="speedometer-outline"
                            size={14}
                            color={isSelected ? '#4f46e5' : colors.textSecondary}
                            style={{ marginRight: 4 }}
                          />
                          <Text style={[styles.regMeterChipText, { color: colors.textPrimary }, isSelected && styles.regMeterChipTextActive]}>
                            {num}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {/* Recipient Meter Number */}
              <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>Recipient Meter Number</Text>
              <View style={[styles.textInputWrap, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <Ionicons name="flame-outline" size={18} color="#94a3b8" style={{ marginRight: 8 }} />
                <TextInput
                  style={[styles.textInput, { color: colors.textPrimary }]}
                  placeholder="e.g. 20240001 or MTR-1002"
                  placeholderTextColor="#94a3b8"
                  value={sendMeterNumber}
                  onChangeText={setSendMeterNumber}
                />
              </View>

              {/* Amount in M³ */}
              <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>Amount (M³)</Text>
              <View style={[styles.textInputWrap, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <Ionicons name="speedometer-outline" size={18} color="#94a3b8" style={{ marginRight: 8 }} />
                <TextInput
                  style={[styles.textInput, { color: colors.textPrimary }]}
                  placeholder="0.1 (Step: 0.1, Min: 0.1 M³)"
                  placeholderTextColor="#94a3b8"
                  keyboardType="decimal-pad"
                  value={sendAmount}
                  onChangeText={setSendAmount}
                />
              </View>
              <Text style={[styles.inputHelperText, { color: colors.textMuted }]}>
                Minimum transfer is 0.1 M³ with 1 decimal precision (e.g. 0.1, 0.4 M³).
              </Text>

              {/* SMS Phone Number */}
              <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>SMS Phone Number</Text>
              <View style={[styles.textInputWrap, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <Ionicons name="call-outline" size={18} color="#94a3b8" style={{ marginRight: 8 }} />
                <TextInput
                  style={[styles.textInput, { color: colors.textPrimary }]}
                  placeholder="e.g. 0788799997 or +250..."
                  placeholderTextColor="#94a3b8"
                  keyboardType="phone-pad"
                  value={sendPhone}
                  onChangeText={setSendPhone}
                />
              </View>

              {/* Submit Button */}
              <TouchableOpacity
                style={[styles.modalSubmitBtn, isDark && { backgroundColor: '#3730a3' }, submitting && { opacity: 0.6 }]}
                onPress={handleSendToMeterSubmit}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Send Now</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* 6. Modal: STS Token Dialog */}
      <Modal visible={tokenModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.tokenCard}>
            <View style={styles.tokenCheckIconBox}>
              <Ionicons name="checkmark-circle" size={48} color="#16a34a" />
            </View>
            <Text style={styles.tokenTitle}>Reward Sent Successfully!</Text>
            <Text style={styles.tokenSub}>
              Successfully sent <Text style={{ fontWeight: '700' }}>{tokenAmountSent}</Text> to Meter{' '}
              <Text style={{ fontWeight: '700' }}>{tokenTargetMeter}</Text>.
            </Text>

            <View style={styles.stsCodeBox}>
              <Text style={styles.stsCodeLabel}>STS TOKEN</Text>
              <Text style={styles.stsCodeValue}>{generatedToken}</Text>
              <Text style={styles.stsCodeSub}>Enter this code into your gas meter keypad</Text>
            </View>

            <TouchableOpacity
              style={styles.tokenShareBtn}
              onPress={() => {
                Share.share({
                  title: 'BIG Gas STS Token',
                  message: `Your BIG Gas STS Token for meter ${tokenTargetMeter} is: ${generatedToken}\nEnter this 20-digit code into your gas meter keypad.`,
                });
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="share-social-outline" size={16} color="#ffffff" style={{ marginRight: 6 }} />
              <Text style={styles.tokenShareBtnText}>Share Token</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.tokenDoneBtn}
              onPress={() => setTokenModalVisible(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.tokenDoneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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

  // 1. Hero Card
  heroCard: {
    padding: 18,
    borderRadius: 18,
    marginBottom: 16,
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  fireIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroTitleWrap: {
    marginLeft: 10,
    flex: 1,
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    marginTop: 2,
  },
  balanceShowcaseBox: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  balanceInfoCol: {
    alignItems: 'center',
  },
  balanceLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  balanceValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  balanceValue: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  balanceUnitBadge: {
    color: '#fef08a',
    fontSize: 18,
    fontWeight: '800',
    marginLeft: 6,
  },
  balanceSub: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    marginTop: 2,
  },
  heroActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  rewardIdPill: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.18)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  rewardIdLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  rewardIdValue: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  sendToMeterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  sendToMeterBtnDisabled: {
    opacity: 0.5,
  },
  sendToMeterBtnText: {
    color: '#4f46e5',
    fontSize: 13,
    fontWeight: '700',
  },
  heroFootDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginTop: 14,
    marginBottom: 8,
  },
  heroFootText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
  },

  // 2. Tabs Row
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#eef2ff',
  },
  tabBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
  },
  tabBtnTextActive: {
    color: '#4f46e5',
  },

  // 3. Tab Content
  tabContentContainer: {
    gap: 16,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },

  // How to Earn Cards
  howToEarnCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  howToIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  howToTextBox: {
    flex: 1,
    marginHorizontal: 12,
  },
  howToTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 2,
  },
  howToSub: {
    fontSize: 11,
    color: '#64748b',
    lineHeight: 15,
  },

  // Share Big Innovation Group Ltd
  shareHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sharePromptText: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 12,
  },
  shareInputContainer: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    padding: 8,
  },
  shareLinkBox: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  shareLinkText: {
    fontFamily: 'monospace',
    fontSize: 12,
    color: '#334155',
  },
  shareActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shareActionBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 8,
  },
  copyBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  copyBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  nativeShareBtn: {
    backgroundColor: '#4f46e5',
  },
  nativeShareBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },

  // History Tab
  historyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  historyCountText: {
    fontSize: 12,
    color: '#64748b',
  },
  loadingWrap: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 8,
    fontSize: 12,
    color: '#64748b',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  emptyStateTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
    marginTop: 10,
  },
  emptyStateSub: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
  },
  historyItemCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  historyDateCol: {
    flex: 1,
    paddingRight: 8,
  },
  historyDate: {
    fontSize: 11,
    color: '#64748b',
  },
  historyDesc: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1e293b',
    marginTop: 2,
  },
  historyAmountCol: {
    alignItems: 'flex-end',
  },
  historyGasAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  historyDetailsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
  },
  detailBadge: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  detailLabel: {
    fontSize: 11,
    color: '#64748b',
  },
  detailVal: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1e293b',
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  balanceAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e6f7ff',
    borderWidth: 1,
    borderColor: '#91d5ff',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  balanceAlertText: {
    fontSize: 13,
    color: '#096dd9',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 6,
    marginTop: 4,
  },
  meterTypeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  meterTypeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  meterTypeOptionActive: {
    borderColor: '#4f46e5',
    backgroundColor: '#eef2ff',
  },
  meterTypeText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
  },
  meterTypeTextActive: {
    color: '#4f46e5',
    fontWeight: '700',
  },
  quickSelectLabel: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 4,
    fontWeight: '600',
  },
  registeredChipsRow: {
    flexDirection: 'row',
  },
  regMeterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#f1f5f9',
    borderRadius: 14,
    marginRight: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  regMeterChipActive: {
    backgroundColor: '#eef2ff',
    borderColor: '#4f46e5',
  },
  regMeterChipText: {
    fontSize: 11,
    color: '#475569',
  },
  regMeterChipTextActive: {
    color: '#4f46e5',
    fontWeight: '700',
  },
  textInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    height: 44,
    marginBottom: 4,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
  },
  inputHelperText: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 10,
    marginTop: 2,
  },
  modalSubmitBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  modalSubmitBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },

  // STS Token Dialog
  tokenCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
  },
  tokenCheckIconBox: {
    marginBottom: 8,
  },
  tokenTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  tokenSub: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 16,
  },
  stsCodeBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  stsCodeLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 6,
  },
  stsCodeValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1890ff',
    letterSpacing: 2,
    marginBottom: 4,
  },
  stsCodeSub: {
    fontSize: 11,
    color: '#94a3b8',
  },
  tokenShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4f46e5',
    borderRadius: 8,
    width: '100%',
    paddingVertical: 12,
    marginBottom: 8,
  },
  tokenShareBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  tokenDoneBtn: {
    paddingVertical: 10,
    width: '100%',
    alignItems: 'center',
  },
  tokenDoneBtnText: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: '600',
  },
});
