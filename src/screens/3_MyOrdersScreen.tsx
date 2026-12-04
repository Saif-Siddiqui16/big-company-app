import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Alert,
  ActivityIndicator,
  TextInput,
  Image,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  AppState,
} from 'react-native';
import * as Print from 'expo-print';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { ordersService } from '../services/apiServices';
import { RECEIPT_LOGO_DATA_URI } from '../utils/receiptLogo';

const PAGE_SIZE = 10;

const CANCEL_REASONS = [
  'Changed my mind',
  'Found a better price elsewhere',
  'Ordered by mistake',
  'Delivery taking too long',
  'Need to modify order',
  'Financial reasons',
  'Other',
];

const statusLabels: Record<string, string> = {
  pending_payment: 'PENDING PAYMENT',
  pending: 'PENDING',
  confirmed: 'PROCEED',
  processing: 'PROCEED',
  shipped: 'SHIPPED',
  delivered: 'DELIVERED',
  cancelled: 'CANCELLED',
};

const getPageNumbers = (current: number, total: number): (number | '...')[] => {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 3) {
    return [1, 2, 3, 4, '...', total];
  }
  if (current >= total - 2) {
    return [1, '...', total - 3, total - 2, total - 1, total];
  }
  return [1, '...', current - 1, current, current + 1, '...', total];
};

const formatDate = (dateStr?: string) => {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(dateStr);
  }
};

const formatPrice = (val: number | string | undefined | null) => {
  const num = typeof val === 'number' ? val : Number(val) || 0;
  return `${num.toLocaleString()} RWF`;
};

