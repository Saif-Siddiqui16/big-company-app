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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { profileService, authService, retailerService, walletService } from '../services/apiServices';

interface ProfileScreenProps {
  onLogout?: () => void;
  onNavigateToDiscover?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ onLogout, onNavigateToDiscover }) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // User Profile State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');

  // Linked Retailer
  const [linkedStoreName, setLinkedStoreName] = useState('No Linked Store');
  const [linkedStoreAddress, setLinkedStoreAddress] = useState('Find & link a store to begin shopping');

  // Stats
  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [totalBalance, setTotalBalance] = useState<number>(0);
  const [freeGasEarned, setFreeGasEarned] = useState<number>(0);

  // Modals
  const [editProfileModalVisible, setEditProfileModalVisible] = useState(false);
  const [editAddressModalVisible, setEditAddressModalVisible] = useState(false);
  const [changePinModalVisible, setChangePinModalVisible] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);

  // Notification Toggles
  const [smsNotif, setSmsNotif] = useState(true);
  const [orderNotif, setOrderNotif] = useState(true);
  const [gasRewardNotif, setGasRewardNotif] = useState(true);
  const [promoNotif, setPromoNotif] = useState(false);

  // PIN Form
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');

  // Edit Temp Form States
  const [editName, setEditName] = useState('');
  const [editAddressVal, setEditAddressVal] = useState('');
  const [editLandmarkVal, setEditLandmarkVal] = useState('');

  const fetchProfileData = useCallback(async () => {
    try {
      // 1. Profile Me
      const pRes = await profileService.getProfile();
      if (pRes.data) {
        const u = pRes.data.user || pRes.data;
        if (u.name || u.full_name) setFullName(u.name || u.full_name);
        if (u.phone) setPhone(u.phone);
        if (u.email) setEmail(u.email);
        if (u.address) setAddress(u.address);
        if (u.landmark) setLandmark(u.landmark);

        setEditName(u.name || u.full_name || fullName);
        setEditAddressVal(u.address || address);
        setEditLandmarkVal(u.landmark || landmark);
      }

      // 2. Profile Stats
      try {
        const sRes = await profileService.getStats();
        if (sRes.data) {
          if (sRes.data.total_orders !== undefined) setTotalOrders(Number(sRes.data.total_orders));
          if (sRes.data.total_balance !== undefined) setTotalBalance(Number(sRes.data.total_balance));
          if (sRes.data.free_gas_earned !== undefined) setFreeGasEarned(Number(sRes.data.free_gas_earned));
        }
      } catch (e) {
        try {
          const wRes = await walletService.getWallets();
          if (wRes?.data) {
            const rawWallets = Array.isArray(wRes.data) ? wRes.data : wRes.data.data || [];
            if (Array.isArray(rawWallets)) {
              const dashW = rawWallets.find((w: any) => w.type === 'dashboard_wallet');
              const credW = rawWallets.find((w: any) => w.type === 'credit_wallet');
              const b = (Number(dashW?.balance) || 0) + (Number(credW?.balance) || 0);
              if (b > 0) setTotalBalance(b);
            }
          }
        } catch (_) {}
      }

      // 3. Linked Retailer
      if (pRes.data?.data?.linkedRetailers && pRes.data.data.linkedRetailers.length > 0) {
        const linked = pRes.data.data.linkedRetailers[0];
        setLinkedStoreName(linked.shopName || linked.name || '');
        setLinkedStoreAddress(linked.address || linked.location || '');
      } else {
        const rRes = await retailerService.getAvailableRetailers();
        if (rRes.data) {
          const list = Array.isArray(rRes.data) ? rRes.data : rRes.data.retailers || [];
          const linked = list.find((r: any) => r.is_linked || r.status === 'approved' || r.status === 'linked');
          if (linked) {
            setLinkedStoreName(linked.name || linked.store_name || '');
            setLinkedStoreAddress(linked.address || linked.location || '');
          }
        }
      }

      // 4. Preferences
      try {
        const prefRes = await profileService.getPreferences();
        if (prefRes.data) {
          if (prefRes.data.sms_notif !== undefined) setSmsNotif(Boolean(prefRes.data.sms_notif));
          if (prefRes.data.order_notif !== undefined) setOrderNotif(Boolean(prefRes.data.order_notif));
          if (prefRes.data.gas_reward_notif !== undefined) setGasRewardNotif(Boolean(prefRes.data.gas_reward_notif));
          if (prefRes.data.promo_notif !== undefined) setPromoNotif(Boolean(prefRes.data.promo_notif));
        }
      } catch (e) {}
    } catch (err: any) {
      console.warn('[ProfileScreen] Failed to fetch profile details:', err?.message || err);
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
      await profileService.updateProfile({
        full_name: editName.trim(),
      });
      setFullName(editName.trim());
      setEditProfileModalVisible(false);
      Alert.alert('Profile Updated', 'Your personal details have been saved.');
      fetchProfileData();
    } catch (err: any) {
      Alert.alert('Update Failed', err?.response?.data?.message || err?.message || 'Failed to update profile.');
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
      Alert.alert('Update Failed', err?.response?.data?.message || err?.message || 'Failed to update address.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePin = async () => {
    if (newPin.length !== 4) {
      Alert.alert('Invalid PIN', 'PIN must be exactly 4 digits.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authService.updatePin(newPin, oldPin);
      setChangePinModalVisible(false);
      setOldPin('');
      setNewPin('');
      Alert.alert('Security PIN Updated', res.data?.message || 'Your 4-digit security PIN has been updated successfully.');
    } catch (err: any) {
      Alert.alert('PIN Update Failed', err?.response?.data?.message || err?.message || 'Failed to update security PIN.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePreference = async (key: string, value: boolean) => {
    try {
      if (key === 'sms') setSmsNotif(value);
      if (key === 'order') setOrderNotif(value);
      if (key === 'gas') setGasRewardNotif(value);
      if (key === 'promo') setPromoNotif(value);

      await profileService.updatePreferences({
        sms_notif: key === 'sms' ? value : smsNotif,
        order_notif: key === 'order' ? value : orderNotif,
        gas_reward_notif: key === 'gas' ? value : gasRewardNotif,
        promo_notif: key === 'promo' ? value : promoNotif,
      });
    } catch (e) {
      console.warn('Failed to save preferences');
    }
  };

  const handleLogoutPress = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out of your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await authService.logout();
          } catch (e) {}
          if (onLogout) onLogout();
          else Alert.alert('Logged Out', 'You have been signed out.');
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[Colors.primary]} />}
    >
      {/* Top Profile Card */}
      <View style={styles.profileHeaderCard}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>
            {fullName
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase() || 'SC'}
          </Text>
        </View>

        <View style={{ flex: 1, marginLeft: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.profileName}>{fullName}</Text>
            <View style={styles.verifiedTag}>
              <Ionicons name="checkmark-circle" size={13} color="#166534" />
              <Text style={styles.verifiedTagText}>Verified</Text>
            </View>
          </View>
          <Text style={styles.profilePhone}>{phone}</Text>
          <Text style={styles.profileEmail}>{email}</Text>
        </View>
      </View>

      {/* Lifetime Stats Row (3 Columns) */}
      <View style={styles.statsCard}>
        <View style={styles.statCol}>
          <Text style={styles.statVal}>{totalOrders}</Text>
          <Text style={styles.statLabel}>Total Orders</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statCol}>
          <Text style={[styles.statVal, { color: Colors.primary }]}>{totalBalance.toLocaleString()}</Text>
          <Text style={styles.statLabel}>Total Balance (RWF)</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statCol}>
          <Text style={[styles.statVal, { color: Colors.accent }]}>{Number(freeGasEarned).toFixed(1)} M³</Text>
          <Text style={styles.statLabel}>Free Gas Earned</Text>
        </View>
      </View>

      {/* Primary Linked Retailer Card */}
      <View style={styles.linkedStoreCard}>
        <View style={styles.storeIconBox}>
          <Ionicons name="storefront" size={20} color="#ffffff" />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.linkedStoreHeader}>Primary Linked Store</Text>
          <Text style={styles.linkedStoreName}>{linkedStoreName}</Text>
          <Text style={styles.linkedStoreAddress}>{linkedStoreAddress}</Text>
        </View>
        <TouchableOpacity style={styles.changeStoreBtn} onPress={onNavigateToDiscover}>
          <Text style={styles.changeStoreBtnText}>Change</Text>
        </TouchableOpacity>
      </View>

      {/* Profile Settings Options */}
      <View style={styles.settingsMenuCard}>
        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => {
            setEditName(fullName);
            setEditProfileModalVisible(true);
          }}
        >
          <View style={[styles.menuIconBox, { backgroundColor: '#eff6ff' }]}>
            <Ionicons name="person-outline" size={18} color="#2563eb" />
          </View>
          <Text style={styles.menuText}>Edit Personal Details</Text>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => {
            setEditAddressVal(address);
            setEditLandmarkVal(landmark);
            setEditAddressModalVisible(true);
          }}
        >
          <View style={[styles.menuIconBox, { backgroundColor: '#f0fdf4' }]}>
            <Ionicons name="location-outline" size={18} color="#16a34a" />
          </View>
          <Text style={styles.menuText}>Delivery Address & Landmark</Text>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuRow} onPress={() => setChangePinModalVisible(true)}>
          <View style={[styles.menuIconBox, { backgroundColor: '#fff7ed' }]}>
            <Ionicons name="lock-closed-outline" size={18} color="#ea580c" />
          </View>
          <Text style={styles.menuText}>Change 4-Digit Security PIN</Text>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuRow} onPress={() => setNotifModalVisible(true)}>
          <View style={[styles.menuIconBox, { backgroundColor: '#faf5ff' }]}>
            <Ionicons name="notifications-outline" size={18} color="#9333ea" />
          </View>
          <Text style={styles.menuText}>Notification Preferences</Text>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Sign Out Button */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogoutPress}>
        <Ionicons name="log-out-outline" size={18} color="#ef4444" style={{ marginRight: 6 }} />
        <Text style={styles.logoutBtnText}>Sign Out of Consumer Portal</Text>
      </TouchableOpacity>

      {/* Modal: Edit Personal Details */}
      <Modal visible={editProfileModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Personal Details</Text>
              <TouchableOpacity onPress={() => setEditProfileModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Full Name:</Text>
            <TextInput style={styles.textInput} value={editName} onChangeText={setEditName} />

            <Text style={styles.inputLabel}>Phone (Read-only ID):</Text>
            <TextInput style={[styles.textInput, { backgroundColor: '#f1f5f9', color: Colors.textMuted }]} value={phone} editable={false} />

            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleSaveProfile}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Save Changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal: Edit Address */}
      <Modal visible={editAddressModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Delivery Address</Text>
              <TouchableOpacity onPress={() => setEditAddressModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Delivery Address (Sector, District, City):</Text>
            <TextInput style={styles.textInput} value={editAddressVal} onChangeText={setEditAddressVal} />

            <Text style={styles.inputLabel}>Prominent Landmark / Gate:</Text>
            <TextInput style={styles.textInput} value={editLandmarkVal} onChangeText={setEditLandmarkVal} />

            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleSaveAddress}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Update Address</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal: Change Security PIN */}
      <Modal visible={changePinModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Update Security PIN</Text>
              <TouchableOpacity onPress={() => setChangePinModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Current 4-Digit PIN:</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry
              value={oldPin}
              onChangeText={setOldPin}
            />

            <Text style={styles.inputLabel}>New 4-Digit PIN:</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry
              value={newPin}
              onChangeText={setNewPin}
            />

            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleChangePin}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Confirm PIN Update</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal: Notification Preferences */}
      <Modal visible={notifModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Notifications</Text>
              <TouchableOpacity onPress={() => setNotifModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.notifToggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.notifTitle}>SMS Alerts</Text>
                <Text style={styles.notifSub}>Receipts & STS tokens via SMS</Text>
              </View>
              <Switch value={smsNotif} onValueChange={(val) => handleTogglePreference('sms', val)} trackColor={{ true: Colors.primary }} />
            </View>

            <View style={styles.notifToggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.notifTitle}>Order Status Updates</Text>
                <Text style={styles.notifSub}>Dispatched & delivered notifications</Text>
              </View>
              <Switch value={orderNotif} onValueChange={(val) => handleTogglePreference('order', val)} trackColor={{ true: Colors.primary }} />
            </View>

            <View style={styles.notifToggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.notifTitle}>12% Gas Rewards Notice</Text>
                <Text style={styles.notifSub}>Alerts when free gas is credited</Text>
              </View>
              <Switch value={gasRewardNotif} onValueChange={(val) => handleTogglePreference('gas', val)} trackColor={{ true: Colors.primary }} />
            </View>

            <View style={styles.notifToggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.notifTitle}>Promotions & Discounts</Text>
                <Text style={styles.notifSub}>Weekly deals from linked store</Text>
              </View>
              <Switch value={promoNotif} onValueChange={(val) => handleTogglePreference('promo', val)} trackColor={{ true: Colors.primary }} />
            </View>

            <TouchableOpacity style={styles.submitModalBtn} onPress={() => setNotifModalVisible(false)}>
              <Text style={styles.submitModalBtnText}>Done</Text>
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
  profileHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  verifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
    marginLeft: 6,
  },
  verifiedTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
    marginLeft: 2,
  },
  profilePhone: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  profileEmail: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statVal: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.textPrimary,
  },
  statLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 2,
    fontWeight: '600',
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.borderLight,
  },
  linkedStoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  storeIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedStoreHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  linkedStoreName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 1,
  },
  linkedStoreAddress: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  changeStoreBtn: {
    backgroundColor: '#ecfdf5',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  changeStoreBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  settingsMenuCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  menuIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff1f0',
    borderWidth: 1,
    borderColor: '#ffa39e',
    paddingVertical: 12,
    borderRadius: 10,
  },
  logoutBtnText: {
    color: '#ef4444',
    fontSize: 13,
    fontWeight: '800',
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
  notifToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  notifTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  notifSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
});
