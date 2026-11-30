import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { BrandLogo } from './BrandLogo';

interface CustomHeaderProps {
  onOpenDrawer: () => void;
  cartCount?: number;
  onOpenCart?: () => void;
  userName?: string;
  userRole?: string;
}

export const CustomHeader: React.FC<CustomHeaderProps> = ({
  onOpenDrawer,
  cartCount = 0,
  onOpenCart,
  userName = 'Suleyiman',
  userRole = 'Consumer',
}) => {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {/* Left: Hamburger Menu Button */}
        <TouchableOpacity
          style={styles.menuButton}
          onPress={onOpenDrawer}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}
        >
          <Ionicons name="menu-outline" size={26} color={Colors.textPrimary} />
        </TouchableOpacity>

        {/* Center: Brand Logo */}
        <View style={styles.centerContainer}>
          <BrandLogo size="small" showSubtitle={true} />
        </View>

        {/* Right: User Pill / Cart Icon */}
        <View style={styles.rightContainer}>
          {cartCount > 0 && onOpenCart && (
            <TouchableOpacity style={styles.cartIconButton} onPress={onOpenCart} activeOpacity={0.8}>
              <Ionicons name="cart-outline" size={20} color={Colors.primary} />
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount}</Text>
              </View>
            </TouchableOpacity>
          )}

          {/* User profile pill matching web top right */}
          <View style={styles.userPill}>
            <View style={styles.avatarMini}>
              <Text style={styles.avatarInitial}>{userName.charAt(0)}</Text>
            </View>
            <View style={styles.userTextCol}>
              <Text style={styles.userNameMini} numberOfLines={1}>
                {userName}
              </Text>
              <Text style={styles.userRoleMini}>{userRole}</Text>
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingTop: Platform.OS === 'android' ? 24 : 0,
  },
  container: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#ffffff',
  },
  menuButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cartIconButton: {
    position: 'relative',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  cartBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: Colors.danger,
    borderRadius: 9,
    width: 18,
    height: 18,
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
  userPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatarMini: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  avatarInitial: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  userTextCol: {
    justifyContent: 'center',
  },
  userNameMini: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  userRoleMini: {
    fontSize: 9,
    fontWeight: '500',
    color: Colors.textMuted,
  },
});
