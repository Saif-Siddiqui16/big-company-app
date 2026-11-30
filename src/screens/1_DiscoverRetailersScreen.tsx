import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { retailerService, profileService } from '../services/apiServices';

interface DiscoverRetailersScreenProps {
  onNavigateToShop: (retailerId?: string) => void;
}

export const DiscoverRetailersScreen: React.FC<DiscoverRetailersScreenProps> = ({
  onNavigateToShop,
}) => {
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedSector, setSelectedSector] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');

  // Data from Backend
  const [linkedRetailers, setLinkedRetailers] = useState<any[]>([]);
  const [availableRetailers, setAvailableRetailers] = useState<any[]>([]);

  // Modals
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [selectedRetailerForLink, setSelectedRetailerForLink] = useState<any>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Customer Profile to get approved linked retailers
      const profileRes = await profileService.getProfile();
      if (profileRes.data?.success && profileRes.data?.data?.linkedRetailers) {
        setLinkedRetailers(profileRes.data.data.linkedRetailers);
      }

      // 2. Fetch Available Retailers matching filters
      const retailersRes = await retailerService.getAvailableRetailers({
        province: selectedProvince || undefined,
        district: selectedDistrict || undefined,
        sector: selectedSector || undefined,
        search: searchKeyword || undefined,
      });

      if (retailersRes.data?.retailers) {
        setAvailableRetailers(retailersRes.data.retailers);
      } else if (retailersRes.data?.data) {
        setAvailableRetailers(retailersRes.data.data);
      }
    } catch (error: any) {
      console.error('[Discover Retailers Error]', error.response?.data || error.message);
      // Inform user gracefully
      const errMsg = error.response?.data?.error || error.response?.data?.message || 'Could not load retailers';
      Alert.alert('Network / API Notice', errMsg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSendLinkRequest = async () => {
    if (!selectedRetailerForLink) return;
    setSendingRequest(true);
    try {
      const res = await retailerService.sendLinkRequest(selectedRetailerForLink.id, requestMessage);
      if (res.data?.success) {
        Alert.alert('Request Sent', 'Link request successfully sent to retailer!');
        setRequestModalVisible(false);
        setRequestMessage('');
        loadData();
      }
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data?.message || 'Failed to send link request';
      Alert.alert('Request Failed', errMsg);
    } finally {
      setSendingRequest(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      automaticallyAdjustKeyboardInsets={true}
      keyboardShouldPersistTaps="always"
    >
      {/* Title */}
      <View style={styles.titleRow}>
        <Ionicons name="link-outline" size={24} color={Colors.textPrimary} style={{ marginRight: 8 }} />
        <Text style={styles.screenTitle}>Discover Retailers</Text>
      </View>

      {/* Approval Alert Banner (Dynamic count from backend) */}
      <View style={styles.alertBanner}>
        <View style={styles.checkIconCircle}>
          <Ionicons name="checkmark-sharp" size={16} color="#ffffff" />
        </View>
        <View style={styles.alertTextCol}>
          <Text style={styles.alertTitle}>
            You are approved by {linkedRetailers.length} retailer{linkedRetailers.length === 1 ? '' : 's'}
          </Text>
          <Text style={styles.alertSubtitle}>
            You can place orders from any retailer that has approved your link request. You can also send requests to other retailers.
          </Text>
        </View>
      </View>

      {/* Card 1: My Linked Retailers */}
      <View style={[styles.card, styles.linkedCardBorder]}>
        <View style={styles.cardHeader}>
          <Ionicons name="link" size={18} color={Colors.primary} style={{ marginRight: 6 }} />
          <Text style={styles.cardTitle}>My Linked Retailers</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ minWidth: 490 }}>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableColHeader, { width: 150 }]}>Retailer</Text>
              <Text style={[styles.tableColHeader, { width: 230 }]}>Location</Text>
              <Text style={[styles.tableColHeader, { width: 110, textAlign: 'right' }]}>Action</Text>
            </View>

            {linkedRetailers.length === 0 ? (
              <Text style={styles.emptyText}>No linked retailers yet. Send a request below.</Text>
            ) : (
              linkedRetailers.map((item) => (
                <View key={item.id} style={styles.tableRow}>
                  {/* Retailer Column */}
                  <View style={{ width: 150, flexDirection: 'row', alignItems: 'center', paddingRight: 10 }}>
                    <Ionicons name="storefront-outline" size={16} color="#64748b" style={{ marginRight: 6 }} />
                    <Text style={styles.shopNameText} numberOfLines={2}>
                      {item.shopName || item.name}
                    </Text>
                  </View>

                  {/* Location Column */}
                  <View style={{ width: 230, paddingRight: 10, justifyContent: 'center' }}>
                    <Text style={styles.locationText} numberOfLines={2}>
                      {item.address || ''}
                    </Text>
                  </View>

                  {/* Action Column */}
                  <View style={{ width: 110, alignItems: 'flex-end', justifyContent: 'center' }}>
                    <TouchableOpacity
                      style={styles.shopNowButton}
                      activeOpacity={0.8}
                      onPress={() => onNavigateToShop(String(item.id))}
                    >
                      <Ionicons name="cart" size={13} color="#ffffff" style={{ marginRight: 4 }} />
                      <Text style={styles.shopNowButtonText}>Shop Now</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </View>

      {/* Card 2: Find Store by Location */}
      <View style={styles.card}>
        <View style={[styles.cardHeader, { justifyContent: 'space-between' }]}>
          <Text style={styles.cardTitle}>Find Store by Location</Text>
          <View style={styles.headerRightActions}>
            <TouchableOpacity style={styles.refreshLink} onPress={loadData}>
              {loading ? (
                <ActivityIndicator size="small" color={Colors.info} />
              ) : (
                <>
                  <Ionicons name="refresh" size={13} color={Colors.info} />
                  <Text style={styles.refreshLinkText}>Refresh</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Filters */}
        <View style={styles.filtersContainer}>
          <TextInput
            style={styles.textInputFilter}
            placeholder="Search by store name..."
            placeholderTextColor={Colors.textMuted}
            value={searchKeyword}
            onChangeText={setSearchKeyword}
          />

          <View style={styles.filterButtonsRow}>
            <TouchableOpacity style={styles.findStoresButton} onPress={loadData}>
              <Ionicons name="search" size={14} color="#ffffff" style={{ marginRight: 4 }} />
              <Text style={styles.findStoresButtonText}>Find Stores</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => {
                setSearchKeyword('');
                setSelectedDistrict('');
                setSelectedSector('');
                loadData();
              }}
            >
              <Text style={styles.clearButtonText}>Clear</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Available Stores Results List */}
        <Text style={styles.sectionSubhead}>Available Stores in Area</Text>
        {loading && availableRetailers.length === 0 ? (
          <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 20 }} />
        ) : availableRetailers.length === 0 ? (
          <Text style={styles.emptyText}>No stores found in this area.</Text>
        ) : (
          availableRetailers.map((ret) => (
            <View key={ret.id} style={styles.retailerResultCard}>
              <View style={styles.retTopRow}>
                <View style={styles.retNameCol}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={styles.retName}>{ret.shopName || ret.name}</Text>
                    {ret.isVerified && (
                      <Ionicons name="checkmark-circle" size={15} color={Colors.success} style={{ marginLeft: 4 }} />
                    )}
                  </View>
                  <Text style={styles.retAddress}>{ret.address || 'Address not listed'}</Text>
                  <Text style={styles.retContact}>
                    {ret.phone || ret.user?.phone || 'No phone'} • {ret.productCount || 0} Products
                  </Text>
                </View>

                <View style={styles.retStatusCol}>
                  {ret.isLinked || ret.requestStatus === 'approved' ? (
                    <View style={[styles.badge, { backgroundColor: '#dcfce7' }]}>
                      <Text style={[styles.badgeText, { color: '#166534' }]}>Approved</Text>
                    </View>
                  ) : ret.requestStatus === 'pending' ? (
                    <View style={[styles.badge, { backgroundColor: '#fef3c7' }]}>
                      <Text style={[styles.badgeText, { color: '#92400e' }]}>Pending</Text>
                    </View>
                  ) : (
                    <View style={[styles.badge, { backgroundColor: '#f1f5f9' }]}>
                      <Text style={[styles.badgeText, { color: Colors.textSecondary }]}>Not Linked</Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.retActionRow}>
                {ret.isLinked || ret.requestStatus === 'approved' ? (
                  <TouchableOpacity style={styles.actionBtnPrimary} onPress={() => onNavigateToShop(String(ret.id))}>
                    <Ionicons name="cart-outline" size={14} color="#ffffff" />
                    <Text style={styles.actionBtnPrimaryText}>Shop Catalog</Text>
                  </TouchableOpacity>
                ) : ret.requestStatus === 'pending' ? (
                  <View style={[styles.actionBtnOutline, { borderColor: Colors.warning }]}>
                    <Ionicons name="time-outline" size={14} color={Colors.warning} />
                    <Text style={[styles.actionBtnOutlineText, { color: Colors.warning }]}>Request Pending</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.actionBtnOutline}
                    onPress={() => {
                      setSelectedRetailerForLink(ret);
                      setRequestModalVisible(true);
                    }}
                  >
                    <Ionicons name="send-outline" size={14} color={Colors.primary} />
                    <Text style={styles.actionBtnOutlineText}>Send Link Request</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))
        )}
      </View>

      {/* Send Link Request Modal */}
      <Modal visible={requestModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Link Request</Text>
              <TouchableOpacity onPress={() => setRequestModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Request to connect with <Text style={{ fontWeight: '700' }}>{selectedRetailerForLink?.shopName || selectedRetailerForLink?.name}</Text>
            </Text>

            <TextInput
              style={styles.messageInput}
              multiline
              numberOfLines={4}
              placeholder="Add an optional message for the store owner..."
              value={requestMessage}
              onChangeText={setRequestMessage}
              placeholderTextColor={Colors.textMuted}
            />

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setRequestModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSubmitBtn} onPress={handleSendLinkRequest} disabled={sendingRequest}>
                {sendingRequest ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.modalSubmitText}>Send Request</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 18,
  },
  checkIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginTop: 2,
  },
  alertTextCol: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#065f46',
    marginBottom: 2,
  },
  alertSubtitle: {
    fontSize: 12,
    color: '#047857',
    lineHeight: 17,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  linkedCardBorder: {
    borderColor: '#86efac',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  refreshLink: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  refreshLinkText: {
    fontSize: 12,
    color: Colors.info,
    fontWeight: '600',
    marginLeft: 3,
  },
  emptyText: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingVertical: 14,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  tableColHeader: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  shopNameText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  locationText: {
    fontSize: 12,
    color: Colors.textSecondary,
    paddingRight: 6,
  },
  shopNowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#3b82f6',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  shopNowButtonText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  filtersContainer: {
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
  },
  textInputFilter: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  filterButtonsRow: {
    flexDirection: 'row',
  },
  findStoresButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3b82f6',
    paddingVertical: 10,
    borderRadius: 8,
    marginRight: 8,
  },
  findStoresButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  clearButton: {
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
  },
  clearButtonText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  sectionSubhead: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  retailerResultCard: {
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: 10,
    marginBottom: 10,
    backgroundColor: '#ffffff',
  },
  retTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  retNameCol: {
    flex: 1,
    paddingRight: 8,
  },
  retName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  retAddress: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  retContact: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  retStatusCol: {
    alignItems: 'flex-end',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  retActionRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  actionBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  actionBtnPrimaryText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  actionBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  actionBtnOutlineText: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 14,
  },
  messageInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: Colors.textPrimary,
    minHeight: 90,
    textAlignVertical: 'top',
    backgroundColor: '#f8fafc',
    marginBottom: 16,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  modalCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginRight: 10,
  },
  modalCancelText: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  modalSubmitBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  modalSubmitText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
