import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Linking,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Platform,
  KeyboardAvoidingView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { walletService } from '../services/apiServices';
import api from '../services/apiClient';

const PAGE_SIZE = 10;

const getTxTypeConfig = (type?: string, isDark = false) => {
  const t = String(type || '').toLowerCase();
  if (isDark) {
    switch (t) {
      case 'order_payment':
      case 'purchase':
        return { bg: '#450a0a', border: '#7f1d1d', text: '#fca5a5', label: 'Purchase' };
      case 'gas_payment':
      case 'gas_meter_recharge':
        return { bg: '#431407', border: '#7c2d12', text: '#fdba74', label: t === 'gas_meter_recharge' ? 'Gas Recharge' : 'Gas' };
      case 'top_up':
        return { bg: '#064e3b', border: '#065f46', text: '#6ee7b7', label: 'Top-up' };
      case 'refund':
        return { bg: '#083344', border: '#155e75', text: '#67e8f9', label: 'Refund' };
      case 'loan_disbursement':
        return { bg: '#2e1065', border: '#581c87', text: '#d8b4fe', label: 'Loan' };
      case 'credit_payment':
        return { bg: '#1e3a5f', border: '#1e40af', text: '#93c5fd', label: 'Credit' };
      default:
        return {
          bg: '#0f172a',
          border: '#334155',
          text: '#cbd5e1',
          label: (type || 'tx').replace(/_/g, ' '),
        };
    }
  }
  switch (t) {
    case 'order_payment':
    case 'purchase':
      return { bg: '#fff1f0', border: '#ffa39e', text: '#cf1322', label: 'Purchase' };
    case 'gas_payment':
    case 'gas_meter_recharge':
      return { bg: '#fff7e6', border: '#ffd591', text: '#d46b08', label: t === 'gas_meter_recharge' ? 'Gas Recharge' : 'Gas' };
    case 'top_up':
      return { bg: '#f6ffed', border: '#b7eb8f', text: '#389e0d', label: 'Top-up' };
    case 'refund':
      return { bg: '#e6fffb', border: '#87e8de', text: '#08979c', label: 'Refund' };
    case 'loan_disbursement':
      return { bg: '#f9f0ff', border: '#d3adf7', text: '#531dab', label: 'Loan' };
    case 'credit_payment':
      return { bg: '#e6f4ff', border: '#91caff', text: '#0958d9', label: 'Credit' };
    default:
      return {
        bg: '#fafafa',
        border: '#d9d9d9',
        text: 'rgba(0,0,0,0.75)',
        label: (type || 'tx').replace(/_/g, ' '),
      };
  }
};

const getStatusBadge = (status?: string, isDark = false) => {
  const s = String(status || '').toLowerCase();
  if (isDark) {
    if (s === 'completed' || s === 'approved' || s === 'active' || s === 'paid') {
      return { bg: '#064e3b', border: '#065f46', text: '#6ee7b7' };
    }
    if (s === 'pending' || s === 'submitted' || s === 'reviewing') {
      return { bg: '#451a03', border: '#78350f', text: '#fbbf24' };
    }
    if (s === 'failed' || s === 'rejected' || s === 'overdue') {
      return { bg: '#450a0a', border: '#7f1d1d', text: '#fca5a5' };
    }
    return { bg: '#0f172a', border: '#334155', text: '#cbd5e1' };
  }
  if (s === 'completed' || s === 'approved' || s === 'active' || s === 'paid') {
    return { bg: '#f6ffed', border: '#b7eb8f', text: '#389e0d' };
  }
  if (s === 'pending' || s === 'submitted' || s === 'reviewing') {
    return { bg: '#fffbe6', border: '#ffe58f', text: '#d48806' };
  }
  if (s === 'failed' || s === 'rejected' || s === 'overdue') {
    return { bg: '#fff1f0', border: '#ffa39e', text: '#cf1322' };
  }
  return { bg: '#fafafa', border: '#d9d9d9', text: 'rgba(0,0,0,0.65)' };
};

