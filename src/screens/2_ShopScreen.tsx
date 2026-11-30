import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Modal,
  Dimensions,
  Alert,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../theme/colors';
import { shopService, profileService } from '../services/apiServices';

const { width } = Dimensions.get('window');
const PRODUCT_CARD_WIDTH = (width - 44) / 2;

interface ShopScreenProps {
  onNavigateToOrders: () => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({ onNavigateToOrders }) => {
  const [loading, setLoading] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Store & Location State
  const [linkedStores, setLinkedStores] = useState<any[]>([]);
  const [activeStore, setActiveStore] = useState<{ id: string; name: string; address: string } | null>(null);
  const [storeModalVisible, setStoreModalVisible] = useState(false);
  const [currentLocation, setCurrentLocation] = useState('');
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [gasRewardWalletId, setGasRewardWalletId] = useState<string | null>(null);

  // Catalog Data
  const [categories, setCategories] = useState<string[]>(['All Items']);
  const [activeCategory, setActiveCategory] = useState('All Items');
  const [products, setProducts] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Cart State
  const [cart, setCart] = useState<{ [id: string]: number }>({});
  const [cartModalVisible, setCartModalVisible] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'dashboard' | 'credit' | 'momo'>('dashboard');
  const [momoPhone, setMomoPhone] = useState('');

  // Load Initial Customer Profile & Stores
  const loadInitialProfile = async () => {
    setLoading(true);
    try {
      const [profileRes, catRes] = await Promise.all([
        profileService.getProfile(),
        shopService.getCategories(),
      ]);

      if (profileRes.data?.success && profileRes.data?.data) {
        const data = profileRes.data.data;
        setGasRewardWalletId(data.gas_reward_wallet_id || data.phone || null);
        if (data.address) setCurrentLocation(data.address);
        if (data.phone) setMomoPhone(data.phone);

        if (data.linkedRetailers && data.linkedRetailers.length > 0) {
          setLinkedStores(data.linkedRetailers);
          const firstStore = data.linkedRetailers[0];
          setActiveStore({
            id: String(firstStore.id),
            name: firstStore.shopName || firstStore.name,
            address: firstStore.address || '',
          });
          loadProductsForStore(String(firstStore.id));
        } else {
          setStoreModalVisible(true);
        }
      }

      if (catRes.data?.categories) {
        const catNames = catRes.data.categories.map((c: any) => c.name || c.title);
        setCategories(['All Items', ...catNames]);
      }
    } catch (err: any) {
      console.error('[Shop Init Error]', err.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadProductsForStore = async (storeId: string) => {
    setLoadingProducts(true);
    try {
      const res = await shopService.getProducts({ retailerId: storeId });
      if (res.data?.products) {
        setProducts(res.data.products);
      } else if (res.data?.data) {
        setProducts(res.data.data);
      }
    } catch (err: any) {
      console.error('[Shop Load Products Error]', err.response?.data || err.message);
      Alert.alert('Store Notice', 'Could not load products for this retailer.');
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    loadInitialProfile();
  }, []);

  const filteredProducts = products.filter((p) => {
    const matchCat =
      activeCategory === 'All Items' ||
      (p.category && p.category.toLowerCase() === activeCategory.toLowerCase());
    const matchQuery =
      (p.name || p.title || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchQuery;
  });

  const cartItemCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = Object.entries(cart).reduce((sum, [id, qty]) => {
    const prod = products.find((p) => String(p.id) === id);
    return sum + (prod ? (prod.price || 0) * qty : 0);
  }, 0);

  const handleUpdateQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      const current = prev[productId] || 0;
      const next = current + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const handleCheckoutSubmit = async () => {
    if (!activeStore) {
      Alert.alert('Store Required', 'Please select a linked store before ordering.');
      return;
    }

    setSubmittingOrder(true);
    try {
      let backendMethod: 'wallet' | 'credit_wallet' | 'mobile_money' = 'wallet';
      if (paymentMethod === 'credit') backendMethod = 'credit_wallet';
      if (paymentMethod === 'momo') backendMethod = 'mobile_money';

      const payload = {
        retailerId: Number(activeStore.id),
        items: Object.entries(cart).map(([id, qty]) => {
          const prod = products.find((p) => String(p.id) === id);
          return {
            productId: Number(id),
            quantity: qty,
            price: prod ? prod.price : 0,
          };
        }),
        paymentMethod: backendMethod,
        phone: backendMethod === 'mobile_money' ? momoPhone : undefined,
        gasRewardWalletId: paymentMethod === 'credit' ? null : gasRewardWalletId,
        total: cartTotal,
      };

      const res = await shopService.createOrder(payload);

      if (res.data?.success) {
        const orderStatus = res.data.order?.status;
        if (orderStatus === 'pending_payment') {
          Alert.alert(
            'Payment Request Sent',
            'Please approve the prompt sent to your phone. The order will be confirmed upon PIN approval.',
            [
              {
                text: 'Track Order',
                onPress: () => {
                  setCart({});
                  setCartModalVisible(false);
                  onNavigateToOrders();
                },
              },
            ]
          );
        } else {
          Alert.alert(
            'Order Confirmed!',
            `Order successfully placed with ${activeStore.name}! Free Gas Rewards have been added to your Gas Reward ID: ${gasRewardWalletId}`,
            [
              {
                text: 'View Orders',
                onPress: () => {
                  setCart({});
                  setCartModalVisible(false);
                  onNavigateToOrders();
                },
              },
            ]
          );
        }
      }
    } catch (err: any) {
      console.error('[Checkout Error]', err.response?.data || err.message);
      const msg = err.response?.data?.error || err.response?.data?.message || 'Payment / Order creation failed';
      Alert.alert('Checkout Failed', msg);
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Hero Green Gradient Header */}
        <LinearGradient colors={['#10b981', '#059669']} style={styles.heroBanner}>
          <View style={styles.heroTopRow}>
            <View>
              <Text style={styles.welcomeText}>WELCOME TO BIG SHOP</Text>
              <TouchableOpacity
                style={styles.locationChip}
                activeOpacity={0.8}
                onPress={() => setLocationModalVisible(true)}
              >
                <Ionicons name="location-sharp" size={13} color="#ffffff" style={{ marginRight: 3 }} />
                <Text style={styles.locationChipText}>{currentLocation} (Change)</Text>
              </TouchableOpacity>
            </View>

            {/* Cart Pill in Hero Header */}
            <TouchableOpacity
              style={styles.heroCartPill}
              activeOpacity={0.8}
              onPress={() => setCartModalVisible(true)}
            >
              <Ionicons name="cart-outline" size={16} color="#059669" />
              <Text style={styles.heroCartPillText}>{cartTotal.toLocaleString()} RWF</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.heroTitle}>Freshness at your doorstep.</Text>

          {/* Search Input */}
          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color={Colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search products..."
              placeholderTextColor={Colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </LinearGradient>

        {/* Categories Bar */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesBar}>
          {categories.map((cat) => {
            const isActive = activeCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.categoryPill, isActive && styles.categoryPillActive]}
                onPress={() => setActiveCategory(cat)}
              >
                <Text style={[styles.categoryPillText, isActive && styles.categoryPillTextActive]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Active Store Indicator / Switcher */}
        {activeStore ? (
          <View style={styles.activeStoreBanner}>
            <View style={styles.storeIconCircle}>
              <Ionicons name="storefront" size={16} color="#ffffff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.activeStoreLabel}>Shopping from:</Text>
              <Text style={styles.activeStoreName}>{activeStore.name}</Text>
            </View>
            <TouchableOpacity style={styles.switchStoreBtn} onPress={() => setStoreModalVisible(true)}>
              <Text style={styles.switchStoreText}>Change Store</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.emptyStoreContainer}>
            <Ionicons name="storefront-outline" size={54} color="#94a3b8" />
            <Text style={styles.emptyStoreTitle}>Choose a Store to Begin</Text>
            <Text style={styles.emptyStoreSub}>
              Browse available retailers or go to 'Find & Link Retailer' to send a link request
            </Text>
            <TouchableOpacity style={styles.selectStoreBtn} onPress={() => setStoreModalVisible(true)}>
              <Text style={styles.selectStoreBtnText}>Select a Store</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Product Grid */}
        {loadingProducts ? (
          <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 40 }} />
        ) : activeStore && filteredProducts.length === 0 ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <Ionicons name="cube-outline" size={44} color={Colors.textMuted} />
            <Text style={{ marginTop: 10, color: Colors.textMuted, fontSize: 13 }}>No products available in this category.</Text>
          </View>
        ) : (
          <View style={styles.productGrid}>
            {filteredProducts.map((product) => {
              const pId = String(product.id);
              const qty = cart[pId] || 0;
              const imgUrl = product.image || product.thumbnail;
              // || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=400'
              return (
                <View key={pId} style={styles.productCard}>
                  <Image source={{ uri: imgUrl }} style={styles.productImage} resizeMode="cover" />
                  <View style={styles.stockBadge}>
                    <Text style={styles.stockBadgeText}>{product.stock || product.inventory_quantity || 0} in stock</Text>
                  </View>

                  <View style={styles.productInfo}>
                    <Text style={styles.productName} numberOfLines={2}>
                      {product.name || product.title}
                    </Text>
                    <Text style={styles.productPrice}>{(product.price || 0).toLocaleString()} RWF</Text>

                    {qty === 0 ? (
                      <TouchableOpacity
                        style={styles.addBtn}
                        activeOpacity={0.8}
                        onPress={() => handleUpdateQuantity(pId, 1)}
                      >
                        <Ionicons name="add" size={16} color="#ffffff" />
                        <Text style={styles.addBtnText}>Add</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.qtyStepper}>
                        <TouchableOpacity style={styles.stepBtn} onPress={() => handleUpdateQuantity(pId, -1)}>
                          <Ionicons name="remove" size={14} color="#ffffff" />
                        </TouchableOpacity>
                        <Text style={styles.qtyText}>{qty}</Text>
                        <TouchableOpacity style={styles.stepBtn} onPress={() => handleUpdateQuantity(pId, 1)}>
                          <Ionicons name="add" size={14} color="#ffffff" />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Floating Bottom-Right Cart Action Button */}
      <TouchableOpacity
        style={styles.floatingCartBtn}
        activeOpacity={0.85}
        onPress={() => setCartModalVisible(true)}
      >
        <Ionicons name="cart" size={26} color="#ffffff" />
        {cartItemCount > 0 && (
          <View style={styles.floatingBadge}>
            <Text style={styles.floatingBadgeText}>{cartItemCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      {/* "Select a Store" Modal */}
      <Modal visible={storeModalVisible} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.selectStoreModalCard}>
            <View style={styles.selectStoreHeader}>
              <Text style={styles.selectStoreTitle}>Select a Store</Text>
              <TouchableOpacity onPress={() => setStoreModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {linkedStores.length === 0 ? (
              <Text style={{ textAlign: 'center', padding: 20, color: Colors.textMuted }}>
                No approved linked stores. Please link a store under 'Find & Link Retailer'.
              </Text>
            ) : (
              linkedStores.map((store) => (
                <TouchableOpacity
                  key={store.id}
                  style={styles.storeCardRow}
                  activeOpacity={0.7}
                  onPress={() => {
                    const chosen = {
                      id: String(store.id),
                      name: store.shopName || store.name,
                      address: store.address || '',
                    };
                    setActiveStore(chosen);
                    loadProductsForStore(String(store.id));
                    setStoreModalVisible(false);
                  }}
                >
                  <View style={styles.storeThumbSquare}>
                    <Ionicons name="storefront" size={24} color="#94a3b8" />
                  </View>
                  <View style={styles.storeInfoCol}>
                    <Text style={styles.modalStoreName}>{store.shopName || store.name}</Text>
                    <Text style={styles.modalStoreAddress} numberOfLines={2}>
                      {store.address || ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={Colors.textMuted} />
                </TouchableOpacity>
              ))
            )}
          </View>
        </View>
      </Modal>

      {/* Location Modal */}
      <Modal visible={locationModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.locationModalCard}>
            <View style={styles.selectStoreHeader}>
              <Text style={styles.selectStoreTitle}>Delivery Location</Text>
              <TouchableOpacity onPress={() => setLocationModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 13, color: Colors.textSecondary, marginBottom: 14 }}>
              Enter your current residential address or sector:
            </Text>
            <TextInput
              style={styles.inputBoxSingle}
              value={currentLocation}
              onChangeText={setCurrentLocation}
              placeholder="e.g. Gisozi, Gasabo"
            />
            <TouchableOpacity
              style={styles.confirmCheckoutBtn}
              onPress={() => setLocationModalVisible(false)}
            >
              <Text style={styles.confirmCheckoutText}>Save Location</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Cart & Checkout Drawer Modal */}
      <Modal visible={cartModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.cartDrawerContainer}>
            <View style={styles.cartHeader}>
              <Text style={styles.cartTitle}>Your Shopping Cart</Text>
              <TouchableOpacity onPress={() => setCartModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: 260 }}
              automaticallyAdjustKeyboardInsets={true}
              keyboardShouldPersistTaps="always"
            >
              {Object.entries(cart).length === 0 ? (
                <Text style={{ textAlign: 'center', padding: 20, color: Colors.textMuted }}>Your cart is empty</Text>
              ) : (
                Object.entries(cart).map(([id, qty]) => {
                  const item = products.find((p) => String(p.id) === id);
                  if (!item) return null;
                  return (
                    <View key={id} style={styles.cartItemRow}>
                      <Image
                        source={{ uri: item.image || item.thumbnail || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=400' }}
                        style={styles.cartItemThumb}
                      />
                      <View style={{ flex: 1, marginHorizontal: 10 }}>
                        <Text style={styles.cartItemName} numberOfLines={1}>
                          {item.name || item.title}
                        </Text>
                        <Text style={styles.cartItemPrice}>{(item.price || 0).toLocaleString()} RWF</Text>
                      </View>
                      <View style={styles.cartStepperMini}>
                        <TouchableOpacity onPress={() => handleUpdateQuantity(id, -1)}>
                          <Ionicons name="remove-circle-outline" size={20} color={Colors.danger} />
                        </TouchableOpacity>
                        <Text style={{ marginHorizontal: 8, fontWeight: '700' }}>{qty}</Text>
                        <TouchableOpacity onPress={() => handleUpdateQuantity(id, 1)}>
                          <Ionicons name="add-circle-outline" size={20} color={Colors.primary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>

            {/* Payment & Rewards Banner */}
            <View style={styles.rewardAlert}>
              <Ionicons name="gift-outline" size={18} color="#065f46" style={{ marginRight: 6 }} />
              <Text style={styles.rewardAlertText}>
                Gas Reward ID: <Text style={{ fontWeight: '800' }}>{gasRewardWalletId || 'Auto'}</Text> (Earns 12% Free Gas)
              </Text>
            </View>

            {/* Payment Method Selector */}
            <Text style={styles.paymentSectionLabel}>Payment Method:</Text>
            <View style={styles.paymentMethodsRow}>
              <TouchableOpacity
                style={[styles.paymentMethodOption, paymentMethod === 'dashboard' && styles.paymentMethodOptionActive]}
                onPress={() => setPaymentMethod('dashboard')}
              >
                <Text style={[styles.paymentMethodText, paymentMethod === 'dashboard' && styles.paymentMethodTextActive]}>
                  Dashboard Wallet
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.paymentMethodOption, paymentMethod === 'credit' && styles.paymentMethodOptionActive]}
                onPress={() => setPaymentMethod('credit')}
              >
                <Text style={[styles.paymentMethodText, paymentMethod === 'credit' && styles.paymentMethodTextActive]}>
                  Credit Wallet
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.paymentMethodOption, paymentMethod === 'momo' && styles.paymentMethodOptionActive]}
                onPress={() => setPaymentMethod('momo')}
              >
                <Text style={[styles.paymentMethodText, paymentMethod === 'momo' && styles.paymentMethodTextActive]}>
                  MTN MoMo
                </Text>
              </TouchableOpacity>
            </View>

            {paymentMethod === 'momo' && (
              <TextInput
                style={[styles.inputBoxSingle, { marginBottom: 12 }]}
                placeholder="Enter MTN MoMo Number (e.g. 078XXXXXXX)"
                value={momoPhone}
                onChangeText={setMomoPhone}
                keyboardType="phone-pad"
              />
            )}

            {/* Cart Total & Checkout Button */}
            <View style={styles.cartFooter}>
              <View>
                <Text style={styles.cartTotalLabel}>Total Amount:</Text>
                <Text style={styles.cartTotalValue}>{cartTotal.toLocaleString()} RWF</Text>
              </View>
              <TouchableOpacity
                style={[styles.confirmCheckoutBtn, (cartTotal === 0 || submittingOrder) && { backgroundColor: Colors.textMuted }]}
                disabled={cartTotal === 0 || submittingOrder}
                onPress={handleCheckoutSubmit}
              >
                {submittingOrder ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.confirmCheckoutText}>Confirm & Pay</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    paddingBottom: 90,
  },
  heroBanner: {
    padding: 16,
    paddingTop: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  welcomeText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 20,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  locationChipText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '600',
  },
  heroCartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  heroCartPillText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '800',
    marginLeft: 4,
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
    marginTop: 10,
    marginBottom: 14,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  categoriesBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  categoryPill: {
    backgroundColor: '#ffffff',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  categoryPillActive: {
    backgroundColor: '#065f46',
    borderColor: '#065f46',
  },
  categoryPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  categoryPillTextActive: {
    color: '#ffffff',
  },
  activeStoreBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    marginHorizontal: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginBottom: 12,
  },
  storeIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  activeStoreLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  activeStoreName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  switchStoreBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
  },
  switchStoreText: {
    fontSize: 11,
    color: Colors.primary,
    fontWeight: '700',
  },
  emptyStoreContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
    backgroundColor: '#ffffff',
    margin: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyStoreTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 12,
  },
  emptyStoreSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
    lineHeight: 18,
  },
  selectStoreBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  selectStoreBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  productCard: {
    width: PRODUCT_CARD_WIDTH,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  productImage: {
    width: '100%',
    height: 120,
    backgroundColor: '#f1f5f9',
  },
  stockBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  stockBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '600',
  },
  productInfo: {
    padding: 10,
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    minHeight: 34,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.primary,
    marginTop: 4,
    marginBottom: 8,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 7,
    borderRadius: 6,
  },
  addBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#065f46',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  stepBtn: {
    padding: 2,
  },
  qtyText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  floatingCartBtn: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  floatingBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: Colors.accent,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  floatingBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  selectStoreModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    maxHeight: '80%',
  },
  selectStoreHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  selectStoreTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  storeCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  storeThumbSquare: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  storeInfoCol: {
    flex: 1,
  },
  modalStoreName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  modalStoreAddress: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  locationModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  inputBoxSingle: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: '#f8fafc',
    marginBottom: 14,
  },
  cartDrawerContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  cartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  cartTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  cartItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  cartItemThumb: {
    width: 44,
    height: 44,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
  },
  cartItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cartItemPrice: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: '700',
    marginTop: 2,
  },
  cartStepperMini: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rewardAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    padding: 10,
    borderRadius: 8,
    marginVertical: 12,
  },
  rewardAlertText: {
    fontSize: 11,
    color: '#065f46',
    fontWeight: '600',
    flex: 1,
  },
  paymentSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  paymentMethodsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  paymentMethodOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 3,
  },
  paymentMethodOptionActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  paymentMethodText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  paymentMethodTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  cartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: 14,
  },
  cartTotalLabel: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  cartTotalValue: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.textPrimary,
  },
  confirmCheckoutBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 10,
  },
  confirmCheckoutText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
