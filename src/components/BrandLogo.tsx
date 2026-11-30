import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';

interface BrandLogoProps {
  size?: 'small' | 'medium' | 'large' | 'header';
  showSubtitle?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'medium', showSubtitle = true }) => {
  const isSmall = size === 'small';
  const isLarge = size === 'large';
  const isHeader = size === 'header';

  const logoHeight = isSmall ? 36 : isLarge ? 64 : isHeader ? 52 : 44;
  const logoWidth = isSmall ? 90 : isLarge ? 160 : isHeader ? 140 : 110;

  return (
    <View style={styles.container}>
      <View style={[styles.imageWrap, isHeader && styles.imageWrapHeader]}>
        <Image
          source={require('../../assets/logo-big.png')}
          style={[
            { width: logoWidth, height: logoHeight },
            isHeader && styles.logoImageHeader,
          ]}
          resizeMode="contain"
        />
      </View>
      {showSubtitle && (
        <Text
          style={[
            styles.subtitle,
            isSmall && styles.subtitleSmall,
            isLarge && styles.subtitleLarge,
            isHeader && styles.subtitleHeader,
          ]}
        >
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
  imageWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageWrapHeader: {
    height: 44,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImageHeader: {
    transform: [{ scale: 1.45 }],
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
  subtitleHeader: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginTop: 3,
    color: '#047857',
    textShadowColor: 'rgba(4, 120, 87, 0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  subtitleLarge: {
    fontSize: 12,
    letterSpacing: 1.5,
    marginTop: 6,
  },
});