export const WalletCardsScreen: React.FC = () => {
  const { isDark, colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<'tx' | 'loans' | 'nfc' | 'dash_ledger' | 'credit_ledger'>('tx');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Balances (matching web 3-balance structure)
  const [dashboardBalance, setDashboardBalance] = useState<number>(0);
  const [creditBalance, setCreditBalance] = useState<number>(0);
  const availableBalance = dashboardBalance + creditBalance;

  // Credit summary computed from loans (matching web)
  const [creditLimit] = useState<number>(50000);
  const [usedCredit, setUsedCredit] = useState<number>(0);
  const availableCredit = Math.max(0, creditLimit - usedCredit);

  // Real Data Lists
  const [transactions, setTransactions] = useState<any[]>([]);
  const [allLoans, setAllLoans] = useState<any[]>([]);
  const [nfcCards, setNfcCards] = useState<any[]>([]);

  // Modals
  const [topUpModalVisible, setTopUpModalVisible] = useState(false);
  const [refundModalVisible, setRefundModalVisible] = useState(false);
  const [loanModalVisible, setLoanModalVisible] = useState(false);
  const [repayModalVisible, setRepayModalVisible] = useState(false);
  const [creditDetailsModalVisible, setCreditDetailsModalVisible] = useState(false);

  // Credit Ledger (View Details — matching web /consumer/loans/ledger)
  const [ledgerLoan, setLedgerLoan] = useState<any>(null);
  const [loadingLedger, setLoadingLedger] = useState<boolean>(false);
  const [ledgerPayModalVisible, setLedgerPayModalVisible] = useState<boolean>(false);
  const [ledgerPayMethod, setLedgerPayMethod] = useState<'wallet' | 'mobile_money'>('wallet');
  const [ledgerPayAmount, setLedgerPayAmount] = useState<string>('');
  const [ledgerPayPhone, setLedgerPayPhone] = useState<string>('');
  const [ledgerPayProvider, setLedgerPayProvider] = useState<'mtn' | 'airtel'>('mtn');

  // Top Up Form (matching web)
  const [topUpAmount, setTopUpAmount] = useState('');
  const [topUpMethod, setTopUpMethod] = useState<'momo' | 'airtel'>('momo');
  const [topUpPhone, setTopUpPhone] = useState('');

  // Refund Form (matching web: amount + reason)
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // Loan Application Form (matching web: amount + purpose)
  const [loanAmount, setLoanAmount] = useState('');
  const [loanPurpose, setLoanPurpose] = useState('');

  // Repay Loan Form (matching web: loanId selection + amount + payment source)
  const [selectedLoan, setSelectedLoan] = useState<any>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState<'wallet' | 'momo' | 'airtel'>('wallet');

  const activeLoansList = allLoans.filter((l) => {
    const s = String(l.status || '').toLowerCase();
    return s === 'active' || s === 'approved';
  });

  const fetchWalletData = useCallback(async () => {
    try {
      // Exact same 4 parallel API calls as web WalletPage.tsx
      const [walletsRes, txRes, loansRes, nfcRes] = await Promise.all([
        walletService.getWallets(),
        walletService.getTransactions({ limit: 50 }),
        walletService.getLoansList(),
        walletService.getMyCards(),
      ]);

      // 1. Wallets
      if (walletsRes.data?.success && Array.isArray(walletsRes.data.data)) {
        const wallets = walletsRes.data.data;
        const dashW = wallets.find((w: any) => w.type === 'dashboard_wallet');
        const credW = wallets.find((w: any) => w.type === 'credit_wallet');
        setDashboardBalance(Number(dashW?.balance) || 0);
        setCreditBalance(Number(credW?.balance) || 0);
      }

      // 2. Transactions (backend returns { success: true, data: [...] })
      const rawTx = txRes.data?.data || txRes.data?.transactions || txRes.data?.rows || [];
      if (Array.isArray(rawTx)) {
        const transformed = rawTx.map((t: any) => ({
          id: t.id,
          type: t.type,
          amount: Number(t.amount || 0),
          balance_type: t.wallet_type === 'dashboard_wallet' ? 'dashboard' : 'credit',
          description: t.description || t.desc || t.reference || 'Transaction',
          status: t.status || 'completed',
          created_at: t.created_at,
          merchant_name: t.merchant_name,
          reference_number: t.reference,
        }));
        setTransactions(transformed);
      }

      // 3. Loans (from /store/loans matching web)
      const rawLoans = loansRes.data?.loans || (Array.isArray(loansRes.data) ? loansRes.data : []);
      if (Array.isArray(rawLoans)) {
        setAllLoans(rawLoans);
        const used = rawLoans.reduce((sum: number, l: any) => sum + (Number(l.amount) || 0), 0);
        setUsedCredit(used);
      }

      // 4. NFC Cards (backend returns { success: true, data: [...] })
      const rawCards = nfcRes.data?.data || nfcRes.data?.cards || [];
      if (Array.isArray(rawCards)) {
        setNfcCards(rawCards);
      }
    } catch (err: any) {
      console.warn('[WalletScreen] Failed to load wallet data:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchWalletData();
  }, [fetchWalletData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchWalletData();
  };

  const handleTabChange = (tab: 'tx' | 'loans' | 'nfc' | 'dash_ledger' | 'credit_ledger') => {
    setActiveTab(tab);
    setCurrentPage(1);
  };

  const handleDialUSSD = () => {
    Linking.openURL('tel:*939%23');
  };

  // Top Up API Submission (matching web)
  const handleTopUpSubmit = async () => {
    const num = Number(topUpAmount);
    if (!num || num < 100) {
      Alert.alert('Validation Error', 'Minimum top-up amount is 100 RWF.');
      return;
    }
    if (!/^[0-9]{10,12}$/.test(topUpPhone.replace(/\D/g, ''))) {
      Alert.alert('Validation Error', 'Please enter a valid Mobile Money phone number.');
      return;
    }

    try {
      setSubmitting(true);
      const response = await walletService.topupWallet({
        amount: num,
        payment_method: topUpMethod,
        phone: topUpPhone.trim(),
      });
      if (response.data?.success) {
        if (response.data.status === 'pending') {
          Alert.alert(
            'Payment Initiated',
            'Payment initiated! Please approve the prompt on your phone. Your balance will update automatically once confirmed.'
          );
        } else {
          Alert.alert('Success', 'Top-up successful! Your balance has been updated.');
        }
        setTopUpModalVisible(false);
        setTopUpAmount('');
        setTopUpPhone('');
        fetchWalletData();
      }
    } catch (error: any) {
      Alert.alert('Top-up Failed', error.response?.data?.error || 'Top-up failed');
    } finally {
      setSubmitting(false);
    }
  };

  // Refund API Submission (matching web)
  const handleRefundSubmit = async () => {
    const num = Number(refundAmount);
    if (!num || num < 100) {
      Alert.alert('Validation Error', 'Minimum refund amount is 100 RWF.');
      return;
    }
    if (num > dashboardBalance) {
      Alert.alert('Validation Error', `Amount cannot exceed your Dashboard Balance (${dashboardBalance.toLocaleString()} RWF).`);
      return;
    }
    if (!refundReason.trim()) {
      Alert.alert('Validation Error', 'Please enter a reason for the refund.');
      return;
    }

    try {
      setSubmitting(true);
      await walletService.requestRefund({
        amount: num,
        phone: '',
        reason: refundReason.trim(),
      });
      Alert.alert('Success', 'Refund request submitted');
      setRefundModalVisible(false);
      setRefundAmount('');
      setRefundReason('');
      fetchWalletData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.error || 'Failed to submit refund');
    } finally {
      setSubmitting(false);
    }
  };

  // Loan Apply API Submission (matching web)
  const handleLoanSubmit = async () => {
    const num = Number(loanAmount);
    if (!num || num < 1000) {
      Alert.alert('Validation Error', 'Minimum loan amount is 1,000 RWF.');
      return;
    }
    if (num > availableCredit) {
      Alert.alert('Validation Error', `Amount cannot exceed available credit (${availableCredit.toLocaleString()} RWF).`);
      return;
    }

    try {
      setSubmitting(true);
      let productId = 'lp_2';
      try {
        const loanProduct = await api.get('/store/loans/products');
        const cashProd = loanProduct.data?.products?.find((p: any) => p.loan_type === 'cash');
        if (cashProd?.id) productId = cashProd.id;
      } catch {
        // Fallback to lp_2 just like web
      }

      await walletService.applyForLoan({
        loan_product_id: productId,
        amount: num,
        purpose: loanPurpose.trim(),
      });
      Alert.alert('Success', 'Loan application submitted');
      setLoanModalVisible(false);
      setLoanAmount('');
      setLoanPurpose('');
      fetchWalletData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.error || 'Failed to submit loan');
    } finally {
      setSubmitting(false);
    }
  };

  // Repay Loan API Submission (matching web)
  const handleRepaySubmit = async () => {
    if (!selectedLoan) {
      Alert.alert('Validation Error', 'Please select a loan to repay.');
      return;
    }
    const num = Number(repayAmount);
    if (!num || num < 1) {
      Alert.alert('Validation Error', 'Please enter a valid repayment amount.');
      return;
    }
    const remBal = Number(selectedLoan.remainingBalance || 0);
    if (remBal > 0 && num > remBal) {
      Alert.alert('Validation Error', `Amount cannot exceed the balance of ${remBal.toLocaleString()} RWF.`);
      return;
    }

    try {
      setSubmitting(true);
      await walletService.repayLoan(selectedLoan.id, {
        amount: num,
        payment_method: repayMethod,
      });
      Alert.alert('Success', 'Repayment successful');
      setRepayModalVisible(false);
      setSelectedLoan(null);
      setRepayAmount('');
      fetchWalletData();
    } catch (error: any) {
      Alert.alert('Repayment Failed', error.response?.data?.error || error.message || 'Repayment failed');
    } finally {
      setSubmitting(false);
    }
  };

  // Open Credit Ledger (View Details -> GET /store/loans/active)
  const handleOpenCreditLedger = async () => {
    setCreditDetailsModalVisible(true);
    setLoadingLedger(true);
    try {
      const res = await walletService.getActiveLoan();
      setLedgerLoan(res.data?.loan || null);
    } catch (err) {
      console.error('[Credit Ledger Error]', err);
      Alert.alert('Error', 'Failed to load loan details');
      setLedgerLoan(null);
    } finally {
      setLoadingLedger(false);
    }
  };

  const getCountdownText = (nextPaymentDate?: string) => {
    if (!nextPaymentDate) return '-';
    const distance = new Date(nextPaymentDate).getTime() - Date.now();
    if (distance < 0) return 'Payment Overdue';
    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    if (days > 0) return `${days} day${days > 1 ? 's' : ''}, ${hours} hours`;
    if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''}, ${minutes} minutes`;
    return `${minutes} minute${minutes > 1 ? 's' : ''}`;
  };

  const handleSubmitLedgerPayment = async () => {
    if (!ledgerLoan) return;
    const num = Number(ledgerPayAmount);
    if (!num || num <= 0) {
      Alert.alert('Validation Error', 'Please enter payment amount');
      return;
    }
    if (ledgerPayMethod === 'mobile_money') {
      const cleaned = ledgerPayPhone.replace(/\D/g, '');
      if (!/^[0-9]{10}$/.test(cleaned)) {
        Alert.alert('Validation Error', 'Please enter a valid 10-digit phone number');
        return;
      }
    }

    try {
      setSubmitting(true);
      await walletService.repayLoan(ledgerLoan.id, {
        amount: num,
        payment_method: ledgerPayMethod,
        ...(ledgerPayMethod === 'mobile_money'
          ? { phone: ledgerPayPhone.trim(), provider: ledgerPayProvider }
          : {}),
      } as any);
      Alert.alert('Success', `Payment of ${num.toLocaleString()} RWF processed successfully!`);
      setLedgerPayModalVisible(false);
      setLedgerPayAmount('');
      setLedgerPayPhone('');
      handleOpenCreditLedger();
      fetchWalletData();
    } catch (error: any) {
      Alert.alert('Payment Failed', error.response?.data?.error || 'Payment failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered transactions for tabs (exact web logic)
  const filteredTransactions = transactions.filter((tx) => {
    if (activeTab === 'dash_ledger') return tx.balance_type === 'dashboard';
    if (activeTab === 'credit_ledger') return tx.balance_type === 'credit';
    return true;
  });

  const totalTxPages = Math.max(1, Math.ceil(filteredTransactions.length / PAGE_SIZE));
  const pagedTransactions = filteredTransactions.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[Colors.primary]} />}
    >
      {/* Header matching web */}
      <View style={styles.pageHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="wallet-outline" size={24} color={colors.textPrimary} style={{ marginRight: 10 }} />
          <Text style={[styles.pageTitle, { color: colors.textPrimary }]}>Wallet &amp; Cards</Text>
        </View>
        <Text style={[styles.pageSubtitle, { color: colors.textSecondary }]}>Manage your balances and NFC payment cards</Text>
      </View>

      {/* Card 1: Purple Gradient Hero Card */}
      <LinearGradient colors={isDark ? ['#312e81', '#4c1d95'] : ['#667eea', '#764ba2']} style={styles.heroCard}>
        <Text style={styles.heroSub}>Available Linked Wallet Balance</Text>
        <Text style={styles.heroAmount}>{availableBalance.toLocaleString()} RWF</Text>
        <Text style={styles.heroFooter}>Dashboard + Credit Balance</Text>
      </LinearGradient>

      {/* Card 2 & Card 3 Row */}
      <View style={styles.twoCardsRow}>
        {/* Card 2: Dashboard Balance Card */}
        <View style={[styles.subBalanceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.balanceHeaderRow}>
            <View style={[styles.blueIconBox, isDark && { backgroundColor: '#1e3a5f' }]}>
              <Ionicons name="wallet-outline" size={18} color="#1890ff" />
            </View>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>Dashboard Balance</Text>
              <Text style={[styles.balanceValue, { color: colors.textPrimary }]}>{dashboardBalance.toLocaleString()} RWF</Text>
              <Text style={[styles.balanceFoot, { color: colors.textMuted }]}>Main wallet</Text>
            </View>
          </View>

          <TouchableOpacity style={[styles.blueBtn, isDark && { backgroundColor: '#1d4ed8' }]} onPress={() => setTopUpModalVisible(true)}>
            <Ionicons name="add" size={16} color="#ffffff" style={{ marginRight: 2 }} />
            <Text style={styles.blueBtnText}>Top Up</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.whiteOutlineBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
            onPress={() => setRefundModalVisible(true)}
          >
            <Ionicons name="arrow-up" size={14} color={colors.textPrimary} style={{ marginRight: 2 }} />
            <Text style={[styles.whiteOutlineBtnText, { color: colors.textPrimary }]}>Request Refund</Text>
          </TouchableOpacity>
        </View>

        {/* Card 3: Credit Balance Card */}
        <View style={[styles.subBalanceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.balanceHeaderRow}>
            <View style={[styles.greenIconBox, isDark && { backgroundColor: colors.primaryLight }]}>
              <Ionicons name="card-outline" size={18} color="#52c41a" />
            </View>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>Credit Balance</Text>
              <Text style={[styles.balanceValue, { color: colors.textPrimary }]}>{creditBalance.toLocaleString()} RWF</Text>
              <Text style={[styles.balanceFoot, { color: colors.textMuted }]}>Credit Balance</Text>
            </View>
          </View>

          <TouchableOpacity style={[styles.blueBtn, isDark && { backgroundColor: '#1d4ed8' }]} onPress={() => setLoanModalVisible(true)}>
            <Ionicons name="add" size={16} color="#ffffff" style={{ marginRight: 2 }} />
            <Text style={styles.blueBtnText}>Request Loan</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.redOutlineBtn,
              isDark && { backgroundColor: colors.inputBg },
              activeLoansList.length === 0 && [styles.disabledOutlineBtn, isDark && { borderColor: colors.border, backgroundColor: colors.inputBg }],
            ]}
            disabled={activeLoansList.length === 0}
            onPress={() => {
              setSelectedLoan(activeLoansList[0] || null);
              setRepayAmount('');
              setRepayModalVisible(true);
            }}
          >
            <Ionicons
              name="cash-outline"
              size={14}
              color={activeLoansList.length === 0 ? '#bfbfbf' : '#ef4444'}
              style={{ marginRight: 2 }}
            />
            <Text style={[styles.redOutlineBtnText, activeLoansList.length === 0 && { color: '#bfbfbf' }]}>
              Repay Loan
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.whiteOutlineBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
            onPress={handleOpenCreditLedger}
          >
            <Ionicons name="document-text-outline" size={14} color={colors.textPrimary} style={{ marginRight: 2 }} />
            <Text style={[styles.whiteOutlineBtnText, { color: colors.textPrimary }]}>View Details</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* USSD Light Blue Banner */}
      <TouchableOpacity
        style={[styles.ussdCard, { backgroundColor: colors.ussdBlue, borderColor: colors.ussdBorder }]}
        activeOpacity={0.8}
        onPress={handleDialUSSD}
      >
        <View style={[styles.ussdPhoneIconBox, isDark && { backgroundColor: colors.card }]}>
          <Ionicons name="phone-portrait-outline" size={20} color={isDark ? colors.ussdText : '#0284c7'} />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={[styles.ussdTitle, { color: isDark ? '#e0f2fe' : '#0369a1' }]}>Access your wallet via USSD</Text>
          <Text style={[styles.ussdDesc, { color: isDark ? colors.ussdText : '#0c4a6e' }]}>
            Dial <Text style={[styles.ussdCode, isDark && { backgroundColor: colors.card, color: '#ffffff' }]}>*939#</Text> from your registered phone to check balance without internet.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={isDark ? colors.ussdText : '#0284c7'} />
      </TouchableOpacity>

      {/* 5 Tabs Row (Exact Web Labels & Order) */}
      <View style={[styles.mainContentCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.tabBar, isDark && { borderBottomColor: colors.border }]}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'tx' && styles.tabButtonActive]}
            onPress={() => handleTabChange('tx')}
          >
            <Ionicons name="time-outline" size={14} color={activeTab === 'tx' ? '#1677ff' : colors.textMuted} />
            <Text style={[styles.tabButtonText, { color: colors.textSecondary }, activeTab === 'tx' && styles.tabButtonTextActive]}>
              Transactions
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'loans' && styles.tabButtonActive]}
            onPress={() => handleTabChange('loans')}
          >
            <Ionicons name="cash-outline" size={14} color={activeTab === 'loans' ? '#1677ff' : colors.textMuted} />
            <Text style={[styles.tabButtonText, { color: colors.textSecondary }, activeTab === 'loans' && styles.tabButtonTextActive]}>
              Active Loans
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'nfc' && styles.tabButtonActive]}
            onPress={() => handleTabChange('nfc')}
          >
            <Ionicons name="card-outline" size={14} color={activeTab === 'nfc' ? '#1677ff' : colors.textMuted} />
            <Text style={[styles.tabButtonText, { color: colors.textSecondary }, activeTab === 'nfc' && styles.tabButtonTextActive]}>
              My NFC Cards ({nfcCards.length}/3)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'dash_ledger' && styles.tabButtonActive]}
            onPress={() => handleTabChange('dash_ledger')}
          >
            <Ionicons name="document-text-outline" size={14} color={activeTab === 'dash_ledger' ? '#1677ff' : colors.textMuted} />
            <Text style={[styles.tabButtonText, { color: colors.textSecondary }, activeTab === 'dash_ledger' && styles.tabButtonTextActive]}>
              Dashboard Ledger
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'credit_ledger' && styles.tabButtonActive]}
            onPress={() => handleTabChange('credit_ledger')}
          >
            <Ionicons name="logo-usd" size={14} color={activeTab === 'credit_ledger' ? '#1677ff' : colors.textMuted} />
            <Text style={[styles.tabButtonText, { color: colors.textSecondary }, activeTab === 'credit_ledger' && styles.tabButtonTextActive]}>
              Credit Ledger
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Tabs 1, 4, 5: Transactions / Dashboard Ledger / Credit Ledger */}
        {(activeTab === 'tx' || activeTab === 'dash_ledger' || activeTab === 'credit_ledger') ? (
          <View style={styles.tableBox}>
            {loading ? (
              <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : filteredTransactions.length === 0 ? (
              <Text style={[styles.emptyListText, { color: colors.textMuted }]}>No transactions found.</Text>
            ) : (
              <>
                <View style={{ width: '100%' }}>
                  {/* Clean Mobile Header */}
                  <View
                    style={[
                      styles.tableHeaderRow,
                      { justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10 },
                      isDark && { backgroundColor: colors.inputBg, borderBottomColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.tableColTitle, { color: colors.textSecondary }]}>Transaction</Text>
                    <Text style={[styles.tableColTitle, { color: colors.textSecondary }]}>Amount / Status</Text>
                  </View>

                  {/* Clean Banking-Style Transaction Rows */}
                  {pagedTransactions.map((tx, idx) => {
                    const amount = Number(tx.amount || 0);
                    const dateStr = tx.created_at
                      ? new Date(tx.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })
                      : 'Recent';
                    const typeConf = getTxTypeConfig(tx.type, isDark);
                    const statusConf = getStatusBadge(tx.status, isDark);
                    const tLower = String(tx.type || '').toLowerCase();
                    const rowIcon: keyof typeof Ionicons.glyphMap =
                      tLower.includes('gas')
                        ? 'flame-outline'
                        : tLower.includes('top_up')
                        ? 'arrow-down-circle-outline'
                        : tLower.includes('refund')
                        ? 'refresh-outline'
                        : tLower.includes('loan') || tLower.includes('credit')
                        ? 'card-outline'
                        : 'bag-handle-outline';

                    return (
                      <View
                        key={tx.id || idx}
                        style={[
                          styles.tableDataRow,
                          { alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, gap: 12 },
                          isDark && { borderBottomColor: colors.border },
                        ]}
                      >
                        {/* Left Icon Circle */}
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 18,
                            backgroundColor: typeConf.bg,
                            borderWidth: 1,
                            borderColor: typeConf.border,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name={rowIcon} size={17} color={typeConf.text} />
                        </View>

                        {/* Center: Description + Date • Source • Type */}
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.tableCellDesc, { color: colors.textPrimary, fontSize: 13 }]}>
                            {tx.description}
                          </Text>
                          <Text style={[styles.tableCellSub, { color: colors.textMuted, fontSize: 11, marginTop: 3 }]}>
                            {dateStr} • {tx.balance_type === 'dashboard' ? 'Dashboard' : 'Credit'} • {typeConf.label}
                          </Text>
                        </View>

                        {/* Right: Amount + Clean Status Dot */}
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text
                            style={[
                              styles.tableCellAmount,
                              {
                                fontSize: 13,
                                color: amount > 0 ? (isDark ? '#4ade80' : '#16a34a') : (isDark ? '#f87171' : '#dc2626'),
                              },
                            ]}
                          >
                            {amount > 0 ? `+${amount.toLocaleString()}` : amount.toLocaleString()} RWF
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                            <View
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: 3,
                                backgroundColor: statusConf.text,
                                marginRight: 5,
                              }}
                            />
                            <Text style={{ fontSize: 10.5, fontWeight: '600', color: statusConf.text, textTransform: 'capitalize' }}>
                              {tx.status}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {filteredTransactions.length > PAGE_SIZE ? (
                  <View style={styles.paginationRow}>
                    <TouchableOpacity
                      style={[styles.pageBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, currentPage === 1 && styles.pageBtnDisabled]}
                      disabled={currentPage === 1}
                      onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    >
                      <Ionicons name="chevron-back" size={14} color={currentPage === 1 ? colors.textMuted : colors.textPrimary} />
                    </TouchableOpacity>
                    <Text style={[styles.pageSummaryText, { color: colors.textSecondary }]}>
                      Page {currentPage} of {totalTxPages}
                    </Text>
                    <TouchableOpacity
                      style={[styles.pageBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, currentPage === totalTxPages && styles.pageBtnDisabled]}
                      disabled={currentPage === totalTxPages}
                      onPress={() => setCurrentPage((p) => Math.min(totalTxPages, p + 1))}
                    >
                      <Ionicons name="chevron-forward" size={14} color={currentPage === totalTxPages ? colors.textMuted : colors.textPrimary} />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : null}

        {/* Tab 2: Active Loans (matching web Active Loans table) */}
        {activeTab === 'loans' ? (
          <View style={styles.tabContentInner}>
            {loading ? (
              <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : activeLoansList.length === 0 ? (
              <View style={{ alignItems: 'center', padding: 20 }}>
                <Ionicons name="checkmark-circle-outline" size={44} color={Colors.success} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginTop: 8 }}>
                  No Active Loans
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center', marginTop: 4 }}>
                  You have no active or approved loans at the moment.
                </Text>
              </View>
            ) : (
              activeLoansList.map((loan, idx) => (
                <View key={loan.id || idx} style={[styles.loanCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.loanIdText, { color: colors.textPrimary }]}>LOAN-{loan.id}</Text>
                    <View style={styles.activeTag}>
                      <Text style={styles.activeTagText}>{(loan.status || 'ACTIVE').toUpperCase()}</Text>
                    </View>
                  </View>

                  <View style={styles.loanGrid}>
                    <View style={styles.loanGridItem}>
                      <Text style={[styles.loanStatLabel, { color: colors.textSecondary }]}>Principal</Text>
                      <Text style={[styles.loanStatVal, { color: colors.textPrimary }]}>{(Number(loan.amount) || 0).toLocaleString()} RWF</Text>
                    </View>
                    <View style={styles.loanGridItem}>
                      <Text style={[styles.loanStatLabel, { color: colors.textSecondary }]}>Interest (10%)</Text>
                      <Text style={[styles.loanStatVal, { color: colors.textPrimary }]}>{(Number(loan.interestAmount) || 0).toLocaleString()} RWF</Text>
                    </View>
                    <View style={styles.loanGridItem}>
                      <Text style={[styles.loanStatLabel, { color: colors.textSecondary }]}>Total Repayable</Text>
                      <Text style={[styles.loanStatVal, { color: colors.textPrimary }]}>{(Number(loan.totalRepayable) || 0).toLocaleString()} RWF</Text>
                    </View>
                    <View style={styles.loanGridItem}>
                      <Text style={[styles.loanStatLabel, { color: colors.textSecondary }]}>Remaining Balance</Text>
                      <Text style={[styles.loanStatVal, { color: isDark ? '#c084fc' : '#722ed1' }]}>
                        {(Number(loan.remainingBalance) || 0).toLocaleString()} RWF
                      </Text>
                    </View>
                    <View style={styles.loanGridItem}>
                      <Text style={[styles.loanStatLabel, { color: colors.textSecondary }]}>Due Date</Text>
                      <Text style={[styles.loanStatVal, { color: '#ef4444' }]}>
                        {loan.dueDate ? new Date(loan.dueDate).toLocaleDateString() : '-'}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.repayNowBtn, isDark && { backgroundColor: '#1d4ed8' }]}
                    onPress={() => {
                      setSelectedLoan(loan);
                      setRepayAmount('');
                      setRepayModalVisible(true);
                    }}
                  >
                    <Text style={styles.repayNowBtnText}>Repay Now</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* Tab 3: My NFC Cards (NO fake hardcoded card) */}
        {activeTab === 'nfc' ? (
          <View style={styles.tabContentInner}>
            {nfcCards.length > 0 ? (
              nfcCards.map((card, idx) => {
                const uid = card.uid || card.card_uid || '';
                const last4 = uid ? uid.slice(-4) : '----';
                return (
                  <LinearGradient key={card.id || idx} colors={isDark ? ['#312e81', '#4c1d95'] : ['#667eea', '#764ba2']} style={styles.nfcCardVisual}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Ionicons name="card-outline" size={28} color="rgba(255,255,255,0.85)" />
                      <View style={styles.primaryTag}>
                        <Text style={styles.primaryTagText}>Primary</Text>
                      </View>
                    </View>
                    <Text style={styles.nfcCardLabel}>NFC Card ({last4})</Text>
                    <Text style={styles.nfcCardNickname}>{card.nickname || `NFC-${last4}`}</Text>
                    <View style={styles.nfcBalancesRow}>
                      <View>
                        <Text style={styles.nfcBalLabel}>Dashboard Balance</Text>
                        <Text style={styles.nfcBalVal}>{dashboardBalance.toLocaleString()} RWF</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.nfcBalLabel}>Credit Balance</Text>
                        <Text style={styles.nfcBalVal}>{creditBalance.toLocaleString()} RWF</Text>
                      </View>
                    </View>
                    <View style={styles.nfcUidFooter}>
                      <Text style={styles.nfcUidText}>UID: {uid || 'N/A'}</Text>
                      {card.card_number ? (
                        <Text style={styles.nfcUidText}>Card No: {card.card_number}</Text>
                      ) : null}
                    </View>
                  </LinearGradient>
                );
              })
            ) : (
              <View style={{ alignItems: 'center', padding: 24 }}>
                <Ionicons name="card-outline" size={44} color="#cbd5e1" />
                <Text style={{ fontSize: 13, color: Colors.textMuted, marginTop: 8 }}>
                  No NFC cards linked yet.
                </Text>
              </View>
            )}
          </View>
        ) : null}
      </View>

      {/* Modal 1: Top Up Wallet (matching web) */}
      <Modal visible={topUpModalVisible} transparent animationType="slide" onRequestClose={() => setTopUpModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Top Up Wallet</Text>
              <TouchableOpacity onPress={() => setTopUpModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
              <Text style={{ color: '#ef4444' }}>* </Text>Amount (RWF):
            </Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              keyboardType="number-pad"
              value={topUpAmount}
              onChangeText={setTopUpAmount}
              placeholder="Minimum 100 RWF"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Payment Method:</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
              <TouchableOpacity
                style={[styles.methodChip, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, topUpMethod === 'momo' && styles.methodChipActive]}
                onPress={() => setTopUpMethod('momo')}
              >
                <Text style={[styles.methodChipText, { color: colors.textSecondary }, topUpMethod === 'momo' && styles.methodChipTextActive]}>
                  MTN Mobile Money
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.methodChip, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, topUpMethod === 'airtel' && styles.methodChipActive]}
                onPress={() => setTopUpMethod('airtel')}
              >
                <Text style={[styles.methodChipText, { color: colors.textSecondary }, topUpMethod === 'airtel' && styles.methodChipTextActive]}>
                  Airtel Money
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
              <Text style={{ color: '#ef4444' }}>* </Text>Mobile Money Phone Number:
            </Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              keyboardType="phone-pad"
              value={topUpPhone}
              onChangeText={setTopUpPhone}
              placeholder="Enter MoMo number (e.g. 078XXXXXXX)"
              placeholderTextColor={Colors.textMuted}
            />

            <TouchableOpacity
              style={[styles.submitModalBtn, isDark && { backgroundColor: '#1d4ed8' }, submitting && { opacity: 0.6 }]}
              onPress={handleTopUpSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Top Up</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal 2: Request Refund (matching web: Amount + Reason) */}
      <Modal visible={refundModalVisible} transparent animationType="slide" onRequestClose={() => setRefundModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Request Refund</Text>
              <TouchableOpacity onPress={() => setRefundModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 12 }}>
              Available Dashboard Balance: {dashboardBalance.toLocaleString()} RWF
            </Text>
            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
              <Text style={{ color: '#ef4444' }}>* </Text>Amount (RWF):
            </Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              placeholder="Minimum 100 RWF"
              placeholderTextColor={Colors.textMuted}
              keyboardType="number-pad"
              value={refundAmount}
              onChangeText={setRefundAmount}
            />
            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
              <Text style={{ color: '#ef4444' }}>* </Text>Reason:
            </Text>
            <TextInput
              style={[styles.textInput, { height: 80, textAlignVertical: 'top', backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              placeholder="Reason for refund"
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={3}
              value={refundReason}
              onChangeText={setRefundReason}
            />
            <TouchableOpacity
              style={[styles.submitModalBtn, isDark && { backgroundColor: '#1d4ed8' }, submitting && { opacity: 0.6 }]}
              onPress={handleRefundSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Submit Request</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal 3: Request Loan (matching web: Amount + Purpose) */}
      <Modal visible={loanModalVisible} transparent animationType="slide" onRequestClose={() => setLoanModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Request Loan</Text>
              <TouchableOpacity onPress={() => setLoanModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 12 }}>
              Available Credit: {availableCredit.toLocaleString()} RWF
            </Text>
            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
              <Text style={{ color: '#ef4444' }}>* </Text>Amount (RWF):
            </Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              placeholder="Minimum 1,000 RWF"
              placeholderTextColor={Colors.textMuted}
              keyboardType="number-pad"
              value={loanAmount}
              onChangeText={setLoanAmount}
            />
            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Purpose:</Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              placeholder="Purpose (optional)"
              placeholderTextColor={Colors.textMuted}
              value={loanPurpose}
              onChangeText={setLoanPurpose}
            />
            <TouchableOpacity
              style={[styles.submitModalBtn, isDark && { backgroundColor: '#1d4ed8' }, submitting && { opacity: 0.6 }]}
              onPress={handleLoanSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Apply</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal 4: Repay Loan (matching web: loan picker, loan info + schedule, amount, payment source) */}
      <Modal
        visible={repayModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setRepayModalVisible(false);
          setSelectedLoan(null);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Repay Loan</Text>
              <TouchableOpacity
                onPress={() => {
                  setRepayModalVisible(false);
                  setSelectedLoan(null);
                }}
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: Math.round(windowHeight * 0.6) }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="always">
              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
                <Text style={{ color: '#ef4444' }}>* </Text>Select Loan to Repay:
              </Text>
              {activeLoansList.map((loan) => {
                const isSel = selectedLoan?.id === loan.id;
                return (
                  <TouchableOpacity
                    key={loan.id}
                    style={[
                      styles.loanPickerRow,
                      isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                      isSel && [styles.loanPickerRowActive, isDark && { backgroundColor: colors.ussdBlue, borderColor: '#1677ff' }],
                    ]}
                    onPress={() => setSelectedLoan(loan)}
                  >
                    <Ionicons
                      name={isSel ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={isSel ? '#1677ff' : '#94a3b8'}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={[styles.loanPickerText, { color: colors.textPrimary }]}>
                      Loan #{loan.id} - Balance: {(Number(loan.remainingBalance) || 0).toLocaleString()} RWF
                    </Text>
                  </TouchableOpacity>
                );
              })}

              {selectedLoan ? (
                <View style={[styles.loanInfoAlert, isDark && { backgroundColor: colors.ussdBlue, borderColor: colors.ussdBorder }]}>
                  <Text style={[styles.loanInfoLine, { color: colors.textPrimary }]}>
                    <Text style={{ fontWeight: '700' }}>Outstanding Balance: </Text>
                    {(Number(selectedLoan.remainingBalance) || 0).toLocaleString()} RWF
                  </Text>
                  <Text style={[styles.loanInfoLine, { color: colors.textPrimary }]}>
                    <Text style={{ fontWeight: '700' }}>Interest Rate: </Text>
                    {selectedLoan.interest_rate || 0}%
                  </Text>
                  <Text style={[styles.loanInfoLine, { color: colors.textPrimary }]}>
                    <Text style={{ fontWeight: '700' }}>Due Date: </Text>
                    {selectedLoan.dueDate ? new Date(selectedLoan.dueDate).toLocaleDateString() : 'N/A'}
                  </Text>
                  {Array.isArray(selectedLoan.schedule) && selectedLoan.schedule.length > 0 ? (
                    <View style={{ marginTop: 6 }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textPrimary }}>
                        Repayment Schedule:
                      </Text>
                      {selectedLoan.schedule.map((s: any, i: number) => (
                        <Text key={i} style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                          • {new Date(s.date).toLocaleDateString()}: {(Number(s.amount) || 0).toLocaleString()} RWF ({s.status})
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}

              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
                <Text style={{ color: '#ef4444' }}>* </Text>Repayment Amount (RWF):
              </Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }, !selectedLoan && { opacity: 0.5 }]}
                placeholder="Enter amount to repay"
                placeholderTextColor={Colors.textMuted}
                keyboardType="number-pad"
                editable={Boolean(selectedLoan)}
                value={repayAmount}
                onChangeText={setRepayAmount}
              />

              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Payment Source:</Text>
              <View style={{ gap: 8, marginBottom: 14 }}>
                {[
                  { key: 'wallet' as const, label: `Main Wallet (${dashboardBalance.toLocaleString()} RWF)` },
                  { key: 'momo' as const, label: 'MTN Mobile Money' },
                  { key: 'airtel' as const, label: 'Airtel Money' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.methodChip, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, repayMethod === opt.key && styles.methodChipActive]}
                    onPress={() => setRepayMethod(opt.key)}
                  >
                    <Text style={[styles.methodChipText, { color: colors.textSecondary }, repayMethod === opt.key && styles.methodChipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.submitModalBtn, isDark && { backgroundColor: '#1d4ed8' }, (!selectedLoan || submitting) && { opacity: 0.6 }]}
                onPress={handleRepaySubmit}
                disabled={!selectedLoan || submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitModalBtnText}>Submit Repayment</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal 5: Credit Ledger (View Details — matching web /consumer/loans/ledger) */}
      <Modal
        visible={creditDetailsModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreditDetailsModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '90%', padding: 16, backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Credit Ledger</Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                  Manage your loan payments and view payment schedule
                </Text>
              </View>
              <TouchableOpacity onPress={() => setCreditDetailsModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {loadingLedger ? (
              <ActivityIndicator size="large" color="#1677ff" style={{ marginVertical: 40 }} />
            ) : !ledgerLoan ? (
              <View style={{ alignItems: 'center', paddingVertical: 28 }}>
                <Ionicons name="card-outline" size={44} color={colors.textMuted} />
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginTop: 10 }}>
                  No Active Loan
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 4, marginBottom: 16 }}>
                  You don&apos;t have any active loans at the moment.
                </Text>
                <TouchableOpacity
                  style={styles.submitModalBtn}
                  onPress={() => {
                    setCreditDetailsModalVisible(false);
                    setLoanModalVisible(true);
                  }}
                >
                  <Text style={[styles.submitModalBtnText, { paddingHorizontal: 16 }]}>Request a Loan</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Purple Gradient Loan Summary Card */}
                <LinearGradient colors={isDark ? ['#312e81', '#4c1d95'] : ['#667eea', '#764ba2']} style={styles.ledgerHeroCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View>
                      <Text style={styles.ledgerHeroLabel}>Loan Number</Text>
                      <Text style={styles.ledgerHeroVal}>{ledgerLoan.loan_number}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.ledgerHeroLabel}>Principal</Text>
                      <Text style={styles.ledgerHeroVal}>{(Number(ledgerLoan.amount) || 0).toLocaleString()} RWF</Text>
                    </View>
                  </View>

                  {/* Current Loan Date Given */}
                  <View style={styles.ledgerDateBox}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3 }}>
                      <Ionicons name="calendar-outline" size={13} color="rgba(255,255,255,0.85)" style={{ marginRight: 5 }} />
                      <Text style={styles.ledgerHeroLabel}>Current Loan Date Given</Text>
                    </View>
                    <Text style={styles.ledgerDateVal}>
                      {ledgerLoan.disbursed_date
                        ? new Date(ledgerLoan.disbursed_date).toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'long',
                            day: 'numeric',
                            year: 'numeric',
                          })
                        : '-'}
                    </Text>
                  </View>

                  {/* Next Payment Deadline */}
                  <View style={styles.ledgerDeadlineBox}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3 }}>
                      <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.85)" style={{ marginRight: 5 }} />
                      <Text style={styles.ledgerHeroLabel}>Next Payment Deadline</Text>
                    </View>
                    <Text style={styles.ledgerDateVal}>
                      {ledgerLoan.next_payment_date
                        ? new Date(ledgerLoan.next_payment_date).toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'long',
                            day: 'numeric',
                            year: 'numeric',
                          })
                        : '-'}
                    </Text>
                  </View>

                  {/* 4 Metrics Row */}
                  <View style={styles.ledgerMetricsGrid}>
                    <View style={styles.ledgerMetricItem}>
                      <Text style={styles.ledgerHeroLabel}>Frequency</Text>
                      <Text style={styles.ledgerMetricVal}>
                        {ledgerLoan.repayment_frequency
                          ? ledgerLoan.repayment_frequency.charAt(0).toUpperCase() +
                            ledgerLoan.repayment_frequency.slice(1)
                          : '-'}
                      </Text>
                    </View>
                    <View style={styles.ledgerMetricItem}>
                      <Text style={styles.ledgerHeroLabel}>Interest Amount</Text>
                      <Text style={styles.ledgerMetricVal}>
                        {(Number(ledgerLoan.interest_amount) || 0).toLocaleString()} RWF ({ledgerLoan.interest_rate || 0}%)
                      </Text>
                    </View>
                    <View style={styles.ledgerMetricItem}>
                      <Text style={styles.ledgerHeroLabel}>Total Due</Text>
                      <Text style={styles.ledgerMetricVal}>
                        {(Number(ledgerLoan.total_amount) || 0).toLocaleString()} RWF
                      </Text>
                    </View>
                    <View style={styles.ledgerMetricItem}>
                      <Text style={styles.ledgerHeroLabel}>Time Remaining</Text>
                      <Text
                        style={[
                          styles.ledgerMetricVal,
                          {
                            color:
                              getCountdownText(ledgerLoan.next_payment_date) === 'Payment Overdue'
                                ? '#ff7875'
                                : '#52c41a',
                          },
                        ]}
                      >
                        {getCountdownText(ledgerLoan.next_payment_date)}
                      </Text>
                    </View>
                  </View>
                </LinearGradient>

                {/* Next Payment Due & Remaining Balance Cards */}
                <View style={[styles.ledgerSubCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                    <Ionicons name="time-outline" size={14} color={colors.textSecondary} style={{ marginRight: 5 }} />
                    <Text style={{ fontSize: 12, color: colors.textSecondary }}>Next Payment Due</Text>
                  </View>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: '#ff4d4f', marginBottom: 6 }}>
                    {(Number(ledgerLoan.next_payment_amount) || 0).toLocaleString()} RWF
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                    Due Date:{' '}
                    <Text style={{ fontWeight: '700', color: colors.textPrimary }}>
                      {ledgerLoan.next_payment_date
                        ? new Date(ledgerLoan.next_payment_date).toLocaleDateString('en-US', {
                            month: 'long',
                            day: 'numeric',
                            year: 'numeric',
                          })
                        : '-'}
                    </Text>
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                    Time Remaining:{' '}
                    <Text
                      style={{
                        fontWeight: '700',
                        color:
                          getCountdownText(ledgerLoan.next_payment_date) === 'Payment Overdue'
                            ? '#ff4d4f'
                            : '#52c41a',
                      }}
                    >
                      {getCountdownText(ledgerLoan.next_payment_date)}
                    </Text>
                  </Text>
                </View>

                <View style={[styles.ledgerSubCard, { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>Remaining Balance</Text>
                    <Text style={{ fontSize: 18, fontWeight: '800', color: isDark ? '#c084fc' : '#722ed1', marginTop: 2 }}>
                      {(Number(ledgerLoan.outstanding_balance) || 0).toLocaleString()} RWF
                    </Text>
                  </View>
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>Amount Paid</Text>
                    <Text style={{ fontSize: 18, fontWeight: '800', color: '#52c41a', marginTop: 2 }}>
                      {(Number(ledgerLoan.paid_amount) || 0).toLocaleString()} RWF
                    </Text>
                  </View>
                </View>

                {/* Make a Payment */}
                <View style={[styles.ledgerSubCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>Make a Payment</Text>
                  <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 10 }}>
                    Choose your preferred payment method
                  </Text>
                  <View style={{ gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.ledgerPayWalletBtn, isDark && { backgroundColor: '#1d4ed8' }]}
                      onPress={() => {
                        setLedgerPayMethod('wallet');
                        setLedgerPayAmount(String(ledgerLoan.next_payment_amount || ''));
                        setLedgerPayModalVisible(true);
                      }}
                    >
                      <Ionicons name="wallet-outline" size={15} color="#ffffff" style={{ marginRight: 6 }} />
                      <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>
                        Pay from Dashboard Balance
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.ledgerPayMomoBtn, isDark && { backgroundColor: colors.card, borderColor: '#a855f7' }]}
                      onPress={() => {
                        setLedgerPayMethod('mobile_money');
                        setLedgerPayAmount(String(ledgerLoan.next_payment_amount || ''));
                        setLedgerPayModalVisible(true);
                      }}
                    >
                      <Ionicons name="phone-portrait-outline" size={15} color={isDark ? '#c084fc' : '#722ed1'} style={{ marginRight: 6 }} />
                      <Text style={{ color: isDark ? '#c084fc' : '#722ed1', fontSize: 12, fontWeight: '700' }}>
                        Pay via Mobile Money
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Payment Schedule */}
                <View style={[styles.ledgerSubCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 8 }}>
                    Payment Schedule
                  </Text>
                  <View style={[styles.scheduleHeaderRow, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
                    <Text style={[styles.scheduleTh, { width: 48, color: colors.textSecondary }]}>#</Text>
                    <Text style={[styles.scheduleTh, { flex: 1, color: colors.textSecondary }]}>Due Date</Text>
                    <Text style={[styles.scheduleTh, { width: 76, textAlign: 'right', color: colors.textSecondary }]}>Amount</Text>
                    <Text style={[styles.scheduleTh, { width: 76, textAlign: 'right', color: colors.textSecondary }]}>Status</Text>
                  </View>
                  {(ledgerLoan.payment_schedule || []).map((item: any, idx: number) => {
                    const st = String(item.status || '').toLowerCase();
                    const sc = getStatusBadge(st, isDark);
                    return (
                      <View key={item.id || idx} style={[styles.scheduleRow, isDark && { borderBottomColor: colors.border }]}>
                        <Text style={{ width: 48, fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>
                          #{item.payment_number}
                        </Text>
                        <Text style={{ flex: 1, fontSize: 11, color: colors.textSecondary }}>
                          {item.due_date
                            ? new Date(item.due_date).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })
                            : '-'}
                        </Text>
                        <Text style={{ width: 76, textAlign: 'right', fontSize: 11, fontWeight: '700', color: isDark ? '#c084fc' : '#722ed1' }}>
                          {(Number(item.amount) || 0).toLocaleString()} RWF
                        </Text>
                        <View style={{ width: 76, alignItems: 'flex-end' }}>
                          <View style={[styles.smallTag, { backgroundColor: sc.bg, borderColor: sc.border }]}>
                            <Text style={[styles.smallTagText, { color: sc.text }]}>
                              {st.charAt(0).toUpperCase() + st.slice(1)}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Sub-Modal: Credit Ledger Payment (Pay from Dashboard Balance / Mobile Money) */}
      <Modal
        visible={ledgerPayModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLedgerPayModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {ledgerPayMethod === 'wallet' ? 'Pay from Dashboard Balance' : 'Pay via Mobile Money'}
              </Text>
              <TouchableOpacity onPress={() => setLedgerPayModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
              <Text style={{ color: '#ef4444' }}>* </Text>Payment Amount (RWF):
            </Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
              keyboardType="number-pad"
              placeholder="Enter amount"
              placeholderTextColor={Colors.textMuted}
              value={ledgerPayAmount}
              onChangeText={setLedgerPayAmount}
            />

            {ledgerPayMethod === 'mobile_money' ? (
              <>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
                  <Text style={{ color: '#ef4444' }}>* </Text>Mobile Money Number:
                </Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
                  keyboardType="phone-pad"
                  maxLength={10}
                  placeholder="0781234567"
                  placeholderTextColor={Colors.textMuted}
                  value={ledgerPayPhone}
                  onChangeText={setLedgerPayPhone}
                />
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Mobile Money Provider:</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                  <TouchableOpacity
                    style={[styles.methodChip, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, ledgerPayProvider === 'mtn' && styles.methodChipActive]}
                    onPress={() => setLedgerPayProvider('mtn')}
                  >
                    <Text style={[styles.methodChipText, { color: colors.textSecondary }, ledgerPayProvider === 'mtn' && styles.methodChipTextActive]}>
                      MTN Mobile Money
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.methodChip, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, ledgerPayProvider === 'airtel' && styles.methodChipActive]}
                    onPress={() => setLedgerPayProvider('airtel')}
                  >
                    <Text style={[styles.methodChipText, { color: colors.textSecondary }, ledgerPayProvider === 'airtel' && styles.methodChipTextActive]}>
                      Airtel Money
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}

            <TouchableOpacity
              style={[styles.submitModalBtn, isDark && { backgroundColor: '#1d4ed8' }, submitting && { opacity: 0.6 }]}
              onPress={handleSubmitLedgerPayment}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Confirm Payment</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  pageHeader: {
    marginBottom: 14,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1e293b',
  },
  pageSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  heroCard: {
    padding: 22,
    borderRadius: 18,
    marginBottom: 16,
    shadowColor: '#667eea',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  heroSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
  },
  heroAmount: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '900',
    marginVertical: 8,
  },
  heroFooter: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
  },
  twoCardsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 16,
  },
  subBalanceCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  balanceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  blueIconBox: {
    backgroundColor: '#e6f7ff',
    padding: 8,
    borderRadius: 8,
  },
  greenIconBox: {
    backgroundColor: '#f6ffed',
    padding: 8,
    borderRadius: 8,
  },
  balanceLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  balanceValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  balanceFoot: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  blueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1890ff',
    paddingVertical: 9,
    borderRadius: 8,
    marginBottom: 8,
  },
  blueBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  whiteOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#ffffff',
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  whiteOutlineBtnText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  redOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fca5a5',
    backgroundColor: '#ffffff',
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  disabledOutlineBtn: {
    borderColor: '#e5e7eb',
    backgroundColor: '#f5f5f5',
  },
  redOutlineBtnText: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '600',
  },
  ussdCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 12,
    padding: 14,
    marginBottom: 18,
  },
  ussdPhoneIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ussdTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0369a1',
  },
  ussdDesc: {
    fontSize: 11,
    color: '#0c4a6e',
    marginTop: 2,
    lineHeight: 16,
  },
  ussdCode: {
    fontWeight: '800',
    backgroundColor: '#ffffff',
    paddingHorizontal: 4,
    color: '#0369a1',
  },
  mainContentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  tabBar: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingHorizontal: 10,
  },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    gap: 6,
  },
  tabButtonActive: {
    borderBottomColor: '#1677ff',
  },
  tabButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  tabButtonTextActive: {
    color: '#1677ff',
    fontWeight: '700',
  },
  tableBox: {
    padding: 12,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  tableColTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
  },
  tableDataRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  tableCellDate: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  tableCellDesc: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  tableCellSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  badgeRowInline: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  smallTag: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  smallTagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  tableCellAmount: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
  },
  emptyListText: {
    padding: 24,
    textAlign: 'center',
    color: Colors.textMuted,
    fontSize: 13,
  },
  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
  },
  pageBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d9d9d9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageBtnDisabled: {
    opacity: 0.45,
  },
  pageSummaryText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  tabContentInner: {
    padding: 16,
  },
  loanCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 12,
  },
  loanIdText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  activeTag: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activeTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
  },
  loanGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
    gap: 12,
  },
  loanGridItem: {
    minWidth: '45%',
  },
  loanStatLabel: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  loanStatVal: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  repayNowBtn: {
    backgroundColor: '#ef4444',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  repayNowBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  nfcCardVisual: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 14,
  },
  primaryTag: {
    backgroundColor: '#1890ff',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  primaryTagText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  nfcCardLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    marginTop: 14,
  },
  nfcCardNickname: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  nfcBalancesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  nfcBalLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10,
  },
  nfcBalVal: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  nfcUidFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  nfcUidText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 10,
  },
  linkNewCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
  },
  linkNewCardBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: '#ffffff',
    marginBottom: 14,
  },
  methodChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  methodChipActive: {
    borderColor: '#1677ff',
    backgroundColor: '#e6f4ff',
  },
  methodChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  methodChipTextActive: {
    color: '#1677ff',
    fontWeight: '700',
  },
  submitModalBtn: {
    backgroundColor: '#1677ff',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  submitModalBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  loanPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    marginBottom: 8,
  },
  loanPickerRowActive: {
    borderColor: '#1677ff',
    backgroundColor: '#e6f4ff',
  },
  loanPickerText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  loanInfoAlert: {
    backgroundColor: '#e6f4ff',
    borderWidth: 1,
    borderColor: '#91caff',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  loanInfoLine: {
    fontSize: 12,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  creditDetailBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: 12,
  },
  creditRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  creditDetailLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  creditDetailVal: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  loanHistoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  ledgerHeroCard: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  ledgerHeroLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.85)',
  },
  ledgerHeroVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff',
    marginTop: 2,
  },
  ledgerDateBox: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  ledgerDeadlineBox: {
    backgroundColor: 'rgba(255,76,79,0.32)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  ledgerDateVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  ledgerMetricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
    gap: 10,
  },
  ledgerMetricItem: {
    minWidth: '46%',
  },
  ledgerMetricVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 2,
  },
  ledgerSubCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  ledgerPayWalletBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1677ff',
    paddingVertical: 10,
    borderRadius: 8,
  },
  ledgerPayMomoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#722ed1',
    paddingVertical: 10,
    borderRadius: 8,
  },
  scheduleHeaderRow: {
    flexDirection: 'row',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  scheduleTh: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
});
