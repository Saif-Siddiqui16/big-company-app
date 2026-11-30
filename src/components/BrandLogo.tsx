import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';

interface BrandLogoProps {
  size?: 'small' | 'medium' | 'large';
  showSubtitle?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'medium', showSubtitle = true }) => {
  const isSmall = size === 'small';
  const isLarge = size === 'large';

  const logoHeight = isSmall ? 32 : isLarge ? 54 : 40;
  const logoWidth = isSmall ? 90 : isLarge ? 150 : 110;

  return (
    <View style={styles.container}>
      <Image
        source={require('../../assets/logo-big.png')}
        style={{ width: logoWidth, height: logoHeight }}
        resizeMode="contain"
      />
      {showSubtitle && (
        <Text style={[styles.subtitle, isSmall && styles.subtitleSmall, isLarge && styles.subtitleLarge]}>
          BIG INNOVATION GROUP LTD
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#065f46',
    letterSpacing: 1.2,
    marginTop: 4,
  },
  subtitleSmall: {
    fontSize: 8,
    letterSpacing: 0.8,
    marginTop: 2,
  },
  subtitleLarge: {
    fontSize: 12,
    letterSpacing: 1.5,
    marginTop: 6,
  },
});
