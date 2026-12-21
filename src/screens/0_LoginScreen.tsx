import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Modal,
  Dimensions,
  Animated,
  Easing,
  Keyboard,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { authService } from '../services/apiServices';
import { setAuthToken } from '../services/apiClient';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const TAB_CONTAINER_WIDTH = SCREEN_WIDTH - 40 - 32;
const TAB_WIDTH = Math.round((TAB_CONTAINER_WIDTH - 8) / 2);

interface LoginScreenProps {
  onLoginSuccess: (user: any) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const { isDark, colors, toggleTheme } = useTheme();
  // Auth Mode: 'phone' or 'email'
  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');

  // Login Form States (Zero mock, completely clean)
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [androidMaskReady, setAndroidMaskReady] = useState(Platform.OS !== 'android');
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);

  // Modals
  const [registerModalVisible, setRegisterModalVisible] = useState(false);
  const [forgotModalVisible, setForgotModalVisible] = useState(false);
  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [tempPasswordUsed, setTempPasswordUsed] = useState('');
  const [pendingResetUser, setPendingResetUser] = useState<any>(null);
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [showNewResetPassword, setShowNewResetPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [acceptedPrivacyPolicy, setAcceptedPrivacyPolicy] = useState(false);
  const [acceptedTermsOfService, setAcceptedTermsOfService] = useState(false);

  // ==========================================
  // MOBILE-FIRST ANIMATIONS & INTERACTIONS
  // ==========================================
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(35)).current;
  const logoScaleAnim = useRef(new Animated.Value(0.85)).current;
  const logoFloatAnim = useRef(new Animated.Value(0)).current;
  const arrowNudgeAnim = useRef(new Animated.Value(0)).current;
  const tabSlideAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim1 = useRef(new Animated.Value(1)).current;
  const pulseAnim2 = useRef(new Animated.Value(1)).current;
  const tabFadeAnim = useRef(new Animated.Value(1)).current;
  const btnScaleAnim = useRef(new Animated.Value(1)).current;
  const scrollRef = useRef<any>(null);

  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    setAndroidMaskReady(false);
    const timer = setTimeout(() => setAndroidMaskReady(true), 50);
    return () => clearTimeout(timer);
  }, [authMethod, registerModalVisible]);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 120);
  };

  useEffect(() => {
    // 1. Entrance Staggered Animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        easing: Easing.out(Easing.back(1.05)),
        useNativeDriver: true,
      }),
      Animated.spring(logoScaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();

    // 2. Continuous Floating / Bobbing Logo Animation
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(logoFloatAnim, {
          toValue: -5,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(logoFloatAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    // 3. Continuous Beckoning Button Arrow Nudge
    const arrowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(arrowNudgeAnim, {
          toValue: 5,
          duration: 700,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(arrowNudgeAnim, {
          toValue: 0,
          duration: 700,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );

    // 4. Ambient Floating Background Pulsing
    const loop1 = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim1, {
          toValue: 1.25,
          duration: 3400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim1, {
          toValue: 1,
          duration: 3400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const loop2 = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim2, {
          toValue: 1.2,
          duration: 4000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim2, {
          toValue: 1,
          duration: 4000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    floatLoop.start();
    arrowLoop.start();
    loop1.start();
    loop2.start();

    return () => {
      floatLoop.stop();
      arrowLoop.stop();
      loop1.stop();
      loop2.stop();
    };
  }, []);

  const switchAuthMethod = (method: 'phone' | 'email') => {
    if (method === authMethod) return;
    setAuthMethod(method);
    tabFadeAnim.setValue(0.3);

    const targetX = method === 'phone' ? 0 : TAB_WIDTH;

    Animated.parallel([
      Animated.spring(tabSlideAnim, {
        toValue: targetX,
        friction: 8,
        tension: 55,
        useNativeDriver: true,
      }),
      Animated.timing(tabFadeAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleBtnPressIn = () => {
    Animated.spring(btnScaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
    }).start();
  };

  const handleBtnPressOut = () => {
    Animated.spring(btnScaleAnim, {
      toValue: 1,
      friction: 4,
      tension: 40,
      useNativeDriver: true,
    }).start();
  };

  // ==========================================
  // REGISTRATION FORM (Matches Web Fields Exactly)
  // ==========================================
  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regConfirmPin, setRegConfirmPin] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegPin, setShowRegPin] = useState(false);
  const [regLoading, setRegLoading] = useState(false);

  // ==========================================
  // FORGOT PASSWORD FORM (Matches Web Features)
  // ==========================================
  const [forgotMethod, setForgotMethod] = useState<'email' | 'phone'>('email');
  const [forgotInput, setForgotInput] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  // Handle Login Submit
  const handleLogin = async () => {
    try {
      setLoading(true);

      const payload: any = { role: 'consumer' };

      if (authMethod === 'phone') {
        const trimmedPhone = phone.trim();
        const trimmedPin = pin.trim();

        if (!trimmedPhone) {
          Alert.alert('Phone Required', 'Please enter your registered phone number.');
          return;
        }
        if (!trimmedPin) {
          Alert.alert('PIN Required', 'Please enter your 4-6 digit security PIN.');
          return;
        }

        payload.phone = trimmedPhone;
        payload.pin = trimmedPin;
      } else {
        const trimmedEmail = email.trim().toLowerCase();
        const trimmedPassword = password.trim();

        if (!trimmedEmail) {
          Alert.alert('Email Required', 'Please enter your email address.');
          return;
        }
        if (!trimmedPassword) {
          Alert.alert('Password Required', 'Please enter your password.');
          return;
        }

        payload.email = trimmedEmail;
        payload.password = trimmedPassword;
      }

      console.log(`[Login] Submitting consumer ${authMethod} login to backend...`);
      const res = await authService.login(payload);

      const token = res.data?.access_token || res.data?.token;
      if (!token) {
        throw new Error(res.data?.error || res.data?.message || 'Authentication did not return a session token.');
      }

      console.log('[Login] Token received successfully. Storing session token in AsyncStorage...');
      await setAuthToken(token);

      const user = res.data?.user || res.data?.customer || {
        name: res.data?.name || (authMethod === 'phone' ? phone : email),
        role: 'consumer',
      };

      if (res.data?.require_password_reset) {
        setTempPasswordUsed(authMethod === 'phone' ? pin.trim() : password.trim());
        setPendingResetUser(user);
        setNewResetPassword('');
        setConfirmResetPassword('');
        setResetModalVisible(true);
        Alert.alert(
          'Password Reset Required',
          'Temporary password matched! Please set a new password to continue.'
        );
        return;
      }

      onLoginSuccess(user);
    } catch (err: any) {
      console.error('[Login Error]', err?.response?.data || err?.message || err);
      const errMsg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        'Invalid credentials. Please verify your phone/email and PIN and try again.';
      Alert.alert('Sign In Failed', errMsg);
    } finally {
      setLoading(false);
    }
  };

  // Handle Registration Submit (Matching Web RegisterPage)
  const handleRegisterSubmit = async () => {
    const trimmedFirst = regFirstName.trim();
    const trimmedLast = regLastName.trim();
    const trimmedPhone = regPhone.trim();
    const trimmedEmail = regEmail.trim().toLowerCase();
    const trimmedPass = regPassword.trim();
    const trimmedPin = regPin.trim();
    const trimmedConfirmPin = regConfirmPin.trim();

    if (!trimmedFirst || !trimmedLast) {
      Alert.alert('Validation Error', 'First name and last name are required.');
      return;
    }
    if (!trimmedPhone) {
      Alert.alert('Validation Error', 'Phone number is required.');
      return;
    }
    if (!trimmedEmail) {
      Alert.alert('Validation Error', 'Email address is required.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      Alert.alert('Validation Error', 'Please enter a valid email address.');
      return;
    }

    if (!trimmedPass || trimmedPass.length < 6) {
      Alert.alert('Validation Error', 'Password must be at least 6 characters.');
      return;
    }

    if (!trimmedPin || trimmedPin.length < 4 || trimmedPin.length > 6) {
      Alert.alert('Validation Error', 'PIN code must be between 4 and 6 digits.');
      return;
    }

    if (trimmedPin !== trimmedConfirmPin) {
      Alert.alert('Validation Error', 'PIN codes do not match.');
      return;
    }

    if (!acceptedPrivacyPolicy) {
      Alert.alert(
        'Agreement Required',
        'Please confirm that you have read and agreed to the Privacy Policy and that you are at least 16 years of age.'
      );
      return;
    }

    if (!acceptedTermsOfService) {
      Alert.alert(
        'Agreement Required',
        'Please confirm that you have read and agreed to the Terms of Service.'
      );
      return;
    }

    try {
      setRegLoading(true);
      const payload = {
        first_name: trimmedFirst,
        last_name: trimmedLast,
        phone: trimmedPhone,
        email: trimmedEmail,
        password: trimmedPass,
        pin: trimmedPin,
        role: 'consumer',
      };

      console.log('[Register] Submitting consumer registration payload:', payload);
      const res = await authService.register(payload);

      Alert.alert(
        'Account Created Successfully!',
        res.data?.message || 'Your consumer account has been created. You can now sign in.',
        [
          {
            text: 'Sign In Now',
            onPress: () => {
              setPhone(trimmedPhone);
              setPin(trimmedPin);
              setAuthMethod('phone');
              setRegisterModalVisible(false);

              // Clear registration fields
              setRegFirstName('');
              setRegLastName('');
              setRegPhone('');
              setRegEmail('');
              setRegPassword('');
              setRegPin('');
              setRegConfirmPin('');
              setAcceptedPrivacyPolicy(false);
              setAcceptedTermsOfService(false);
            },
          },
        ]
      );
    } catch (err: any) {
      console.error('[Register Error]', err?.response?.data || err?.message || err);
      const errMsg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        'Registration failed. Please check your information and try again.';
      Alert.alert('Registration Failed', errMsg);
    } finally {
      setRegLoading(false);
    }
  };

  // Handle Forgot Password Submit (Matching Web LoginPage Forgot Modal)
  const handleForgotSubmit = async () => {
    const trimmedInput = forgotInput.trim();
    if (!trimmedInput) {
      Alert.alert(
        'Validation Error',
        forgotMethod === 'email' ? 'Please enter your email address.' : 'Please enter your phone number.'
      );
      return;
    }

    if (forgotMethod === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedInput)) {
        Alert.alert('Validation Error', 'Please enter a valid email address.');
        return;
      }
    }

    try {
      setForgotLoading(true);
      const payload: any = {
        role: 'consumer',
        method: forgotMethod,
      };

      if (forgotMethod === 'email') {
        payload.email = trimmedInput.toLowerCase();
      } else {
        payload.phone = trimmedInput;
        payload.email = trimmedInput;
      }

      console.log('[Forgot Password] Submitting request:', payload);
      const res = await authService.forgotPassword(payload);

      Alert.alert(
        'Temporary Password Sent!',
        res.data?.message || `Instructions and temporary credentials have been dispatched to ${trimmedInput}.`
      );

      setForgotModalVisible(false);
      setForgotInput('');
    } catch (err: any) {
      console.error('[Forgot Password Error]', err?.response?.data || err?.message || err);
      const errMsg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        'Failed to send temporary password. Please verify your details.';
      Alert.alert('Reset Failed', errMsg);
    } finally {
      setForgotLoading(false);
    }
  };

  // Handle Force Password Reset Submit (Matching Web LoginPage Force Reset Modal)
  const handleForceResetSubmit = async () => {
    const trimmedNew = newResetPassword.trim();
    const trimmedConfirm = confirmResetPassword.trim();

    if (!trimmedNew || trimmedNew.length < 6) {
      Alert.alert('Validation Error', 'New password must be at least 6 characters.');
      return;
    }
    if (trimmedNew !== trimmedConfirm) {
      Alert.alert('Password Mismatch', 'Passwords do not match.');
      return;
    }

    try {
      setResetLoading(true);
      const res = await authService.updatePassword(tempPasswordUsed, trimmedNew);
      const newToken = res.data?.access_token;
      if (newToken) {
        await setAuthToken(newToken);
      }

      const userToProceed = pendingResetUser;
      setResetModalVisible(false);
      setTempPasswordUsed('');
      setPendingResetUser(null);
      setNewResetPassword('');
      setConfirmResetPassword('');

      Alert.alert('Success', 'Password updated successfully! Welcome to your dashboard.');
      if (userToProceed) {
        onLoginSuccess(userToProceed);
      }
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        'Failed to update password. Please try again.';
      Alert.alert('Update Failed', errMsg);
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <LinearGradient
      colors={isDark ? ['#064e3b', '#0f172a', '#090d16'] : ['#10b981', '#059669', '#064e3b']}
      style={styles.gradientContainer}
    >
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[
              styles.scrollContent,
              keyboardVisible && { paddingBottom: 220, paddingTop: 10 },
            ]}
            automaticallyAdjustKeyboardInsets={true}
            keyboardShouldPersistTaps="always"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={false}
          >
            {/* Soft Ambient Floating Background Glow Orbs */}
            <Animated.View
              style={[
                styles.ambientGlowTop,
                {
                  transform: [
                    { scale: pulseAnim1 },
                    { translateY: logoFloatAnim },
                  ],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.ambientGlowBottom,
                {
                  transform: [{ scale: pulseAnim2 }],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.ambientGlowCenter,
                {
                  transform: [{ scale: pulseAnim1 }],
                },
              ]}
            />

            {/* Mobile-First Elevated Card with Entrance Animation */}
            <Animated.View
              style={[
                styles.cardContainer,
                isDark && { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
                {
                  opacity: fadeAnim,
                  transform: [{ translateY: slideAnim }],
                },
              ]}
            >
              {/* Brand Header with Floating Brand Logo */}
              <Animated.View
                style={[
                  styles.brandSection,
                  isDark && { backgroundColor: colors.card },
                  {
                    transform: [
                      { scale: logoScaleAnim },
                      { translateY: logoFloatAnim },
                    ],
                  },
                ]}
              >
                <View style={styles.logoFrame}>
                  <Image
                    source={
                      isDark
                        ? require('../../assets/logo-big-black.png')
                        : require('../../assets/logo-big.png')
                    }
                    style={styles.logoImage}
                    resizeMode="contain"
                  />
                </View>
                <Text style={[styles.brandTitle, isDark && { color: '#34d399' }]}>
                  BIG INNOVATION GROUP LTD
                </Text>

              </Animated.View>

              {/* Consumer Banner Pill */}
              <View
                style={[
                  styles.consumerHero,
                  isDark && { backgroundColor: colors.primaryLight, borderColor: colors.primaryDark },
                ]}
              >
                <View style={styles.heroBadge}>
                  <Ionicons name="cart" size={13} color="#ffffff" style={{ marginRight: 5 }} />
                  <Text style={styles.heroBadgeText}>Consumer Store</Text>
                </View>
                <Text style={[styles.heroSubText, isDark && { color: '#a7f3d0' }]}>
                  Shop amazing products from local retailers
                </Text>
              </View>

              {/* Segmented Auth Selector Pill with Smooth Sliding Indicator */}
              <View
                style={[
                  styles.segmentedControl,
                  isDark && { backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border },
                ]}
              >
                {/* Active Sliding Pill */}
                <Animated.View
                  style={[
                    styles.slidingPill,
                    isDark && { backgroundColor: colors.card },
                    {
                      width: TAB_WIDTH,
                      transform: [{ translateX: tabSlideAnim }],
                    },
                  ]}
                />

                <TouchableOpacity
                  style={styles.segmentTab}
                  onPress={() => switchAuthMethod('phone')}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="phone-portrait-outline"
                    size={15}
                    color={authMethod === 'phone' ? '#059669' : colors.textSecondary}
                    style={{ marginRight: 5 }}
                  />
                  <Text style={[styles.segmentLabel, { color: colors.textSecondary }, authMethod === 'phone' && styles.segmentLabelActive]}>
                    Phone & PIN
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.segmentTab}
                  onPress={() => switchAuthMethod('email')}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="mail-outline"
                    size={15}
                    color={authMethod === 'email' ? '#059669' : colors.textSecondary}
                    style={{ marginRight: 5 }}
                  />
                  <Text style={[styles.segmentLabel, { color: colors.textSecondary }, authMethod === 'email' && styles.segmentLabelActive]}>
                    Email & Password
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Form Fields with Smooth Cross-Fade Animation */}
              <Animated.View style={[styles.formSection, { opacity: tabFadeAnim }]}>
                {authMethod === 'phone' ? (
                  <>
                    {/* Phone Input */}
                    <Text style={[styles.inputTitle, { color: colors.textPrimary }]}>Phone Number</Text>
                    <View
                      style={[
                        styles.inputBox,
                        { backgroundColor: colors.inputBg, borderColor: colors.border },
                      ]}
                    >
                      <Ionicons
                        name="call-outline"
                        size={18}
                        color="#059669"
                        style={styles.leadingIcon}
                      />
                      <TextInput
                        style={[styles.input, { color: colors.textPrimary }]}
                        placeholder="250788xxxxxx"
                        placeholderTextColor="#94a3b8"
                        keyboardType="phone-pad"
                        value={phone}
                        onChangeText={setPhone}
                        selectionColor="#059669"
                      />
                    </View>

                    {/* PIN Code Input */}
                    <Text style={[styles.inputTitle, { color: colors.textPrimary }]}>PIN Code (4-6 Digits)</Text>
                    <View
                      style={[
                        styles.inputBox,
                        { backgroundColor: colors.inputBg, borderColor: colors.border },
                      ]}
                    >
                      <Ionicons
                        name="lock-closed-outline"
                        size={18}
                        color="#059669"
                        style={styles.leadingIcon}
                      />
                      <TextInput
                        style={[styles.input, { color: colors.textPrimary }]}
                        placeholder="Enter your PIN"
                        placeholderTextColor="#94a3b8"
                        secureTextEntry={androidMaskReady && !showPin}
                        keyboardType="numeric"
                        autoCorrect={false}
                        autoCapitalize="none"
                        spellCheck={false}
                        autoComplete="off"
                        maxLength={6}
                        value={pin}
                        onChangeText={setPin}
                        selectionColor="#059669"
                        onFocus={scrollToBottom}
                      />
                      <TouchableOpacity
                        onPress={() => setShowPin(!showPin)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Ionicons
                          name={showPin ? 'eye-off-outline' : 'eye-outline'}
                          size={19}
                          color="#94a3b8"
                        />
                      </TouchableOpacity>
                    </View>
                  </>
                ) : (
                  <>
                    {/* Email Input */}
                    <Text style={[styles.inputTitle, { color: colors.textPrimary }]}>Email Address</Text>
                    <View
                      style={[
                        styles.inputBox,
                        { backgroundColor: colors.inputBg, borderColor: colors.border },
                      ]}
                    >
                      <Ionicons
                        name="mail-outline"
                        size={18}
                        color="#059669"
                        style={styles.leadingIcon}
                      />
                      <TextInput
                        style={[styles.input, { color: colors.textPrimary }]}
                        placeholder="yourname@example.com"
                        placeholderTextColor="#94a3b8"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        value={email}
                        onChangeText={setEmail}
                        selectionColor="#059669"
                      />
                    </View>

                    {/* Password Input */}
                    <Text style={[styles.inputTitle, { color: colors.textPrimary }]}>Password</Text>
                    <View
                      style={[
                        styles.inputBox,
                        { backgroundColor: colors.inputBg, borderColor: colors.border },
                      ]}
                    >
                      <Ionicons
                        name="lock-closed-outline"
                        size={18}
                        color="#059669"
                        style={styles.leadingIcon}
                      />
                      <TextInput
                        style={[styles.input, { color: colors.textPrimary }]}
                        placeholder="Enter your password"
                        placeholderTextColor="#94a3b8"
                        secureTextEntry={androidMaskReady && !showPassword}
                        autoCorrect={false}
                        autoCapitalize="none"
                        spellCheck={false}
                        autoComplete="off"
                        value={password}
                        onChangeText={setPassword}
                        selectionColor="#059669"
                        onFocus={scrollToBottom}
                      />
                      <TouchableOpacity
                        onPress={() => setShowPassword(!showPassword)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Ionicons
                          name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={19}
                          color="#94a3b8"
                        />
                      </TouchableOpacity>
                    </View>
                  </>
                )}

                {/* Remember Me & Forgot Password Options */}
                <View style={styles.optionsRow}>
                  <TouchableOpacity
                    style={styles.rememberOption}
                    onPress={() => setRememberMe(!rememberMe)}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={rememberMe ? 'checkbox' : 'square-outline'}
                      size={18}
                      color={rememberMe ? '#059669' : '#94a3b8'}
                    />
                    <Text style={[styles.rememberLabel, { color: colors.textSecondary }]}>Remember me</Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => setForgotModalVisible(true)}>
                    <Text style={styles.forgotLabel}>Forgot password?</Text>
                  </TouchableOpacity>
                </View>

                {/* Primary Action Button with Tactile Press Animation and Beckoning Arrow */}
                <Animated.View style={{ transform: [{ scale: btnScaleAnim }] }}>
                  <TouchableOpacity
                    style={[styles.primaryActionBtn, isDark && { backgroundColor: '#047857' }, loading && { opacity: 0.7 }]}
                    onPress={handleLogin}
                    onPressIn={handleBtnPressIn}
                    onPressOut={handleBtnPressOut}
                    disabled={loading}
                    activeOpacity={0.9}
                  >
                    {loading ? (
                      <ActivityIndicator color="#ffffff" size="small" />
                    ) : (
                      <>
                        <Text style={styles.primaryActionText}>
                          Sign in with {authMethod === 'phone' ? 'Phone' : 'Email'}
                        </Text>
                        <Animated.View style={{ transform: [{ translateX: arrowNudgeAnim }] }}>
                          <Ionicons name="arrow-forward" size={17} color="#ffffff" style={{ marginLeft: 6 }} />
                        </Animated.View>
                      </>
                    )}
                  </TouchableOpacity>
                </Animated.View>

                {/* Create Account Link */}
                <View style={styles.createAccountFooter}>
                  <Text style={styles.footerNote}>First time using Big Innovation Group Ltd?</Text>
                  <TouchableOpacity
                    onPress={() => setRegisterModalVisible(true)}
                    activeOpacity={0.8}
                    style={{ marginTop: 4 }}
                  >
                    <Text style={styles.createAccountAction}>Create Consumer Account →</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>
            </Animated.View>

            {/* Centered Theme Switcher Pill below Card */}
            <View style={{ alignItems: 'center', marginTop: 14 }}>
              <TouchableOpacity
                onPress={toggleTheme}
                activeOpacity={0.8}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                  borderRadius: 20,
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.9)' : 'rgba(255, 255, 255, 0.2)',
                  borderWidth: 1,
                  borderColor: isDark ? colors.border : 'rgba(255, 255, 255, 0.35)',
                }}
              >
                <Ionicons
                  name={isDark ? 'moon' : 'sunny-outline'}
                  size={14}
                  color={isDark ? '#fbbf24' : '#ffffff'}
                  style={{ marginRight: 6 }}
                />
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>
                  {isDark ? 'Dark Theme: ON' : 'Dark Theme: OFF'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Copyright Note */}
            <Text style={styles.bottomCopyright}>
              © {new Date().getFullYear()} Big Innovation Group Ltd. All rights reserved.
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* ======================================================== */}
        {/* MODAL 1: CREATE ACCOUNT (Matches Web RegisterPage Fields) */}
        {/* ======================================================== */}
        <Modal visible={registerModalVisible} transparent animationType="slide">
          <KeyboardAvoidingView
            style={styles.sheetOverlay}
            behavior="padding"
          >
            <View style={[styles.sheetContainer, { backgroundColor: colors.card }]}>
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Create Consumer Account</Text>
                  <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>Join BIG Innovation Group Consumer Network</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setRegisterModalVisible(false)}
                  style={[styles.sheetCloseBtn, isDark && { backgroundColor: colors.inputBg }]}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                automaticallyAdjustKeyboardInsets={true}
                keyboardShouldPersistTaps="always"
                contentContainerStyle={{ paddingBottom: 40 }}
              >
                {/* Name Row */}
                <View style={styles.twoColsRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>First Name *</Text>
                    <TextInput
                      style={[styles.modalInput, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                      placeholder="e.g. Jean"
                      placeholderTextColor="#94a3b8"
                      value={regFirstName}
                      onChangeText={setRegFirstName}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>Last Name *</Text>
                    <TextInput
                      style={[styles.modalInput, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                      placeholder="e.g. Paul"
                      placeholderTextColor="#94a3b8"
                      value={regLastName}
                      onChangeText={setRegLastName}
                    />
                  </View>
                </View>

                {/* Phone Number */}
                <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>Phone Number *</Text>
                <TextInput
                  style={[styles.modalInput, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                  placeholder="250788xxxxxx"
                  placeholderTextColor="#94a3b8"
                  keyboardType="phone-pad"
                  value={regPhone}
                  onChangeText={setRegPhone}
                />

                {/* Email Address */}
                <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>Email Address *</Text>
                <TextInput
                  style={[styles.modalInput, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                  placeholder="yourname@example.com"
                  placeholderTextColor="#94a3b8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={regEmail}
                  onChangeText={setRegEmail}
                />

                {/* Password */}
                <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>Password (Min 6 chars) *</Text>
                <View style={[styles.modalInputWithEye, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <TextInput
                    style={[styles.modalFlexInput, { color: colors.textPrimary }]}
                    placeholder="Enter account password"
                    placeholderTextColor="#94a3b8"
                    secureTextEntry={androidMaskReady && !showRegPassword}
                    autoCorrect={false}
                    autoCapitalize="none"
                    spellCheck={false}
                    autoComplete="off"
                    value={regPassword}
                    onChangeText={setRegPassword}
                  />
                  <TouchableOpacity onPress={() => setShowRegPassword(!showRegPassword)}>
                    <Ionicons
                      name={showRegPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color="#94a3b8"
                    />
                  </TouchableOpacity>
                </View>

                {/* PIN Code Row */}
                <View style={styles.twoColsRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>PIN Code (4-6 Digits) *</Text>
                    <TextInput
                      style={[styles.modalInput, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                      placeholder="e.g. 1234"
                      placeholderTextColor="#94a3b8"
                      keyboardType="numeric"
                      secureTextEntry={androidMaskReady && !showRegPin}
                      autoCorrect={false}
                      autoCapitalize="none"
                      spellCheck={false}
                      autoComplete="off"
                      maxLength={6}
                      value={regPin}
                      onChangeText={setRegPin}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>Confirm PIN *</Text>
                    <TextInput
                      style={[styles.modalInput, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                      placeholder="Re-enter PIN"
                      placeholderTextColor="#94a3b8"
                      keyboardType="numeric"
                      secureTextEntry={androidMaskReady && !showRegPin}
                      autoCorrect={false}
                      autoCapitalize="none"
                      spellCheck={false}
                      autoComplete="off"
                      maxLength={6}
                      value={regConfirmPin}
                      onChangeText={setRegConfirmPin}
                    />
                  </View>
                </View>

                {/* Mandatory Legal Agreements */}
                <View style={styles.legalCheckboxContainer}>
                  <TouchableOpacity
                    style={styles.legalCheckboxRow}
                    onPress={() => setAcceptedPrivacyPolicy(!acceptedPrivacyPolicy)}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.legalCheckboxBox,
                        { borderColor: isDark ? colors.border : '#94a3b8' },
                        acceptedPrivacyPolicy && { backgroundColor: '#059669', borderColor: '#059669' },
                      ]}
                    >
                      {acceptedPrivacyPolicy && <Ionicons name="checkmark" size={14} color="#ffffff" />}
                    </View>
                    <Text style={[styles.legalCheckboxText, { color: colors.textSecondary }]}>
                      I confirm that I have read and agreed to the{' '}
                      <Text
                        style={[styles.legalCheckboxLink, { color: isDark ? '#60a5fa' : '#2563eb' }]}
                        onPress={() => Linking.openURL('https://big.co.rw/privacy-policy')}
                      >
                        Privacy Policy
                      </Text>
                      . I confirm that I am at least 16 years of age.
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.legalCheckboxRow}
                    onPress={() => setAcceptedTermsOfService(!acceptedTermsOfService)}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.legalCheckboxBox,
                        { borderColor: isDark ? colors.border : '#94a3b8' },
                        acceptedTermsOfService && { backgroundColor: '#059669', borderColor: '#059669' },
                      ]}
                    >
                      {acceptedTermsOfService && <Ionicons name="checkmark" size={14} color="#ffffff" />}
                    </View>
                    <Text style={[styles.legalCheckboxText, { color: colors.textSecondary }]}>
                      I confirm that I have read and agreed to the{' '}
                      <Text
                        style={[styles.legalCheckboxLink, { color: isDark ? '#60a5fa' : '#2563eb' }]}
                        onPress={() => Linking.openURL('https://big.co.rw/terms-of-service')}
                      >
                        Terms of Service
                      </Text>
                      .
                    </Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.modalActionBtn, isDark && { backgroundColor: '#047857' }, regLoading && { opacity: 0.7 }]}
                  onPress={handleRegisterSubmit}
                  disabled={regLoading}
                >
                  {regLoading ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.modalActionBtnText}>Create Account</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* ======================================================== */}
        {/* MODAL 2: FORGOT PASSWORD (Matches Web LoginPage Modal)    */}
        {/* ======================================================== */}
        <Modal visible={forgotModalVisible} transparent animationType="fade">
          <KeyboardAvoidingView
            style={styles.sheetOverlay}
            behavior="padding"
          >
            <View style={[styles.sheetContainer, { maxHeight: '70%', backgroundColor: colors.card }]}>
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Forgot Password?</Text>
                  <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>Receive a temporary reset password</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setForgotModalVisible(false)}
                  style={[styles.sheetCloseBtn, isDark && { backgroundColor: colors.inputBg }]}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.modalDesc, { color: colors.textSecondary }]}>
                Choose how you want to reset your credentials and enter your details to receive temporary access.
              </Text>

              {/* Reset Option Choice Tabs */}
              <View style={[styles.forgotTabsRow, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <TouchableOpacity
                  style={[styles.forgotTab, forgotMethod === 'email' && [styles.forgotTabActive, isDark && { backgroundColor: colors.card }]]}
                  onPress={() => {
                    setForgotMethod('email');
                    setForgotInput('');
                  }}
                >
                  <Text style={[styles.forgotTabText, { color: colors.textSecondary }, forgotMethod === 'email' && styles.forgotTabTextActive]}>
                    Email Address
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.forgotTab, forgotMethod === 'phone' && [styles.forgotTabActive, isDark && { backgroundColor: colors.card }]]}
                  onPress={() => {
                    setForgotMethod('phone');
                    setForgotInput('');
                  }}
                >
                  <Text style={[styles.forgotTabText, { color: colors.textSecondary }, forgotMethod === 'phone' && styles.forgotTabTextActive]}>
                    Phone Number
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>
                {forgotMethod === 'email' ? 'Registered Email Address' : 'Registered Phone Number'}
              </Text>
              <TextInput
                style={[styles.modalInput, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                placeholder={forgotMethod === 'email' ? 'yourname@example.com' : '250788xxxxxx'}
                placeholderTextColor="#94a3b8"
                keyboardType={forgotMethod === 'email' ? 'email-address' : 'phone-pad'}
                autoCapitalize="none"
                value={forgotInput}
                onChangeText={setForgotInput}
              />

              <TouchableOpacity
                style={[styles.modalActionBtn, isDark && { backgroundColor: '#047857' }, forgotLoading && { opacity: 0.7 }]}
                onPress={handleForgotSubmit}
                disabled={forgotLoading}
              >
                {forgotLoading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.modalActionBtnText}>Send Temporary Password</Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* ======================================================== */}
        {/* MODAL 3: FORCE PASSWORD RESET (Matches Web LoginPage)     */}
        {/* ======================================================== */}
        <Modal visible={resetModalVisible} transparent animationType="fade">
          <KeyboardAvoidingView
            style={styles.sheetOverlay}
            behavior="padding"
          >
            <View style={[styles.sheetContainer, { maxHeight: '75%', backgroundColor: colors.card }]}>
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Change Password</Text>
                  <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>Set a secure new password</Text>
                </View>
                <TouchableOpacity
                  onPress={async () => {
                    setResetModalVisible(false);
                    setTempPasswordUsed('');
                    setPendingResetUser(null);
                    await setAuthToken(null);
                  }}
                  style={[styles.sheetCloseBtn, isDark && { backgroundColor: colors.inputBg }]}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.modalDesc, { color: colors.textSecondary }]}>
                You are logging in with a temporary password. Please set a secure new password to continue.
              </Text>

              <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>New Password (Min 6 chars)</Text>
              <View style={[styles.modalInputWithEye, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <TextInput
                  style={[styles.modalFlexInput, { color: colors.textPrimary }]}
                  placeholder="Enter new password"
                  placeholderTextColor="#94a3b8"
                  secureTextEntry={androidMaskReady && !showNewResetPassword}
                  autoCorrect={false}
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="off"
                  value={newResetPassword}
                  onChangeText={setNewResetPassword}
                />
                <TouchableOpacity onPress={() => setShowNewResetPassword(!showNewResetPassword)}>
                  <Ionicons
                    name={showNewResetPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color="#94a3b8"
                  />
                </TouchableOpacity>
              </View>

              <Text style={[styles.modalLabel, { color: colors.textPrimary }]}>Confirm New Password</Text>
              <TextInput
                style={[styles.modalInput, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                placeholder="Confirm new password"
                placeholderTextColor="#94a3b8"
                secureTextEntry={androidMaskReady && !showNewResetPassword}
                autoCorrect={false}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
                value={confirmResetPassword}
                onChangeText={setConfirmResetPassword}
              />

              <TouchableOpacity
                style={[styles.modalActionBtn, isDark && { backgroundColor: '#047857' }, resetLoading && { opacity: 0.7 }]}
                onPress={handleForceResetSubmit}
                disabled={resetLoading}
              >
                {resetLoading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.modalActionBtnText}>Update Password & Login</Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradientContainer: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  ambientGlowTop: {
    position: 'absolute',
    top: -50,
    left: -50,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  ambientGlowBottom: {
    position: 'absolute',
    bottom: -60,
    right: -60,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(52, 211, 153, 0.35)',
  },
  ambientGlowCenter: {
    position: 'absolute',
    top: '30%',
    right: -80,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  cardContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  brandSection: {
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 16,
    paddingHorizontal: 20,
    backgroundColor: '#ffffff',
  },
  logoFrame: {
    width: '100%',
    height: 86,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImage: {
    width: 195,
    height: 195,
  },
  brandTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: '#065f46',
    letterSpacing: 1.5,
    marginTop: 6,
  },
  brandTagline: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: 1.2,
    marginTop: 2,
    textTransform: 'uppercase',
  },
  consumerHero: {
    backgroundColor: '#f0fdf4',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#dcfce7',
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    paddingVertical: 4,
    paddingHorizontal: 14,
    borderRadius: 20,
    marginBottom: 4,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  heroBadgeText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  heroSubText: {
    fontSize: 11,
    color: '#166534',
    fontWeight: '600',
    textAlign: 'center',
  },
  segmentedControl: {
    position: 'relative',
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    marginHorizontal: 16,
    marginTop: 18,
    borderRadius: 14,
    padding: 4,
  },
  slidingPill: {
    position: 'absolute',
    top: 4,
    left: 4,
    bottom: 4,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  segmentTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    zIndex: 2,
  },
  segmentLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  segmentLabelActive: {
    color: '#059669',
    fontWeight: '800',
  },
  formSection: {
    padding: 20,
  },
  inputTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
    marginTop: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: '#f8fafc',
    marginBottom: 4,
  },
  inputBoxFocused: {
    borderColor: '#059669',
    backgroundColor: '#ffffff',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 2,
  },
  leadingIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 13,
    fontSize: 14,
    color: '#1e293b',
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 10,
  },
  rememberOption: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rememberLabel: {
    fontSize: 12,
    color: '#64748b',
    marginLeft: 6,
    fontWeight: '600',
  },
  forgotLabel: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '700',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    paddingVertical: 15,
    borderRadius: 14,
    marginTop: 10,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 5,
  },
  primaryActionText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  createAccountFooter: {
    alignItems: 'center',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  footerNote: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
  },
  createAccountAction: {
    fontSize: 13,
    color: '#7c3aed',
    fontWeight: '800',
  },
  bottomCopyright: {
    textAlign: 'center',
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 20,
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
    maxHeight: '90%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1e293b',
  },
  sheetSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  sheetCloseBtn: {
    padding: 4,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
  },
  twoColsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
    marginTop: 8,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  modalInputWithEye: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#f8fafc',
  },
  modalFlexInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  modalActionBtn: {
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  legalCheckboxContainer: {
    marginTop: 14,
    gap: 10,
  },
  legalCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  legalCheckboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  legalCheckboxText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  legalCheckboxLink: {
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  modalActionBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  modalDesc: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 14,
    lineHeight: 18,
  },
  forgotTabsRow: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    padding: 3,
    marginBottom: 14,
  },
  forgotTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  forgotTabActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  forgotTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  forgotTabTextActive: {
    color: '#059669',
    fontWeight: '800',
  },
});
