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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { ordersService } from '../services/apiServices';

const PAGE_SIZE = 10;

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

export const MyOrdersScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'completed' | 'credit'>('all');
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [detailsModalVisible, setDetailsModalVisible] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const scrollRef = useRef<any>(null);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await ordersService.getMyOrders();
      if (res.data?.orders) {
        setOrders(res.data.orders);
      } else if (res.data?.data) {
        setOrders(res.data.data);
      }
    } catch (err: any) {
      console.error('[Orders Fetch Error]', err.response?.data || err.message);
      Alert.alert('Orders Notice', 'Could not load orders from server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleTabChange = (tab: 'all' | 'active' | 'completed' | 'credit') => {
    setActiveTab(tab);
    setCurrentPage(1);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleOpenDetails = (order: any) => {
    setSelectedOrder(order);
    setDetailsModalVisible(true);
  };

  const handleCancelOrder = () => {
    if (!selectedOrder) return;
    Alert.alert('Cancel Order', 'Are you sure you want to cancel this order?', [
      { text: 'No' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await ordersService.cancelOrder(selectedOrder.id, 'Customer cancelled from mobile app');
            Alert.alert('Cancelled', 'Your order has been cancelled.');
            setDetailsModalVisible(false);
            fetchOrders();
          } catch (err: any) {
            const msg = err.response?.data?.error || err.response?.data?.message || 'Could not cancel order';
            Alert.alert('Cancellation Failed', msg);
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  };

  const handleConfirmDelivery = async () => {
    if (!selectedOrder) return;
    try {
      await ordersService.confirmDelivery(selectedOrder.id);
      Alert.alert('Success', 'Delivery confirmed!');
      setDetailsModalVisible(false);
      fetchOrders();
    } catch (err: any) {
      Alert.alert('Notice', err.response?.data?.error || 'Could not confirm delivery');
    }
  };

  const allCount = orders.length;
  const activeCount = orders.filter((o) =>
    ['pending', 'pending_payment', 'confirmed', 'processing', 'shipped'].includes((o.status || '').toLowerCase())
  ).length;
  const completedCount = orders.filter((o) =>
    ['delivered', 'completed'].includes((o.status || '').toLowerCase())
  ).length;
  const creditCount = orders.filter((o) =>
    o.payment_method === 'credit_wallet' || o.paymentMethod === 'credit_wallet'
  ).length;

  const filteredOrders = orders.filter((o) => {
    const s = (o.status || '').toLowerCase();
    if (activeTab === 'active') return ['pending', 'pending_payment', 'confirmed', 'processing', 'shipped'].includes(s);
    if (activeTab === 'completed') return ['delivered', 'completed'].includes(s);
    if (activeTab === 'credit') return o.payment_method === 'credit_wallet' || o.paymentMethod === 'credit_wallet';
    return true;
  });

  const totalPages = Math.ceil(filteredOrders.length / PAGE_SIZE) || 1;
  const paginatedOrders = filteredOrders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <View style={styles.container}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Header Banner */}
        <View style={styles.headerBanner}>
          <View>
            <Text style={styles.bannerTitle}>My Orders</Text>
            <Text style={styles.bannerSubtitle}>Track and manage your orders</Text>
          </View>
          <TouchableOpacity style={styles.refreshBtn} onPress={fetchOrders}>
            <Ionicons name="refresh" size={14} color={Colors.textPrimary} style={{ marginRight: 4 }} />
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </TouchableOpacity>
        </View>

        {/* Filter Tabs with Full Counts Matching Web */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'all' && styles.tabItemActive]}
            onPress={() => handleTabChange('all')}
          >
            <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
              All Orders ({allCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'active' && styles.tabItemActive]}
            onPress={() => handleTabChange('active')}
          >
            <Text style={[styles.tabText, activeTab === 'active' && styles.tabTextActive]}>
              Active ({activeCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'completed' && styles.tabItemActive]}
            onPress={() => handleTabChange('completed')}
          >
            <Text style={[styles.tabText, activeTab === 'completed' && styles.tabTextActive]}>
              Completed ({completedCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'credit' && styles.tabItemActive]}
            onPress={() => handleTabChange('credit')}
          >
            <Text style={[styles.tabText, activeTab === 'credit' && styles.tabTextActive]}>
              Credit Orders ({creditCount})
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Orders List */}
        <View style={styles.ordersList}>
          {loading && orders.length === 0 ? (
            <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 30 }} />
          ) : filteredOrders.length === 0 ? (
            <Text style={styles.emptyText}>No orders found in this section.</Text>
          ) : (
            <>
              {paginatedOrders.map((order) => {
                const statusStr = (order.status || 'pending').toLowerCase();
                let stepNum = 1;
                if (['confirmed', 'processing'].includes(statusStr)) stepNum = 2;
                if (statusStr === 'shipped') stepNum = 3;
                if (['delivered', 'completed'].includes(statusStr)) stepNum = 4;

                return (
                  <View key={order.id} style={styles.orderCard}>
                    <View style={styles.orderTopRow}>
                      <View style={styles.orderNumberCol}>
                        <Text style={styles.orderLabel}>Order</Text>
                        <Text style={styles.orderNumber}>{order.order_number || `ORD-${order.id}`}</Text>
                        <Text style={styles.orderDate}>
                          {order.created_at ? new Date(order.created_at).toLocaleDateString() : 'Recent'}
                        </Text>
                      </View>

                      <View style={styles.retailerCol}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Ionicons name="storefront" size={14} color="#64748b" style={{ marginRight: 4 }} />
                          <Text style={styles.orderStoreName}>{order.retailer?.name || order.retailer?.shopName || 'Linked Store'}</Text>
                        </View>
                        <Text style={styles.orderItemCount}>
                          {order.items?.length || order.orderItems?.length || 1} item(s)
                        </Text>
                      </View>

                      <View style={styles.orderStatusCol}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                          <View style={styles.completedBadge}>
                            <Text style={styles.completedBadgeText}>{statusStr.toUpperCase()}</Text>
                          </View>
                          <View style={styles.nfcBadge}>
                            <Text style={styles.nfcBadgeText}>{order.payment_method || order.paymentMethod || 'Wallet'}</Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.orderPriceCol}>
                        <Text style={styles.orderTotalText}>
                          {(order.total || order.totalAmount || 0).toLocaleString()} RWF
                        </Text>
                        <TouchableOpacity
                          style={styles.viewLinkRow}
                          activeOpacity={0.7}
                          onPress={() => handleOpenDetails(order)}
                        >
                          <Ionicons name="eye-outline" size={13} color="#3b82f6" style={{ marginRight: 2 }} />
                          <Text style={styles.viewLinkText}>View</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* 4-Node Delivery Timeline */}
                    <View style={styles.timelineContainer}>
                      <View style={styles.timelineTrack} />

                      <View style={styles.timelineNodeItem}>
                        <View style={[styles.timelineCircle, stepNum >= 1 && styles.timelineCircleActive]}>
                          <Ionicons name="time-outline" size={12} color={stepNum >= 1 ? '#ffffff' : '#94a3b8'} />
                        </View>
                        <Text style={[styles.timelineNodeLabel, stepNum >= 1 && styles.timelineNodeLabelActive]}>
                          Pending
                        </Text>
                      </View>

                      <View style={styles.timelineNodeItem}>
                        <View style={[styles.timelineCircle, stepNum >= 2 && styles.timelineCircleActive]}>
                          <Ionicons name="checkmark" size={12} color={stepNum >= 2 ? '#ffffff' : '#94a3b8'} />
                        </View>
                        <Text style={[styles.timelineNodeLabel, stepNum >= 2 && styles.timelineNodeLabelActive]}>
                          Proceed
                        </Text>
                      </View>

                      <View style={styles.timelineNodeItem}>
                        <View style={[styles.timelineCircle, stepNum >= 3 && styles.timelineCircleActive]}>
                          <Ionicons name="car-outline" size={12} color={stepNum >= 3 ? '#ffffff' : '#94a3b8'} />
                        </View>
                        <Text style={[styles.timelineNodeLabel, stepNum >= 3 && styles.timelineNodeLabelActive]}>
                          Shipped
                        </Text>
                      </View>

                      <View style={styles.timelineNodeItem}>
                        <View style={[styles.timelineCircle, stepNum >= 4 && styles.timelineCircleActive]}>
                          <Ionicons name="checkmark-done" size={12} color={stepNum >= 4 ? '#ffffff' : '#94a3b8'} />
                        </View>
                        <Text style={[styles.timelineNodeLabel, stepNum >= 4 && styles.timelineNodeLabelActive]}>
                          Delivered
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}

              {/* Pagination Bar Matching Web Exactly */}
              {filteredOrders.length > PAGE_SIZE && (
                <View style={styles.paginationCard}>
                  <Text style={styles.paginationSummary}>
                    Showing {(currentPage - 1) * PAGE_SIZE + 1} - {Math.min(currentPage * PAGE_SIZE, filteredOrders.length)} of {filteredOrders.length} orders
                  </Text>

                  <View style={styles.paginationRow}>
                    {/* Previous Button */}
                    <TouchableOpacity
                      style={[styles.pageNavBtn, currentPage === 1 && styles.pageNavBtnDisabled]}
                      onPress={() => {
                        if (currentPage > 1) {
                          setCurrentPage(currentPage - 1);
                          scrollRef.current?.scrollTo({ y: 0, animated: true });
                        }
                      }}
                      disabled={currentPage === 1}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="chevron-back" size={16} color={currentPage === 1 ? '#cbd5e1' : '#1e293b'} />
                    </TouchableOpacity>

                    {/* Page Numbers */}
                    {getPageNumbers(currentPage, totalPages).map((p, idx) => {
                      if (p === '...') {
                        return (
                          <View key={`ellipsis-${idx}`} style={styles.ellipsisWrap}>
                            <Text style={styles.ellipsisText}>•••</Text>
                          </View>
                        );
                      }
                      const pageNum = Number(p);
                      const isActive = pageNum === currentPage;
                      return (
                        <TouchableOpacity
                          key={`page-${pageNum}`}
                          style={[styles.pageNumberBtn, isActive && styles.pageNumberBtnActive]}
                          onPress={() => {
                            setCurrentPage(pageNum);
                            scrollRef.current?.scrollTo({ y: 0, animated: true });
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.pageNumberText, isActive && styles.pageNumberTextActive]}>
                            {pageNum}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}

                    {/* Next Button */}
                    <TouchableOpacity
                      style={[styles.pageNavBtn, currentPage === totalPages && styles.pageNavBtnDisabled]}
                      onPress={() => {
                        if (currentPage < totalPages) {
                          setCurrentPage(currentPage + 1);
                          scrollRef.current?.scrollTo({ y: 0, animated: true });
                        }
                      }}
                      disabled={currentPage === totalPages}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="chevron-forward" size={16} color={currentPage === totalPages ? '#cbd5e1' : '#1e293b'} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* Order Details Modal */}
      <Modal visible={detailsModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.detailsModalCard}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalOrderNumber}>{selectedOrder?.order_number || `ORD-${selectedOrder?.id}`}</Text>
                <Text style={styles.modalOrderDate}>
                  Status: <Text style={{ fontWeight: '800', color: Colors.primary }}>{selectedOrder?.status?.toUpperCase()}</Text>
                </Text>
              </View>
              <TouchableOpacity onPress={() => setDetailsModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              <View style={styles.detailSectionBox}>
                <Text style={styles.detailSectionTitle}>Retailer & Delivery Info</Text>
                <Text style={styles.detailRowText}>
                  Store: <Text style={{ fontWeight: '700' }}>{selectedOrder?.retailer?.name || selectedOrder?.retailer?.shopName || 'Store'}</Text>
                </Text>
                {selectedOrder?.packager && (
                  <Text style={styles.detailRowText}>Packager: {selectedOrder.packager.name} ({selectedOrder.packager.phone})</Text>
                )}
                {selectedOrder?.shipperName && (
                  <Text style={styles.detailRowText}>
                    Shipper: {selectedOrder.shipperName} ({selectedOrder.shipperPhone}) • Plate: {selectedOrder.vehiclePlate}
                  </Text>
                )}
              </View>

              <View style={styles.detailSectionBox}>
                <Text style={styles.detailSectionTitle}>Items Ordered</Text>
                {(selectedOrder?.items || selectedOrder?.orderItems || []).map((item: any, idx: number) => (
                  <View key={idx} style={styles.modalItemRow}>
                    <Text style={{ flex: 1, fontSize: 13, color: Colors.textPrimary }}>
                      {item.product_name || item.product?.name || 'Product'} x{item.quantity}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.textPrimary }}>
                      {((item.unit_price || item.price || 0) * item.quantity).toLocaleString()} RWF
                    </Text>
                  </View>
                ))}
                <View style={styles.modalTotalRow}>
                  <Text style={{ fontSize: 14, fontWeight: '800' }}>Grand Total:</Text>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: Colors.primary }}>
                    {(selectedOrder?.total || selectedOrder?.totalAmount || 0).toLocaleString()} RWF
                  </Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalActionsRow}>
              {selectedOrder?.status?.toLowerCase() === 'shipped' && (
                <TouchableOpacity style={styles.confirmDeliveryBtn} onPress={handleConfirmDelivery}>
                  <Text style={styles.confirmDeliveryText}>Confirm Delivery</Text>
                </TouchableOpacity>
              )}

              {['pending', 'confirmed'].includes(selectedOrder?.status?.toLowerCase()) && (
                <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelOrder} disabled={cancelling}>
                  <Text style={styles.cancelBtnText}>{cancelling ? 'Cancelling...' : 'Cancel Order'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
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
  emptyText: {
    textAlign: 'center',
    color: Colors.textMuted,
    marginTop: 40,
    fontSize: 13,
  },
  ordersList: {
    padding: 16,
  },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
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
    borderBottomColor: Colors.borderLight,
    paddingBottom: 14,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedBadge: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 4,
    marginRight: 4,
  },
  completedBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  nfcBadge: {
    backgroundColor: '#e0f2fe',
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  nfcBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0284c7',
  },
  orderPriceCol: {
    alignItems: 'flex-end',
  },
  orderTotalText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#059669',
  },
  viewLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  viewLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3b82f6',
  },
  timelineContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    position: 'relative',
    paddingHorizontal: 10,
  },
  timelineTrack: {
    position: 'absolute',
    top: 10,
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
    width: 20,
    height: 20,
    borderRadius: 10,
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
    fontSize: 10,
    fontWeight: '600',
    color: '#94a3b8',
  },
  timelineNodeLabelActive: {
    color: '#065f46',
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  detailsModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalOrderNumber: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  modalOrderDate: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  detailSectionBox: {
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  detailSectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  detailRowText: {
    fontSize: 12,
    color: Colors.textPrimary,
    marginVertical: 2,
  },
  modalItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  modalTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
  },
  modalActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 16,
  },
  confirmDeliveryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginRight: 8,
  },
  confirmDeliveryText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  cancelBtn: {
    backgroundColor: '#fee2e2',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  cancelBtnText: {
    color: '#b91c1c',
    fontSize: 13,
    fontWeight: '700',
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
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
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  pageNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNavBtnDisabled: {
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    opacity: 0.4,
  },
  pageNumberBtn: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberBtnActive: {
    backgroundColor: '#10b981',
    borderColor: '#10b981',
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
  },
  pageNumberText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  pageNumberTextActive: {
    color: '#ffffff',
    fontWeight: '900',
  },
  ellipsisWrap: {
    minWidth: 26,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ellipsisText: {
    fontSize: 12,
    color: '#94a3b8',
    letterSpacing: 1.5,
  },
});
