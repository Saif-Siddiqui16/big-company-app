import React, { useState, useEffect, useMemo } from 'react';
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
  ToastAndroid,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { retailerService, profileService } from '../services/apiServices';

interface DiscoverRetailersScreenProps {
  onNavigateToShop: (retailerId?: string) => void;
}

// ==========================================================
// Rwanda location data — identical to the web's `rwanda-geo-structure`
// (getDistrictsByProvince / getSectorsByDistrict) so filter values match.
// ==========================================================
const RWANDA_GEO: Record<string, Record<string, string[]>> = {
  Kigali: {
    Gasabo: ['Bumbogo', 'Gatsata', 'Gikomero', 'Gisozi', 'Jabana', 'Jali', 'Kacyiru', 'Kimihurura', 'Kimironko', 'Kinyinya', 'Ndera', 'Nduba', 'Remera', 'Rusororo', 'Rutunga'],
    Kicukiro: ['Gahanga', 'Gatenga', 'Gikondo', 'Kagarama', 'Kanombe', 'Kicukiro', 'Kigarama', 'Masaka', 'Niboye', 'Nyarugunga'],
    Nyarugenge: ['Gitega', 'Kanyinya', 'Kigali', 'Kimisagara', 'Mageregere', 'Muhima', 'Nyakabanda', 'Nyamirambo', 'Nyarugenge', 'Rwezamenyo'],
  },
  North: {
    Burera: ['Bungwe', 'Butaro', 'Cyanika', 'Cyeru', 'Gahunga', 'Gatebe', 'Gitovu', 'Kagogo', 'Kinoni', 'Kinyababa', 'Kivuye', 'Nemba', 'Rugarama', 'Rugengabari', 'Ruhunde', 'Rusarabuye', 'Rwerere'],
    Gakenke: ['Busengo', 'Coko', 'Cyabingo', 'Gakenke', 'Gashenyi', 'Janja', 'Kamubuga', 'Karambo', 'Kivuruga', 'Mataba', 'Minazi', 'Mugunga', 'Muhondo', 'Muyongwe', 'Muzo', 'Nemba', 'Ruli', 'Rusasa', 'Rushashi'],
    Gicumbi: ['Bukure', 'Bwisige', 'Byumba', 'Cyumba', 'Giti', 'Kageyo', 'Kaniga', 'Manyagiro', 'Miyove', 'Mukarange', 'Muko', 'Mutete', 'Nyamiyaga', 'Nyankenke', 'Rubaya', 'Rukomo', 'Rushaki', 'Rutare', 'Ruvune', 'Rwamiko', 'Shangasha'],
    Musanze: ['Busogo', 'Cyuve', 'Gacaca', 'Gashaki', 'Gataraga', 'Kimonyi', 'Kinigi', 'Muhoza', 'Muko', 'Musanze', 'Nkotsi', 'Nyange', 'Remera', 'Rwaza', 'Shingiro'],
    Rulindo: ['Base', 'Burega', 'Bushoki', 'Buyoga', 'Cyinzuzi', 'Cyungo', 'Kinihira', 'Kisaro', 'Masoro', 'Mbogo', 'Murambi', 'Ngoma', 'Ntarabana', 'Rukozo', 'Rusiga', 'Shyorongi', 'Tumba'],
  },
  South: {
    Gisagara: ['Gikonko', 'Gishubi', 'Kansi', 'Kibirizi', 'Kigembe', 'Mamba', 'Muganza', 'Mugombwa', 'Mukindo', 'Musha', 'Ndora', 'Nyanza', 'Save'],
    Huye: ['Gishamvu', 'Huye', 'Karama', 'Kigoma', 'Kinazi', 'Maraba', 'Mbazi', 'Mukura', 'Ngoma', 'Ruhashya', 'Rusatira', 'Rwaniro', 'Simbi', 'Tumba'],
    Kamonyi: ['Gacurabwenge', 'Karama', 'Kayenzi', 'Kayumbu', 'Mugina', 'Musambira', 'Ngamba', 'Nyamiyaga', 'Nyarubaka', 'Rugarika', 'Rukoma', 'Runda'],
    Muhanga: ['Cyeza', 'Kabacuzi', 'Kibangu', 'Kiyumba', 'Muhanga', 'Mushishiro', 'Nyabinoni', 'Nyamabuye', 'Nyarusange', 'Rongi', 'Rugendabari', 'Shyogwe'],
    Nyamagabe: ['Buruhukiro', 'Cyanika', 'Gasaka', 'Gatare', 'Kaduha', 'Kamegeri', 'Kibirizi', 'Kibumbwe', 'Kitabi', 'Mbazi', 'Mugano', 'Musange', 'Musebeya', 'Mushubi', 'Nkomane', 'Tare', 'Uwinkingi'],
    Nyanza: ['Busasamana', 'Busoro', 'Cyabakamyi', 'Kibilizi', 'Kigoma', 'Mukingo', 'Muyira', 'Ntyazo', 'Nyagisozi', 'Rwabicuma'],
    Nyaruguru: ['Busanze', 'Cyahinda', 'Kibeho', 'Kivu', 'Mata', 'Muganza', 'Munini', 'Ngera', 'Ngoma', 'Nyabimata', 'Nyagisozi', 'Ruheru', 'Ruramba', 'Rusenge'],
    Ruhango: ['Bweramana', 'Byimana', 'Kabagali', 'Kinazi', 'Kinihira', 'Mbuye', 'Mwendo', 'Ntongwe', 'Ruhango'],
  },
  East: {
    Bugesera: ['Gashora', 'Juru', 'Kamabuye', 'Mareba', 'Mayange', 'Musenyi', 'Mwogo', 'Ngeruka', 'Ntarama', 'Nyamata', 'Nyarugenge', 'Rilima', 'Ruhuha', 'Rweru', 'Shyara'],
    Gatsibo: ['Gasange', 'Gatsibo', 'Gitoki', 'Kabarore', 'Kageyo', 'Kiramuruzi', 'Kiziguro', 'Muhura', 'Murambi', 'Ngarama', 'Nyagihanga', 'Remera', 'Rugarama', 'Rwimbogo'],
    Kayonza: ['Gahini', 'Kabare', 'Kabarondo', 'Mukarange', 'Murama', 'Murundi', 'Mwiri', 'Ndego', 'Nyamirama', 'Rukara', 'Ruramira', 'Rwinkwavu'],
    Kirehe: ['Gahara', 'Gatore', 'Kigarama', 'Kigina', 'Kirehe', 'Mahama', 'Mpanga', 'Musaza', 'Mushikiri', 'Nasho', 'Nyamugari', 'Nyarubuye'],
    Ngoma: ['Gashanda', 'Jarama', 'Karembo', 'Kazo', 'Kibungo', 'Mugesera', 'Murama', 'Mutenderi', 'Remera', 'Rukira', 'Rukumberi', 'Rurenge', 'Sake', 'Zaza'],
    Nyagatare: ['Gatunda', 'Karama', 'Karangazi', 'Katabagemu', 'Kiyombe', 'Matimba', 'Mimuri', 'Mukama', 'Musheri', 'Nyagatare', 'Rukomo', 'Rwempasha', 'Rwimiyaga', 'Tabagwe'],
    Rwamagana: ['Fumbwe', 'Gahengeri', 'Gishali', 'Karenge', 'Kigabiro', 'Muhazi', 'Munyaga', 'Munyiginya', 'Musha', 'Muyumbu', 'Mwulire', 'Nyakaliro', 'Nzige', 'Rubona'],
  },
  West: {
    Karongi: ['Bwishyura', 'Gashari', 'Gishyita', 'Gitesi', 'Mubuga', 'Murambi', 'Murundi', 'Mutuntu', 'Rubengera', 'Rugabano', 'Ruganda', 'Rwankuba', 'Twumba'],
    Ngororero: ['Bwira', 'Gatumba', 'Hindiro', 'Kabaya', 'Kageyo', 'Kavumu', 'Matyazo', 'Muhanda', 'Muhororo', 'Ndaro', 'Ngororero', 'Nyange', 'Sovu'],
    Nyabihu: ['Bigogwe', 'Jenda', 'Jomba', 'Kabatwa', 'Karago', 'Kintobo', 'Mukamira', 'Muringa', 'Rambura', 'Rugera', 'Rurembo', 'Shyira'],
    Nyamasheke: ['Bushekeri', 'Bushenge', 'Cyato', 'Gihombo', 'Kagano', 'Kanjongo', 'Karambi', 'Karengera', 'Kirimbi', 'Macuba', 'Mahembe', 'Nyabitekeri', 'Rangiro', 'Ruharambuga', 'Shangi'],
    Rubavu: ['Bugeshi', 'Busasamana', 'Cyanzarwe', 'Gisenyi', 'Kanama', 'Kanzenze', 'Mudende', 'Nyakiriba', 'Nyamyumba', 'Nyundo', 'Rubavu', 'Rugerero'],
    Rutsiro: ['Boneza', 'Gihango', 'Kigeyo', 'Kivumu', 'Manihira', 'Mukura', 'Murunda', 'Musasa', 'Mushonyi', 'Mushubati', 'Nyabirasi', 'Ruhango', 'Rusebeya'],
    Rusizi: ['Bugarama', 'Butare', 'Bweyeye', 'Gashonga', 'Giheke', 'Gihundwe', 'Gikundamvura', 'Gitambi', 'Kamembe', 'Muganza', 'Mururu', 'Nkanka', 'Nkombo', 'Nkungu', 'Nyakabuye', 'Nyakarenzo', 'Nzahaha', 'Rwimbogo'],
  },
};

