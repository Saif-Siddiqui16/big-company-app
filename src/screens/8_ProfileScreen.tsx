import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Platform,
  KeyboardAvoidingView,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { profileService, authService } from '../services/apiServices';

interface LinkedRetailerItem {
  id: string | number;
  shopName?: string;
  name?: string;
  phone?: string;
  address?: string;
  location?: string;
}

interface ActivityItem {
  action: string;
  time: string;
  type: string;
  created_at?: string;
}

interface ProfileScreenProps {
  onLogout?: () => void;
  onNavigateToDiscover?: () => void;
  onNavigateToShop?: (retailerId?: string | number) => void;
  onNavigateToWallet?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  onLogout,
  onNavigateToDiscover,
  onNavigateToShop,
  onNavigateToWallet,
}) => {
  const { isDark, colors, setDarkTheme } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);
  // Mobile-first 3 Tabs: 'account' | 'activity' | 'settings'
  const [activeTab, setActiveTab] = useState<'account' | 'activity' | 'settings'>('account');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // User Profile State
  const [fullName, setFullName] = useState('Consumer');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [isVerified, setIsVerified] = useState(true);
  const [membershipType, setMembershipType] = useState('standard');
  const [linkedRetailers, setLinkedRetailers] = useState<LinkedRetailerItem[]>([]);

  // Live Stats State (Matching Web: 696 Orders, 352,942 RWF, 2.9619 M³)
  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [gasRewards, setGasRewards] = useState<number>(0);

  // Live Recent Activity List
  const [activities, setActivities] = useState<ActivityItem[]>([]);

  // Preferences Toggles
  const [pushNotif, setPushNotif] = useState(true);
  const [emailNotif, setEmailNotif] = useState(true);
  const [smsNotif, setSmsNotif] = useState(true);

  // Modals
  const [editProfileModalVisible, setEditProfileModalVisible] = useState(false);
  const [editAddressModalVisible, setEditAddressModalVisible] = useState(false);
  const [changePinModalVisible, setChangePinModalVisible] = useState(false);

  // Form Inputs
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAddressVal, setEditAddressVal] = useState('');
  const [editLandmarkVal, setEditLandmarkVal] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const fetchProfileData = useCallback(async () => {
    try {
      // 1. Fetch Customer Profile (Personal info & linked retailers)
      try {
        const pRes = await profileService.getProfile();
        if (pRes.data?.success && pRes.data?.data) {
          const p = pRes.data.data;
          const name = p.full_name || p.name || 'Consumer';
          setFullName(name);
          setPhone(p.phone || '');
          setEmail(p.email || '');
          setAddress(p.address || '');
          setLandmark(p.landmark || '');
          setIsVerified(Boolean(p.is_verified ?? true));
          setMembershipType(p.membership_type || 'standard');
          if (Array.isArray(p.linkedRetailers) && p.linkedRetailers.length > 0) {
            setLinkedRetailers(p.linkedRetailers);
          }

          setEditName(name);
          setEditPhone(p.phone || '');
          setEditEmail(p.email || '');
          setEditAddressVal(p.address || '');
          setEditLandmarkVal(p.landmark || '');
        }
      } catch (e) {
        console.warn('[ProfileScreen] Profile fetch error:', e);
      }

      // 2. Fetch Live Stats (Total Orders, Wallet Balance, Gas Rewards)
      try {
        const sRes = await profileService.getStats();
        if (sRes.data?.success && sRes.data?.data) {
          const s = sRes.data.data;
          setTotalOrders(Number(s.total_orders ?? 0));
          setWalletBalance(Number(s.wallet_balance ?? 0));
          setGasRewards(Number(s.gas_rewards ?? 0));
        } else if (sRes.data) {
          const s = sRes.data.data || sRes.data;
          setTotalOrders(Number(s.total_orders ?? 0));
          setWalletBalance(Number(s.wallet_balance ?? s.total_balance ?? 0));
          setGasRewards(Number(s.gas_rewards ?? s.free_gas_earned ?? 0));
        }
      } catch (e) {
        console.warn('[ProfileScreen] Stats fetch error:', e);
      }

      // 3. Fetch Live Recent Activity List
      try {
        const actRes = await profileService.getActivity();
        if (actRes.data?.success && Array.isArray(actRes.data?.data)) {
          setActivities(actRes.data.data);
        } else if (Array.isArray(actRes.data)) {
          setActivities(actRes.data);
        }
      } catch (e) {
        console.warn('[ProfileScreen] Activity fetch error:', e);
      }

      // 4. Fetch Notification Preferences
      try {
        const prefRes = await profileService.getPreferences();
        if (prefRes.data?.success && prefRes.data?.data) {
          const pref = prefRes.data.data;
          setPushNotif(Boolean(pref.push_notifications ?? true));
          setEmailNotif(Boolean(pref.email_notifications ?? true));
          setSmsNotif(Boolean(pref.sms_notifications ?? false));
        }
      } catch (e) {
        console.warn('[ProfileScreen] Preferences fetch error:', e);
      }
    } catch (err: any) {
      console.warn('[ProfileScreen] Overall fetch failed:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchProfileData();
  }, [fetchProfileData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchProfileData();
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Validation Error', 'Full name is required.');
      return;
    }

    try {
      setSubmitting(true);
      const trimmedPhone = editPhone.trim();
      const trimmedEmail = editEmail.trim().toLowerCase();
      await profileService.updateProfile({
        full_name: editName.trim(),
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        address: editAddressVal.trim(),
        landmark: editLandmarkVal.trim(),
      });
      setFullName(editName.trim());
      if (trimmedPhone) setPhone(trimmedPhone);
      if (trimmedEmail) setEmail(trimmedEmail);
      setAddress(editAddressVal.trim());
      setLandmark(editLandmarkVal.trim());
      setEditProfileModalVisible(false);
      Alert.alert('Profile Updated', 'Your profile details have been saved.');
      fetchProfileData();
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || 'Failed to update profile.';
      Alert.alert('Update Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAddress = async () => {
    try {
      setSubmitting(true);
      await profileService.updateProfile({
        address: editAddressVal.trim(),
        landmark: editLandmarkVal.trim(),
      });
      setAddress(editAddressVal.trim());
      setLandmark(editLandmarkVal.trim());
      setEditAddressModalVisible(false);
      Alert.alert('Address Updated', 'Your delivery address and landmark have been updated.');
      fetchProfileData();
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || 'Failed to update address.';
      Alert.alert('Update Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePin = async () => {
    if (newPin.length !== 4) {
      Alert.alert('Invalid PIN', 'PIN must be exactly 4 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      Alert.alert('PIN Mismatch', 'New PIN and Confirm PIN do not match.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authService.updatePin(newPin);
      setChangePinModalVisible(false);
      setNewPin('');
      setConfirmPin('');
      Alert.alert('Security PIN Updated', res.data?.message || 'Your 4-digit security PIN has been updated.');
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || 'Failed to update security PIN.';
      Alert.alert('PIN Update Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePreference = async (key: 'push' | 'email' | 'sms', value: boolean) => {
    const updated = {
      push_notifications: key === 'push' ? value : pushNotif,
      email_notifications: key === 'email' ? value : emailNotif,
      sms_notifications: key === 'sms' ? value : smsNotif,
    };

    if (key === 'push') setPushNotif(value);
    if (key === 'email') setEmailNotif(value);
    if (key === 'sms') setSmsNotif(value);

    try {
      await profileService.updatePreferences(updated);
    } catch (e) {
      console.warn('Failed to save preference switch:', e);
    }
  };

  const handleLogoutPress = () => {
    setLogoutConfirmVisible(true);
  };

  const confirmLogout = async () => {
    setLogoutConfirmVisible(false);
    try {
      await authService.logout();
    } catch (e) {}
    if (onLogout) onLogout();
  };

  const userInitial = (fullName || 'C').charAt(0).toUpperCase();
  const primaryRetailer = linkedRetailers[0];

  const getActivityIconAndColor = (type: string, action: string) => {
    const t = (type || '').toLowerCase();
    const a = (action || '').toLowerCase();

    if (t.includes('recharge') || a.includes('recharge') || a.includes('gas')) {
      return { icon: 'flash' as const, color: '#f59e0b', bg: '#fffbeb', badge: 'Recharge' };
    }
    if (t.includes('wallet') || a.includes('wallet') || a.includes('pos') || a.includes('nfc')) {
      return { icon: 'card' as const, color: '#10b981', bg: '#ecfdf5', badge: 'Wallet' };
    }
    return { icon: 'bag-handle' as const, color: '#3b82f6', bg: '#eff6ff', badge: 'Order' };
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#4f46e5']} />}
    >
      {/* 1. Header Hero Card (Royal Indigo/Purple Gradient matching Web) */}
      <LinearGradient colors={isDark ? ['#312e81', '#4c1d95', '#3730a3'] : ['#4f46e5', '#7c3aed', '#6366f1']} style={styles.heroCard}>
        {/* Top Profile Row: Avatar, Name & Edit Button */}
        <View style={styles.heroTopRow}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitialText}>{userInitial}</Text>
          </View>

          <View style={styles.heroDetailsCol}>
            <View style={styles.heroNameRow}>
              <Text style={styles.heroName} numberOfLines={1}>
                {fullName}
              </Text>
              <TouchableOpacity
                style={styles.heroEditBtn}
                activeOpacity={0.8}
                onPress={() => setEditProfileModalVisible(true)}
              >
                <Ionicons name="create-outline" size={13} color="#ffffff" style={{ marginRight: 4 }} />
                <Text style={styles.heroEditBtnText}>Edit</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.heroPhoneRow}>
              <Ionicons name="call-outline" size={12} color="rgba(255,255,255,0.85)" style={{ marginRight: 4 }} />
              <Text style={styles.heroPhoneText}>{phone || 'No phone set'}</Text>
            </View>
          </View>
        </View>

        {/* Badges Row - Clean and Distinct */}
        <View style={styles.badgeRow}>
          {isVerified && (
            <View style={styles.verifiedTag}>
              <Ionicons name="checkmark-circle" size={11} color="#ffffff" style={{ marginRight: 3 }} />
              <Text style={styles.verifiedTagText}>Verified Account</Text>
            </View>
          )}
          <View style={styles.membershipTag}>
            <Text style={styles.membershipTagText}>
              {membershipType === 'premium' ? 'Premium Member' : 'Standard Member'}
            </Text>
          </View>
        </View>
      </LinearGradient>

      {/* 2. Live Stats 3-Column Card (Orders, Balance, Gas Rewards) */}
      <View style={[styles.statsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.statCol}>
          <Text style={[styles.statValue, { color: colors.textPrimary }]}>{totalOrders}</Text>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Total Orders</Text>
          <Text style={[styles.statSub, { color: colors.textMuted }]}>Online + Shop</Text>
        </View>

        <View style={[styles.statDivider, isDark && { backgroundColor: colors.border }]} />

        <View style={styles.statCol}>
          <Text style={[styles.statValue, { color: '#059669' }]}>
            {walletBalance.toLocaleString()}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Balance (RWF)</Text>
          <Text style={[styles.statSub, { color: colors.textMuted }]}>Dashboard + Credit</Text>
        </View>

        <View style={[styles.statDivider, isDark && { backgroundColor: colors.border }]} />

        <View style={styles.statCol}>
          <Text style={[styles.statValue, { color: '#d97706' }]}>
            {gasRewards.toFixed(4)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Gas Rewards</Text>
          <Text style={[styles.statSub, { color: colors.textMuted }]}>Cubic Meters (M³)</Text>
        </View>
      </View>

      {/* 3. Mobile Tabs: Account vs Recent Activity vs Settings */}
      <View style={[styles.tabBar, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'account' && [styles.tabBtnActive, isDark && { backgroundColor: colors.inputBg }]]}
          onPress={() => setActiveTab('account')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="person-outline"
            size={16}
            color={activeTab === 'account' ? '#4f46e5' : colors.textSecondary}
            style={{ marginRight: 5 }}
          />
          <Text style={[styles.tabBtnText, { color: colors.textSecondary }, activeTab === 'account' && styles.tabBtnTextActive]}>
            Account
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'activity' && [styles.tabBtnActive, isDark && { backgroundColor: colors.inputBg }]]}
          onPress={() => setActiveTab('activity')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="time-outline"
            size={16}
            color={activeTab === 'activity' ? '#4f46e5' : colors.textSecondary}
            style={{ marginRight: 5 }}
          />
          <Text style={[styles.tabBtnText, { color: colors.textSecondary }, activeTab === 'activity' && styles.tabBtnTextActive]}>
            Recent Activity
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'settings' && [styles.tabBtnActive, isDark && { backgroundColor: colors.inputBg }]]}
          onPress={() => setActiveTab('settings')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="settings-outline"
            size={16}
            color={activeTab === 'settings' ? '#4f46e5' : colors.textSecondary}
            style={{ marginRight: 5 }}
          />
          <Text style={[styles.tabBtnText, { color: colors.textSecondary }, activeTab === 'settings' && styles.tabBtnTextActive]}>
            Settings
          </Text>
        </TouchableOpacity>
      </View>

      {/* 4. TAB 1: ACCOUNT DETAILS */}
      {activeTab === 'account' && (
        <View style={styles.tabContent}>
          {/* Personal Information */}
          <View style={[styles.cardSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="person-circle-outline" size={20} color="#4f46e5" style={{ marginRight: 8 }} />
                <Text style={[styles.cardSectionTitle, { color: colors.textPrimary }]}>Personal Information</Text>
              </View>
              <TouchableOpacity onPress={() => setEditProfileModalVisible(true)}>
                <Text style={styles.actionLinkText}>Edit</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.infoRow, isDark && { borderBottomColor: colors.border }]}>
              <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Full Name</Text>
              <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{fullName}</Text>
            </View>

            <View style={[styles.infoRow, isDark && { borderBottomColor: colors.border }]}>
              <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Phone Number</Text>
              <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{phone || 'N/A'}</Text>
            </View>

            <View style={[styles.infoRow, isDark && { borderBottomColor: colors.border }]}>
              <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Email Address</Text>
              <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{email || 'N/A'}</Text>
            </View>

            <View style={[styles.infoRow, isDark && { borderBottomColor: colors.border }]}>
              <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Delivery Address</Text>
              <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{address || 'No address saved'}</Text>
            </View>

            {landmark ? (
              <View style={[styles.infoRow, isDark && { borderBottomColor: colors.border }]}>
                <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Landmark / Gate</Text>
                <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{landmark}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.subActionBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
              onPress={() => setEditAddressModalVisible(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="location-outline" size={16} color={isDark ? '#818cf8' : '#4f46e5'} style={{ marginRight: 6 }} />
              <Text style={[styles.subActionBtnText, isDark && { color: '#a5b4fc' }]}>Update Delivery Address & Landmark</Text>
            </TouchableOpacity>
          </View>

          {/* Primary Linked Retailer Card */}
          <View style={[styles.cardSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="storefront-outline" size={20} color="#059669" style={{ marginRight: 8 }} />
                <Text style={[styles.cardSectionTitle, { color: colors.textPrimary }]}>My Linked Retailer</Text>
              </View>
              {onNavigateToDiscover && (
                <TouchableOpacity onPress={onNavigateToDiscover}>
                  <Text style={[styles.actionLinkText, { color: '#059669' }]}>Change</Text>
                </TouchableOpacity>
              )}
            </View>

            {primaryRetailer ? (
              <View style={[styles.storeCardInner, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <View style={[styles.storeIconWrap, isDark && { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="storefront" size={22} color="#059669" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={[styles.storeNameText, { color: colors.textPrimary }]}>{primaryRetailer.shopName || primaryRetailer.name}</Text>
                    <View style={styles.primaryTag}>
                      <Text style={styles.primaryTagText}>Primary</Text>
                    </View>
                  </View>
                  <Text style={[styles.storeAddressText, { color: colors.textSecondary }]}>
                    {primaryRetailer.address || primaryRetailer.location || 'Linked store'}
                  </Text>
                  {primaryRetailer.phone ? (
                    <Text style={[styles.storePhoneText, { color: colors.textSecondary }]}>
                      <Ionicons name="call-outline" size={11} color={colors.textSecondary} /> {primaryRetailer.phone}
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : (
              <View style={styles.noStoreBox}>
                <Ionicons name="storefront-outline" size={36} color="#cbd5e1" />
                <Text style={[styles.noStoreTitle, { color: colors.textPrimary }]}>No Retailer Linked Yet</Text>
                <Text style={[styles.noStoreSub, { color: colors.textSecondary }]}>
                  Link with a local BIG store to start shopping and earning free cooking gas!
                </Text>
              </View>
            )}

            {primaryRetailer && onNavigateToShop && (
              <TouchableOpacity
                style={[styles.shopNowBtn, isDark && { backgroundColor: '#047857' }]}
                onPress={() => onNavigateToShop(primaryRetailer.id)}
                activeOpacity={0.85}
              >
                <Ionicons name="cart-outline" size={16} color="#ffffff" style={{ marginRight: 6 }} />
                <Text style={styles.shopNowBtnText}>Shop at Linked Store</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* 5. TAB 2: RECENT ACTIVITY */}
      {activeTab === 'activity' && (
        <View style={styles.tabContent}>
          <View style={[styles.cardSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="time" size={20} color="#4f46e5" style={{ marginRight: 8 }} />
                <Text style={[styles.cardSectionTitle, { color: colors.textPrimary }]}>Recent Account Activity</Text>
              </View>
              <Text style={[styles.activityCount, { color: colors.textSecondary }]}>{activities.length} events</Text>
            </View>

            {loading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="small" color="#4f46e5" />
                <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading activities...</Text>
              </View>
            ) : activities.length === 0 ? (
              <View style={styles.emptyActivityBox}>
                <Ionicons name="time-outline" size={44} color="#cbd5e1" />
                <Text style={[styles.emptyActivityTitle, { color: colors.textPrimary }]}>No Recent Activity</Text>
                <Text style={[styles.emptyActivitySub, { color: colors.textSecondary }]}>
                  Your gas meter recharges, NFC wallet purchases, and grocery orders will appear here.
                </Text>
              </View>
            ) : (
              activities.map((item, idx) => {
                const conf = getActivityIconAndColor(item.type, item.action);

                return (
                  <View key={idx} style={[styles.activityItem, isDark && { borderBottomColor: colors.border }]}>
                    <View style={[styles.activityIconBox, { backgroundColor: conf.bg }]}>
                      <Ionicons name={conf.icon} size={20} color={conf.color} />
                    </View>

                    <View style={styles.activityTextBox}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={[styles.activityActionText, { color: colors.textPrimary }]} numberOfLines={2}>
                          {item.action}
                        </Text>
                        <View style={[styles.activityBadge, { backgroundColor: conf.bg, borderColor: conf.color }]}>
                          <Text style={[styles.activityBadgeText, { color: conf.color }]}>{conf.badge}</Text>
                        </View>
                      </View>
                      <Text style={[styles.activityTimeText, { color: colors.textMuted }]}>{item.time || 'Recent'}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </View>
      )}

      {/* 6. TAB 3: SETTINGS & SECURITY */}
      {activeTab === 'settings' && (
        <View style={styles.tabContent}>
          {/* Appearance / Dark Theme */}
          <View style={[styles.cardSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name={isDark ? 'moon' : 'sunny-outline'} size={20} color={isDark ? '#fbbf24' : '#4f46e5'} style={{ marginRight: 8 }} />
                <Text style={[styles.cardSectionTitle, { color: colors.textPrimary }]}>Appearance</Text>
              </View>
            </View>

            <View style={styles.prefRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[styles.prefTitle, { color: colors.textPrimary }]}>Dark Theme</Text>
                <Text style={[styles.prefDesc, { color: colors.textSecondary }]}>
                  Switch between bright light screens and comfortable dark mode
                </Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={setDarkTheme}
                trackColor={{ false: '#cbd5e1', true: '#34d399' }}
                thumbColor={isDark ? '#10b981' : '#f8fafc'}
              />
            </View>
          </View>

          {/* Notification Preferences */}
          <View style={[styles.cardSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="notifications-outline" size={20} color="#9333ea" style={{ marginRight: 8 }} />
                <Text style={[styles.cardSectionTitle, { color: colors.textPrimary }]}>Notification Preferences</Text>
              </View>
            </View>

            <View style={styles.prefRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[styles.prefTitle, { color: colors.textPrimary }]}>Push Notifications</Text>
                <Text style={[styles.prefDesc, { color: colors.textSecondary }]}>Receive live order status updates and discounts</Text>
              </View>
              <Switch
                value={pushNotif}
                onValueChange={(val) => handleTogglePreference('push', val)}
                trackColor={{ false: '#cbd5e1', true: '#c084fc' }}
                thumbColor={pushNotif ? '#9333ea' : '#f8fafc'}
              />
            </View>

            <View style={[styles.prefDivider, isDark && { backgroundColor: colors.border }]} />

            <View style={styles.prefRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[styles.prefTitle, { color: colors.textPrimary }]}>Email Notifications</Text>
                <Text style={[styles.prefDesc, { color: colors.textSecondary }]}>Receive order invoices and receipts via email</Text>
              </View>
              <Switch
                value={emailNotif}
                onValueChange={(val) => handleTogglePreference('email', val)}
                trackColor={{ false: '#cbd5e1', true: '#c084fc' }}
                thumbColor={emailNotif ? '#9333ea' : '#f8fafc'}
              />
            </View>

            <View style={[styles.prefDivider, isDark && { backgroundColor: colors.border }]} />

            <View style={styles.prefRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[styles.prefTitle, { color: colors.textPrimary }]}>SMS Notifications</Text>
                <Text style={[styles.prefDesc, { color: colors.textSecondary }]}>Receive SMS tokens and essential account alerts</Text>
              </View>
              <Switch
                value={smsNotif}
                onValueChange={(val) => handleTogglePreference('sms', val)}
                trackColor={{ false: '#cbd5e1', true: '#c084fc' }}
                thumbColor={smsNotif ? '#9333ea' : '#f8fafc'}
              />
            </View>
          </View>

          {/* Security & Access */}
          <View style={[styles.cardSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="lock-closed-outline" size={20} color="#ea580c" style={{ marginRight: 8 }} />
                <Text style={[styles.cardSectionTitle, { color: colors.textPrimary }]}>Security & Access</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.securityItemBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
              onPress={() => setChangePinModalVisible(true)}
              activeOpacity={0.8}
            >
              <View style={[styles.secIconBox, { backgroundColor: isDark ? '#431407' : '#fff7ed' }]}>
                <Ionicons name="key-outline" size={18} color="#ea580c" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.secItemTitle, { color: colors.textPrimary }]}>Change 4-Digit Security PIN</Text>
                <Text style={[styles.secItemSub, { color: colors.textSecondary }]}>Used for POS orders and wallet payment verification</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
            </TouchableOpacity>

            {onNavigateToWallet && (
              <TouchableOpacity
                style={[styles.securityItemBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                onPress={onNavigateToWallet}
                activeOpacity={0.8}
              >
                <View style={[styles.secIconBox, { backgroundColor: isDark ? colors.primaryLight : '#ecfdf5' }]}>
                  <Ionicons name="card-outline" size={18} color="#059669" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.secItemTitle, { color: colors.textPrimary }]}>Manage Payment Methods</Text>
                  <Text style={[styles.secItemSub, { color: colors.textSecondary }]}>Manage linked NFC Cards and payment wallets</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.securityItemBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
              onPress={() => Linking.openURL('https://big.co.rw/privacy-policy')}
              activeOpacity={0.8}
            >
              <View style={[styles.secIconBox, { backgroundColor: isDark ? colors.primaryLight : '#eff6ff' }]}>
                <Ionicons name="shield-checkmark-outline" size={18} color="#2563eb" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.secItemTitle, { color: colors.textPrimary }]}>Privacy Policy</Text>
                <Text style={[styles.secItemSub, { color: colors.textSecondary }]}>View how we collect and protect your data</Text>
              </View>
              <Ionicons name="open-outline" size={18} color="#94a3b8" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.securityItemBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
              onPress={() => Linking.openURL('https://big.co.rw/terms-of-service')}
              activeOpacity={0.8}
            >
              <View style={[styles.secIconBox, { backgroundColor: isDark ? colors.primaryLight : '#eff6ff' }]}>
                <Ionicons name="document-text-outline" size={18} color="#2563eb" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.secItemTitle, { color: colors.textPrimary }]}>Terms of Service</Text>
                <Text style={[styles.secItemSub, { color: colors.textSecondary }]}>Review terms governing BIG platform use</Text>
              </View>
              <Ionicons name="open-outline" size={18} color="#94a3b8" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.logoutFullBtn, isDark && { backgroundColor: '#2d1215', borderColor: '#7f1d1d' }]}
              onPress={handleLogoutPress}
              activeOpacity={0.85}
            >
              <Ionicons name="log-out-outline" size={18} color={isDark ? '#f87171' : '#dc2626'} style={{ marginRight: 8 }} />
              <Text style={[styles.logoutFullBtnText, isDark && { color: '#fca5a5' }]}>Log Out from All Devices</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Modal: Edit Profile Details */}
      <Modal visible={editProfileModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior="padding"
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Edit Personal Details</Text>
              <TouchableOpacity onPress={() => setEditProfileModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              automaticallyAdjustKeyboardInsets={true}
              keyboardShouldPersistTaps="always"
              style={{ maxHeight: Math.round(windowHeight * 0.56) }}
            >
              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Full Name</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                value={editName}
                onChangeText={setEditName}
              />

              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Phone Number</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                value={editPhone}
                onChangeText={setEditPhone}
                keyboardType="phone-pad"
                placeholder="Phone number"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Email Address</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                value={editEmail}
                onChangeText={setEditEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="Enter email"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Delivery Address</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                value={editAddressVal}
                onChangeText={setEditAddressVal}
                placeholder="Sector, District, City"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Landmark / Gate</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                value={editLandmarkVal}
                onChangeText={setEditLandmarkVal}
                placeholder="Nearby hospital, school, or gate"
                placeholderTextColor={Colors.textMuted}
              />

              <TouchableOpacity
                style={[styles.submitModalBtn, isDark && { backgroundColor: '#3730a3' }, submitting && { opacity: 0.6 }]}
                onPress={handleSaveProfile}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.submitModalBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal: Edit Address */}
      <Modal visible={editAddressModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior="padding"
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Delivery Address</Text>
              <TouchableOpacity onPress={() => setEditAddressModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Delivery Address (Sector, District, City)</Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              value={editAddressVal}
              onChangeText={setEditAddressVal}
              placeholder="e.g. 1516, Gisozi, Gasabo"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Prominent Landmark / Gate</Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              value={editLandmarkVal}
              onChangeText={setEditLandmarkVal}
              placeholder="e.g. Near St. Joseph School"
              placeholderTextColor={Colors.textMuted}
            />

            <TouchableOpacity
              style={[styles.submitModalBtn, isDark && { backgroundColor: '#3730a3' }, submitting && { opacity: 0.6 }]}
              onPress={handleSaveAddress}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Update Address</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal: Change Security PIN */}
      <Modal visible={changePinModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior="padding"
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Change Security PIN</Text>
              <TouchableOpacity onPress={() => setChangePinModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>New 4-Digit PIN</Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry
              value={newPin}
              onChangeText={setNewPin}
              placeholder="••••"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Confirm New 4-Digit PIN</Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry
              value={confirmPin}
              onChangeText={setConfirmPin}
              placeholder="••••"
              placeholderTextColor={Colors.textMuted}
            />

            <TouchableOpacity
              style={[styles.submitModalBtn, isDark && { backgroundColor: '#3730a3' }, submitting && { opacity: 0.6 }]}
              onPress={handleChangePin}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Update Security PIN</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Themed Logout Confirmation Modal */}
      <Modal
        visible={logoutConfirmVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLogoutConfirmVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <View
            style={{
              width: '100%',
              maxWidth: 340,
              backgroundColor: colors.card,
              borderRadius: 18,
              padding: 20,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <View style={{ alignItems: 'center', marginBottom: 12 }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: isDark ? '#450a0a' : '#fef2f2',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 10,
                }}
              >
                <Ionicons name="log-out-outline" size={24} color={isDark ? '#f87171' : '#dc2626'} />
              </View>
              <Text style={{ fontSize: 17, fontWeight: '800', color: colors.textPrimary }}>Log Out</Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 19 }}>
                Are you sure you want to log out of your BIG account?
              </Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <TouchableOpacity
                onPress={() => setLogoutConfirmVisible(false)}
                activeOpacity={0.8}
                style={{
                  flex: 1,
                  paddingVertical: 11,
                  borderRadius: 10,
                  backgroundColor: isDark ? colors.inputBg : '#f1f5f9',
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmLogout}
                activeOpacity={0.8}
                style={{
                  flex: 1,
                  paddingVertical: 11,
                  borderRadius: 10,
                  backgroundColor: isDark ? '#991b1b' : '#dc2626',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#ffffff' }}>Log Out</Text>
              </TouchableOpacity>
            </View>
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
    marginBottom: 14,
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 2.5,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitialText: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '800',
  },
  heroDetailsCol: {
    flex: 1,
    marginLeft: 12,
  },
  heroNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.2,
    flex: 1,
    marginRight: 8,
  },
  heroEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  heroEditBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  heroPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  heroPhoneText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
    fontWeight: '500',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingLeft: 68,
  },
  verifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16a34a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  verifiedTagText: {
    fontSize: 10,
    color: '#ffffff',
    fontWeight: '700',
  },
  membershipTag: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  membershipTagText: {
    fontSize: 10,
    color: '#ffffff',
    fontWeight: '600',
  },

  // 2. Stats Card
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1e293b',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
  },
  statSub: {
    fontSize: 9,
    color: '#94a3b8',
    marginTop: 1,
  },
  statDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#f1f5f9',
  },

  // 3. Mobile Tab Bar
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
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  tabBtnTextActive: {
    color: '#4f46e5',
    fontWeight: '700',
  },

  // 4. Tab Content Common
  tabContent: {
    gap: 14,
  },
  cardSection: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  actionLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4f46e5',
  },

  // Account Tab Items
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  infoLabel: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
    maxWidth: '65%',
    textAlign: 'right',
  },
  subActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eef2ff',
    borderRadius: 8,
    paddingVertical: 11,
    marginTop: 14,
  },
  subActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4f46e5',
  },

  // Linked Store Card
  storeCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  storeIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ecfdf5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeNameText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  primaryTag: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  primaryTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#16a34a',
  },
  storeAddressText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  storePhoneText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  noStoreBox: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  noStoreTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
    marginTop: 8,
  },
  noStoreSub: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 16,
  },
  shopNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    borderRadius: 8,
    paddingVertical: 11,
    marginTop: 12,
  },
  shopNowBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },

  // Activity Tab Items
  activityCount: {
    fontSize: 12,
    color: '#64748b',
  },
  loadingWrap: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  loadingText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 6,
  },
  emptyActivityBox: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  emptyActivityTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
    marginTop: 10,
  },
  emptyActivitySub: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  activityIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityTextBox: {
    flex: 1,
    marginLeft: 12,
  },
  activityActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
    flex: 1,
    paddingRight: 8,
  },
  activityBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  activityBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  activityTimeText: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 3,
  },

  // Settings Tab Items
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  prefTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  prefDesc: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  prefDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
  },
  securityItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  secIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  secItemSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  logoutFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 6,
  },
  logoutFullBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#dc2626',
  },

  // Modal Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    padding: 18,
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
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
    marginTop: 6,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    marginBottom: 6,
  },
  disabledInput: {
    backgroundColor: '#f1f5f9',
    color: '#94a3b8',
  },
  submitModalBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 4,
  },
  submitModalBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