const getStatusBadgeStyle = (status?: string, isDark = false) => {
  const s = String(status || '').toLowerCase();
  if (isDark) {
    switch (s) {
      case 'pending':
      case 'pending_payment':
        return { bg: '#451a03', text: '#fbbf24', border: '#78350f' };
      case 'confirmed':
      case 'processing':
        return { bg: '#1e3a5f', text: '#93c5fd', border: '#1e40af' };
      case 'shipped':
        return { bg: '#083344', text: '#67e8f9', border: '#155e75' };
      case 'delivered':
        return { bg: '#064e3b', text: '#6ee7b7', border: '#065f46' };
      case 'cancelled':
      case 'rejected':
        return { bg: '#450a0a', text: '#fca5a5', border: '#7f1d1d' };
      case 'completed':
        return { bg: '#1e293b', text: '#cbd5e1', border: '#334155' };
      default:
        return { bg: '#1e293b', text: '#cbd5e1', border: '#334155' };
    }
  }
  switch (s) {
    case 'pending':
    case 'pending_payment':
      return { bg: '#fef3c7', text: '#b45309', border: '#fde68a' };
    case 'confirmed':
    case 'processing':
      return { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' };
    case 'shipped':
      return { bg: '#ecfeff', text: '#0e7490', border: '#a5f3fc' };
    case 'delivered':
      return { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' };
    case 'cancelled':
    case 'rejected':
      return { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca' };
    case 'completed':
      return { bg: '#f1f5f9', text: '#334155', border: '#e2e8f0' };
    default:
      return { bg: '#f3f4f6', text: '#374151', border: '#e5e7eb' };
  }
};

export const MyOrdersScreen: React.FC = () => {
  const { isDark, colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'completed' | 'credit'>('all');
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [detailsModalVisible, setDetailsModalVisible] = useState(false);
  const [receiptModalVisible, setReceiptModalVisible] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>(CANCEL_REASONS[0]);
  const [additionalNotes, setAdditionalNotes] = useState<string>('');
  const [cancelling, setCancelling] = useState(false);

  const scrollRef = useRef<any>(null);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await ordersService.getMyOrders();
      const rawOrders = res.data?.orders || res.data?.data || [];
      // Filter valid consumer orders matching web OrdersPage.tsx lines 158-167
      const validOrders = rawOrders.filter((order: any) =>
        Boolean(
          order &&
          order.id &&
          order.order_number &&
          order.status &&
          order.retailer &&
          order.items &&
          Array.isArray(order.items)
        )
      );
      setOrders(validOrders);
    } catch (err: any) {
      console.warn('[Orders Fetch Error]', err.response?.data || err.message);
      Alert.alert('Orders Notice', 'Could not load orders from server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        fetchOrders();
      }
    });
    return () => sub.remove();
  }, []);

  const handleTabChange = (tab: 'all' | 'active' | 'completed' | 'credit') => {
    setActiveTab(tab);
    setCurrentPage(1);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const canCancelOrder = (order: any) => {
    if (!order || !order.status) return false;
    const s = String(order.status).toLowerCase();
    return s === 'pending' || s === 'confirmed' || s === 'processing';
  };

  const handleOpenDetails = (order: any) => {
    setSelectedOrder(order);
    setDetailsModalVisible(true);
  };

  const handleOpenReceipt = () => {
    if (!selectedOrder) return;
    setDetailsModalVisible(false);
    setReceiptModalVisible(true);
  };

  const escapeHtml = (val: string) =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const handleDownloadReceipt = async () => {
    if (!selectedOrder) return;
    setDownloadingPdf(true);
    try {
      const orderNum = selectedOrder.order_number || `ORD-${selectedOrder.id}`;
      const orderItems = selectedOrder.items || selectedOrder.orderItems || [];
      const taxAmount = Math.round((selectedOrder.total || 0) - (selectedOrder.total || 0) / 1.18);
      const logoUri = RECEIPT_LOGO_DATA_URI;

      const itemsRows = orderItems
        .map((item: any) => {
          const name = escapeHtml(item.product_name || item.product?.name || 'Product');
          const unit = Number(item.unit_price || item.price || 0);
          const total = Number(item.total || unit * item.quantity);
          return `
            <tr>
              <td style="padding:8px 0;">${name}</td>
              <td style="padding:8px 0;text-align:center;">${item.quantity}</td>
              <td style="padding:8px 0;text-align:right;">${unit.toLocaleString()}</td>
              <td style="padding:8px 0;text-align:right;">${total.toLocaleString()}</td>
            </tr>
          `;
        })
        .join('');

      const deliveryRow =
        selectedOrder.delivery_fee && Number(selectedOrder.delivery_fee) > 0
          ? `<div class="tot-row"><span>Delivery Fee:</span><span>${Number(selectedOrder.delivery_fee).toLocaleString()} RWF</span></div>`
          : '';

      const html = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <style>
              body { font-family: Helvetica, Arial, sans-serif; padding: 36px 40px; color: #111; font-size: 12px; }
              .logo { width: 155px; height: auto; margin-bottom: 12px; display: block; }
              .brand { font-size: 19px; font-weight: 700; color: #1890ff; margin: 0 0 4px 0; }
              .sub { font-size: 10.5px; color: #666; margin: 0 0 12px 0; }
              .blue-line { border-top: 1.5px solid #1890ff; margin-bottom: 16px; }
              .title { font-size: 16px; font-weight: 700; margin: 0 0 12px 0; color: #000; }
              .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 11.5px; }
              .meta-table td { padding: 3px 0; vertical-align: top; }
              .meta-left { width: 62%; }
              .meta-right { width: 38%; text-align: left; }
              .store { margin-bottom: 18px; font-size: 11.5px; line-height: 1.55; }
              table.items { width: 100%; border-collapse: collapse; font-size: 11.5px; }
              table.items th { text-align: left; padding: 6px 0; border-bottom: 1.2px solid #000; font-weight: 700; }
              table.items tbody tr:last-child td { padding-bottom: 12px; }
              .black-line { border-top: 1.2px solid #000; margin-top: 4px; margin-bottom: 12px; }
              .totals-wrap { display: flex; justify-content: flex-end; }
              .totals-box { width: 38%; font-size: 11.5px; }
              .tot-row { display: flex; justify-content: space-between; margin-bottom: 6px; }
              .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; margin-top: 2px; }
              .footer { margin-top: 32px; text-align: center; font-size: 10.5px; color: #999; line-height: 1.6; }
            </style>
          </head>
          <body>
            ${logoUri ? `<img src="${escapeHtml(logoUri)}" class="logo" onerror="this.style.display='none'" />` : ''}
            <div class="brand">Big Innovation Group Ltd</div>
            <p class="sub">Kigali, Rwanda | +250788541239 | info@big.co.rw</p>
            <div class="blue-line"></div>

            <div class="title">Official Receipt</div>
            <table class="meta-table">
              <tr>
                <td class="meta-left">Receipt #: ${escapeHtml(orderNum)}</td>
                <td class="meta-right">Date: ${escapeHtml(formatDate(selectedOrder.created_at))}</td>
              </tr>
              <tr>
                <td class="meta-left">Status: ${escapeHtml(String(selectedOrder.status || '').toUpperCase())}</td>
                <td class="meta-right">Payment: ${escapeHtml(selectedOrder.payment_method || 'N/A')}</td>
              </tr>
            </table>

            <div class="store">
              <strong>Store Details:</strong><br/>
              Store Name: ${escapeHtml(selectedOrder.retailer?.name || selectedOrder.retailer?.shopName || 'N/A')}<br/>
              Location: ${escapeHtml(selectedOrder.retailer?.location || 'N/A')}
            </div>

            <table class="items">
              <thead>
                <tr>
                  <th style="width:48%;">Item Description</th>
                  <th style="width:12%;text-align:center;">Qty</th>
                  <th style="width:20%;text-align:right;">Price (RWF)</th>
                  <th style="width:20%;text-align:right;">Total (RWF)</th>
                </tr>
              </thead>
              <tbody>
                ${itemsRows}
              </tbody>
            </table>
            <div class="black-line"></div>

            <div class="totals-wrap">
              <div class="totals-box">
                <div class="tot-row">
                  <span>Subtotal:</span>
                  <span>${Number(selectedOrder.subtotal || selectedOrder.total || 0).toLocaleString()} RWF</span>
                </div>
                ${deliveryRow}
                <div class="tot-row">
                  <span>Tax (18% VAT included):</span>
                  <span>${taxAmount.toLocaleString()} RWF</span>
                </div>
                <div class="tot-grand">
                  <span>TOTAL:</span>
                  <span>${Number(selectedOrder.total || 0).toLocaleString()} RWF</span>
                </div>
              </div>
            </div>

            <div class="footer">
              <div>Thank you for shopping with Big Innovation Group Ltd!</div>
              <div>For support: +250788541239 | info@big.co.rw</div>
            </div>
          </body>
        </html>
      `;

      await Print.printAsync({ html });
    } catch (err) {
      console.error('[PDF Receipt Error]', err);
      Alert.alert('Error', 'Failed to generate PDF download.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleOpenCancel = (order: any) => {
    setSelectedOrder(order);
    setSelectedReason(CANCEL_REASONS[0]);
    setAdditionalNotes('');
    setCancelModalVisible(true);
  };

  const handleConfirmCancel = async () => {
    if (!selectedOrder) return;
    setCancelling(true);
    try {
      const finalReason = additionalNotes.trim()
        ? `${selectedReason}: ${additionalNotes.trim()}`
        : selectedReason;

      await ordersService.cancelOrder(selectedOrder.id, finalReason);
      Alert.alert('Success', 'Order cancelled successfully.');
      setCancelModalVisible(false);
      setDetailsModalVisible(false);
      fetchOrders();
    } catch (err: any) {
      const msg = err.response?.data?.error || err.response?.data?.message || 'Failed to cancel order';
      Alert.alert('Cancellation Failed', msg);
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmDelivery = (order: any) => {
    Alert.alert('Confirm Delivery', `Have you received your order ${order.order_number || `ORD-${order.id}`}?`, [
      { text: 'Not Yet', style: 'cancel' },
      {
        text: 'Yes, Received',
        onPress: async () => {
          try {
            await ordersService.confirmDelivery(order.id);
            Alert.alert('Success', 'Delivery confirmed successfully!');
            setDetailsModalVisible(false);
            fetchOrders();
          } catch (err: any) {
            Alert.alert('Notice', err.response?.data?.error || 'Could not confirm delivery');
          }
        },
      },
    ]);
  };

  // Exact Counts Matching Web (OrdersPage.tsx:524-538)
  const allCount = orders.length;
  const activeCount = orders.filter((o) =>
    ['pending', 'confirmed', 'processing', 'shipped'].includes(String(o.status || '').toLowerCase())
  ).length;
  // NOTE: In web, Completed strictly filters: o.status === 'delivered'
  const completedCount = orders.filter((o) => String(o.status || '').toLowerCase() === 'delivered').length;
  const creditCount = orders.filter((o) =>
    o.payment_method === 'credit_wallet' || o.paymentMethod === 'credit_wallet'
  ).length;

  // Exact Active Tab Filter Matching Web (OrdersPage.tsx:453-464)
  const filteredOrders = orders.filter((o) => {
    const s = String(o.status || '').toLowerCase();
    if (activeTab === 'active') {
      return ['pending', 'pending_payment', 'confirmed', 'processing', 'shipped'].includes(s);
    }
    if (activeTab === 'completed') {
      return s === 'delivered';
    }
    if (activeTab === 'credit') {
      return o.payment_method === 'credit_wallet' || o.paymentMethod === 'credit_wallet';
    }
    return true;
  });

  const totalPages = Math.ceil(filteredOrders.length / PAGE_SIZE) || 1;
  const paginatedOrders = filteredOrders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Header Banner */}
        <View style={[styles.headerBanner, isDark && { backgroundColor: '#064e3b' }]}>
          <View>
            <Text style={styles.bannerTitle}>My Orders</Text>
            <Text style={styles.bannerSubtitle}>Track and manage your orders</Text>
          </View>
          <TouchableOpacity
            style={[styles.refreshBtn, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={fetchOrders}
            activeOpacity={0.7}
          >
            <Ionicons name="refresh" size={14} color={colors.textPrimary} style={{ marginRight: 4 }} />
            <Text style={[styles.refreshBtnText, { color: colors.textPrimary }]}>Refresh</Text>
          </TouchableOpacity>
        </View>

        {/* Filter Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.tabsRow, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'all' && styles.tabItemActive]}
            onPress={() => handleTabChange('all')}
          >
            <Text style={[styles.tabText, { color: colors.textSecondary }, activeTab === 'all' && styles.tabTextActive]}>
              All Orders ({allCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'active' && styles.tabItemActive]}
            onPress={() => handleTabChange('active')}
          >
            <Text style={[styles.tabText, { color: colors.textSecondary }, activeTab === 'active' && styles.tabTextActive]}>
              Active ({activeCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'completed' && styles.tabItemActive]}
            onPress={() => handleTabChange('completed')}
          >
            <Text style={[styles.tabText, { color: colors.textSecondary }, activeTab === 'completed' && styles.tabTextActive]}>
              Completed ({completedCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'credit' && styles.tabItemActive]}
            onPress={() => handleTabChange('credit')}
          >
            <Text style={[styles.tabText, { color: colors.textSecondary }, activeTab === 'credit' && styles.tabTextActive]}>
              Credit Orders ({creditCount})
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Orders List */}
        <View style={styles.ordersList}>
          {loading && orders.length === 0 ? (
            <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 30 }} />
          ) : filteredOrders.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="cart-outline" size={48} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No orders found in this section</Text>
            </View>
          ) : (
            <>
              {paginatedOrders.map((order, index) => {
                const statusStr = String(order.status || 'pending').toLowerCase();
                const badgeStyle = getStatusBadgeStyle(order.status, isDark);
                const orderItems = order.items || order.orderItems || [];
                const itemCount = orderItems.length || 1;

                // Step number for active orders
                let stepNum = 1;
                if (['confirmed', 'processing'].includes(statusStr)) stepNum = 2;
                if (statusStr === 'shipped') stepNum = 3;
                if (statusStr === 'delivered') stepNum = 4;

                const isCancelledOrRejected = statusStr === 'cancelled' || statusStr === 'rejected';
                const cancellationReasonText = order.rejection_reason || order.cancellation_reason || '';
                const showCancellationBanner = isCancelledOrRejected && cancellationReasonText.length > 0;

                return (
                  <View key={`${order.id}-${index}`} style={[styles.orderCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    {/* Row 1: Order # & Date (Left) + Total & Status Badge (Right) */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={[styles.orderLabel, { color: colors.textMuted }]}>ORDER</Text>
                        <Text style={[styles.orderNumber, { color: colors.textPrimary, fontSize: 15 }]}>
                          {order.order_number || `ORD-${order.id}`}
                        </Text>
                        <Text style={[styles.orderDate, { color: colors.textSecondary, marginTop: 2 }]}>
                          {formatDate(order.created_at)}
                        </Text>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.orderTotalText, { color: colors.textPrimary, fontSize: 15 }]}>
                          {formatPrice(order.total || order.totalAmount || 0)}
                        </Text>
                        <View style={[styles.statusBadge, { backgroundColor: badgeStyle.bg, borderColor: badgeStyle.border, marginTop: 4 }]}>
                          <Text style={[styles.statusBadgeText, { color: badgeStyle.text }]}>
                            {statusLabels[statusStr] || statusStr.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Row 2: Store + Item Count + Payment (Left) & View / Cancel Actions (Right) */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTopWidth: 1, borderTopColor: isDark ? colors.border : '#f1f5f9' }}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                          <Ionicons name="storefront" size={13} color={isDark ? '#c084fc' : '#722ed1'} />
                          <Text style={[styles.orderStoreName, { color: colors.textPrimary }]} numberOfLines={1}>
                            {order.retailer?.name || order.retailer?.shopName || 'Store'}
                          </Text>
                          <Text style={[styles.orderItemCount, { color: colors.textSecondary }]}>• {itemCount} item(s)</Text>
                        </View>
                        {Boolean(order.payment_method) ? (
                          <View style={[styles.paymentBadge, { alignSelf: 'flex-start', marginTop: 5 }, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                            <Text style={[styles.paymentBadgeText, isDark && { color: colors.textSecondary }]}>{String(order.payment_method)}</Text>
                          </View>
                        ) : null}
                      </View>

                      <View style={[styles.actionLinksRow, { gap: 12 }]}>
                        <TouchableOpacity
                          style={[styles.viewLinkRow, { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, backgroundColor: isDark ? '#1e3a5f' : '#eff6ff' }]}
                          activeOpacity={0.7}
                          onPress={() => handleOpenDetails(order)}
                        >
                          <Ionicons name="eye-outline" size={14} color={isDark ? '#93c5fd' : '#2563eb'} style={{ marginRight: 4 }} />
                          <Text style={[styles.viewLinkText, { color: isDark ? '#93c5fd' : '#2563eb' }]}>View</Text>
                        </TouchableOpacity>

                        {/* Cancel Button on Card Matching Web */}
                        {canCancelOrder(order) ? (
                          <TouchableOpacity
                            style={[styles.cancelLinkRow, { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, backgroundColor: isDark ? '#450a0a' : '#fef2f2' }]}
                            activeOpacity={0.7}
                            onPress={() => handleOpenCancel(order)}
                          >
                            <Ionicons name="close-circle-outline" size={14} color={isDark ? '#fca5a5' : '#dc2626'} style={{ marginRight: 4 }} />
                            <Text style={[styles.cancelLinkText, { color: isDark ? '#fca5a5' : '#dc2626' }]}>Cancel</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>

                    {/* Cancellation/Rejection Banner */}
                    {showCancellationBanner ? (
                      <View style={styles.cancellationBanner}>
                        <Ionicons name="alert-circle" size={16} color="#ef4444" style={{ marginRight: 6, marginTop: 1 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cancellationTitle}>
                            Cancelled {order.rejection_reason ? 'by Retailer' : 'by You'}
                          </Text>
                          <Text style={styles.cancellationReason}>{cancellationReasonText}</Text>
                        </View>
                      </View>
                    ) : null}

                    {/* Progress Step for Active Orders (Hide if cancelled or delivered) */}
                    {!isCancelledOrRejected && statusStr !== 'delivered' ? (
                      <View style={[styles.timelineContainer, isDark && { borderTopColor: colors.border }]}>
                        <View style={[styles.timelineTrack, isDark && { backgroundColor: colors.border }]} />

                        <View style={styles.timelineNodeItem}>
                          <View style={[styles.timelineCircle, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, stepNum >= 1 && styles.timelineCircleActive]}>
                            <Ionicons name="time-outline" size={11} color={stepNum >= 1 ? '#ffffff' : '#94a3b8'} />
                          </View>
                          <Text style={[styles.timelineNodeLabel, { color: colors.textMuted }, stepNum >= 1 && styles.timelineNodeLabelActive]}>
                            Pending
                          </Text>
                        </View>

                        <View style={styles.timelineNodeItem}>
                          <View style={[styles.timelineCircle, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, stepNum >= 2 && styles.timelineCircleActive]}>
                            <Ionicons name="checkmark" size={11} color={stepNum >= 2 ? '#ffffff' : '#94a3b8'} />
                          </View>
                          <Text style={[styles.timelineNodeLabel, { color: colors.textMuted }, stepNum >= 2 && styles.timelineNodeLabelActive]}>
                            Proceed
                          </Text>
                        </View>

                        <View style={styles.timelineNodeItem}>
                          <View style={[styles.timelineCircle, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, stepNum >= 3 && styles.timelineCircleActive]}>
                            <Ionicons name="car-outline" size={11} color={stepNum >= 3 ? '#ffffff' : '#94a3b8'} />
                          </View>
                          <Text style={[styles.timelineNodeLabel, { color: colors.textMuted }, stepNum >= 3 && styles.timelineNodeLabelActive]}>
                            Shipped
                          </Text>
                        </View>

                        <View style={styles.timelineNodeItem}>
                          <View style={[styles.timelineCircle, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, stepNum >= 4 && styles.timelineCircleActive]}>
                            <Ionicons name="checkmark-done" size={11} color={stepNum >= 4 ? '#ffffff' : '#94a3b8'} />
                          </View>
                          <Text style={[styles.timelineNodeLabel, { color: colors.textMuted }, stepNum >= 4 && styles.timelineNodeLabelActive]}>
                            Delivered
                          </Text>
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}

              {/* Pagination Bar Matching Web */}
              {filteredOrders.length > PAGE_SIZE ? (
                <View style={[styles.paginationCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.paginationSummary, { color: colors.textSecondary }]}>
                    Showing {((currentPage - 1) * PAGE_SIZE + 1).toString()} - {Math.min(currentPage * PAGE_SIZE, filteredOrders.length).toString()} of {filteredOrders.length.toString()} orders
                  </Text>

                  <View style={styles.paginationRow}>
                    {/* Previous Button */}
                    <TouchableOpacity
                      style={[styles.pageNavBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, currentPage === 1 && styles.pageNavBtnDisabled]}
                      onPress={() => {
                        if (currentPage > 1) {
                          setCurrentPage(currentPage - 1);
                          scrollRef.current?.scrollTo({ y: 0, animated: true });
                        }
                      }}
                      disabled={currentPage === 1}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="chevron-back" size={16} color={currentPage === 1 ? colors.textMuted : colors.textPrimary} />
                    </TouchableOpacity>

                    {/* Page Numbers */}
                    {getPageNumbers(currentPage, totalPages).map((p, idx) => {
                      if (p === '...') {
                        return (
                          <View key={`ellipsis-${idx}`} style={styles.ellipsisWrap}>
                            <Text style={[styles.ellipsisText, { color: colors.textMuted }]}>•••</Text>
                          </View>
                        );
                      }
                      const pageNum = Number(p);
                      const isActive = pageNum === currentPage;
                      return (
                        <TouchableOpacity
                          key={`page-${pageNum}`}
                          style={[
                            styles.pageNumberBtn,
                            isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                            isActive && styles.pageNumberBtnActive,
                          ]}
                          onPress={() => {
                            setCurrentPage(pageNum);
                            scrollRef.current?.scrollTo({ y: 0, animated: true });
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.pageNumberText, { color: colors.textPrimary }, isActive && styles.pageNumberTextActive]}>
                            {pageNum}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}

                    {/* Next Button */}
                    <TouchableOpacity
                      style={[styles.pageNavBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }, currentPage === totalPages && styles.pageNavBtnDisabled]}
                      onPress={() => {
                        if (currentPage < totalPages) {
                          setCurrentPage(currentPage + 1);
                          scrollRef.current?.scrollTo({ y: 0, animated: true });
                        }
                      }}
                      disabled={currentPage === totalPages}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="chevron-forward" size={16} color={currentPage === totalPages ? colors.textMuted : colors.textPrimary} />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      {/* FULL ORDER DETAILS MODAL (Matching Web Completely) */}
      <Modal visible={detailsModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.detailsModalCard, { backgroundColor: colors.card }]}>
            {/* Modal Header */}
            <View style={[styles.modalHeaderRow, isDark && { borderBottomColor: colors.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Ionicons name="bag-handle" size={20} color={Colors.primary} style={{ marginRight: 8 }} />
                <Text style={[styles.modalOrderNumber, { color: colors.textPrimary }]} numberOfLines={1}>
                  Order Details - {selectedOrder?.order_number || `ORD-${selectedOrder?.id}`}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setDetailsModalVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: Math.round(windowHeight * 0.62) }} showsVerticalScrollIndicator={false}>
              {selectedOrder ? (
                <>
                  {/* Status & Payment Top Card */}
                  <View style={[styles.statusPaymentCard, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sectionLabelSmall, { color: colors.textMuted }]}>Order Status</Text>
                      <View
                        style={[
                          styles.statusBadgeLarge,
                          {
                            backgroundColor: getStatusBadgeStyle(selectedOrder.status).bg,
                            borderColor: getStatusBadgeStyle(selectedOrder.status).border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeTextLarge,
                            { color: getStatusBadgeStyle(selectedOrder.status).text },
                          ]}
                        >
                          {statusLabels[String(selectedOrder.status || '').toLowerCase()] || String(selectedOrder.status || 'UNKNOWN').toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sectionLabelSmall, { color: colors.textMuted }]}>Payment Method</Text>
                      <Text style={[styles.paymentMethodValue, { color: colors.textPrimary }]}>
                        {selectedOrder.payment_method || 'N/A'}
                      </Text>
                      {Boolean(selectedOrder.meter_id && selectedOrder.meter_id !== 'N/A') ? (
                        <Text style={[styles.meterText, { color: colors.textSecondary }]}>Meter: {selectedOrder.meter_id}</Text>
                      ) : null}
                    </View>
                  </View>

                  {/* Cancellation / Rejection Banner */}
                  {(selectedOrder.status === 'cancelled' || selectedOrder.status === 'rejected') &&
                    Boolean(selectedOrder.cancellation_reason || selectedOrder.rejection_reason) ? (
                      <View style={styles.cancellationBannerModal}>
                        <Ionicons name="alert-circle" size={18} color="#ef4444" style={{ marginRight: 8, marginTop: 2 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cancellationTitleModal}>
                            Cancelled {selectedOrder.rejection_reason ? 'by Retailer' : 'by You'}
                          </Text>
                          <Text style={styles.cancellationReasonModal}>
                            {selectedOrder.rejection_reason || selectedOrder.cancellation_reason}
                          </Text>
                        </View>
                      </View>
                    ) : null}

                  {/* Order Timeline (Matching Web) */}
                  <View style={[styles.detailSectionCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <Text style={[styles.detailCardTitle, { color: colors.textPrimary }]}>Order Timeline</Text>
                    <View style={styles.timelineList}>
                      {/* Node 1: Placed */}
                      <View style={styles.timelineItemRow}>
                        <View style={[styles.timelineDot, { backgroundColor: '#10b981' }]} />
                        <View style={styles.timelineItemContent}>
                          <Text style={[styles.timelineItemTitle, { color: colors.textPrimary }]}>Order Placed</Text>
                          <Text style={[styles.timelineItemDate, { color: colors.textSecondary }]}>{formatDate(selectedOrder.created_at)}</Text>
                        </View>
                      </View>

                      {/* Node 2: Packed */}
                      {Boolean(selectedOrder.packager) ? (
                        <View style={styles.timelineItemRow}>
                          <View style={[styles.timelineDot, { backgroundColor: '#3b82f6' }]} />
                          <View style={styles.timelineItemContent}>
                            <Text style={[styles.timelineItemTitle, { color: colors.textPrimary }]}>Order Packed</Text>
                            <Text style={[styles.timelineItemDate, { color: colors.textSecondary }]}>
                              {selectedOrder.packager.packed_at
                                ? formatDate(selectedOrder.packager.packed_at)
                                : 'Processing'}
                            </Text>
                          </View>
                        </View>
                      ) : null}

                      {/* Node 3: Shipped */}
                      {Boolean(selectedOrder.shipperName) ? (
                        <View style={styles.timelineItemRow}>
                          <View style={[styles.timelineDot, { backgroundColor: '#8b5cf6' }]} />
                          <View style={styles.timelineItemContent}>
                            <Text style={[styles.timelineItemTitle, { color: colors.textPrimary }]}>Order Shipped</Text>
                            <Text style={[styles.timelineItemDate, { color: colors.textSecondary }]}>In transit</Text>
                            <Text style={[styles.timelineItemSubtext, { color: colors.textSecondary }]}>
                              Shipper: {selectedOrder.shipperName} • {selectedOrder.shipperPhone || 'N/A'}
                            </Text>
                            <Text style={[styles.timelineItemSubtext, { color: colors.textSecondary }]}>
                              Plate No.: {selectedOrder.vehiclePlate || 'N/A'}
                            </Text>
                          </View>
                        </View>
                      ) : null}

                      {/* Node 4: Delivered */}
                      {selectedOrder.status === 'delivered' ? (
                        <View style={styles.timelineItemRow}>
                          <View style={[styles.timelineDot, { backgroundColor: '#10b981' }]} />
                          <View style={styles.timelineItemContent}>
                            <Text style={[styles.timelineItemTitle, { color: colors.textPrimary }]}>Delivered</Text>
                            <Text style={[styles.timelineItemDate, { color: colors.textSecondary }]}>{formatDate(selectedOrder.updated_at)}</Text>
                          </View>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {/* Store Information */}
                  {Boolean(selectedOrder.retailer) ? (
                    <View style={[styles.detailSectionCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                        <Ionicons name="storefront" size={15} color="#722ed1" style={{ marginRight: 6 }} />
                        <Text style={[styles.detailCardTitle, { color: colors.textPrimary }]}>Store Information</Text>
                      </View>
                      <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Store Name:</Text>
                        <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{selectedOrder.retailer?.name || selectedOrder.retailer?.shopName || 'N/A'}</Text>
                      </View>
                      {Boolean(selectedOrder.retailer?.location) ? (
                        <View style={styles.infoRow}>
                          <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Location:</Text>
                          <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{selectedOrder.retailer.location}</Text>
                        </View>
                      ) : null}
                      {Boolean(selectedOrder.retailer?.phone) ? (
                        <View style={styles.infoRow}>
                          <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Phone:</Text>
                          <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{selectedOrder.retailer.phone}</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  {/* Packager Information */}
                  {Boolean(selectedOrder.packager) ? (
                    <View style={[styles.detailSectionCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                        <Ionicons name="people" size={15} color="#3b82f6" style={{ marginRight: 6 }} />
                        <Text style={[styles.detailCardTitle, { color: colors.textPrimary }]}>Packager Information</Text>
                      </View>
                      <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Name:</Text>
                        <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{selectedOrder.packager.name || 'N/A'}</Text>
                      </View>
                      <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Phone:</Text>
                        <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{selectedOrder.packager.phone || 'N/A'}</Text>
                      </View>
                    </View>
                  ) : null}

                  {/* Shipper Information */}
                  {Boolean(selectedOrder.shipperName) ? (
                    <View style={[styles.detailSectionCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                        <Ionicons name="car" size={15} color="#8b5cf6" style={{ marginRight: 6 }} />
                        <Text style={[styles.detailCardTitle, { color: colors.textPrimary }]}>Shipper Information</Text>
                      </View>
                      <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Name:</Text>
                        <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{selectedOrder.shipperName}</Text>
                      </View>
                      <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Phone:</Text>
                        <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{selectedOrder.shipperPhone || 'N/A'}</Text>
                      </View>
                      <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>Vehicle:</Text>
                        <Text style={[styles.infoValue, { color: colors.textPrimary }]}>{selectedOrder.vehiclePlate || 'N/A'}</Text>
                      </View>
                    </View>
                  ) : null}

                  {/* Retailer Notes */}
                  {Boolean(selectedOrder.notes) ? (
                    <View style={[styles.detailSectionCard, isDark ? { backgroundColor: '#2a1c08', borderColor: '#78350f' } : { backgroundColor: '#fffbe6', borderColor: '#ffe58f' }]}>
                      <Text style={[styles.detailCardTitle, { color: isDark ? '#fbbf24' : '#d48806' }]}>Retailer Notes</Text>
                      <Text style={{ fontSize: 12, color: isDark ? '#fde68a' : '#874d00', fontStyle: 'italic' }}>
                        {selectedOrder.notes}
                      </Text>
                    </View>
                  ) : null}

                  {/* Delivery Address */}
                  {Boolean(selectedOrder.delivery_address) ? (
                    <View style={[styles.detailSectionCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                        <Ionicons name="location" size={15} color="#ef4444" style={{ marginRight: 6 }} />
                        <Text style={[styles.detailCardTitle, { color: colors.textPrimary }]}>Delivery Address</Text>
                      </View>
                      <Text style={{ fontSize: 13, color: colors.textPrimary }}>
                        {selectedOrder.delivery_address}
                      </Text>
                    </View>
                  ) : null}

                  {/* Order Items */}
                  <View style={[styles.detailSectionCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <Text style={[styles.detailCardTitle, { color: colors.textPrimary }]}>
                      Items ({(selectedOrder.items || selectedOrder.orderItems || []).length})
                    </Text>
                    {(selectedOrder.items || selectedOrder.orderItems || []).map((item: any, idx: number) => {
                      const itemName = item.product_name || item.product?.name || 'Product';
                      const unitPrice = item.unit_price || item.price || 0;
                      const itemTotal = item.total || unitPrice * item.quantity;

                      return (
                        <View key={item.id || idx} style={[styles.itemRowContainer, isDark && { borderBottomColor: colors.border }]}>
                          <View style={[styles.itemImagePlaceholder, isDark && { backgroundColor: colors.card }]}>
                            {Boolean(item.image) ? (
                              <Image source={{ uri: item.image }} style={styles.itemImage} />
                            ) : (
                              <Ionicons name="cube-outline" size={20} color="#94a3b8" />
                            )}
                          </View>
                          <View style={{ flex: 1, paddingHorizontal: 8 }}>
                            <Text style={[styles.itemNameText, { color: colors.textPrimary }]}>{itemName}</Text>
                            <Text style={[styles.itemQtyPriceText, { color: colors.textSecondary }]}>
                              {formatPrice(unitPrice)} × {item.quantity}
                            </Text>
                          </View>
                          <Text style={[styles.itemTotalText, { color: colors.textPrimary }]}>{formatPrice(itemTotal)}</Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Order Summary & Totals */}
                  <View style={[styles.detailSectionCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <View style={styles.summaryRow}>
                      <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Subtotal</Text>
                      <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>{formatPrice(selectedOrder.subtotal || selectedOrder.total || 0)}</Text>
                    </View>
                    {Boolean(selectedOrder.delivery_fee && Number(selectedOrder.delivery_fee) > 0) ? (
                      <View style={styles.summaryRow}>
                        <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Delivery Fee</Text>
                        <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>{formatPrice(selectedOrder.delivery_fee)}</Text>
                      </View>
                    ) : null}
                    <View style={styles.summaryRow}>
                      <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Tax (18% VAT included)</Text>
                      <Text style={[styles.summaryValue, { color: colors.textMuted }]}>
                        {formatPrice(
                          Math.round((selectedOrder.total || 0) - (selectedOrder.total || 0) / 1.18)
                        )}
                      </Text>
                    </View>
                    <View style={[styles.summaryRow, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, marginTop: 4 }]}>
                      <Text style={[styles.summaryTotalLabel, { color: colors.textPrimary }]}>Total</Text>
                      <Text style={[styles.summaryTotalValue, { color: colors.textPrimary }]}>{formatPrice(selectedOrder.total || 0)}</Text>
                    </View>
                  </View>
                </>
              ) : null}
            </ScrollView>

            {/* Modal Actions Footer */}
            <View style={[styles.modalActionsFooter, isDark && { borderTopColor: colors.border }]}>
              <TouchableOpacity
                style={[styles.receiptModalBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                onPress={handleOpenReceipt}
              >
                <Ionicons name="document-text-outline" size={15} color={colors.textPrimary} style={{ marginRight: 4 }} />
                <Text style={[styles.receiptModalBtnText, { color: colors.textPrimary }]}>View Receipt</Text>
              </TouchableOpacity>

              {selectedOrder?.status === 'shipped' ? (
                <TouchableOpacity
                  style={[styles.confirmDeliveryModalBtn, isDark && { backgroundColor: '#1d4ed8' }]}
                  onPress={() => handleConfirmDelivery(selectedOrder)}
                >
                  <Ionicons name="checkmark-circle-outline" size={16} color="#ffffff" style={{ marginRight: 4 }} />
                  <Text style={styles.confirmDeliveryModalText}>Confirm Delivery</Text>
                </TouchableOpacity>
              ) : null}

              {canCancelOrder(selectedOrder) ? (
                <TouchableOpacity
                  style={styles.cancelModalBtn}
                  onPress={() => {
                    handleOpenCancel(selectedOrder);
                  }}
                >
                  <Ionicons name="close-circle-outline" size={16} color="#dc2626" style={{ marginRight: 4 }} />
                  <Text style={styles.cancelModalText}>Cancel Order</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={[styles.closeModalBtn, isDark && { backgroundColor: colors.inputBg }]}
                onPress={() => setDetailsModalVisible(false)}
              >
                <Text style={[styles.closeModalText, isDark && { color: colors.textPrimary }]}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ORDER RECEIPT MODAL (Matching Web Receipt Modal) */}
      <Modal
        visible={receiptModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setReceiptModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.detailsModalCard, { backgroundColor: colors.card }]}>
            {/* Modal Header */}
            <View style={[styles.modalHeaderRow, isDark && { borderBottomColor: colors.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Ionicons name="document-text-outline" size={19} color={colors.textPrimary} style={{ marginRight: 8 }} />
                <Text style={[styles.modalOrderNumber, { color: colors.textPrimary }]}>Order Receipt</Text>
              </View>
              <TouchableOpacity
                onPress={() => setReceiptModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: Math.round(windowHeight * 0.65) }} showsVerticalScrollIndicator={false}>
              {selectedOrder ? (
                <View style={[styles.receiptPaper, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  {/* Receipt Header */}
                  <View style={[styles.receiptBrandHeader, isDark && { borderBottomColor: colors.border }]}>
                    <Image
                      source={
                        isDark
                          ? require('../../assets/logo-big-black.png')
                          : require('../../assets/logo-big.png')
                      }
                      style={styles.receiptLogo}
                      resizeMode="contain"
                    />
                    <Text style={styles.receiptCompanyTitle}>Big Innovation Group Ltd</Text>
                    <Text style={[styles.receiptCompanyContact, { color: colors.textSecondary }]}>
                      Kigali, Rwanda | +250788541239 | info@big.co.rw
                    </Text>
                  </View>

                  {/* Receipt Info Table */}
                  <View style={[styles.receiptInfoBox, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={[styles.receiptInfoRow, isDark && { borderBottomColor: colors.border }]}>
                      <Text style={[styles.receiptInfoLabel, { color: colors.textSecondary }]}>Receipt #</Text>
                      <Text style={[styles.receiptInfoValueBold, { color: colors.textPrimary }]}>
                        {selectedOrder.order_number || `ORD-${selectedOrder.id}`}
                      </Text>
                    </View>
                    <View style={[styles.receiptInfoRow, isDark && { borderBottomColor: colors.border }]}>
                      <Text style={[styles.receiptInfoLabel, { color: colors.textSecondary }]}>Date</Text>
                      <Text style={[styles.receiptInfoValue, { color: colors.textPrimary }]}>{formatDate(selectedOrder.created_at)}</Text>
                    </View>
                    <View style={[styles.receiptInfoRow, isDark && { borderBottomColor: colors.border }]}>
                      <Text style={[styles.receiptInfoLabel, { color: colors.textSecondary }]}>Status</Text>
                      <View
                        style={[
                          styles.statusBadgeLarge,
                          {
                            backgroundColor: getStatusBadgeStyle(selectedOrder.status).bg,
                            borderColor: getStatusBadgeStyle(selectedOrder.status).border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeTextLarge,
                            { color: getStatusBadgeStyle(selectedOrder.status).text },
                          ]}
                        >
                          {statusLabels[String(selectedOrder.status || '').toLowerCase()] ||
                            String(selectedOrder.status || 'UNKNOWN').toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.receiptInfoRow, { borderBottomWidth: 0 }]}>
                      <Text style={[styles.receiptInfoLabel, { color: colors.textSecondary }]}>Payment Method</Text>
                      <Text style={[styles.receiptInfoValue, { color: colors.textPrimary }]}>
                        {selectedOrder.payment_method || 'N/A'}
                        {Boolean(selectedOrder.meter_id && selectedOrder.meter_id !== 'N/A')
                          ? ` (Meter: ${selectedOrder.meter_id})`
                          : ''}
                      </Text>
                    </View>
                  </View>

                  {/* Store Info */}
                  <View style={[styles.receiptStoreBox, isDark && { borderBottomColor: colors.border }]}>
                    <Text style={[styles.receiptStoreLine, { color: colors.textPrimary }]}>
                      <Text style={{ fontWeight: '700' }}>Store: </Text>
                      {selectedOrder.retailer?.name || selectedOrder.retailer?.shopName || 'N/A'}
                    </Text>
                    <Text style={[styles.receiptStoreLine, { color: colors.textSecondary }]}>
                      <Text style={{ fontWeight: '700', color: colors.textPrimary }}>Location: </Text>
                      {selectedOrder.retailer?.location || 'N/A'}
                    </Text>
                  </View>

                  {/* Items Table */}
                  <View style={[styles.receiptTableHeader, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
                    <Text style={[styles.receiptTh, { flex: 2, color: colors.textPrimary }]}>Item</Text>
                    <Text style={[styles.receiptTh, { width: 34, textAlign: 'center', color: colors.textPrimary }]}>Qty</Text>
                    <Text style={[styles.receiptTh, { flex: 1, textAlign: 'right', color: colors.textPrimary }]}>Price</Text>
                    <Text style={[styles.receiptTh, { flex: 1, textAlign: 'right', color: colors.textPrimary }]}>Total</Text>
                  </View>

                  {(selectedOrder.items || selectedOrder.orderItems || []).map((item: any, idx: number) => {
                    const itemName = item.product_name || item.product?.name || 'Product';
                    const unitPrice = item.unit_price || item.price || 0;
                    const itemTotal = item.total || unitPrice * item.quantity;
                    return (
                      <View key={item.id || idx} style={[styles.receiptTableRow, isDark && { borderBottomColor: colors.border }]}>
                        <Text style={[styles.receiptTd, { flex: 2, color: colors.textPrimary }]} numberOfLines={2}>
                          {itemName}
                        </Text>
                        <Text style={[styles.receiptTd, { width: 34, textAlign: 'center', color: colors.textPrimary }]}>
                          {item.quantity}
                        </Text>
                        <Text style={[styles.receiptTd, { flex: 1, textAlign: 'right', color: colors.textPrimary }]}>
                          {formatPrice(unitPrice)}
                        </Text>
                        <Text style={[styles.receiptTd, { flex: 1, textAlign: 'right', fontWeight: '600', color: colors.textPrimary }]}>
                          {formatPrice(itemTotal)}
                        </Text>
                      </View>
                    );
                  })}

                  {/* Totals */}
                  <View style={[styles.receiptTotalsBox, isDark && { borderTopColor: colors.border }]}>
                    <View style={styles.summaryRow}>
                      <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Subtotal:</Text>
                      <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
                        {formatPrice(selectedOrder.subtotal || selectedOrder.total || 0)}
                      </Text>
                    </View>
                    {Boolean(selectedOrder.delivery_fee && Number(selectedOrder.delivery_fee) > 0) ? (
                      <View style={styles.summaryRow}>
                        <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Delivery Fee:</Text>
                        <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>{formatPrice(selectedOrder.delivery_fee)}</Text>
                      </View>
                    ) : null}
                    <View style={styles.summaryRow}>
                      <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
                        Tax (18% VAT included):
                      </Text>
                      <Text style={[styles.summaryValue, { color: colors.textMuted }]}>
                        {formatPrice(
                          Math.round((selectedOrder.total || 0) - (selectedOrder.total || 0) / 1.18)
                        )}
                      </Text>
                    </View>
                    <View style={[styles.receiptGrandTotalRow, isDark && { borderTopColor: colors.border }]}>
                      <Text style={[styles.receiptGrandTotalText, { color: colors.textPrimary }]}>TOTAL:</Text>
                      <Text style={[styles.receiptGrandTotalText, { color: colors.textPrimary }]}>
                        {formatPrice(selectedOrder.total || 0)}
                      </Text>
                    </View>
                  </View>

                  {/* Footer */}
                  <View style={styles.receiptFooterNote}>
                    <Text style={[styles.receiptFooterLine, { color: colors.textSecondary }]}>
                      Thank you for shopping with Big Innovation Group Ltd!
                    </Text>
                    <Text style={[styles.receiptFooterLine, { color: colors.textSecondary }]}>
                      For support: +250788541239 | info@big.co.rw
                    </Text>
                  </View>
                </View>
              ) : null}
            </ScrollView>

            {/* Receipt Footer Buttons */}
            <View style={[styles.modalActionsFooter, isDark && { borderTopColor: colors.border }]}>
              <TouchableOpacity
                style={[styles.downloadReceiptBtn, isDark && { backgroundColor: '#1d4ed8' }, downloadingPdf && { opacity: 0.7 }]}
                onPress={handleDownloadReceipt}
                disabled={downloadingPdf}
              >
                {downloadingPdf ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Ionicons name="download-outline" size={15} color="#ffffff" style={{ marginRight: 5 }} />
                    <Text style={styles.downloadReceiptText}>Download PDF</Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.closeModalBtn, isDark && { backgroundColor: colors.inputBg }]}
                onPress={() => setReceiptModalVisible(false)}
              >
                <Text style={[styles.closeModalText, isDark && { color: colors.textPrimary }]}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* CANCEL ORDER MODAL (Matching Web Modal & Reasons) */}
      <Modal visible={cancelModalVisible} transparent animationType="fade">
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.modalBackdrop}
        >
          <View style={[styles.cancelModalCard, { backgroundColor: colors.card }]}>
            <View style={styles.cancelModalHeader}>
              <Ionicons name="alert-circle" size={24} color="#ef4444" style={{ marginRight: 8 }} />
              <Text style={[styles.cancelModalTitle, { color: colors.textPrimary }]}>Cancel Order</Text>
            </View>

            <View style={[styles.cancelWarningBox, isDark && { backgroundColor: '#2d1215', borderColor: '#7f1d1d' }]}>
              <Text style={[styles.cancelWarningTitle, isDark && { color: '#fca5a5' }]}>Are you sure you want to cancel this order?</Text>
              <Text style={[styles.cancelWarningDesc, isDark && { color: '#fecaca' }]}>
                Order: {selectedOrder?.order_number || `ORD-${selectedOrder?.id}`} • Total:{' '}
                {formatPrice(selectedOrder?.total || 0)}
              </Text>
            </View>

            <Text style={[styles.inputSectionLabel, { color: colors.textPrimary }]}>Reason for Cancellation</Text>
            <ScrollView style={{ maxHeight: 160 }} showsVerticalScrollIndicator={false}>
              {CANCEL_REASONS.map((reason) => {
                const isSelected = selectedReason === reason;
                return (
                  <TouchableOpacity
                    key={reason}
                    style={[
                      styles.reasonOptionItem,
                      isDark && { backgroundColor: colors.inputBg, borderColor: colors.border },
                      isSelected && [styles.reasonOptionItemSelected, isDark && { backgroundColor: colors.primaryLight, borderColor: colors.primary }],
                    ]}
                    onPress={() => setSelectedReason(reason)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={isSelected ? Colors.primary : '#94a3b8'}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={[styles.reasonOptionText, { color: colors.textPrimary }, isSelected && styles.reasonOptionTextSelected]}>
                      {reason}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={[styles.inputSectionLabel, { marginTop: 12, color: colors.textPrimary }]}>Additional Notes (Optional)</Text>
            <TextInput
              style={[styles.cancelNotesInput, { color: colors.textPrimary }, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
              placeholder="Any additional information..."
              placeholderTextColor="#94a3b8"
              value={additionalNotes}
              onChangeText={setAdditionalNotes}
              multiline
              numberOfLines={3}
            />

            <View style={styles.cancelModalActions}>
              <TouchableOpacity
                style={[styles.keepOrderBtn, isDark && { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                onPress={() => setCancelModalVisible(false)}
                disabled={cancelling}
              >
                <Text style={[styles.keepOrderText, { color: colors.textPrimary }]}>Keep Order</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={handleConfirmCancel}
                disabled={cancelling}
              >
                {cancelling ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.confirmCancelText}>Confirm Cancellation</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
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
    paddingBottom: 30,
  },
  headerBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#10b981',
    paddingHorizontal: 16,
    paddingVertical: 18,
  },
  bannerTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
  },
  bannerSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    marginTop: 2,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tabsRow: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tabItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginRight: 8,
  },
  tabItemActive: {
    borderBottomColor: '#3b82f6',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: '#3b82f6',
    fontWeight: '800',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  emptyText: {
    textAlign: 'center',
    color: Colors.textMuted,
    marginTop: 12,
    fontSize: 13,
  },
  ordersList: {
    padding: 16,
  },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  orderTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 10,
  },
  orderNumberCol: {
    flex: 1.1,
  },
  orderLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    textTransform: 'uppercase',
  },
  orderNumber: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  orderDate: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 2,
  },
  retailerCol: {
    flex: 1.1,
    paddingHorizontal: 4,
  },
  orderStoreName: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  orderItemCount: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  orderStatusCol: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  statusBadge: {
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
    borderWidth: 1,
    marginBottom: 4,
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  paymentBadge: {
    backgroundColor: '#e0f2fe',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  paymentBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#0284c7',
  },
  orderPriceCol: {
    alignItems: 'flex-end',
    minWidth: 80,
  },
  orderTotalText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#059669',
  },
  actionLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 8,
  },
  viewLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  viewLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3b82f6',
  },
  cancelLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  cancelLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ef4444',
  },
  cancellationBanner: {
    flexDirection: 'row',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 8,
    padding: 8,
    marginTop: 10,
  },
  cancellationTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#991b1b',
  },
  cancellationReason: {
    fontSize: 11,
    color: '#b91c1c',
    marginTop: 2,
  },
  timelineContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    position: 'relative',
    paddingHorizontal: 10,
  },
  timelineTrack: {
    position: 'absolute',
    top: 9,
    left: 20,
    right: 20,
    height: 2,
    backgroundColor: '#e2e8f0',
    zIndex: 0,
  },
  timelineNodeItem: {
    alignItems: 'center',
    zIndex: 1,
  },
  timelineCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  timelineCircleActive: {
    backgroundColor: '#10b981',
    borderColor: '#10b981',
  },
  timelineNodeLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: '#94a3b8',
  },
  timelineNodeLabelActive: {
    color: '#065f46',
    fontWeight: '800',
  },
  paginationCard: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
    marginTop: 10,
    marginBottom: 24,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  paginationSummary: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 12,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pageNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNavBtnDisabled: {
    opacity: 0.4,
    backgroundColor: '#f8fafc',
  },
  pageNumberBtn: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberBtnActive: {
    backgroundColor: '#3b82f6',
    borderColor: '#3b82f6',
  },
  pageNumberText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  pageNumberTextActive: {
    color: '#ffffff',
  },
  ellipsisWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ellipsisText: {
    fontSize: 10,
    color: '#94a3b8',
    letterSpacing: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  detailsModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    maxHeight: '90%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 10,
  },
  modalOrderNumber: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  statusPaymentCard: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionLabelSmall: {
    fontSize: 10,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    marginBottom: 4,
    fontWeight: '700',
  },
  statusBadgeLarge: {
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusBadgeTextLarge: {
    fontSize: 11,
    fontWeight: '800',
  },
  paymentMethodValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  meterText: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  cancellationBannerModal: {
    flexDirection: 'row',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  cancellationTitleModal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991b1b',
  },
  cancellationReasonModal: {
    fontSize: 11,
    color: '#b91c1c',
    marginTop: 2,
  },
  detailSectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  detailCardTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  timelineList: {
    paddingLeft: 6,
  },
  timelineItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 4,
    marginRight: 10,
  },
  timelineItemContent: {
    flex: 1,
  },
  timelineItemTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  timelineItemDate: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 1,
  },
  timelineItemSubtext: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 3,
  },
  infoLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  infoValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  itemRowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  itemImagePlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemImage: {
    width: 40,
    height: 40,
    borderRadius: 6,
  },
  itemNameText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  itemQtyPriceText: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  itemTotalText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  summaryLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  summaryTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  summaryTotalValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#059669',
  },
  modalActionsFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    marginTop: 8,
    gap: 8,
  },
  receiptModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d9d9d9',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  receiptModalBtnText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  downloadReceiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1677ff',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  downloadReceiptText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  receiptPaper: {
    backgroundColor: '#ffffff',
    padding: 8,
  },
  receiptBrandHeader: {
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#1890ff',
    paddingBottom: 10,
    marginBottom: 12,
  },
  receiptLogo: {
    width: 110,
    height: 46,
    marginBottom: 6,
  },
  receiptCompanyTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#1890ff',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  receiptCompanyContact: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  receiptInfoBox: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    marginBottom: 12,
    overflow: 'hidden',
  },
  receiptInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  receiptInfoLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  receiptInfoValue: {
    fontSize: 12,
    color: Colors.textPrimary,
  },
  receiptInfoValueBold: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  receiptStoreBox: {
    marginBottom: 12,
  },
  receiptStoreLine: {
    fontSize: 12,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  receiptTableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 2,
    borderBottomColor: '#000000',
    paddingVertical: 6,
  },
  receiptTh: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  receiptTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
    paddingVertical: 8,
  },
  receiptTd: {
    fontSize: 11,
    color: Colors.textPrimary,
  },
  receiptTotalsBox: {
    borderTopWidth: 2,
    borderTopColor: '#000000',
    paddingTop: 8,
    marginTop: 6,
  },
  receiptGrandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#000000',
    paddingTop: 8,
    marginTop: 6,
  },
  receiptGrandTotalText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  receiptFooterNote: {
    marginTop: 18,
    alignItems: 'center',
  },
  receiptFooterLine: {
    fontSize: 11,
    color: '#999999',
    textAlign: 'center',
    marginBottom: 2,
  },
  confirmDeliveryModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10b981',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  confirmDeliveryModalText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  cancelModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  cancelModalText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '700',
  },
  closeModalBtn: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  closeModalText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  cancelModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
  },
  cancelModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  cancelModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#991b1b',
  },
  cancelWarningBox: {
    backgroundColor: '#fffbe6',
    borderWidth: 1,
    borderColor: '#ffe58f',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  cancelWarningTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#d48806',
  },
  cancelWarningDesc: {
    fontSize: 11,
    color: '#874d00',
    marginTop: 2,
  },
  inputSectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  reasonOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 4,
  },
  reasonOptionItemSelected: {
    backgroundColor: '#f0fdf4',
    borderColor: '#86efac',
  },
  reasonOptionText: {
    fontSize: 12,
    color: Colors.textPrimary,
  },
  reasonOptionTextSelected: {
    fontWeight: '700',
    color: '#15803d',
  },
  cancelNotesInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 8,
    fontSize: 12,
    color: Colors.textPrimary,
    textAlignVertical: 'top',
    height: 60,
  },
  cancelModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 14,
    gap: 8,
  },
  keepOrderBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  keepOrderText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  confirmCancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#dc2626',
    minWidth: 120,
    alignItems: 'center',
  },
  confirmCancelText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
});