// Same province options & labels as the web Select
const PROVINCE_OPTIONS: { value: string; label: string }[] = [
  { value: 'Kigali', label: 'Kigali City' },
  { value: 'North', label: 'Northern Province' },
  { value: 'South', label: 'Southern Province' },
  { value: 'East', label: 'Eastern Province' },
  { value: 'West', label: 'Western Province' },
];

const PAGE_SIZE = 10;

type PickerType = 'province' | 'district' | 'sector' | null;

const showToast = (msg: string) => {
  if (Platform.OS === 'android') {
    ToastAndroid.show(msg, ToastAndroid.SHORT);
  }
};

export const DiscoverRetailersScreen: React.FC<DiscoverRetailersScreenProps> = ({
  onNavigateToShop,
}) => {
  const { isDark, colors } = useTheme();
  const [loading, setLoading] = useState(false);

  // Location filters (same as web)
  const [province, setProvince] = useState<string | undefined>(undefined);
  const [district, setDistrict] = useState<string | undefined>(undefined);
  const [sector, setSector] = useState<string | undefined>(undefined);

  // Picker modal (replaces web <Select showSearch />)
  const [pickerType, setPickerType] = useState<PickerType>(null);
  const [pickerSearch, setPickerSearch] = useState('');

  // Data from backend
  const [retailers, setRetailers] = useState<any[]>([]);
  const [linkedRetailers, setLinkedRetailers] = useState<any[]>([]);
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  // Send link request modal
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [selectedRetailer, setSelectedRetailer] = useState<any>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | string | null>(null);

  const approvedRetailersCount = myRequests.filter((r) => r.status === 'approved').length;
  const pendingRequests = myRequests.filter((r) => r.status === 'pending');

  // ---------------- API calls (same endpoints as web) ----------------
  const fetchRetailers = async () => {
    try {
      setLoading(true);
      const response = await retailerService.getAvailableRetailers({ province, district, sector });
      setRetailers(response.data?.retailers || []);
    } catch (error: any) {
      if (error.response?.status === 404) {
        setRetailers([]); // No stores found
      } else {
        console.error('[Discover Retailers Error]', error.response?.data || error.message);
        Alert.alert('Error', 'Failed to fetch retailers');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchLinkedRetailers = async () => {
    try {
      const response = await profileService.getProfile();
      if (response.data?.success && response.data?.data?.linkedRetailers) {
        setLinkedRetailers(response.data.data.linkedRetailers);
      }
    } catch (error) {
      console.error('Error fetching linked retailers:', error);
    }
  };

  const fetchMyRequests = async () => {
    try {
      const response = await retailerService.getMyLinkRequests();
      setMyRequests(response.data?.requests || []);
    } catch (error) {
      console.error('Error fetching requests:', error);
    }
  };

  // Web: re-fetch retailers + requests whenever location filters change
  useEffect(() => {
    fetchRetailers();
    fetchMyRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [province, district, sector]);

  // Web: linked retailers fetched once on mount
  useEffect(() => {
    fetchLinkedRetailers();
  }, []);

  // Reset to first page when result set changes
  useEffect(() => {
    setCurrentPage(1);
  }, [retailers]);

  const handleSendRequest = async () => {
    if (!selectedRetailer) return;
    setSendingRequest(true);
    try {
      await retailerService.sendLinkRequest(selectedRetailer.id, requestMessage);
      Alert.alert('Success', 'Link request sent successfully!');
      setRequestModalVisible(false);
      setRequestMessage('');
      setSelectedRetailer(null);
      fetchRetailers();
      fetchMyRequests();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.error || 'Failed to send request');
    } finally {
      setSendingRequest(false);
    }
  };

  const handleCancelRequest = async (requestId: number | string) => {
    setCancellingId(requestId);
    try {
      await retailerService.cancelLinkRequest(requestId);
      showToast('Request cancelled');
      if (Platform.OS !== 'android') Alert.alert('Cancelled', 'Request cancelled');
      fetchRetailers();
      fetchMyRequests();
    } catch (error: any) {
      Alert.alert('Error', 'Failed to cancel request');
    } finally {
      setCancellingId(null);
    }
  };

  const handleRefresh = () => {
    fetchRetailers();
    fetchLinkedRetailers();
    fetchMyRequests();
    showToast('Refreshed retailer list');
  };

  const handleShowAll = () => {
    setProvince(undefined);
    setDistrict(undefined);
    setSector(undefined);
    fetchRetailers();
  };

  const handleClear = () => {
    setProvince(undefined);
    setDistrict(undefined);
    setSector(undefined);
    setRetailers([]);
    fetchRetailers();
  };

  const openSendRequest = (record: any) => {
    setSelectedRetailer(record);
    setRequestModalVisible(true);
  };

  // ---------------- Picker options ----------------
  const pickerOptions = useMemo(() => {
    let opts: { value: string; label: string }[] = [];
    if (pickerType === 'province') {
      opts = PROVINCE_OPTIONS;
    } else if (pickerType === 'district' && province) {
      opts = Object.keys(RWANDA_GEO[province] || {}).map((d) => ({ value: d, label: d }));
    } else if (pickerType === 'sector' && province && district) {
      opts = (RWANDA_GEO[province]?.[district] || []).map((s) => ({ value: s, label: s }));
    }
    const q = pickerSearch.trim().toLowerCase();
    return q ? opts.filter((o) => o.value.toLowerCase().includes(q) || o.label.toLowerCase().includes(q)) : opts;
  }, [pickerType, pickerSearch, province, district]);

  const handlePick = (value: string) => {
    if (pickerType === 'province') {
      setProvince(value);
      setDistrict(undefined); // Reset dependent fields
      setSector(undefined);
    } else if (pickerType === 'district') {
      setDistrict(value);
      setSector(undefined);
    } else if (pickerType === 'sector') {
      setSector(value);
    }
    setPickerType(null);
    setPickerSearch('');
  };

  const provinceLabel = PROVINCE_OPTIONS.find((p) => p.value === province)?.label;

  // ---------------- Status tag (same as web getStatusTag) ----------------
  const renderStatusTag = (record: any) => {
    if (record.isLinked) {
      return <Tag color="green" icon="checkmark-circle-outline" label="Linked" />;
    }
    if (record.requestStatus === 'pending') {
      return <Tag color="orange" icon="time-outline" label="Request Pending" />;
    }
    if (record.requestStatus === 'approved') {
      return <Tag color="green" icon="checkmark-circle-outline" label="Approved" />;
    }
    if (record.requestStatus === 'rejected') {
      return <Tag color="red" icon="close-circle-outline" label="Rejected" />;
    }
    return <Tag color="default" label="Not Linked" />;
  };

  // ---------------- Pagination ----------------
  const totalPages = Math.max(1, Math.ceil(retailers.length / PAGE_SIZE));
  const pagedRetailers = retailers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      automaticallyAdjustKeyboardInsets={true}
      keyboardShouldPersistTaps="always"
    >
      {/* Title */}
      <View style={styles.titleRow}>
        <Ionicons name="link-outline" size={24} color={colors.textPrimary} style={{ marginRight: 8 }} />
        <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>Discover Retailers</Text>
      </View>

      {/* Approved info (only when approved by >= 1 retailer) */}
      {approvedRetailersCount > 0 ? (
        <View
          style={[
            styles.alertBox,
            styles.alertSuccess,
            isDark && { backgroundColor: '#064e3b', borderColor: '#059669' },
          ]}
        >
          <Ionicons name="checkmark-circle" size={20} color="#52c41a" style={styles.alertIcon} />
          <View style={styles.alertTextCol}>
            <Text style={[styles.alertTitle, { color: colors.textPrimary }]}>
              You are approved by {approvedRetailersCount} retailer{approvedRetailersCount > 1 ? 's' : ''}
            </Text>
            <Text style={[styles.alertDesc, { color: colors.textSecondary }]}>
              You can place orders from any retailer that has approved your link request. You can also send requests to other retailers.
            </Text>
          </View>
        </View>
      ) : null}

      {/* Guidance when no approvals & no pending */}
      {approvedRetailersCount === 0 && pendingRequests.length === 0 ? (
        <View
          style={[
            styles.alertBox,
            styles.alertWarning,
            isDark && { backgroundColor: '#451a03', borderColor: '#b45309' },
          ]}
        >
          <Ionicons name="alert-circle" size={20} color="#faad14" style={styles.alertIcon} />
          <View style={styles.alertTextCol}>
            <Text style={[styles.alertTitle, { color: colors.textPrimary }]}>Link to Retailers</Text>
            <Text style={[styles.alertDesc, { color: colors.textSecondary }]}>
              Send link requests to retailers you want to buy from. Once approved, you can place orders. You can link to multiple retailers!
            </Text>
          </View>
        </View>
      ) : null}

      {/* My Linked Retailers (only when there are any) */}
      {linkedRetailers.length > 0 ? (
        <View style={[styles.card, styles.linkedCardBorder, { backgroundColor: colors.card }]}>
          <View style={styles.cardHeader}>
            <Ionicons name="link" size={18} color={colors.textPrimary} style={{ marginRight: 6 }} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>My Linked Retailers</Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ minWidth: 490 }}>
              <View
                style={[
                  styles.tableHeader,
                  { backgroundColor: isDark ? colors.inputBg : '#fafafa', borderBottomColor: colors.border },
                ]}
              >
                <Text style={[styles.tableColHeader, { width: 150, color: colors.textSecondary }]}>Retailer</Text>
                <Text style={[styles.tableColHeader, { width: 230, color: colors.textSecondary }]}>Location</Text>
                <Text style={[styles.tableColHeader, { width: 110, textAlign: 'right', color: colors.textSecondary }]}>Action</Text>
              </View>

              {linkedRetailers.map((item) => (
                <View key={item.id} style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                  <View style={{ width: 150, flexDirection: 'row', alignItems: 'center', paddingRight: 10 }}>
                    <Ionicons name="storefront-outline" size={16} color={colors.textMuted} style={{ marginRight: 6 }} />
                    <Text style={[styles.shopNameText, { color: colors.textPrimary }]} numberOfLines={2}>
                      {item.shopName || item.name}
                    </Text>
                  </View>
                  <View style={{ width: 230, paddingRight: 10, justifyContent: 'center' }}>
                    <Text style={[styles.locationText, { color: colors.textSecondary }]} numberOfLines={2}>
                      {item.address || ''}
                    </Text>
                  </View>
                  <View style={{ width: 110, alignItems: 'flex-end', justifyContent: 'center' }}>
                    <TouchableOpacity
                      style={[styles.btnPrimary, isDark && { backgroundColor: '#1d4ed8' }]}
                      activeOpacity={0.8}
                      onPress={() => onNavigateToShop(String(item.id))}
                    >
                      <Ionicons name="cart-outline" size={13} color="#ffffff" style={{ marginRight: 4 }} />
                      <Text style={styles.btnPrimaryText}>Shop Now</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      ) : null}

      {/* Pending Requests */}
      {pendingRequests.length > 0 ? (
        <View style={styles.card}>
          <Text style={[styles.cardTitle, { marginBottom: 10, fontSize: 14 }]}>Pending Requests</Text>
          {pendingRequests.map((req) => (
            <View key={req.id} style={[styles.alertBox, styles.alertWarning, { marginBottom: 8 }]}>
              <Ionicons name="alert-circle" size={18} color="#faad14" style={styles.alertIcon} />
              <View style={styles.alertTextCol}>
                <Text style={styles.alertTitle}>Request to {req.retailerName}</Text>
                <Text style={styles.alertDesc}>
                  Sent on {req.createdAt ? new Date(req.createdAt).toLocaleDateString() : '-'}. Waiting for retailer approval.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.btnDangerSmall}
                onPress={() => handleCancelRequest(req.id)}
                disabled={cancellingId === req.id}
              >
                {cancellingId === req.id ? (
                  <ActivityIndicator size="small" color="#ff4d4f" />
                ) : (
                  <Text style={styles.btnDangerText}>Cancel</Text>
                )}
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : null}

      {/* Find Store by Location */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.findHeaderRow}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Find Store by Location</Text>
          <View style={styles.headerLinks}>
            <TouchableOpacity style={styles.linkBtn} onPress={handleRefresh}>
              <Ionicons name="search-outline" size={13} color="#1677ff" />
              <Text style={styles.linkBtnText}>Refresh</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.linkBtn, { marginLeft: 14 }]} onPress={handleShowAll}>
              <Text style={styles.linkBtnText}>Show All Retailers</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Province / District / Sector selects */}
        <View style={styles.selectsWrap}>
          <SelectBox
            placeholder="Select Province"
            value={provinceLabel}
            onPress={() => setPickerType('province')}
            onClear={province ? () => { setProvince(undefined); setDistrict(undefined); setSector(undefined); } : undefined}
          />
          <SelectBox
            placeholder="Select District"
            value={district}
            disabled={!province}
            onPress={() => setPickerType('district')}
            onClear={district ? () => { setDistrict(undefined); setSector(undefined); } : undefined}
          />
          <SelectBox
            placeholder="Select Sector"
            value={sector}
            disabled={!district}
            onPress={() => setPickerType('sector')}
            onClear={sector ? () => setSector(undefined) : undefined}
          />

          <View style={styles.filterButtonsRow}>
            <TouchableOpacity style={[styles.findStoresButton, isDark && { backgroundColor: '#1d4ed8' }]} onPress={fetchRetailers} activeOpacity={0.85}>
              <Ionicons name="search" size={14} color="#ffffff" style={{ marginRight: 4 }} />
              <Text style={styles.findStoresButtonText}>Find Stores</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.clearButton,
                { backgroundColor: colors.inputBg, borderColor: colors.border },
              ]}
              onPress={handleClear}
              activeOpacity={0.85}
            >
              <Text style={[styles.clearButtonText, { color: colors.textPrimary }]}>Clear</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Results */}
        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#1677ff" />
          </View>
        ) : retailers.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="file-tray-outline" size={42} color="#d9d9d9" />
            <Text style={styles.emptyText}>No retailers found</Text>
          </View>
        ) : (
          <>
            {pagedRetailers.map((record) => {
              const isApproved = record.requestStatus === 'approved' || record.isLinked;
              const isPending = record.requestStatus === 'pending';
              const isRejected = record.requestStatus === 'rejected';
              const noRequest = !record.requestStatus;
              const productCount = Number(record.productCount || 0);
              const matchedReq = myRequests.find((r) => r.retailerId === record.id);
              const phoneDisplay = record.phone || record.user?.phone || matchedReq?.retailerPhone || 'N/A';

              return (
                <View key={record.id} style={[styles.retailerCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  {/* Retailer */}
                  <View style={styles.retTopRow}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Ionicons name="storefront-outline" size={15} color={colors.textPrimary} style={{ marginRight: 6 }} />
                        <Text style={[styles.retName, { color: colors.textPrimary }]}>{record.shopName || record.name}</Text>
                        {record.isVerified ? (
                          <Ionicons name="checkmark-circle-outline" size={15} color="#52c41a" style={{ marginLeft: 4 }} />
                        ) : null}
                      </View>
                      <View style={styles.metaRow}>
                        <Ionicons name="location-outline" size={12} color={colors.textMuted} />
                        <Text style={[styles.metaText, { color: colors.textSecondary }]}>{record.address || 'No address'}</Text>
                      </View>
                      <View style={styles.metaRow}>
                        <Ionicons name="call-outline" size={12} color={colors.textMuted} />
                        <Text style={[styles.metaText, { color: colors.textSecondary }]}>{phoneDisplay}</Text>
                      </View>
                    </View>

                    {/* Products badge + status */}
                    <View style={{ alignItems: 'flex-end' }}>
                      <View style={styles.productsRow}>
                        <Text style={styles.productsLabel}>Products</Text>
                        <View style={[styles.countBadge, { backgroundColor: productCount > 0 ? '#52c41a' : '#d9d9d9' }]}>
                          <Text style={styles.countBadgeText}>{productCount}</Text>
                        </View>
                      </View>
                      <View style={{ marginTop: 6 }}>{renderStatusTag(record)}</View>
                    </View>
                  </View>

                  {/* Actions (same 4 cases as web) */}
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={
                        isApproved
                          ? [styles.btnPrimary, isDark && { backgroundColor: '#1d4ed8' }]
                          : [styles.btnDefault, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]
                      }
                      onPress={() => onNavigateToShop(String(record.id))}
                      activeOpacity={0.85}
                    >
                      <Ionicons
                        name="cart-outline"
                        size={13}
                        color={isApproved ? '#ffffff' : colors.textPrimary}
                        style={{ marginRight: 4 }}
                      />
                      <Text style={isApproved ? styles.btnPrimaryText : [styles.btnDefaultText, { color: colors.textPrimary }]}>
                        {isApproved ? 'Shop Now' : 'View Products'}
                      </Text>
                    </TouchableOpacity>

                    {isApproved ? (
                      <Tag color="green" icon="checkmark-circle-outline" label="Approved - Can Buy" />
                    ) : null}

                    {isPending ? (
                      <>
                        <Tag color="orange" icon="time-outline" label="Waiting for Approval" />
                        <TouchableOpacity
                          style={styles.btnDangerSmall}
                          disabled={cancellingId !== null}
                          onPress={() => {
                            const req = myRequests.find((r) => r.retailerId === record.id && r.status === 'pending');
                            if (req) handleCancelRequest(req.id);
                          }}
                        >
                          <Text style={styles.btnDangerText}>Cancel</Text>
                        </TouchableOpacity>
                      </>
                    ) : null}

                    {isRejected ? (
                      <>
                        <Tag color="red" icon="close-circle-outline" label="Rejected" />
                        <TouchableOpacity style={[styles.btnGreen, isDark && { backgroundColor: '#047857' }]} onPress={() => openSendRequest(record)} activeOpacity={0.85}>
                          <Ionicons name="send" size={12} color="#ffffff" style={{ marginRight: 4 }} />
                          <Text style={styles.btnPrimaryText}>Resend Request</Text>
                        </TouchableOpacity>
                      </>
                    ) : null}

                    {noRequest && !record.isLinked ? (
                      <TouchableOpacity style={[styles.btnGreen, isDark && { backgroundColor: '#047857' }]} onPress={() => openSendRequest(record)} activeOpacity={0.85}>
                        <Ionicons name="send" size={12} color="#ffffff" style={{ marginRight: 4 }} />
                        <Text style={styles.btnPrimaryText}>Send Link Request</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              );
            })}

            {/* Pagination (pageSize 10, like web) */}
            {retailers.length > PAGE_SIZE ? (
              <View style={styles.paginationRow}>
                <TouchableOpacity
                  style={[styles.pageBtn, currentPage === 1 && styles.pageBtnDisabled]}
                  disabled={currentPage === 1}
                  onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  <Ionicons name="chevron-back" size={14} color={currentPage === 1 ? '#cbd5e1' : Colors.textPrimary} />
                </TouchableOpacity>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.pageBtn, p === currentPage && styles.pageBtnActive]}
                    onPress={() => setCurrentPage(p)}
                  >
                    <Text style={[styles.pageBtnText, p === currentPage && styles.pageBtnTextActive]}>{p}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.pageBtn, currentPage === totalPages && styles.pageBtnDisabled]}
                  disabled={currentPage === totalPages}
                  onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  <Ionicons name="chevron-forward" size={14} color={currentPage === totalPages ? '#cbd5e1' : Colors.textPrimary} />
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        )}
      </View>

      {/* Location Picker Modal (searchable, like web Select showSearch) */}
      <Modal visible={pickerType !== null} transparent animationType="slide" onRequestClose={() => setPickerType(null)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalContent, { maxHeight: '75%', backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {pickerType === 'province' ? 'Select Province' : pickerType === 'district' ? 'Select District' : 'Select Sector'}
              </Text>
              <TouchableOpacity onPress={() => { setPickerType(null); setPickerSearch(''); }}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {pickerType !== 'province' ? (
              <View style={[styles.pickerSearchWrap, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <Ionicons name="search" size={15} color={colors.textMuted} />
                <TextInput
                  style={[styles.pickerSearchInput, { color: colors.textPrimary }]}
                  placeholder="Search..."
                  placeholderTextColor={colors.textMuted}
                  value={pickerSearch}
                  onChangeText={setPickerSearch}
                />
              </View>
            ) : null}

            <ScrollView keyboardShouldPersistTaps="always">
              {pickerOptions.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>No data</Text>
              ) : (
                pickerOptions.map((opt) => {
                  const selected =
                    (pickerType === 'province' && province === opt.value) ||
                    (pickerType === 'district' && district === opt.value) ||
                    (pickerType === 'sector' && sector === opt.value);
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[
                        styles.pickerOption,
                        { borderBottomColor: colors.border },
                        selected && [styles.pickerOptionSelected, isDark && { backgroundColor: '#172554' }],
                      ]}
                      onPress={() => handlePick(opt.value)}
                    >
                      <Text
                        style={[
                          styles.pickerOptionText,
                          { color: colors.textPrimary },
                          selected && { color: '#1677ff', fontWeight: '700' },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {selected ? <Ionicons name="checkmark" size={16} color="#1677ff" /> : null}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Send Link Request Modal (same content as web) */}
      <Modal visible={requestModalVisible} transparent animationType="slide" onRequestClose={() => setRequestModalVisible(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Send Link Request</Text>
              <TouchableOpacity
                onPress={() => {
                  setRequestModalVisible(false);
                  setRequestMessage('');
                }}
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.alertBox,
                styles.alertInfo,
                isDark && { backgroundColor: '#172554', borderColor: '#1d4ed8' },
              ]}
            >
              <View style={styles.alertTextCol}>
                <Text style={[styles.alertTitle, { color: colors.textPrimary }]}>Request to link with</Text>
                <Text style={[styles.alertDesc, { color: colors.textSecondary }]}>
                  {selectedRetailer?.shopName || selectedRetailer?.name}
                </Text>
              </View>
            </View>

            <TextInput
              style={[
                styles.messageInput,
                { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
              ]}
              multiline
              numberOfLines={4}
              placeholder="Add a message for the retailer (optional)"
              value={requestMessage}
              onChangeText={setRequestMessage}
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.modalNote}>
              Once your request is approved, you will be able to view products and place orders from this retailer.
            </Text>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setRequestModalVisible(false);
                  setRequestMessage('');
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalSubmitBtn, isDark && { backgroundColor: '#1d4ed8' }]} onPress={handleSendRequest} disabled={sendingRequest}>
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

// ==========================================================
// Small presentational helpers (local to this screen)
// ==========================================================
const TAG_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  green: { bg: '#f6ffed', border: '#b7eb8f', text: '#389e0d' },
  orange: { bg: '#fff7e6', border: '#ffd591', text: '#d46b08' },
  red: { bg: '#fff1f0', border: '#ffa39e', text: '#cf1322' },
  default: { bg: '#fafafa', border: '#d9d9d9', text: 'rgba(0,0,0,0.88)' },
};

const Tag: React.FC<{ color: 'green' | 'orange' | 'red' | 'default'; label: string; icon?: any }> = ({
  color,
  label,
  icon,
}) => {
  const c = TAG_COLORS[color];
  return (
    <View style={[styles.tag, { backgroundColor: c.bg, borderColor: c.border }]}>
      {icon ? <Ionicons name={icon} size={12} color={c.text} style={{ marginRight: 3 }} /> : null}
      <Text style={[styles.tagText, { color: c.text }]}>{label}</Text>
    </View>
  );
};

const SelectBox: React.FC<{
  placeholder: string;
  value?: string;
  disabled?: boolean;
  onPress: () => void;
  onClear?: () => void;
}> = ({ placeholder, value, disabled, onPress, onClear }) => {
  const { isDark, colors } = useTheme();
  return (
    <TouchableOpacity
      style={[
        styles.selectBox,
        { backgroundColor: colors.inputBg, borderColor: colors.border },
        disabled && [styles.selectBoxDisabled, isDark && { backgroundColor: '#0f172a', opacity: 0.55 }],
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
    >
      <Text
        style={[
          styles.selectText,
          { color: colors.textPrimary },
          !value && [styles.selectPlaceholder, { color: colors.textMuted }],
        ]}
        numberOfLines={1}
      >
        {value || placeholder}
      </Text>
      {value && onClear ? (
        <TouchableOpacity onPress={onClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="close-circle" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      ) : (
        <Ionicons name="chevron-down" size={15} color={disabled ? colors.textMuted : colors.textSecondary} />
      )}
    </TouchableOpacity>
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

  // Alerts (antd style)
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  alertSuccess: { backgroundColor: '#f6ffed', borderColor: '#b7eb8f' },
  alertWarning: { backgroundColor: '#fffbe6', borderColor: '#ffe58f' },
  alertInfo: { backgroundColor: '#e6f4ff', borderColor: '#91caff', marginBottom: 12 },
  alertIcon: { marginRight: 10, marginTop: 1 },
  alertTextCol: { flex: 1 },
  alertTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(0,0,0,0.88)',
    marginBottom: 2,
  },
  alertDesc: {
    fontSize: 12,
    color: 'rgba(0,0,0,0.65)',
    lineHeight: 17,
  },

  // Cards
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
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
    borderColor: '#52c41a',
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

  // Linked table
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 6,
    backgroundColor: '#fafafa',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  tableColHeader: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(0,0,0,0.88)',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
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
  },

  // Find header
  findHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  headerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  linkBtnText: {
    fontSize: 12,
    color: '#1677ff',
    fontWeight: '500',
    marginLeft: 3,
  },

  // Selects
  selectsWrap: {
    marginBottom: 14,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#d9d9d9',
    borderRadius: 8,
    backgroundColor: '#ffffff',
    marginBottom: 8,
  },
  selectBoxDisabled: {
    backgroundColor: '#f5f5f5',
  },
  selectText: {
    flex: 1,
    fontSize: 13,
    color: 'rgba(0,0,0,0.88)',
    marginRight: 6,
  },
  selectPlaceholder: {
    color: '#bfbfbf',
  },
  filterButtonsRow: {
    flexDirection: 'row',
    marginTop: 2,
  },
  findStoresButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1677ff',
    paddingVertical: 10,
    borderRadius: 8,
    marginRight: 8,
  },
  findStoresButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  clearButton: {
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d9d9d9',
    borderRadius: 8,
  },
  clearButtonText: {
    fontSize: 13,
    color: 'rgba(0,0,0,0.88)',
  },

  // Empty
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  emptyText: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingVertical: 8,
  },

  // Retailer card
  retailerCard: {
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
  retName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  metaText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginLeft: 4,
    flexShrink: 1,
  },
  productsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  productsLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    marginRight: 5,
  },
  countBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },

  // Tags
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  tagText: {
    fontSize: 11,
    fontWeight: '500',
  },

  // Buttons
  btnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1677ff',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  btnPrimaryText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  btnDefault: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d9d9d9',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  btnDefaultText: {
    color: 'rgba(0,0,0,0.88)',
    fontSize: 12,
    fontWeight: '500',
  },
  btnGreen: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#52c41a',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  btnDangerSmall: {
    borderWidth: 1,
    borderColor: '#ff4d4f',
    backgroundColor: '#ffffff',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 6,
    minWidth: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDangerText: {
    color: '#ff4d4f',
    fontSize: 12,
    fontWeight: '500',
  },

  // Pagination
  paginationRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  pageBtn: {
    minWidth: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d9d9d9',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 6,
  },
  pageBtnActive: {
    borderColor: '#1677ff',
  },
  pageBtnDisabled: {
    opacity: 0.5,
  },
  pageBtnText: {
    fontSize: 12,
    color: 'rgba(0,0,0,0.88)',
  },
  pageBtnTextActive: {
    color: '#1677ff',
    fontWeight: '700',
  },

  // Modals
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
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  modalNote: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 16,
    lineHeight: 17,
  },
  messageInput: {
    borderWidth: 1,
    borderColor: '#d9d9d9',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: Colors.textPrimary,
    minHeight: 90,
    textAlignVertical: 'top',
    backgroundColor: '#ffffff',
    marginBottom: 10,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  modalCancelBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#d9d9d9',
    borderRadius: 8,
  },
  modalCancelText: {
    fontSize: 14,
    color: 'rgba(0,0,0,0.88)',
  },
  modalSubmitBtn: {
    backgroundColor: '#1677ff',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    minWidth: 110,
    alignItems: 'center',
  },
  modalSubmitText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },

  // Picker
  pickerSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d9d9d9',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    marginBottom: 10,
  },
  pickerSearchInput: {
    flex: 1,
    marginLeft: 6,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  pickerOptionSelected: {
    backgroundColor: '#e6f4ff',
  },
  pickerOptionText: {
    fontSize: 14,
    color: Colors.textPrimary,
  },
});
