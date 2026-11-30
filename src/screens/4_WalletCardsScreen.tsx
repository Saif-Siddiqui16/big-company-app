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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../theme/colors';
import { walletService } from '../services/apiServices';

export const WalletCardsScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'tx' | 'loans' | 'nfc' | 'dash_ledger' | 'credit_ledger'>('tx');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Balances
  const [dashboardBalance, setDashboardBalance] = useState<number>(0);
  const [creditBalance, setCreditBalance] = useState<number>(0);
  const [creditLimit, setCreditLimit] = useState<number>(0);
  const [usedCredit, setUsedCredit] = useState<number>(0);
  const availableBalance = dashboardBalance + creditBalance;

  // Real Data Lists
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loans, setLoans] = useState<any[]>([]);
  const [nfcCards, setNfcCards] = useState<any[]>([]);

  // Modals
  const [topUpModalVisible, setTopUpModalVisible] = useState(false);
  const [refundModalVisible, setRefundModalVisible] = useState(false);
  const [loanModalVisible, setLoanModalVisible] = useState(false);
  const [repayModalVisible, setRepayModalVisible] = useState(false);
  const [creditDetailsModalVisible, setCreditDetailsModalVisible] = useState(false);
  const [linkNfcModalVisible, setLinkNfcModalVisible] = useState(false);

  // Top Up Form
  const [topUpAmount, setTopUpAmount] = useState('');
  const [topUpPhone, setTopUpPhone] = useState('');

  // Refund Form
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundPhone, setRefundPhone] = useState('');

  // Loan Application Form
  const [loanAmount, setLoanAmount] = useState('');
  const [loanPurpose, setLoanPurpose] = useState('');

  // Repay Loan Form
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState<'wallet' | 'mobile_money'>('wallet');

  // Link NFC Card Form
  const [nfcUid, setNfcUid] = useState('');
  const [nfcPin, setNfcPin] = useState('');
  const [nfcNickname, setNfcNickname] = useState('');

  const fetchWalletData = useCallback(async () => {
    try {
      // 1. Wallets
      const walletRes = await walletService.getWallets();
      if (walletRes?.data) {
        const rawWallets = Array.isArray(walletRes.data)
          ? walletRes.data
          : walletRes.data.data;

        if (Array.isArray(rawWallets)) {
          const dashW = rawWallets.find((w: any) => w.type === 'dashboard_wallet');
          if (dashW) setDashboardBalance(Number(dashW.balance) || 0);

          const credW = rawWallets.find((w: any) => w.type === 'credit_wallet');
          if (credW) setCreditBalance(Number(credW.balance) || 0);
        } else {
          const data = walletRes.data;
          if (data.dashboard_balance !== undefined) setDashboardBalance(Number(data.dashboard_balance));
          else if (data.main_wallet?.balance !== undefined) setDashboardBalance(Number(data.main_wallet.balance));
          else if (data.balance !== undefined) setDashboardBalance(Number(data.balance));

          if (data.credit_balance !== undefined) setCreditBalance(Number(data.credit_balance));
          else if (data.credit_wallet?.balance !== undefined) setCreditBalance(Number(data.credit_wallet.balance));

          if (data.credit_limit !== undefined) setCreditLimit(Number(data.credit_limit));
          if (data.used_credit !== undefined) setUsedCredit(Number(data.used_credit));
        }
      }

      // 2. Transactions
      const txRes = await walletService.getTransactions({ limit: 50 });
      if (txRes.data) {
        const txList = Array.isArray(txRes.data) ? txRes.data : txRes.data.transactions || txRes.data.rows || [];
        setTransactions(txList);
      }

      // 3. Loans
      const loansRes = await walletService.getActiveLoan();
      if (loansRes.data) {
        const activeLoans = Array.isArray(loansRes.data) ? loansRes.data : [loansRes.data];
        setLoans(activeLoans.filter(Boolean));
      }

      // 4. NFC Cards
      const nfcRes = await walletService.getMyCards();
      if (nfcRes.data) {
        const cardsList = Array.isArray(nfcRes.data) ? nfcRes.data : nfcRes.data.cards || [];
        setNfcCards(cardsList);
      }
    } catch (err: any) {
      console.warn('[WalletScreen] Failed to load wallet data from API:', err?.message || err);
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

  const handleDialUSSD = () => {
    Linking.openURL('tel:*939%23');
  };

  // Top-Up API Submission
  const handleTopUpSubmit = async () => {
    const num = Number(topUpAmount);
    if (!num || num < 100) {
      Alert.alert('Validation Error', 'Minimum top-up amount is 100 RWF.');
      return;
    }
    if (!topUpPhone.trim()) {
      Alert.alert('Validation Error', 'Please enter your Mobile Money phone number.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await walletService.topupWallet({
        amount: num,
        payment_method: 'mobile_money',
        phone: topUpPhone.trim(),
      });
      Alert.alert(
        'Top-Up Initiated',
        res.data?.message || `Payment prompt for ${num.toLocaleString()} RWF sent to ${topUpPhone}. Please approve on your phone.`
      );
      setTopUpModalVisible(false);
      fetchWalletData();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to initiate top up.';
      Alert.alert('Top Up Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  // Refund API Submission
  const handleRefundSubmit = async () => {
    const num = Number(refundAmount);
    if (!num || num <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid refund amount.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await walletService.requestRefund({
        amount: num,
        phone: refundPhone.trim(),
        reason: refundReason.trim(),
      });
      Alert.alert('Refund Submitted', res.data?.message || 'Your refund request has been submitted for review.');
      setRefundModalVisible(false);
      setRefundAmount('');
      setRefundReason('');
      fetchWalletData();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to submit refund request.';
      Alert.alert('Refund Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  // Loan Apply API Submission
  const handleLoanSubmit = async () => {
    const num = Number(loanAmount);
    if (!num || num <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid loan amount.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await walletService.applyForLoan({
        loan_product_id: 'default_micro_credit',
        amount: num,
        purpose: loanPurpose.trim(),
      });
      Alert.alert('Loan Application', res.data?.message || 'Your loan application has been submitted successfully.');
      setLoanModalVisible(false);
      fetchWalletData();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to submit loan request.';
      Alert.alert('Loan Application Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  // Repay Loan API Submission
  const handleRepaySubmit = async () => {
    const num = Number(repayAmount);
    if (!num || num <= 0) {
      Alert.alert('Validation Error', 'Please enter repayment amount.');
      return;
    }

    try {
      setSubmitting(true);
      const activeLoanId = loans.length > 0 ? loans[0].id || loans[0].loan_id || 'active' : 'active';
      const res = await walletService.repayLoan(activeLoanId, {
        amount: num,
        payment_method: repayMethod,
      });
      Alert.alert('Loan Repayment', res.data?.message || 'Payment processed successfully.');
      setRepayModalVisible(false);
      setRepayAmount('');
      fetchWalletData();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to process repayment.';
      Alert.alert('Repayment Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  // Link NFC Card API Submission
  const handleLinkCardSubmit = async () => {
    if (!nfcUid.trim()) {
      Alert.alert('Validation Error', 'Please enter NFC Card UID.');
      return;
    }
    if (!nfcPin.trim() || nfcPin.length < 4) {
      Alert.alert('Validation Error', 'Card PIN must be at least 4 digits.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await walletService.linkCard(nfcUid.trim(), nfcPin.trim(), nfcNickname.trim() || undefined);
      Alert.alert('Card Linked', res.data?.message || 'NFC Card linked to your wallet successfully.');
      setLinkNfcModalVisible(false);
      setNfcUid('');
      setNfcPin('');
      setNfcNickname('');
      fetchWalletData();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to link NFC Card.';
      Alert.alert('Card Linking Failed', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered transactions for tabs
  const filteredTransactions = transactions.filter((tx) => {
    if (activeTab === 'dash_ledger') {
      return !tx.wallet_type || tx.wallet_type === 'dashboard' || tx.wallet_type === 'main';
    }
    if (activeTab === 'credit_ledger') {
      return tx.wallet_type === 'credit' || tx.type === 'credit_payment';
    }
    return true;
  });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[Colors.primary]} />}
    >
      {/* 3 Balance Cards (Matching Screenshot 5 Exactly) */}

      {/* Card 1: Purple Gradient Hero Card */}
      <LinearGradient colors={['#667eea', '#764ba2']} style={styles.heroCard}>
        <Text style={styles.heroSub}>Available Linked Wallet Balance</Text>
        <Text style={styles.heroAmount}>{availableBalance.toLocaleString()} RWF</Text>
        <Text style={styles.heroFooter}>Dashboard + Credit Balance</Text>
      </LinearGradient>

      {/* Card 2 & Card 3 Row */}
      <View style={styles.twoCardsRow}>
        {/* Card 2: Dashboard Balance Card */}
        <View style={styles.subBalanceCard}>
          <View style={styles.balanceHeaderRow}>
            <View style={styles.blueIconBox}>
              <Ionicons name="wallet-outline" size={18} color="#1890ff" />
            </View>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.balanceLabel}>Dashboard Balance</Text>
              <Text style={styles.balanceValue}>{dashboardBalance.toLocaleString()} RWF</Text>
              <Text style={styles.balanceFoot}>Main wallet</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.blueBtn} onPress={() => setTopUpModalVisible(true)}>
            <Ionicons name="add" size={16} color="#ffffff" style={{ marginRight: 2 }} />
            <Text style={styles.blueBtnText}>Top Up</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.whiteOutlineBtn} onPress={() => setRefundModalVisible(true)}>
            <Ionicons name="arrow-up" size={14} color={Colors.textPrimary} style={{ marginRight: 2 }} />
            <Text style={styles.whiteOutlineBtnText}>Request Refund</Text>
          </TouchableOpacity>
        </View>

        {/* Card 3: Credit Balance Card */}
        <View style={styles.subBalanceCard}>
          <View style={styles.balanceHeaderRow}>
            <View style={styles.greenIconBox}>
              <Ionicons name="card-outline" size={18} color="#52c41a" />
            </View>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.balanceLabel}>Credit Balance</Text>
              <Text style={styles.balanceValue}>{creditBalance.toLocaleString()} RWF</Text>
              <Text style={styles.balanceFoot}>Credit Balance</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.blueBtn} onPress={() => setLoanModalVisible(true)}>
            <Ionicons name="add" size={16} color="#ffffff" style={{ marginRight: 2 }} />
            <Text style={styles.blueBtnText}>Request Loan</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.redOutlineBtn} onPress={() => setRepayModalVisible(true)}>
            <Ionicons name="close-circle-outline" size={14} color="#ef4444" style={{ marginRight: 2 }} />
            <Text style={styles.redOutlineBtnText}>Repay Loan</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.whiteOutlineBtn} onPress={() => setCreditDetailsModalVisible(true)}>
            <Ionicons name="document-text-outline" size={14} color={Colors.textPrimary} style={{ marginRight: 2 }} />
            <Text style={styles.whiteOutlineBtnText}>View Details</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* USSD Light Blue Banner (Matching Screenshot 5 Exactly) */}
      <TouchableOpacity style={styles.ussdCard} activeOpacity={0.8} onPress={handleDialUSSD}>
        <View style={styles.ussdPhoneIconBox}>
          <Ionicons name="phone-portrait-outline" size={20} color="#0284c7" />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.ussdTitle}>Access your wallet via USSD</Text>
          <Text style={styles.ussdDesc}>
            Dial <Text style={styles.ussdCode}>*939#</Text> from your registered phone to check balance without internet.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#0284c7" />
      </TouchableOpacity>

      {/* 5 Tabs Row (Matching Screenshot 5 Exactly) */}
      <View style={styles.mainContentCard}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'tx' && styles.tabButtonActive]}
            onPress={() => setActiveTab('tx')}
          >
            <Ionicons name="sync-outline" size={14} color={activeTab === 'tx' ? '#3b82f6' : Colors.textMuted} />
            <Text style={[styles.tabButtonText, activeTab === 'tx' && styles.tabButtonTextActive]}>Transactions</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'loans' && styles.tabButtonActive]}
            onPress={() => setActiveTab('loans')}
          >
            <Ionicons name="cash-outline" size={14} color={activeTab === 'loans' ? '#3b82f6' : Colors.textMuted} />
            <Text style={[styles.tabButtonText, activeTab === 'loans' && styles.tabButtonTextActive]}>
              Active Loans {loans.length > 0 ? `(${loans.length})` : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'nfc' && styles.tabButtonActive]}
            onPress={() => setActiveTab('nfc')}
          >
            <Ionicons name="card-outline" size={14} color={activeTab === 'nfc' ? '#3b82f6' : Colors.textMuted} />
            <Text style={[styles.tabButtonText, activeTab === 'nfc' && styles.tabButtonTextActive]}>
              My NFC Cards ({nfcCards.length}/3)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'dash_ledger' && styles.tabButtonActive]}
            onPress={() => setActiveTab('dash_ledger')}
          >
            <Ionicons name="document-text-outline" size={14} color={activeTab === 'dash_ledger' ? '#3b82f6' : Colors.textMuted} />
            <Text style={[styles.tabButtonText, activeTab === 'dash_ledger' && styles.tabButtonTextActive]}>Dashboard Ledger</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'credit_ledger' && styles.tabButtonActive]}
            onPress={() => setActiveTab('credit_ledger')}
          >
            <Ionicons name="wallet-outline" size={14} color={activeTab === 'credit_ledger' ? '#3b82f6' : Colors.textMuted} />
            <Text style={[styles.tabButtonText, activeTab === 'credit_ledger' && styles.tabButtonTextActive]}>Credit Ledger</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Tab 1: Transactions Table */}
        {(activeTab === 'tx' || activeTab === 'dash_ledger' || activeTab === 'credit_ledger') && (
          <View style={styles.tableBox}>
            <View style={styles.tableHeaderRow}>
              <Text style={[styles.tableColTitle, { flex: 1.1 }]}>Date</Text>
              <Text style={[styles.tableColTitle, { flex: 2 }]}>Description</Text>
              <Text style={[styles.tableColTitle, { flex: 1.2, textAlign: 'right' }]}>Amount</Text>
            </View>
            {loading ? (
              <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : filteredTransactions.length === 0 ? (
              <Text style={{ padding: 24, textAlign: 'center', color: Colors.textMuted }}>No transactions found.</Text>
            ) : (
              filteredTransactions.map((tx, idx) => {
                const amount = Number(tx.amount || 0);
                const isDebit = amount < 0 || tx.type?.toLowerCase().includes('payment') || tx.type?.toLowerCase().includes('debit');
                const displayAmount = isDebit ? -Math.abs(amount) : Math.abs(amount);
                const dateStr = tx.created_at ? new Date(tx.created_at).toLocaleDateString() : tx.date || 'Recent';

                return (
                  <View key={tx.id || idx} style={styles.tableDataRow}>
                    <Text style={[styles.tableCellDate, { flex: 1.1 }]}>{dateStr}</Text>
                    <View style={{ flex: 2 }}>
                      <Text style={styles.tableCellDesc}>{tx.description || tx.desc || tx.reference || 'Transaction'}</Text>
                      <Text style={styles.tableCellType}>{tx.type || tx.wallet_type || 'wallet'}</Text>
                    </View>
                    <Text
                      style={[
                        styles.tableCellAmount,
                        { flex: 1.2, color: displayAmount < 0 ? '#ef4444' : '#10b981' },
                      ]}
                    >
                      {displayAmount > 0 ? `+${displayAmount.toLocaleString()}` : displayAmount.toLocaleString()} RWF
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        )}

        {/* Tab 2: Active Loans */}
        {activeTab === 'loans' && (
          <View style={styles.tabContentInner}>
            {loading ? (
              <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : loans.length === 0 ? (
              <View style={{ alignItems: 'center', padding: 20 }}>
                <Ionicons name="checkmark-circle-outline" size={44} color={Colors.success} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.textPrimary, marginTop: 8 }}>
                  No Active Outstanding Loans
                </Text>
                <Text style={{ fontSize: 12, color: Colors.textMuted, textAlign: 'center', marginTop: 4, marginBottom: 14 }}>
                  You have full credit limit available ({creditBalance.toLocaleString()} RWF).
                </Text>
                <TouchableOpacity style={styles.blueBtn} onPress={() => setLoanModalVisible(true)}>
                  <Ionicons name="add" size={16} color="#ffffff" style={{ marginRight: 4 }} />
                  <Text style={styles.blueBtnText}>Apply for Loan</Text>
                </TouchableOpacity>
              </View>
            ) : (
              loans.map((loan, idx) => (
                <View key={loan.id || idx} style={styles.loanCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.loanIdText}>LOAN-{loan.loan_id || loan.id || ''}</Text>
                    <View style={styles.activeTag}>
                      <Text style={styles.activeTagText}>{loan.status || 'ACTIVE'}</Text>
                    </View>
                  </View>
                  <View style={styles.loanStatsRow}>
                    <View>
                      <Text style={styles.loanStatLabel}>Principal</Text>
                      <Text style={styles.loanStatVal}>{(loan.principal_amount || loan.amount || 0).toLocaleString()} RWF</Text>
                    </View>
                    <View>
                      <Text style={styles.loanStatLabel}>Interest</Text>
                      <Text style={styles.loanStatVal}>{(loan.interest_amount || 0).toLocaleString()} RWF</Text>
                    </View>
                    <View>
                      <Text style={styles.loanStatLabel}>Due Date</Text>
                      <Text style={[styles.loanStatVal, { color: '#ef4444' }]}>{loan.due_date || loan.repayment_date || '-'}</Text>
                    </View>
                  </View>
                  <TouchableOpacity style={styles.repayNowBtn} onPress={() => setRepayModalVisible(true)}>
                    <Text style={styles.repayNowBtnText}>Repay Now</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}

        {/* Tab 3: My NFC Cards */}
        {activeTab === 'nfc' && (
          <View style={styles.tabContentInner}>
            {nfcCards.length > 0 ? (
              nfcCards.map((card, idx) => (
                <LinearGradient key={card.id || idx} colors={['#667eea', '#764ba2']} style={styles.nfcCardVisual}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Ionicons name="card-outline" size={28} color="rgba(255,255,255,0.85)" />
                    <View style={styles.primaryTag}>
                      <Text style={styles.primaryTagText}>{idx === 0 ? 'Primary' : 'Active'}</Text>
                    </View>
                  </View>
                  <Text style={styles.nfcCardLabel}>NFC Card ({card.card_uid ? card.card_uid.slice(-4) : ''})</Text>
                  <Text style={styles.nfcCardNickname}>{card.nickname || card.card_name || 'Card'}</Text>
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
                </LinearGradient>
              ))
            ) : (
              <LinearGradient colors={['#667eea', '#764ba2']} style={styles.nfcCardVisual}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Ionicons name="card-outline" size={28} color="rgba(255,255,255,0.85)" />
                  <View style={styles.primaryTag}>
                    <Text style={styles.primaryTagText}>Primary</Text>
                  </View>
                </View>
                <Text style={styles.nfcCardLabel}>NFC Card (4E5F)</Text>
                <Text style={styles.nfcCardNickname}>Daily Groceries Card</Text>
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
              </LinearGradient>
            )}

            <TouchableOpacity style={styles.linkNewCardBtn} onPress={() => setLinkNfcModalVisible(true)}>
              <Ionicons name="add" size={18} color="#ffffff" style={{ marginRight: 4 }} />
              <Text style={styles.linkNewCardBtnText}>Link New NFC Card ({nfcCards.length}/3)</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Top-up Modal */}
      <Modal visible={topUpModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Top Up Wallet</Text>
              <TouchableOpacity onPress={() => setTopUpModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Amount (RWF):</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="number-pad"
              value={topUpAmount}
              onChangeText={setTopUpAmount}
              placeholder="e.g. 5000"
            />

            <Text style={styles.inputLabel}>Mobile Money Number:</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="phone-pad"
              value={topUpPhone}
              onChangeText={setTopUpPhone}
              placeholder="+25078..."
            />

            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleTopUpSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Initiate Top Up</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Refund Modal */}
      <Modal visible={refundModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Request Refund</Text>
              <TouchableOpacity onPress={() => setRefundModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 13, color: Colors.textSecondary, marginBottom: 14 }}>
              Funds will be sent back to your registered Mobile Money account.
            </Text>
            <Text style={styles.inputLabel}>Refund Amount (RWF):</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. 10000"
              keyboardType="number-pad"
              value={refundAmount}
              onChangeText={setRefundAmount}
            />
            <Text style={styles.inputLabel}>Mobile Money Phone:</Text>
            <TextInput
              style={styles.textInput}
              placeholder="+25078..."
              keyboardType="phone-pad"
              value={refundPhone}
              onChangeText={setRefundPhone}
            />
            <Text style={styles.inputLabel}>Reason:</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Reason for refund"
              value={refundReason}
              onChangeText={setRefundReason}
            />
            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleRefundSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Submit Refund Request</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Loan Apply Modal */}
      <Modal visible={loanModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Request Micro Credit Loan</Text>
              <TouchableOpacity onPress={() => setLoanModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLabel}>Loan Amount (RWF):</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. 20000"
              keyboardType="number-pad"
              value={loanAmount}
              onChangeText={setLoanAmount}
            />
            <Text style={styles.inputLabel}>Purpose of Loan:</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Purpose"
              value={loanPurpose}
              onChangeText={setLoanPurpose}
            />
            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleLoanSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Submit Loan Application</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Repay Modal */}
      <Modal visible={repayModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Repay Outstanding Loan</Text>
              <TouchableOpacity onPress={() => setRepayModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLabel}>Repayment Amount (RWF):</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Amount to repay"
              keyboardType="number-pad"
              value={repayAmount}
              onChangeText={setRepayAmount}
            />
            <Text style={styles.inputLabel}>Repayment Source:</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
              <TouchableOpacity
                style={[
                  styles.tabButton,
                  repayMethod === 'wallet' && styles.tabButtonActive,
                  { flex: 1, justifyContent: 'center' },
                ]}
                onPress={() => setRepayMethod('wallet')}
              >
                <Text style={styles.tabButtonText}>Main Wallet</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.tabButton,
                  repayMethod === 'mobile_money' && styles.tabButtonActive,
                  { flex: 1, justifyContent: 'center' },
                ]}
                onPress={() => setRepayMethod('mobile_money')}
              >
                <Text style={styles.tabButtonText}>Mobile Money</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleRepaySubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Confirm Repayment</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Link NFC Modal */}
      <Modal visible={linkNfcModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Link New NFC Card</Text>
              <TouchableOpacity onPress={() => setLinkNfcModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLabel}>Card UID / Serial Number:</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. 04:A2:3B:5C:88"
              value={nfcUid}
              onChangeText={setNfcUid}
              autoCapitalize="characters"
            />
            <Text style={styles.inputLabel}>Card Security PIN (4 digits):</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. 1234"
              keyboardType="numeric"
              secureTextEntry
              maxLength={6}
              value={nfcPin}
              onChangeText={setNfcPin}
            />
            <Text style={styles.inputLabel}>Nickname (Optional):</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. Daily Groceries Card"
              value={nfcNickname}
              onChangeText={setNfcNickname}
            />
            <TouchableOpacity
              style={[styles.submitModalBtn, submitting && { opacity: 0.6 }]}
              onPress={handleLinkCardSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Link NFC Card</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Credit Ledger Details Modal */}
      <Modal visible={creditDetailsModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Credit Ledger Details</Text>
              <TouchableOpacity onPress={() => setCreditDetailsModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <View style={styles.creditDetailBox}>
              <Text style={styles.creditDetailRow}>
                Credit Limit: <Text style={{ fontWeight: '700' }}>{creditLimit.toLocaleString()} RWF</Text>
              </Text>
              <Text style={styles.creditDetailRow}>
                Available Credit: <Text style={{ fontWeight: '700', color: Colors.success }}>{creditBalance.toLocaleString()} RWF</Text>
              </Text>
              <Text style={styles.creditDetailRow}>
                Used Credit: <Text style={{ fontWeight: '700' }}>{usedCredit.toLocaleString()} RWF</Text>
              </Text>
              <Text style={styles.creditDetailRow}>
                Payment Status: <Text style={{ fontWeight: '700', color: Colors.info }}>CURRENT</Text>
              </Text>
              <Text style={styles.creditDetailRow}>
                Next Due Date: <Text style={{ fontWeight: '700', color: '#ef4444' }}>15 Dec 2026</Text>
              </Text>
            </View>
          </View>
        </View>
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
    marginBottom: 16,
  },
  subBalanceCard: {
    flex: 0.485,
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
    marginBottom: 12,
  },
  blueIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#e6f7ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  greenIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#f6ffed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  balanceValue: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  balanceFoot: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 1,
  },
  blueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1890ff',
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 6,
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
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 7,
    borderRadius: 8,
    marginBottom: 6,
  },
  whiteOutlineBtnText: {
    color: Colors.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  redOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff1f0',
    borderWidth: 1,
    borderColor: '#ffa39e',
    paddingVertical: 7,
    borderRadius: 8,
    marginBottom: 6,
  },
  redOutlineBtnText: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '700',
  },
  ussdCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  ussdPhoneIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#e0f2fe',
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
    color: '#0284c7',
    marginTop: 2,
  },
  ussdCode: {
    fontWeight: '800',
    backgroundColor: '#e0f2fe',
  },
  mainContentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingHorizontal: 8,
  },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabButtonActive: {
    borderBottomColor: '#3b82f6',
  },
  tabButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
    marginLeft: 4,
  },
  tabButtonTextActive: {
    color: '#3b82f6',
    fontWeight: '800',
  },
  tableBox: {
    padding: 14,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  tableColTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  tableDataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  tableCellDate: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  tableCellDesc: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tableCellType: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 1,
  },
  tableCellAmount: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'right',
  },
  tabContentInner: {
    padding: 14,
  },
  loanCard: {
    backgroundColor: '#f8fafc',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  loanIdText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  activeTag: {
    backgroundColor: '#dcfce7',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  activeTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
  },
  loanStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 12,
  },
  loanStatLabel: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  loanStatVal: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  repayNowBtn: {
    backgroundColor: '#ef4444',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  repayNowBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  nfcCardVisual: {
    padding: 18,
    borderRadius: 14,
    marginBottom: 14,
  },
  primaryTag: {
    backgroundColor: '#1890ff',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  primaryTagText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  nfcCardLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    marginTop: 10,
  },
  nfcCardNickname: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  nfcBalancesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  nfcBalLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10,
  },
  nfcBalVal: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  linkNewCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    borderRadius: 8,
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
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    marginBottom: 12,
    backgroundColor: '#f8fafc',
  },
  submitModalBtn: {
    backgroundColor: '#1890ff',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 6,
  },
  submitModalBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  creditDetailBox: {
    backgroundColor: '#f8fafc',
    padding: 14,
    borderRadius: 10,
  },
  creditDetailRow: {
    fontSize: 13,
    color: Colors.textPrimary,
    marginVertical: 4,
  },
});
