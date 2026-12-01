import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  Dimensions,
  Platform,
  Alert,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { BrandLogo } from './BrandLogo';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.8, 320);

export type MenuKey =
  | 'discover-retailers'
  | 'shop'
  | 'orders'
  | 'wallet'
  | 'gas'
  | 'gas-meter-recharge'
  | 'rewards'
  | 'profile';

export interface MenuItem {
  key: MenuKey;
  label: string;
  iconName: keyof typeof Ionicons.glyphMap;
  badge?: string;
}

export const MENU_ITEMS: MenuItem[] = [
  { key: 'discover-retailers', label: 'Find & Link Retailer', iconName: 'storefront-outline' },
  { key: 'shop', label: 'Shop', iconName: 'cart-outline' },
  { key: 'orders', label: 'My Orders', iconName: 'bag-handle-outline' },
  { key: 'wallet', label: 'Wallet & Cards', iconName: 'card-outline' },
  { key: 'gas', label: 'Gas Top-up', iconName: 'water-outline' },
  { key: 'gas-meter-recharge', label: 'Gas Meter Recharge', iconName: 'flash-outline' },
  { key: 'rewards', label: 'Rewards', iconName: 'gift-outline' },
  { key: 'profile', label: 'Profile', iconName: 'person-outline' },
];

interface SideDrawerMenuProps {
  visible: boolean;
  onClose: () => void;
  activeMenu: MenuKey;
  onSelectMenu: (menu: MenuKey) => void;
  userName?: string;
  userRole?: string;
  onLogout?: () => void;
}

export const SideDrawerMenu: React.FC<SideDrawerMenuProps> = ({
  visible,
  onClose,
  activeMenu,
  onSelectMenu,
  userName = 'Consumer',
  userRole = 'Consumer',
  onLogout,
}) => {
  const { isDark, colors, setDarkTheme } = useTheme();
  const userInitial = (userName || 'C').charAt(0).toUpperCase();

  const handleLogoutPress = () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out of your BIG account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: () => {
            onClose();
            if (onLogout) onLogout();
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        <SafeAreaView style={[styles.drawerContainer, { backgroundColor: colors.surface }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <BrandLogo size="header" />
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* User Card */}
          <View style={[styles.userCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{userInitial}</Text>
            </View>
            <View style={styles.userInfo}>
              <Text style={[styles.userName, { color: colors.textPrimary }]} numberOfLines={1}>
                {userName}
              </Text>
              <Text style={styles.userRole}>{userRole}</Text>
            </View>
            <View style={styles.statusDot} />
          </View>

          {/* Menus List */}
          <ScrollView style={styles.menuList} showsVerticalScrollIndicator={false}>
            {MENU_ITEMS.map((item) => {
              const isActive = activeMenu === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  style={[
                    styles.menuItem,
                    isActive && [styles.menuItemActive, isDark && { backgroundColor: colors.primaryLight }],
                  ]}
                  activeOpacity={0.7}
                  onPress={() => {
                    onSelectMenu(item.key);
                    onClose();
                  }}
                >
                  <View
                    style={[
                      styles.iconWrapper,
                      { backgroundColor: isDark ? colors.surfaceElevated : '#f1f5f9' },
                      isActive && [styles.iconWrapperActive, isDark && { backgroundColor: colors.surface }],
                    ]}
                  >
                    <Ionicons
                      name={item.iconName}
                      size={20}
                      color={isActive ? (isDark ? '#34d399' : colors.primary) : colors.textSecondary}
                    />
                  </View>
                  <Text
                    style={[
                      styles.menuLabel,
                      { color: colors.textPrimary },
                      isActive && [styles.menuLabelActive, isDark && { color: '#6ee7b7' }],
                    ]}
                  >
                    {item.label}
                  </Text>
                  {item.badge && (
                    <View style={[styles.badge, isActive && styles.badgeActive]}>
                      <Text style={[styles.badgeText, isActive && styles.badgeTextActive]}>
                        {item.badge}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Footer Info, Dark Theme Toggle & Logout Button */}
          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <View
              style={[
                styles.themeToggleRow,
                { backgroundColor: colors.background, borderColor: colors.border },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Ionicons
                  name={isDark ? 'moon' : 'sunny-outline'}
                  size={18}
                  color={isDark ? '#fbbf24' : '#f59e0b'}
                  style={{ marginRight: 10 }}
                />
                <Text style={[styles.themeToggleLabel, { color: colors.textPrimary }]}>
                  Dark Theme
                </Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={setDarkTheme}
                trackColor={{ false: '#cbd5e1', true: '#059669' }}
                thumbColor="#ffffff"
              />
            </View>

            {onLogout && (
              <TouchableOpacity
                style={[
                  styles.logoutButton,
                  isDark && { backgroundColor: '#450a0a', borderColor: '#7f1d1d' },
                ]}
                onPress={handleLogoutPress}
                activeOpacity={0.75}
              >
                <View style={[styles.logoutIconBox, isDark && { backgroundColor: '#7f1d1d' }]}>
                  <Ionicons name="log-out-outline" size={18} color="#dc2626" />
                </View>
                <Text style={[styles.logoutText, isDark && { color: '#fca5a5' }]}>Log Out</Text>
              </TouchableOpacity>
            )}

            <View style={styles.versionRow}>
              <Ionicons name="shield-checkmark-outline" size={16} color={Colors.primary} />
              <Text style={styles.versionText}>BIG Innovation App v1.0.0</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  drawerContainer: {
    width: DRAWER_WIDTH,
    backgroundColor: '#ffffff',
    height: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 16,
    paddingTop: Platform.OS === 'android' ? 24 : 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    marginHorizontal: 16,
    marginVertical: 14,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  userRole: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  menuList: {
    flex: 1,
    paddingHorizontal: 12,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginVertical: 3,
  },
  menuItemActive: {
    backgroundColor: '#e6f4ea',
  },
  iconWrapper: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  iconWrapperActive: {
    transform: [{ scale: 1.05 }],
  },
  menuLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textSecondary,
    flex: 1,
  },
  menuLabelActive: {
    color: '#065f46',
    fontWeight: '700',
  },
  badge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeActive: {
    backgroundColor: Colors.primaryLight,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  badgeTextActive: {
    color: Colors.primary,
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    marginBottom: 12,
  },
  logoutIconBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#dc2626',
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  versionText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '500',
    marginLeft: 6,
  },
  themeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  themeToggleLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
});
