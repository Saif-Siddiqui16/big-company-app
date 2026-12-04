import React, { useState, useEffect, useRef } from 'react';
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
  useWindowDimensions,
  AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { shopService, profileService, gasService } from '../services/apiServices';

const { width } = Dimensions.get('window');
const PRODUCT_CARD_WIDTH = (width - 44) / 2;

const getProductDetails = (p: any): { price: number; stock: number } | null => {
  if (!p) return null;
  if (p.price !== undefined) {
    return { price: Number(p.price) || 0, stock: Number(p.stock ?? 0) };
  }
  if (p.variants && p.variants.length > 0) {
    const v = p.variants[0];
    const rwf = v.prices?.find((x: any) => x.currency_code?.toLowerCase() === 'rwf')?.amount;
    const price = Number(rwf ?? v.prices?.[0]?.amount ?? 0);
    const stock = Number(v.inventory_quantity ?? 0);
    return { price, stock };
  }
  return null;
};

interface ShopScreenProps {
  onNavigateToOrders: () => void;
  initialRetailerId?: string | null;
  onNavigateToDiscover?: () => void;
  onCartCountChange?: (count: number) => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  onNavigateToOrders,
  initialRetailerId,
  onNavigateToDiscover,
  onCartCountChange,
}) => {
  const { isDark, colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const [loading, setLoading] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Store & Location State
  const [linkedStores, setLinkedStores] = useState<any[]>([]);
  const [activeStore, setActiveStore] = useState<{ id: string; name: string; address: string } | null>(null);
  const [canBuy, setCanBuy] = useState(true);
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
  const [checkoutModalVisible, setCheckoutModalVisible] = useState(false);
  const [paymentCategory, setPaymentCategory] = useState<'big_wallet' | 'mobile_money'>('big_wallet');
  const [paymentSubOption, setPaymentSubOption] = useState<'dashboard' | 'credit' | 'mtn' | 'airtel'>('dashboard');
  const [gasRewardShare, setGasRewardShare] = useState<number>(12);
  const [momoPhone, setMomoPhone] = useState('');
  const [paymentFeedbackModal, setPaymentFeedbackModal] = useState<'mobile_money_pending' | 'wallet_complete' | null>(null);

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

        const linked: any[] = data.linkedRetailers || [];
        setLinkedStores(linked);

        if (initialRetailerId) {
          const matched = linked.find((s) => String(s.id) === String(initialRetailerId));
          if (matched) {
            setActiveStore({
              id: String(matched.id),
              name: matched.shopName || matched.name,
              address: matched.address || '',
            });
            setCanBuy(true);
          } else {
            setActiveStore({
              id: String(initialRetailerId),
              name: 'Retailer',
              address: '',
            });
            setCanBuy(false);
          }
          loadProductsForStore(String(initialRetailerId), Boolean(matched));
        } else if (linked.length > 0) {
          const firstStore = linked[0];
          setActiveStore({
            id: String(firstStore.id),
            name: firstStore.shopName || firstStore.name,
            address: firstStore.address || '',
          });
          setCanBuy(true);
          loadProductsForStore(String(firstStore.id), true);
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

  const loadProductsForStore = async (storeId: string, defaultCanBuy?: boolean) => {
    setLoadingProducts(true);
    try {
      const res = await shopService.getProducts({ retailerId: storeId });
      if (res.data?.products) {
        setProducts(res.data.products);
      } else if (res.data?.data) {
        setProducts(res.data.data);
      }

      if (res.data?.canBuy !== undefined) {
        setCanBuy(Boolean(res.data.canBuy));
      } else if (defaultCanBuy !== undefined) {
        setCanBuy(defaultCanBuy);
      }

      if (res.data?.retailerInfo) {
        setActiveStore({
          id: String(storeId),
          name: res.data.retailerInfo.shopName || res.data.retailerInfo.name || 'Retailer',
          address: res.data.retailerInfo.address || '',
        });
      }
    } catch (err: any) {
      console.error('[Shop Load Products Error]', err.response?.data || err.message);
      Alert.alert('Store Notice', 'Could not load products for this retailer.');
    } finally {
      setLoadingProducts(false);
    }
  };

  const lastLocalMutationAtRef = useRef<number>(0);

  const loadServerCart = async () => {
    const reqStartedAt = Date.now();
    try {
      const res = await shopService.getCart();
      if (lastLocalMutationAtRef.current >= reqStartedAt - 1500) {
        return;
      }
      if (res.data?.success && Array.isArray(res.data.items)) {
        const nextCart: { [id: string]: number } = {};
        res.data.items.forEach((item: any) => {
          const pId = String(item.productId || item.id);
          const qty = Number(item.quantity) || 0;
          if (qty > 0) nextCart[pId] = qty;
        });
        setCart(nextCart);
      }
    } catch {
      // Non-fatal fallback if backend cart is unavailable
    }
  };

  useEffect(() => {
    loadInitialProfile();
    loadServerCart();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadServerCart();
      }
    });

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        loadServerCart();
      }
    }, 3000);

    return () => {
      sub.remove();
      clearInterval(intervalId);
    };
  }, [initialRetailerId]);

  useEffect(() => {
    if (cartModalVisible) {
      loadServerCart();
    }
  }, [cartModalVisible]);

  // Web parity: Re-fetch fresh reward wallet ID & gas reward share when Checkout modal opens
  useEffect(() => {
    if (!checkoutModalVisible) return;
    const fetchFreshRewardConfig = async () => {
      try {
        const [profileRes, configRes] = await Promise.all([
          profileService.getProfile(),
          gasService.getConfig(),
        ]);
        if (profileRes.data?.success && profileRes.data?.data) {
          setGasRewardWalletId(profileRes.data.data.gas_reward_wallet_id || profileRes.data.data.phone || null);
        }
        if (configRes.data?.success && configRes.data?.data?.gas_reward_share !== undefined) {
          setGasRewardShare(Number(configRes.data.data.gas_reward_share));
        }
      } catch (err) {
        console.error('[Shop Checkout Config Error]', err);
      }
    };
    fetchFreshRewardConfig();
  }, [checkoutModalVisible]);

  const filteredProducts = products.filter((p) => {
    const matchCat =
      activeCategory === 'All Items' ||
      (p.category && p.category.toLowerCase() === activeCategory.toLowerCase());
    const matchQuery =
      (p.name || p.title || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchQuery;
  });

  const cartItemCount = Object.values(cart).reduce((a, b) => a + b, 0);

  useEffect(() => {
    onCartCountChange?.(cartItemCount);
  }, [cartItemCount, onCartCountChange]);

  const cartTotal = Object.entries(cart).reduce((sum, [id, qty]) => {
    const prod = products.find((p) => String(p.id) === id);
    const details = getProductDetails(prod);
    return sum + (details ? details.price * qty : 0);
  }, 0);

  const handleUpdateQuantity = (productId: string, delta: number) => {
    if (delta > 0 && !canBuy) {
      Alert.alert(
        'Link Required',
        'You must be linked to this retailer to add items to cart. Send a link request first.'
      );
      return;
    }

    const prod = products.find((p) => String(p.id) === productId);
    const details = getProductDetails(prod);
    const stock = details?.stock ?? 0;
    const current = cart[productId] || 0;

    if (delta > 0) {
      if (stock <= 0) {
        Alert.alert('Out of Stock', 'This product is out of stock.');
        return;
      }
      if (current >= stock) {
        Alert.alert('Stock Limit', `Only ${stock} units available in stock.`);
        return;
      }
    }

    lastLocalMutationAtRef.current = Date.now();
    setCart((prev) => {
      const prevQty = prev[productId] || 0;
      const next = prevQty + delta;
      const finalQty = next <= 0 ? 0 : Math.min(next, stock > 0 ? stock : next);

      shopService
        .updateCartItem({
          productId: Number(productId) || productId,
          retailerId: activeStore?.id ? Number(activeStore.id) : undefined,
          quantity: finalQty,
        })
        .catch(() => {});

      if (finalQty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: finalQty };
    });
  };

  const handleRemoveFromCart = (productId: string) => {
    lastLocalMutationAtRef.current = Date.now();
    setCart((prev) => {
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
    shopService
      .updateCartItem({
        productId: Number(productId) || productId,
        retailerId: activeStore?.id ? Number(activeStore.id) : undefined,
        quantity: 0,
      })
      .catch(() => {});
  };

  const handleProceedToCheckout = () => {
    if (!canBuy) {
      Alert.alert(
        'Link Required',
        'You must be approved by this retailer before placing orders. Please send a link request and wait for approval.'
      );
      return;
    }

    for (const [id, qty] of Object.entries(cart)) {
      const prod = products.find((p) => String(p.id) === id);
      if (prod) {
        const details = getProductDetails(prod);
        const availableStock = details?.stock ?? 0;
        if (qty > availableStock) {
          Alert.alert(
            'Stock Exceeded',
            `Cannot proceed. ${prod.name || prod.title || 'Product'} quantity in cart (${qty}) exceeds available stock (${availableStock}).`
          );
          return;
        }
      }
    }

    setCartModalVisible(false);
    setCheckoutModalVisible(true);
  };

  const handleSaveLocation = async () => {
    try {
      if (currentLocation.trim()) {
        await profileService.updateProfile({ address: currentLocation.trim() });
      }
    } catch (err) {
      console.error('[Location Update Error]', err);
    } finally {
      setLocationModalVisible(false);
    }
  };

  const handleCheckoutSubmit = async () => {
    if (!activeStore) {
      Alert.alert('Store Required', 'Please select a linked store before ordering.');
      return;
    }
    if (!canBuy) {
      Alert.alert(
        'Link Required',
        'You must be linked to this retailer to place orders. Send a link request first.'
      );
      return;
    }

    let backendMethod: 'wallet' | 'credit_wallet' | 'mobile_money' = 'wallet';
    if (paymentCategory === 'big_wallet') {
      backendMethod = paymentSubOption === 'credit' ? 'credit_wallet' : 'wallet';
    } else if (paymentCategory === 'mobile_money') {
      backendMethod = 'mobile_money';
      const cleaned = momoPhone.replace(/\D/g, '');
      if (!/^[0-9]{10,12}$/.test(cleaned)) {
        Alert.alert('Invalid Phone', 'Please enter a valid 10-digit mobile number.');
        return;
      }
    }

    setSubmittingOrder(true);
    try {
      const isCredit = paymentCategory === 'big_wallet' && paymentSubOption === 'credit';
      const payload = {
        retailerId: Number(activeStore.id),
        items: Object.entries(cart).map(([id, qty]) => {
          const prod = products.find((p) => String(p.id) === id);
          const details = getProductDetails(prod);
          return {
            productId: Number(id),
            quantity: qty,
            price: details ? details.price : 0,
          };
        }),
        paymentMethod: backendMethod,
        phone: backendMethod === 'mobile_money' ? momoPhone.trim() : undefined,
        gasRewardWalletId: isCredit ? null : (gasRewardWalletId || null),
        total: cartTotal,
        metadata: {
          provider: paymentCategory === 'mobile_money' ? paymentSubOption : undefined,
        },
      };

      const res = await shopService.createOrder(payload);

      if (res.data?.success) {
        const orderStatus = res.data.order?.status;
        loadProductsForStore(activeStore.id, canBuy);
        lastLocalMutationAtRef.current = Date.now();
        setCart({});
        shopService.clearCart().catch(() => {});
        setCheckoutModalVisible(false);

        if (backendMethod === 'mobile_money' && orderStatus === 'pending_payment') {
          setPaymentFeedbackModal('mobile_money_pending');
        } else if ((backendMethod === 'wallet' || backendMethod === 'credit_wallet') && orderStatus !== 'pending_payment') {
          setPaymentFeedbackModal('wallet_complete');
        } else if (orderStatus === 'pending_payment') {
          setPaymentFeedbackModal('mobile_money_pending');
        } else {
          setPaymentFeedbackModal('wallet_complete');
        }
      }
    } catch (err: any) {
      console.error('[Checkout Error]', err.response?.data || err.message);
      const msg = err.response?.data?.error || err.response?.data?.message || 'Payment / Order creation failed';
      Alert.alert('Payment Failed', msg);
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Hero Green Gradient Header */}
        <LinearGradient colors={isDark ? ['#064e3b', '#065f46'] : ['#10b981', '#059669']} style={styles.heroBanner}>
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
              style={[styles.heroCartPill, isDark && { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }]}
              activeOpacity={0.8}
              onPress={() => setCartModalVisible(true)}
            >
              <Ionicons name="cart-outline" size={16} color={isDark ? '#34d399' : '#059669'} />
              <Text style={[styles.heroCartPillText, isDark && { color: '#34d399' }]}>{cartTotal.toLocaleString()} RWF</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.heroTitle}>Freshness at your doorstep.</Text>

          {/* Search Input */}
          <View style={[styles.searchBar, { backgroundColor: colors.card }]}>
            <Ionicons name="search" size={18} color={colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, { color: colors.textPrimary }]}
              placeholder="Search products..."
              placeholderTextColor={colors.textMuted}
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
                style={[
                  styles.categoryPill,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  isActive && styles.categoryPillActive,
                ]}
                onPress={() => setActiveCategory(cat)}
              >
                <Text
                  style={[
                    styles.categoryPillText,
                    { color: colors.textSecondary },
                    isActive && styles.categoryPillTextActive,
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Read-Only Banner for unlinked retailers (matching web ShopPage) */}
        {!canBuy && initialRetailerId ? (
          <View style={[styles.readOnlyBanner, isDark && { backgroundColor: '#2a1c08', borderColor: '#78350f' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
              <Ionicons name="lock-closed-outline" size={16} color={isDark ? '#fbbf24' : '#d46b08'} style={{ marginRight: 6 }} />
              <Text style={[styles.readOnlyTitle, isDark && { color: '#fde68a' }]}>Read-Only Mode - Link Required to Order</Text>
            </View>
            <Text style={[styles.readOnlyDesc, isDark && { color: '#fcd34d' }]}>
              You are viewing {activeStore?.name || 'this retailer'}&apos;s products. To place orders, you must first send a link request and wait for approval.
            </Text>
            {onNavigateToDiscover ? (
              <View style={styles.readOnlyActions}>
                <TouchableOpacity style={styles.sendLinkBtn} onPress={onNavigateToDiscover} activeOpacity={0.85}>
                  <Ionicons name="send" size={12} color="#ffffff" style={{ marginRight: 4 }} />
                  <Text style={styles.sendLinkBtnText}>Send Link Request</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.viewAllRetailersBtn} onPress={onNavigateToDiscover} activeOpacity={0.85}>
                  <Text style={styles.viewAllRetailersText}>View All Retailers</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Active Store Indicator / Switcher */}
        {activeStore ? (
          <View
            style={[
              styles.activeStoreBanner,
              { backgroundColor: colors.card, borderColor: isDark ? '#065f46' : '#bbf7d0' },
              !canBuy && {
                borderColor: isDark ? '#b45309' : '#ffd591',
                backgroundColor: isDark ? '#451a03' : '#fffbe6',
              },
            ]}
          >
            <View style={[styles.storeIconCircle, !canBuy && { backgroundColor: '#faad14' }]}>
              <Ionicons name="storefront" size={16} color="#ffffff" />
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.activeStoreLabel, { color: colors.textMuted }]}>
                {canBuy ? 'Linked - Can Order' : 'Not Linked - View Only'}
              </Text>
              <Text style={[styles.activeStoreName, { color: colors.textPrimary }]}>{activeStore.name}</Text>
              {activeStore.address ? (
                <Text style={[styles.activeStoreAddress, { color: colors.textSecondary }]} numberOfLines={1}>
                  {activeStore.address}
                </Text>
              ) : null}
            </View>
            {initialRetailerId && onNavigateToDiscover ? (
              <TouchableOpacity
                style={[styles.switchStoreBtn, { backgroundColor: isDark ? colors.inputBg : '#f1f5f9' }]}
                onPress={onNavigateToDiscover}
              >
                <Text style={styles.switchStoreText}>Back to Retailers</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.switchStoreBtn, { backgroundColor: isDark ? colors.inputBg : '#f1f5f9' }]}
                onPress={() => setStoreModalVisible(true)}
              >
                <Text style={styles.switchStoreText}>Change Store</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={[styles.emptyStoreContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="storefront-outline" size={54} color={colors.textMuted} />
            <Text style={[styles.emptyStoreTitle, { color: colors.textPrimary }]}>Choose a Store to Begin</Text>
            <Text style={[styles.emptyStoreSub, { color: colors.textSecondary }]}>
              Browse available retailers or go to &apos;Find &amp; Link Retailer&apos; to send a link request
            </Text>
            <TouchableOpacity style={[styles.selectStoreBtn, isDark && { backgroundColor: '#047857' }]} onPress={() => setStoreModalVisible(true)}>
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
              const details = getProductDetails(product);
              if (!details) return null;
              const pId = String(product.id);
              const qty = cart[pId] || 0;
              const imgUrl = product.image || product.thumbnail;
              const { price, stock } = details;
              const categoryName = product.categories?.[0]?.name || product.category || 'GENERAL';

              const stockStyle =
                stock === 0
                  ? { bg: '#fff1f0', border: '#ffa39e', text: '#cf1322', label: 'OUT OF STOCK' }
                  : stock <= 5
                  ? { bg: '#fff7e6', border: '#ffd591', text: '#d46b08', label: `${stock} LEFT` }
                  : { bg: '#f1f5f9', border: '#e2e8f0', text: '#475569', label: `${stock} in stock` };

              return (
                <View key={pId} style={[styles.productCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  {imgUrl ? (
                    <Image source={{ uri: imgUrl }} style={styles.productImage} resizeMode="cover" />
                  ) : (
                    <View style={[styles.productImagePlaceholder, isDark && { backgroundColor: colors.inputBg }]}>
                      <Text style={[styles.productPlaceholderText, isDark && { color: colors.textMuted }]}>Product</Text>
                    </View>
                  )}

                  <View style={styles.productInfo}>
                    <View style={styles.cardMetaRow}>
                      <Text style={[styles.cardCategoryText, { color: colors.textMuted }]} numberOfLines={1}>
                        {categoryName}
                      </Text>
                      <View
                        style={[
                          styles.stockTag,
                          { backgroundColor: stockStyle.bg, borderColor: stockStyle.border },
                        ]}
                      >
                        <Text style={[styles.stockTagText, { color: stockStyle.text }]}>
                          {stockStyle.label}
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.productName, { color: colors.textPrimary }]} numberOfLines={2}>
                      {product.name || product.title || 'Product'}
                    </Text>

                    <View style={styles.cardBottomRow}>
                      <Text style={styles.productPrice}>{price.toLocaleString()} RWF</Text>

                      {!canBuy ? (
                        <TouchableOpacity
                          style={styles.lockBtn}
                          onPress={() =>
                            Alert.alert('Link Required', 'Link with this retailer to order')
                          }
                        >
                          <Ionicons name="lock-closed-outline" size={14} color="#94a3b8" />
                        </TouchableOpacity>
                      ) : qty === 0 ? (
                        <TouchableOpacity
                          style={[
                            styles.circleAddBtn,
                            stock === 0 && [styles.circleAddBtnDisabled, isDark && { backgroundColor: colors.border }],
                          ]}
                          activeOpacity={0.8}
                          disabled={stock === 0}
                          onPress={() => handleUpdateQuantity(pId, 1)}
                        >
                          <Ionicons name="add" size={18} color="#ffffff" />
                        </TouchableOpacity>
                      ) : (
                        <View style={styles.qtyStepper}>
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() => handleUpdateQuantity(pId, -1)}
                          >
                            <Ionicons name="remove" size={13} color="#ffffff" />
                          </TouchableOpacity>
                          <Text style={styles.qtyText}>{qty}</Text>
                          <TouchableOpacity
                            style={[styles.stepBtn, qty >= stock && { opacity: 0.4 }]}
                            onPress={() => handleUpdateQuantity(pId, 1)}
                          >
                            <Ionicons name="add" size={13} color="#ffffff" />
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Floating Bottom-Right Cart Action Button */}
      <TouchableOpacity
        style={[styles.floatingCartBtn, isDark && { backgroundColor: '#047857' }]}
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
          <View style={[styles.selectStoreModalCard, { backgroundColor: colors.card }]}>
            <View style={styles.selectStoreHeader}>
              <Text style={[styles.selectStoreTitle, { color: colors.textPrimary }]}>Select a Store</Text>
              <TouchableOpacity onPress={() => setStoreModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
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
                  style={[styles.storeCardRow, { borderColor: colors.border, backgroundColor: colors.inputBg }]}
                  activeOpacity={0.7}
                  onPress={() => {
                    const chosen = {
                      id: String(store.id),
                      name: store.shopName || store.name,
                      address: store.address || '',
                    };
                    if (activeStore?.id !== chosen.id) {
                      setCart({});
                    }
                    setActiveStore(chosen);
                    setCanBuy(true);
                    loadProductsForStore(String(store.id), true);
                    setStoreModalVisible(false);
                  }}
                >
                  <View style={[styles.storeThumbSquare, isDark && { backgroundColor: colors.card }]}>
                    <Ionicons name="storefront" size={24} color="#94a3b8" />
                  </View>
                  <View style={styles.storeInfoCol}>
                    <Text style={[styles.modalStoreName, { color: colors.textPrimary }]}>{store.shopName || store.name}</Text>
                    <Text style={[styles.modalStoreAddress, { color: colors.textSecondary }]} numberOfLines={2}>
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
          behavior="padding"
        >
          <View style={[styles.locationModalCard, { backgroundColor: colors.card }]}>
            <View style={styles.selectStoreHeader}>
              <Text style={[styles.selectStoreTitle, { color: colors.textPrimary }]}>Delivery Location</Text>
              <TouchableOpacity onPress={() => setLocationModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 13, color: colors.textSecondary, marginBottom: 14 }}>
              Enter your current residential address or sector:
            </Text>
            <TextInput
              style={[styles.inputBoxSingle, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              value={currentLocation}
              onChangeText={setCurrentLocation}
              placeholder="e.g. Gisozi, Gasabo"
              placeholderTextColor={Colors.textMuted}
            />
            <TouchableOpacity
              style={[styles.confirmCheckoutBtn, isDark && { backgroundColor: '#1d4ed8' }]}
              onPress={handleSaveLocation}
            >
              <Text style={styles.confirmCheckoutText}>Save Location</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* STEP 1: Cart Drawer Modal ("Your Cart") */}
      <Modal visible={cartModalVisible} transparent animationType="slide" onRequestClose={() => setCartModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior="padding"
        >
          <View style={[styles.cartDrawerContainer, { backgroundColor: colors.card }]}>
            <View style={styles.cartHeader}>
              <Text style={[styles.cartTitle, { color: colors.textPrimary }]}>Your Cart</Text>
              <TouchableOpacity onPress={() => setCartModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: 340 }}
              automaticallyAdjustKeyboardInsets={true}
              keyboardShouldPersistTaps="always"
            >
              {Object.entries(cart).length === 0 ? (
                <View style={{ alignItems: 'center', paddingVertical: 32 }}>
                  <Ionicons name="cart-outline" size={44} color="#cbd5e1" />
                  <Text style={{ textAlign: 'center', marginTop: 10, color: Colors.textMuted }}>Cart is empty</Text>
                </View>
              ) : (
                Object.entries(cart).map(([id, qty]) => {
                  const item = products.find((p) => String(p.id) === id);
                  if (!item) return null;
                  const details = getProductDetails(item);
                  const unitPrice = details?.price ?? 0;
                  const availableStock = details?.stock ?? 0;
                  const thumb = item.image || item.thumbnail;

                  return (
                    <View key={id} style={[styles.cartItemRow, { borderBottomColor: colors.border }]}>
                      {thumb ? (
                        <Image source={{ uri: thumb }} style={styles.cartItemThumb} />
                      ) : (
                        <View style={[styles.cartItemThumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.inputBg }]}>
                          <Ionicons name="cube-outline" size={20} color={colors.textMuted} />
                        </View>
                      )}
                      <View style={{ flex: 1, marginHorizontal: 10 }}>
                        <Text style={[styles.cartItemName, { color: colors.textPrimary }]} numberOfLines={1}>
                          {item.name || item.title}
                        </Text>
                        <Text style={[styles.cartItemPrice, { color: colors.textSecondary }]}>{unitPrice.toLocaleString()} RWF</Text>
                      </View>
                      <View style={styles.cartStepperMini}>
                        <TouchableOpacity onPress={() => handleUpdateQuantity(id, -1)}>
                          <Ionicons name="remove-outline" size={18} color={colors.textPrimary} />
                        </TouchableOpacity>
                        <Text style={{ marginHorizontal: 10, fontWeight: '700', fontSize: 13, color: colors.textPrimary }}>{qty}</Text>
                        <TouchableOpacity
                          onPress={() => handleUpdateQuantity(id, 1)}
                          style={qty >= availableStock ? { opacity: 0.35 } : undefined}
                        >
                          <Ionicons name="add-outline" size={18} color={colors.textPrimary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.deleteCartItemBtn}
                          onPress={() => handleRemoveFromCart(id)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons name="trash-outline" size={16} color="#ff4d4f" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>

            {Object.entries(cart).length > 0 ? (
              <View style={[styles.cartFooterColumn, { borderTopColor: colors.border }]}>
                <View style={styles.cartTotalRow}>
                  <Text style={[styles.cartTotalLabel, { color: colors.textSecondary }]}>Total</Text>
                  <Text style={[styles.cartTotalValue, { color: colors.textPrimary }]}>{cartTotal.toLocaleString()} RWF</Text>
                </View>
                <TouchableOpacity
                  style={[styles.blueCheckoutBtn, isDark && { backgroundColor: '#1d4ed8' }, !canBuy && { backgroundColor: Colors.textMuted }]}
                  disabled={!canBuy}
                  onPress={handleProceedToCheckout}
                  activeOpacity={0.85}
                >
                  <Text style={styles.confirmCheckoutText}>Checkout</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* STEP 2: Checkout Modal (matching web Checkout Modal) */}
      <Modal visible={checkoutModalVisible} transparent animationType="slide" onRequestClose={() => { if (!submittingOrder) setCheckoutModalVisible(false); }}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior="padding"
        >
          <View style={[styles.cartDrawerContainer, { backgroundColor: colors.card }]}>
            <View style={styles.cartHeader}>
              <Text style={[styles.cartTitle, { color: colors.textPrimary }]}>Checkout</Text>
              <TouchableOpacity onPress={() => !submittingOrder && setCheckoutModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: Math.round(windowHeight * 0.62) }}
              showsVerticalScrollIndicator={false}
              automaticallyAdjustKeyboardInsets={true}
              keyboardShouldPersistTaps="always"
            >
              {/* Green Total Box */}
              <View style={[styles.checkoutTotalCard, isDark && { backgroundColor: '#064e3b' }]}>
                <Text style={[styles.checkoutTotalHint, { color: colors.textSecondary }]}>Total</Text>
                <Text style={styles.checkoutTotalAmount}>{cartTotal.toLocaleString()} RWF</Text>
              </View>

              <Text style={[styles.paymentSectionLabel, { color: colors.textPrimary }]}>Payment Method</Text>

              {/* Group 1: BIG Wallet */}
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.paymentGroupCard,
                  { backgroundColor: colors.inputBg, borderColor: colors.border },
                  paymentCategory === 'big_wallet' && [
                    styles.paymentGroupCardActive,
                    isDark && { backgroundColor: '#064e3b', borderColor: '#10b981' },
                  ],
                ]}
                onPress={() => {
                  setPaymentCategory('big_wallet');
                  if (paymentSubOption !== 'dashboard' && paymentSubOption !== 'credit') {
                    setPaymentSubOption('dashboard');
                  }
                }}
              >
                <View style={styles.radioRow}>
                  <Ionicons
                    name={paymentCategory === 'big_wallet' ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={paymentCategory === 'big_wallet' ? '#10b981' : '#94a3b8'}
                  />
                  <Text style={[styles.paymentGroupTitle, { color: colors.textPrimary }]}>BIG Wallet</Text>
                </View>

                {paymentCategory === 'big_wallet' ? (
                  <View style={styles.subOptionsWrap}>
                    <TouchableOpacity
                      style={styles.subOptionRow}
                      onPress={() => setPaymentSubOption('dashboard')}
                    >
                      <Ionicons
                        name={paymentSubOption === 'dashboard' ? 'radio-button-on' : 'radio-button-off'}
                        size={16}
                        color={paymentSubOption === 'dashboard' ? '#10b981' : '#94a3b8'}
                      />
                      <Text style={[styles.subOptionText, { color: colors.textPrimary }]}>Dashboard Wallet</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.subOptionRow}
                      onPress={() => setPaymentSubOption('credit')}
                    >
                      <Ionicons
                        name={paymentSubOption === 'credit' ? 'radio-button-on' : 'radio-button-off'}
                        size={16}
                        color={paymentSubOption === 'credit' ? '#10b981' : '#94a3b8'}
                      />
                      <Text style={[styles.subOptionText, { color: colors.textPrimary }]}>Credit Wallet</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </TouchableOpacity>

              {/* Group 2: Mobile Money */}
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.paymentGroupCard,
                  { backgroundColor: colors.inputBg, borderColor: colors.border },
                  paymentCategory === 'mobile_money' && [
                    styles.paymentGroupCardActive,
                    isDark && { backgroundColor: '#064e3b', borderColor: '#10b981' },
                  ],
                ]}
                onPress={() => {
                  setPaymentCategory('mobile_money');
                  if (paymentSubOption !== 'mtn' && paymentSubOption !== 'airtel') {
                    setPaymentSubOption('mtn');
                  }
                }}
              >
                <View style={styles.radioRow}>
                  <Ionicons
                    name={paymentCategory === 'mobile_money' ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={paymentCategory === 'mobile_money' ? '#10b981' : '#94a3b8'}
                  />
                  <Text style={[styles.paymentGroupTitle, { color: colors.textPrimary }]}>Mobile Money</Text>
                </View>

                {paymentCategory === 'mobile_money' ? (
                  <View style={styles.subOptionsWrap}>
                    <TouchableOpacity
                      style={styles.subOptionRow}
                      onPress={() => setPaymentSubOption('mtn')}
                    >
                      <Ionicons
                        name={paymentSubOption === 'mtn' ? 'radio-button-on' : 'radio-button-off'}
                        size={16}
                        color={paymentSubOption === 'mtn' ? '#10b981' : '#94a3b8'}
                      />
                      <Text style={[styles.subOptionText, { color: colors.textPrimary }]}>MTN Mobile Money</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.subOptionRow}
                      onPress={() => setPaymentSubOption('airtel')}
                    >
                      <Ionicons
                        name={paymentSubOption === 'airtel' ? 'radio-button-on' : 'radio-button-off'}
                        size={16}
                        color={paymentSubOption === 'airtel' ? '#10b981' : '#94a3b8'}
                      />
                      <Text style={[styles.subOptionText, { color: colors.textPrimary }]}>Airtel Money</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </TouchableOpacity>

              {/* Mobile Number input when Mobile Money selected */}
              {paymentCategory === 'mobile_money' ? (
                <View style={{ marginBottom: 14 }}>
                  <Text style={[styles.paymentSectionLabel, { color: colors.textPrimary }]}>Mobile Number</Text>
                  <TextInput
                    style={[
                      styles.inputBoxSingle,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                    ]}
                    placeholder="e.g., 0788123456"
                    placeholderTextColor={Colors.textMuted}
                    value={momoPhone}
                    onChangeText={setMomoPhone}
                    keyboardType="phone-pad"
                    maxLength={12}
                  />
                </View>
              ) : null}

              {/* Gas Rewards Section (hidden for Credit Wallet, matching web) */}
              {!(paymentCategory === 'big_wallet' && paymentSubOption === 'credit') ? (
                <View style={[styles.gasRewardsCard, isDark && { backgroundColor: colors.primaryLight, borderColor: colors.primaryDark }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                    <Ionicons name="star" size={14} color={isDark ? '#34d399' : '#389e0d'} style={{ marginRight: 5 }} />
                    <Text style={[styles.gasRewardsTitle, isDark && { color: '#6ee7b7' }]}>Earn Gas Rewards!</Text>
                  </View>
                  <Text style={[styles.gasRewardsDesc, isDark && { color: '#a7f3d0' }]}>
                    Earn free gas with every purchase.
                  </Text>
                  {gasRewardWalletId ? (
                    <>
                      <Text style={[styles.gasRewardIdLabel, isDark && { color: '#a7f3d0' }]}>Gas Reward Wallet ID</Text>
                      <View style={[styles.gasRewardReadonlyBox, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                        <Ionicons name="wallet-outline" size={15} color={colors.textSecondary} />
                        <Text style={[styles.gasRewardIdValue, isDark && { color: colors.textPrimary }]}>{gasRewardWalletId}</Text>
                        <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
                      </View>
                      <Text style={[styles.gasRewardHelper, isDark && { color: '#a7f3d0' }]}>
                        Auto-filled from your account. This cannot be changed at checkout.
                      </Text>
                    </>
                  ) : (
                    <Text style={[styles.gasRewardHelper, { color: '#d46b08', marginTop: 6 }]}>
                      No Reward ID found. Rewards cannot be credited. Please contact support.
                    </Text>
                  )}
                </View>
              ) : (
                <View style={[styles.noRewardsAlert, isDark && { backgroundColor: colors.ussdBlue, borderColor: colors.ussdBorder }]}>
                  <Ionicons name="information-circle" size={18} color={isDark ? '#7dd3fc' : '#1677ff'} style={{ marginRight: 8, marginTop: 1 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.noRewardsTitle, isDark && { color: '#bae6fd' }]}>No Rewards</Text>
                    <Text style={[styles.noRewardsDesc, isDark && { color: '#7dd3fc' }]}>
                      Purchases made with Credit Wallet are not eligible for gas rewards.
                    </Text>
                  </View>
                </View>
              )}

              {/* Pay Now Button */}
              <TouchableOpacity
                style={[styles.blueCheckoutBtn, isDark && { backgroundColor: '#1d4ed8' }, submittingOrder && { opacity: 0.65 }]}
                disabled={submittingOrder}
                onPress={handleCheckoutSubmit}
                activeOpacity={0.85}
              >
                {submittingOrder ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.confirmCheckoutText}>Pay Now</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ========================================================
          PAYMENT CONFIRMATION FEEDBACK MODAL (2.1 & 2.2)
          ======================================================== */}
      <Modal
        visible={paymentFeedbackModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPaymentFeedbackModal(null)}
      >
        <View style={styles.feedbackModalOverlay}>
          <View
            style={[
              styles.feedbackModalCard,
              {
                backgroundColor: isDark ? '#1e293b' : '#ffffff',
                borderColor: isDark ? '#334155' : '#e2e8f0',
              },
            ]}
          >
            <View
              style={[
                styles.feedbackIconCircle,
                { backgroundColor: isDark ? '#14532d' : '#dcfce7' },
              ]}
            >
              <Ionicons
                name={
                  paymentFeedbackModal === 'mobile_money_pending'
                    ? 'time-outline'
                    : 'checkmark-circle-outline'
                }
                size={34}
                color={isDark ? '#6ee7b7' : '#16a34a'}
              />
            </View>

            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
              {paymentFeedbackModal === 'mobile_money_pending'
                ? 'Payment Request Sent'
                : 'Payment Complete'}
            </Text>

            <Text style={[styles.feedbackMessage, { color: colors.textSecondary }]}>
              {paymentFeedbackModal === 'mobile_money_pending'
                ? 'Please approve the payment request sent to your phone. Your order will be automatically confirmed once the payment is completed.'
                : 'Your payment was successful and your order has been confirmed. You can track your order in My Orders.'}
            </Text>

            <TouchableOpacity
              style={[
                styles.feedbackTrackBtn,
                { backgroundColor: isDark ? '#337357' : '#059669' },
              ]}
              onPress={() => {
                setPaymentFeedbackModal(null);
                onNavigateToOrders();
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.feedbackTrackBtnText}>Track Order</Text>
            </TouchableOpacity>
          </View>
        </View>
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
  activeStoreAddress: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  readOnlyBanner: {
    backgroundColor: '#fffbe6',
    borderWidth: 1,
    borderColor: '#ffe58f',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  readOnlyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#d46b08',
  },
  readOnlyDesc: {
    fontSize: 12,
    color: 'rgba(0,0,0,0.65)',
    lineHeight: 17,
    marginBottom: 8,
  },
  readOnlyActions: {
    flexDirection: 'row',
    gap: 8,
  },
  sendLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#52c41a',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  sendLinkBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  viewAllRetailersBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d9d9d9',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  viewAllRetailersText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '500',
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
  productImagePlaceholder: {
    width: '100%',
    height: 125,
    backgroundColor: '#d9d9d9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productPlaceholderText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#8c8c8c',
  },
  cardMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    gap: 4,
  },
  cardCategoryText: {
    flex: 1,
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  stockTag: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  stockTagText: {
    fontSize: 9,
    fontWeight: '700',
  },
  cardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  circleAddBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1677ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleAddBtnDisabled: {
    backgroundColor: '#cbd5e1',
  },
  lockBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteCartItemBtn: {
    marginLeft: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ffa39e',
    backgroundColor: '#fff1f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartFooterColumn: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: 12,
    marginTop: 6,
  },
  cartTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  blueCheckoutBtn: {
    backgroundColor: '#1677ff',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutTotalCard: {
    backgroundColor: '#f0fdf4',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  checkoutTotalHint: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  checkoutTotalAmount: {
    fontSize: 24,
    fontWeight: '800',
    color: '#10b981',
    marginTop: 2,
  },
  paymentGroupCard: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#ffffff',
  },
  paymentGroupCardActive: {
    borderColor: '#10b981',
    backgroundColor: '#f6ffed',
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentGroupTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginLeft: 8,
  },
  subOptionsWrap: {
    paddingLeft: 26,
    marginTop: 8,
    gap: 8,
  },
  subOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subOptionText: {
    fontSize: 13,
    color: Colors.textPrimary,
    marginLeft: 8,
  },
  gasRewardsCard: {
    backgroundColor: '#f6ffed',
    borderWidth: 1,
    borderColor: '#b7eb8f',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  gasRewardsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#389e0d',
  },
  gasRewardsDesc: {
    fontSize: 12,
    color: Colors.textPrimary,
    lineHeight: 17,
    marginBottom: 8,
  },
  gasRewardIdLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  gasRewardReadonlyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 8,
  },
  gasRewardIdValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  gasRewardHelper: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 4,
  },
  noRewardsAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#e6f4ff',
    borderWidth: 1,
    borderColor: '#91caff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  noRewardsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  noRewardsDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  feedbackModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  feedbackModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 28,
    alignItems: 'center',
  },
  feedbackIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  feedbackTitle: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
  },
  feedbackMessage: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 24,
  },
  feedbackTrackBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackTrackBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
