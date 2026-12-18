import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Text,
  Platform,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as SplashScreen from 'expo-splash-screen';

// Keep native splash screen visible until auth state is resolved
SplashScreen.preventAutoHideAsync().catch(() => {});

import { Colors } from './src/theme/colors';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { CustomHeader } from './src/components/CustomHeader';
import { SideDrawerMenu, MenuKey } from './src/components/SideDrawerMenu';
import { profileService, shopService } from './src/services/apiServices';
import { getAuthToken, setAuthToken } from './src/services/apiClient';

// Screens
import { LoginScreen } from './src/screens/0_LoginScreen';
import { DiscoverRetailersScreen } from './src/screens/1_DiscoverRetailersScreen';
import { ShopScreen } from './src/screens/2_ShopScreen';
import { MyOrdersScreen } from './src/screens/3_MyOrdersScreen';
import { WalletCardsScreen } from './src/screens/4_WalletCardsScreen';
import { GasTopupScreen } from './src/screens/5_GasTopupScreen';
import { GasMeterRechargeScreen } from './src/screens/6_GasMeterRechargeScreen';
import { RewardsScreen } from './src/screens/7_RewardsScreen';
import { ProfileScreen } from './src/screens/8_ProfileScreen';

function AppContent() {
  const { isDark, colors } = useTheme();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeMenu, setActiveMenu] = useState<MenuKey>('discover-retailers');
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [userName, setUserName] = useState('Consumer');
  const [cartCount, setCartCount] = useState(0);
  const [selectedShopRetailerId, setSelectedShopRetailerId] = useState<string | null>(null);
  const [rechargeMeterNumber, setRechargeMeterNumber] = useState<string | null>(null);

  // Bottom navigation & screen transition animations
  const { width: windowWidth } = useWindowDimensions();
  const TAB_WIDTH = windowWidth / 5;
  const getBottomTabIndex = (menu: MenuKey) => {
    if (menu === 'shop') return 0;
    if (menu === 'orders') return 1;
    if (menu === 'gas-meter-recharge') return 2;
    if (menu === 'wallet') return 3;
    return 4;
  };
  const activeTabIndex = getBottomTabIndex(activeMenu);
  const tabIndicatorAnim = useRef(new Animated.Value(activeTabIndex)).current;
  const tabScales = useRef([0, 1, 2, 3, 4].map((i) => new Animated.Value(i === 0 ? 1.15 : 1))).current;
  const screenFadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(tabIndicatorAnim, {
      toValue: activeTabIndex,
      useNativeDriver: true,
      tension: 90,
      friction: 11,
    }).start();

    tabScales.forEach((scaleVal, idx) => {
      Animated.spring(scaleVal, {
        toValue: idx === activeTabIndex ? 1.15 : 1,
        useNativeDriver: true,
        tension: 120,
        friction: 8,
      }).start();
    });

    screenFadeAnim.setValue(0.88);
    Animated.timing(screenFadeAnim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [activeMenu]);

  // Check saved authentication on launch
  useEffect(() => {
    const verifyAuth = async () => {
      try {
        const token = await getAuthToken();
        if (token) {
          // Token exists, check user profile
          try {
            const res = await profileService.getProfile();
            if (res.data) {
              const u = res.data.data || res.data.user || res.data;
              const name =
                u.full_name ||
                u.fullName ||
                u.name ||
                (u.first_name ? `${u.first_name} ${u.last_name || ''}` : '') ||
                u.email?.split('@')[0];
              if (name) setUserName(name.trim().split(' ')[0]);
            }
            setIsAuthenticated(true);
          } catch (e: any) {
            // Token expired or invalid
            if (e?.response?.status === 401) {
              await setAuthToken(null);
              setIsAuthenticated(false);
            } else {
              // Network offline or server lag, assume authenticated
              setIsAuthenticated(true);
            }
          }
        } else {
          setIsAuthenticated(false);
        }
      } catch (err) {
        setIsAuthenticated(false);
      } finally {
        setCheckingAuth(false);
      }
    };

    verifyAuth();
  }, []);

  const handleLoginSuccess = (user: any) => {
    const name =
      user?.full_name ||
      user?.fullName ||
      user?.name ||
      (user?.first_name ? `${user.first_name} ${user.last_name || ''}` : '') ||
      user?.email?.split('@')[0];
    if (name) setUserName(name.trim().split(' ')[0]);
    setIsAuthenticated(true);
    setActiveMenu('discover-retailers');

    profileService.getProfile().then((res) => {
      const u = res?.data?.data || res?.data?.user || res?.data;
      const profileName =
        u?.full_name ||
        u?.fullName ||
        u?.name ||
        (u?.first_name ? `${u.first_name} ${u.last_name || ''}` : '');
      if (profileName) setUserName(profileName.trim().split(' ')[0]);
    }).catch(() => {});
  };

  const handleLogout = async () => {
    await setAuthToken(null);
    setIsAuthenticated(false);
    setCartCount(0);
    setActiveMenu('discover-retailers');
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    const fetchCartBadge = () => {
      shopService
        .getCart()
        .then((res) => {
          if (res.data?.success && Array.isArray(res.data.items)) {
            const total = res.data.items.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0);
            setCartCount(total);
          }
        })
        .catch(() => {});
    };

    fetchCartBadge();
    const intervalId = setInterval(fetchCartBadge, 4000);
    return () => clearInterval(intervalId);
  }, [isAuthenticated, activeMenu]);

  const onLayoutRootView = useCallback(async () => {
    if (!checkingAuth) {
      await SplashScreen.hideAsync().catch(() => {});
    }
  }, [checkingAuth]);

  // Keep native splash screen visible while checking auth
  if (checkingAuth) {
    return null;
  }

  // If Not Authenticated -> Show Login Screen Directly
  if (!isAuthenticated) {
    return (
      <SafeAreaProvider>
        <View style={[styles.rootContainer, { backgroundColor: '#059669' }]} onLayout={onLayoutRootView}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <LoginScreen onLoginSuccess={handleLoginSuccess} />
        </View>
      </SafeAreaProvider>
    );
  }

  const handleNavigateToShop = (retailerId?: string) => {
    setSelectedShopRetailerId(retailerId || null);
    setActiveMenu('shop');
  };

  const handleBuyGasForMeter = (meterNumber: string) => {
    setRechargeMeterNumber(meterNumber);
    setActiveMenu('gas-meter-recharge');
  };

  // Authenticated -> Render Customer Portal (All 8 Menus)
  const renderScreen = () => {
    switch (activeMenu) {
      case 'discover-retailers':
        return <DiscoverRetailersScreen onNavigateToShop={handleNavigateToShop} />;
      case 'shop':
        return (
          <ShopScreen
            initialRetailerId={selectedShopRetailerId}
            onNavigateToOrders={() => setActiveMenu('orders')}
            onNavigateToDiscover={() => setActiveMenu('discover-retailers')}
            onCartCountChange={setCartCount}
          />
        );
      case 'orders':
        return <MyOrdersScreen />;
      case 'wallet':
        return <WalletCardsScreen />;
      case 'gas':
        return <GasTopupScreen onBuyGas={handleBuyGasForMeter} />;
      case 'gas-meter-recharge':
        return <GasMeterRechargeScreen initialMeterNumber={rechargeMeterNumber} />;
      case 'rewards':
        return <RewardsScreen />;
      case 'profile':
        return (
          <ProfileScreen
            onNavigateToDiscover={() => setActiveMenu('discover-retailers')}
            onNavigateToShop={() => handleNavigateToShop()}
            onNavigateToWallet={() => setActiveMenu('wallet')}
            onLogout={handleLogout}
          />
        );
      default:
        return <DiscoverRetailersScreen onNavigateToShop={handleNavigateToShop} />;
    }
  };

  return (
    <SafeAreaProvider>
      <View style={[styles.rootContainer, { backgroundColor: colors.surface }]} onLayout={onLayoutRootView}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        {/* Custom Header with Brand Logo, Hamburger Menu and User Pill */}
        <CustomHeader
          userName={userName}
          userRole="Consumer"
          onOpenDrawer={() => setDrawerVisible(true)}
          cartCount={cartCount}
          onOpenCart={() => handleNavigateToShop()}
          onOpenProfile={() => setActiveMenu('profile')}
        />

        {/* Active Screen View */}
        <Animated.View style={[styles.screenWrapper, { backgroundColor: colors.background, opacity: screenFadeAnim }]}>
          {renderScreen()}
        </Animated.View>

        {/* Bottom Quick Navigation Bar */}
        <SafeAreaView
          edges={['bottom']}
          style={[
            styles.bottomNavContainer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          {/* Animated Top Indicator Pill */}
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: TAB_WIDTH,
              alignItems: 'center',
              transform: [
                {
                  translateX: tabIndicatorAnim.interpolate({
                    inputRange: [0, 1, 2, 3, 4],
                    outputRange: [0, TAB_WIDTH, TAB_WIDTH * 2, TAB_WIDTH * 3, TAB_WIDTH * 4],
                  }),
                },
              ],
            }}
          >
            <View style={{ width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: Colors.primary }} />
          </Animated.View>

          <TouchableOpacity
            style={styles.navTabItem}
            onPress={() => handleNavigateToShop()}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: tabScales[0] }] }}>
              <Ionicons
                name={activeMenu === 'shop' ? 'cart' : 'cart-outline'}
                size={20}
                color={activeMenu === 'shop' ? Colors.primary : Colors.textMuted}
              />
            </Animated.View>
            <Text style={[styles.navTabLabel, activeMenu === 'shop' && styles.navTabLabelActive]}>
              Shop
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navTabItem}
            onPress={() => setActiveMenu('orders')}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: tabScales[1] }] }}>
              <Ionicons
                name={activeMenu === 'orders' ? 'bag-handle' : 'bag-handle-outline'}
                size={20}
                color={activeMenu === 'orders' ? Colors.primary : Colors.textMuted}
              />
            </Animated.View>
            <Text style={[styles.navTabLabel, activeMenu === 'orders' && styles.navTabLabelActive]}>
              Orders
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navTabItem}
            onPress={() => setActiveMenu('gas-meter-recharge')}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: tabScales[2] }] }}>
              <Ionicons
                name={activeMenu === 'gas-meter-recharge' ? 'flash' : 'flash-outline'}
                size={20}
                color={activeMenu === 'gas-meter-recharge' ? Colors.primary : Colors.textMuted}
              />
            </Animated.View>
            <Text style={[styles.navTabLabel, activeMenu === 'gas-meter-recharge' && styles.navTabLabelActive]}>
              Gas
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navTabItem}
            onPress={() => setActiveMenu('wallet')}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: tabScales[3] }] }}>
              <Ionicons
                name={activeMenu === 'wallet' ? 'card' : 'card-outline'}
                size={20}
                color={activeMenu === 'wallet' ? Colors.primary : Colors.textMuted}
              />
            </Animated.View>
            <Text style={[styles.navTabLabel, activeMenu === 'wallet' && styles.navTabLabelActive]}>
              Wallet
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navTabItem}
            onPress={() => setDrawerVisible(true)}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: tabScales[4] }] }}>
              <Ionicons
                name="grid-outline"
                size={20}
                color={['discover-retailers', 'gas', 'rewards', 'profile'].includes(activeMenu) ? Colors.primary : Colors.textMuted}
              />
            </Animated.View>
            <Text style={[styles.navTabLabel, ['discover-retailers', 'gas', 'rewards', 'profile'].includes(activeMenu) && styles.navTabLabelActive]}>
              More
            </Text>
          </TouchableOpacity>
        </SafeAreaView>

        {/* Slide-in Side Drawer for All 8 Menus */}
        <SideDrawerMenu
          visible={drawerVisible}
          onClose={() => setDrawerVisible(false)}
          activeMenu={activeMenu}
          onSelectMenu={(menu) => {
            if (menu === 'shop') setSelectedShopRetailerId(null);
            if (menu === 'gas-meter-recharge') setRechargeMeterNumber(null);
            setActiveMenu(menu);
          }}
          userName={userName}
          userRole="Consumer"
          onLogout={handleLogout}
        />
      </View>
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  screenWrapper: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  bottomNavContainer: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'android' ? 8 : 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 8,
  },
  navTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 3,
  },
  navTabLabelActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
});
