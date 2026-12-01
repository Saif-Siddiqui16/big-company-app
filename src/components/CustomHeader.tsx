import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { BrandLogo } from './BrandLogo';

interface CustomHeaderProps {
  onOpenDrawer: () => void;
  cartCount?: number;
  onOpenCart?: () => void;
  userName?: string;
  userRole?: string;
  onOpenProfile?: () => void;
}

export const CustomHeader: React.FC<CustomHeaderProps> = ({
  onOpenDrawer,
  cartCount = 0,
  onOpenCart,
  userName = 'Consumer',
  userRole = 'Consumer',
  onOpenProfile,
}) => {
  const { isDark, colors } = useTheme();
  const userInitial = (userName || 'C').charAt(0).toUpperCase();

  return (
    <SafeAreaView
      edges={['top']}
      style={[
        styles.safeArea,
        { backgroundColor: colors.surface, borderBottomColor: colors.border },
      ]}
    >
      <View style={[styles.container, { backgroundColor: colors.surface }]}>
        {/* Left: Hamburger Menu Button */}
        <TouchableOpacity
          style={[
            styles.menuButton,
            { backgroundColor: isDark ? colors.surfaceElevated : '#f8fafc', borderColor: colors.border },
          ]}
          onPress={onOpenDrawer}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <Ionicons name="menu-outline" size={24} color={colors.textPrimary} />
        </TouchableOpacity>

        {/* Center: Brand Logo (Prominent & Highlighted) */}
        <View style={styles.centerContainer}>
          <BrandLogo size="header" showSubtitle={true} />
        </View>

        {/* Right: Cart & User Avatar Profile Button */}
        <View style={styles.rightContainer}>
          {/* Shopping Cart Button */}
          {onOpenCart && (
            <TouchableOpacity
              style={[
                styles.cartIconButton,
                isDark && { backgroundColor: colors.primaryLight, borderColor: colors.primaryDark },
              ]}
              onPress={onOpenCart}
              activeOpacity={0.8}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="cart-outline" size={21} color="#059669" />
              {cartCount > 0 && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{cartCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}

          {/* User Profile Avatar Pill / Button */}
          <TouchableOpacity
            style={styles.avatarButton}
            onPress={onOpenProfile}
            activeOpacity={0.8}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View style={styles.avatarMini}>
              <Text style={styles.avatarInitial}>{userInitial}</Text>
            </View>
            <View style={styles.onlineDot} />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  container: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    backgroundColor: '#ffffff',
  },
  menuButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cartIconButton: {
    position: 'relative',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ecfdf5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#ef4444',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  cartBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  avatarButton: {
    position: 'relative',
    padding: 2,
  },
  avatarMini: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#d1fae5',
  },
  avatarInitial: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22c55e',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
});
