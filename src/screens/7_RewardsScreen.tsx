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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../theme/colors';
import { rewardsService, walletService } from '../services/apiServices';

export const RewardsScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'history' | 'leaderboard'>('overview');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Modals
  const [sendToMeterModalVisible, setSendToMeterModalVisible] = useState(false);
  const [redeemModalVisible, setRedeemModalVisible] = useState(false);

  // Rewards State
  const [gasRewardBalance, setGasRewardBalance] = useState<number>(0);
  const [lifetimePoints, setLifetimePoints] = useState<number>(0);
  const [gasRewardWalletId, setGasRewardWalletId] = useState<string>('');
  const [referralCode, setReferralCode] = useState<string>('');

  // Modal Inputs
  const [sendVolume, setSendVolume] = useState('');
  const [sendMeterNumber, setSendMeterNumber] = useState('');
  const [redeemPoints, setRedeemPoints] = useState('');
  const [inputFriendCode, setInputFriendCode] = useState('');

  // Live Lists
  const [history, setHistory] = useState<any[]>([]);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);

  const fetchRewardsData = useCallback(async () => {
    try {
      // 1. Rewards Balance
      const balanceRes = await rewardsService.getBalance();
      if (balanceRes.data) {
        const bal = balanceRes.data.balance ?? balanceRes.data.gasRewardBalance ?? balanceRes.data.gas_reward_volume;
        if (bal !== undefined) setGasRewardBalance(Number(bal));
        const lifetime = balanceRes.data.lifetime ?? balanceRes.data.lifetimePoints ?? balanceRes.data.total_gas_earned;
        if (lifetime !== undefined) setLifetimePoints(Number(lifetime));
        if (balanceRes.data.walletId || balanceRes.data.gasRewardWalletId || balanceRes.data.phone) {
          setGasRewardWalletId(balanceRes.data.walletId || balanceRes.data.gasRewardWalletId || balanceRes.data.phone);
        }
      }

      // 2. Referral Code
      const refRes = await rewardsService.getReferralCode();
      if (refRes.data) {
        const code = refRes.data.code || refRes.data.referral_code || refRes.data.referralCode;
        if (code) setReferralCode(code);
      }

      // 3. History
      const histRes = await rewardsService.getHistory(30);
      if (histRes.data) {
        const list = Array.isArray(histRes.data) ? histRes.data : histRes.data.history || histRes.data.rows || [];
        setHistory(list);
      }

      // 4. Leaderboard
      const leadRes = await rewardsService.getLeaderboard('all');
      if (leadRes.data) {
        const list = Array.isArray(leadRes.data) ? leadRes.data : leadRes.data.leaderboard || [];
        setLeaderboard(list);
      }
    } catch (err: any) {
      console.warn('[RewardsScreen] Failed to fetch rewards data:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchRewardsData();
  }, [fetchRewardsData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchRewardsData();
  };

  const handleShareReferral = async () => {
    try {
      await Share.share({
        message: `Join BIG Innovation Group and earn 12% free cooking gas on every supermarket purchase! Use my referral code: ${referralCode} when registering: https://big.co.rw`,
      });
    } catch (e) {
      console.log(e);
    }
  };

  const handleSendToMeterSubmit = async () => {
    const vol = Number(sendVolume);
    if (vol > gasRewardBalance || vol <= 0) {
      Alert.alert('Invalid Volume', 'Volume cannot exceed your available reward balance.');
      return;
    }
    if (!sendMeterNumber.trim()) {
      Alert.alert('Validation Error', 'Please enter a target meter number.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await rewardsService.sendToMeter({
        meterId: sendMeterNumber.trim(),
        amount: vol,
        meterType: 'TOKEN',
        phone: gasRewardWalletId,
      });

      const tokenReceived = res.data?.data?.token || res.data?.token;
      if (tokenReceived) {
        Alert.alert(
          'Free Gas Token Generated!',
          `STS Token:\n${tokenReceived}\n\nEnter this code into your meter keypad.`
        );
      } else {
        Alert.alert(
          'Gas Sent Successfully',
          res.data?.message || `A free gas STS token for ${vol} M³ has been sent via SMS to ${gasRewardWalletId}.`
        );
      }
      setSendToMeterModalVisible(false);
      fetchRewardsData();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to send gas to meter.';
      Alert.alert('Request Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeemSubmit = async () => {
    const pts = Number(redeemPoints);
    if (pts > gasRewardBalance || pts <= 0) {
      Alert.alert('Invalid Points', 'Points cannot exceed your available reward balance.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await rewardsService.redeemRewards(pts);
      Alert.alert(
        'Redeemed to Wallet!',
        res.data?.message || `Successfully converted ${pts} M³ into cash inside your Dashboard Wallet.`
      );
      setRedeemModalVisible(false);
      fetchRewardsData();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to redeem reward points.';
      Alert.alert('Redeem Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyFriendCode = async () => {
    if (!inputFriendCode.trim()) {
      Alert.alert('Validation Error', 'Please enter a friend referral code.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await rewardsService.applyReferralCode(inputFriendCode.trim());
      Alert.alert('Referral Applied!', res.data?.message || 'Referral bonus applied successfully!');
      setInputFriendCode('');
      fetchRewardsData();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to apply referral code.';
      Alert.alert('Referral Error', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[Colors.primary]} />}
    >
      {/* Rewards Hero Banner (Green Gradient) */}
      <LinearGradient colors={['#10b981', '#047857']} style={styles.heroCard}>
        <View style={styles.heroHeaderRow}>
          <Text style={styles.heroSub}>Available Gas Rewards Balance</Text>
          <View style={styles.verifiedIdChip}>
            <Ionicons name="call-outline" size={12} color="#ffffff" style={{ marginRight: 3 }} />
            <Text style={styles.verifiedIdText}>ID: {gasRewardWalletId}</Text>
          </View>
        </View>

        <Text style={styles.heroPointsValue}>{Number(gasRewardBalance).toFixed(2)} M³</Text>
        <Text style={styles.heroFoot}>Lifetime Accumulated: {Number(lifetimePoints).toFixed(2)} M³ Free Gas</Text>

        <View style={styles.heroActionsRow}>
          <TouchableOpacity style={styles.heroActionBtn} activeOpacity={0.8} onPress={() => setSendToMeterModalVisible(true)}>
            <Ionicons name="send" size={14} color="#059669" style={{ marginRight: 4 }} />
            <Text style={styles.heroActionBtnText}>Send Gas to Meter</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.heroActionBtn, { backgroundColor: 'rgba(255,255,255,0.22)' }]}
            activeOpacity={0.8}
            onPress={() => setRedeemModalVisible(true)}
          >
            <Ionicons name="cash-outline" size={14} color="#ffffff" style={{ marginRight: 4 }} />
            <Text style={[styles.heroActionBtnText, { color: '#ffffff' }]}>Redeem to Cash</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* 3 Tabs Row */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'overview' && styles.tabBtnActive]}
          onPress={() => setActiveTab('overview')}
        >
          <Text style={[styles.tabBtnText, activeTab === 'overview' && styles.tabBtnTextActive]}>
            Overview & Referral
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
          onPress={() => setActiveTab('history')}
        >
          <Text style={[styles.tabBtnText, activeTab === 'history' && styles.tabBtnTextActive]}>
            Rewards History
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'leaderboard' && styles.tabBtnActive]}
          onPress={() => setActiveTab('leaderboard')}
        >
          <Text style={[styles.tabBtnText, activeTab === 'leaderboard' && styles.tabBtnTextActive]}>
            Leaderboard
          </Text>
        </TouchableOpacity>
      </View>

      {/* TAB 1: OVERVIEW & REFERRAL */}
      {activeTab === 'overview' && (
        <View>
          {/* 12% Gas Feature Highlight Box */}
          <View style={styles.promoCard}>
            <View style={styles.promoIconBox}>
              <Ionicons name="gift" size={24} color="#ffffff" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.promoTitle}>12% Gas on Every Grocery Order</Text>
              <Text style={styles.promoDesc}>
                Whenever you purchase food and supplies from your linked retailer, 12% of the sales profit is
                credited to your free cooking gas balance!
              </Text>
            </View>
          </View>

          {/* Referral Card */}
          <View style={styles.referralCard}>
            <Text style={styles.referralCardTitle}>Invite Friends & Earn Free Gas</Text>
            <Text style={styles.referralCardSub}>
              Share your referral code. When your friend joins and places their first order, both of you earn 3.5 M³
              bonus cooking gas.
            </Text>

            <View style={styles.codeShareBox}>
              <Text style={styles.referralCodeText}>{referralCode}</Text>
              <TouchableOpacity style={styles.shareBtn} onPress={handleShareReferral}>
                <Ionicons name="share-social-outline" size={16} color="#ffffff" style={{ marginRight: 4 }} />
                <Text style={styles.shareBtnText}>Share</Text>
              </TouchableOpacity>
            </View>

            {/* Friend Code Input */}
            <View style={styles.applyFriendBox}>
              <Text style={styles.applyFriendTitle}>Have a friend's referral code?</Text>
              <View style={styles.applyInputRow}>
                <TextInput
                  style={styles.friendInput}
                  placeholder="e.g. REF-JEAN-88"
                  value={inputFriendCode}
                  onChangeText={setInputFriendCode}
                  autoCapitalize="characters"
                />
                <TouchableOpacity
                  style={[styles.applyBtn, submitting && { opacity: 0.6 }]}
                  onPress={handleApplyFriendCode}
                  disabled={submitting}
                >
                  <Text style={styles.applyBtnText}>Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* TAB 2: REWARDS HISTORY */}
      {activeTab === 'history' && (
        <View style={styles.cardBox}>
          {loading ? (
            <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 24 }} />
          ) : history.length === 0 ? (
            <Text style={{ padding: 24, textAlign: 'center', color: Colors.textMuted }}>No reward events yet.</Text>
          ) : (
            history.map((item, idx) => {
              const dateStr = item.created_at ? new Date(item.created_at).toLocaleDateString() : item.date || 'Recent';
              const units = item.units || (item.points ? `+${item.points} M³` : '+2.04 M³');
              const isEarned = units.startsWith('+');

              return (
                <View key={item.id || idx} style={styles.historyRow}>
                  <View style={[styles.histIconBox, isEarned ? styles.histEarnedBg : styles.histSpentBg]}>
                    <Ionicons
                      name={isEarned ? 'add' : 'remove'}
                      size={16}
                      color={isEarned ? '#059669' : '#ef4444'}
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.histDesc}>{item.description || item.desc || 'Order Gas Reward'}</Text>
                    <Text style={styles.histDateText}>{dateStr} • {item.amount || '12% Margin'}</Text>
                  </View>
                  <Text style={[styles.histUnitsText, isEarned ? styles.histUnitsGreen : styles.histUnitsRed]}>
                    {units}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      )}

      {/* TAB 3: LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <View style={styles.cardBox}>
          <Text style={styles.leaderboardTitle}>Top Gas Savers this Month</Text>
          {loading ? (
            <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 24 }} />
          ) : (
            (leaderboard.length > 0
              ? leaderboard
              : [
                  { rank: 1, name: 'Jean Paul M.', points: '142.5 M³', crown: '#eab308' },
                  { rank: 2, name: 'Suleyiman C. (You)', points: `${gasRewardBalance.toFixed(1)} M³`, crown: '#94a3b8' },
                  { rank: 3, name: 'Alice Mukamana', points: '68.0 M³', crown: '#ca8a04' },
                  { rank: 4, name: 'Emmanuel N.', points: '54.2 M³' },
                  { rank: 5, name: 'Claudine U.', points: '49.8 M³' },
                ]
            ).map((user, idx) => (
              <View key={idx} style={styles.leaderboardRow}>
                <View style={styles.rankBadge}>
                  {user.crown ? (
                    <Ionicons name="trophy" size={16} color={user.crown} />
                  ) : (
                    <Text style={styles.rankText}>#{user.rank || idx + 1}</Text>
                  )}
                </View>
                <Text style={styles.leadName}>{user.name || user.full_name || 'Consumer'}</Text>
                <Text style={styles.leadPoints}>{user.points || user.reward_volume || '---'}</Text>
              </View>
            ))
          )}
        </View>
      )}

      {/* Send Gas to Meter Modal */}
      <Modal visible={sendToMeterModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Send Gas to Meter</Text>
              <TouchableOpacity onPress={() => setSendToMeterModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Available Balance: {gasRewardBalance.toFixed(2)} M³</Text>
            <Text style={styles.inputLabel}>Volume to Send (M³):</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="decimal-pad"
              value={sendVolume}
              onChangeText={setSendVolume}
            />

            <Text style={styles.inputLabel}>Target Meter Number:</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="number-pad"
              value={sendMeterNumber}
              onChangeText={setSendMeterNumber}
            />

            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleSendToMeterSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Generate Free Token</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Redeem to Cash Modal */}
      <Modal visible={redeemModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Redeem Gas to Wallet Cash</Text>
              <TouchableOpacity onPress={() => setRedeemModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Points / Volume to Convert (M³):</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="decimal-pad"
              value={redeemPoints}
              onChangeText={setRedeemPoints}
            />
            <Text style={{ fontSize: 12, color: Colors.textMuted, marginBottom: 14 }}>
              Cash value: {(Number(redeemPoints) * 1500).toLocaleString()} RWF (1 M³ = 1,500 RWF)
            </Text>

            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleRedeemSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Redeem into Dashboard Wallet</Text>
              )}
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
  heroCard: {
    padding: 22,
    borderRadius: 18,
    marginBottom: 16,
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
  },
  verifiedIdChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  verifiedIdText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  heroPointsValue: {
    color: '#ffffff',
    fontSize: 36,
    fontWeight: '900',
    marginVertical: 10,
  },
  heroFoot: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    marginBottom: 18,
  },
  heroActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heroActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    borderRadius: 8,
  },
  heroActionBtnText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '800',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 10,
    padding: 3,
    marginBottom: 16,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#ffffff',
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  tabBtnTextActive: {
    color: Colors.textPrimary,
    fontWeight: '800',
  },
  promoCard: {
    flexDirection: 'row',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  promoIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#065f46',
  },
  promoDesc: {
    fontSize: 12,
    color: '#047857',
    marginTop: 4,
    lineHeight: 18,
  },
  referralCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  referralCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  referralCardSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 18,
  },
  codeShareBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 8,
    marginBottom: 16,
  },
  referralCodeText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 1,
    marginLeft: 8,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 6,
  },
  shareBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  applyFriendBox: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: 14,
  },
  applyFriendTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  applyInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  friendInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#f8fafc',
  },
  applyBtn: {
    backgroundColor: Colors.textPrimary,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  cardBox: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  histIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histEarnedBg: {
    backgroundColor: '#ecfdf5',
  },
  histSpentBg: {
    backgroundColor: '#fef2f2',
  },
  histDesc: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  histDateText: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  histUnitsText: {
    fontSize: 13,
    fontWeight: '800',
  },
  histUnitsGreen: {
    color: '#059669',
  },
  histUnitsRed: {
    color: '#ef4444',
  },
  leaderboardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  leaderboardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  rankBadge: {
    width: 28,
    alignItems: 'center',
  },
  rankText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textMuted,
  },
  leadName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginLeft: 10,
  },
  leadPoints: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    marginBottom: 12,
    backgroundColor: '#f8fafc',
  },
  submitModalBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 6,
  },
  submitModalBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
