import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Church,
  Clock3,
  Edit3,
  Minus,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShoppingBag,
  Trash2,
  TreePine,
  Truck,
  UserCog,
  Users,
  X
} from 'lucide-react';

const money = value =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(value) || 0);

/**
 * Admin portal for editing a customer's cake order later (adding more cakes,
 * adding new cake varieties, adjusting quantities, or correcting customer details),
 * with automatic price calculation and live Google Sheets synchronization.
 */
export default function AdminPortal({
  apiUrl,
  catalogProducts,
  orders,
  loadingOrders,
  fetchError,
  onSyncSheet,
  onOrderUpdated,
  onOrderDeleted,
  onNavigate,
  initialEditOrderId,
  onClearInitialEditOrder
}) {
  const [search, setSearch] = useState('');
  const [wardFilter, setWardFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [editingOrder, setEditingOrder] = useState(null);
  const [draftQty, setDraftQty] = useState({});
  const [showCustomerEdit, setShowCustomerEdit] = useState(false);
  const [draftCustomer, setDraftCustomer] = useState({
    name: '',
    houseName: '',
    phone: '',
    ward: ''
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingOrder, setDeletingOrder] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [adminToast, setAdminToast] = useState('');

  const dialogRef = useRef(null);

  const openEditor = order => {
    const qtyMap = {};
    catalogProducts.forEach(p => {
      qtyMap[p.id] = 0;
    });
    (order.items || []).forEach(item => {
      qtyMap[item.id] = Number(item.quantity) || 0;
    });

    setEditingOrder(order);
    setDraftQty(qtyMap);
    setDraftCustomer({
      name: order.name || '',
      houseName: order.houseName || '',
      phone: order.phone || '',
      ward: String(order.ward || '')
    });
    setShowCustomerEdit(false);
    setConfirmDelete(false);
    setSaveError('');
  };

  // Auto-open editor if navigated from Delivery Desk for a specific order
  useEffect(() => {
    if (!initialEditOrderId || orders.length === 0) return;
    const match = orders.find(o => o.orderId === initialEditOrderId);
    if (match) {
      openEditor(match);
      onClearInitialEditOrder?.();
    }
  }, [initialEditOrderId, orders]);

  // Sync native <dialog> modal open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (editingOrder) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [editingOrder]);

  // Real-time metrics across all orders
  const metrics = useMemo(() => {
    const totalOrders = orders.length;
    const totalCakes = orders.reduce((sum, o) => sum + (Number(o.totalCakes) || 0), 0);
    const totalRevenue = orders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const editedCount = orders.filter(o => Boolean(o.lastEditedAt)).length;
    return { totalOrders, totalCakes, totalRevenue, editedCount };
  }, [orders]);

  // Search and filter orders
  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cleanQDigits = q.replace(/\D/g, '');

    return orders.filter(o => {
      const isDelivered = (o.status || '').toLowerCase() === 'delivered';
      if (statusFilter === 'pending' && isDelivered) return false;
      if (statusFilter === 'delivered' && !isDelivered) return false;
      if (wardFilter && String(o.ward) !== String(wardFilter)) return false;

      if (q) {
        const nameMatch = (o.name || '').toLowerCase().includes(q);
        const houseMatch = (o.houseName || '').toLowerCase().includes(q);
        const rawPhone = o.phone || '';
        const phoneMatch =
          rawPhone.toLowerCase().includes(q) ||
          (cleanQDigits.length >= 2 && rawPhone.replace(/\D/g, '').includes(cleanQDigits));
        const wardStr = String(o.ward || '');
        const wardMatch =
          wardStr === q || `ward ${wardStr}`.includes(q) || `ward${wardStr}`.includes(q);
        const idMatch = (o.orderId || '').toLowerCase().includes(q);

        if (!nameMatch && !houseMatch && !phoneMatch && !wardMatch && !idMatch) {
          return false;
        }
      }
      return true;
    });
  }, [orders, search, wardFilter, statusFilter]);

  // Live calculation for the order being edited
  const editSummary = useMemo(() => {
    if (!editingOrder) {
      return {
        newTotalCakes: 0,
        newTotalAmount: 0,
        hasUnpricedSelected: false,
        cakesChanged: false,
        customerChanged: false,
        hasChanges: false
      };
    }

    const originalQtyMap = {};
    (editingOrder.items || []).forEach(item => {
      originalQtyMap[item.id] = Number(item.quantity) || 0;
    });

    let origTotalCakes = 0;
    let origTotalAmount = 0;
    let newTotalCakes = 0;
    let newTotalAmount = 0;
    let hasUnpricedSelected = false;
    let cakesChanged = false;

    catalogProducts.forEach(p => {
      const qty = Number(draftQty[p.id]) || 0;
      const origQty = originalQtyMap[p.id] || 0;
      const unitPrice = Number(p.price) || 0;

      if (origQty > 0) {
        origTotalCakes += origQty;
        if (unitPrice > 0) origTotalAmount += unitPrice * origQty;
      }

      if (qty !== origQty) cakesChanged = true;

      if (qty > 0) {
        newTotalCakes += qty;
        if (!(unitPrice > 0)) {
          hasUnpricedSelected = true;
        } else {
          newTotalAmount += unitPrice * qty;
        }
      }
    });

    const customerChanged =
      draftCustomer.name.trim() !== (editingOrder.name || '').trim() ||
      draftCustomer.houseName.trim() !== (editingOrder.houseName || '').trim() ||
      draftCustomer.phone.trim() !== (editingOrder.phone || '').trim() ||
      String(draftCustomer.ward) !== String(editingOrder.ward || '');

    return {
      origTotalCakes,
      origTotalAmount,
      newTotalCakes,
      newTotalAmount,
      hasUnpricedSelected,
      cakesChanged,
      customerChanged,
      hasChanges: cakesChanged || customerChanged
    };
  }, [editingOrder, draftQty, draftCustomer, catalogProducts]);

  const setCakeQuantity = (productId, nextValue) => {
    const parsed = Math.max(0, Math.min(99, Number.isNaN(Number(nextValue)) ? 0 : Math.floor(Number(nextValue))));
    setDraftQty(current => ({ ...current, [productId]: parsed }));
    setSaveError('');
  };

  const closeEditor = () => {
    if (savingEdit || deletingOrder) return;
    setEditingOrder(null);
    setConfirmDelete(false);
    setSaveError('');
  };

  const handleDialogCancel = e => {
    e.preventDefault();
    if (savingEdit || deletingOrder) return;
    if (editSummary.hasChanges && !confirm('Discard unsaved cake edits for this order?')) {
      return;
    }
    closeEditor();
  };

  const handleDeleteOrder = async () => {
    if (!editingOrder || savingEdit || deletingOrder) return;
    if (!apiUrl) {
      setSaveError('VITE_APPS_SCRIPT_URL is not configured.');
      return;
    }

    setDeletingOrder(true);
    setSaveError('');
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'deleteOrder',
          orderId: editingOrder.orderId
        })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data && typeof data.message === 'string' && data.message.includes('Unknown action')) {
          throw new Error(
            'Google Apps Script needs to be updated with the latest Code.gs: Open Extensions > Apps Script, paste the updated Code.gs, then Deploy > Manage deployments > Edit > Version: New version > Deploy.'
          );
        }
        throw new Error((data && data.message) || 'Could not delete order from Google Sheets.');
      }

      const deletedName = editingOrder.name;
      const deletedId = editingOrder.orderId;
      onOrderDeleted?.(deletedId);
      setEditingOrder(null);
      setConfirmDelete(false);
      setAdminToast(`✓ Deleted entry for ${deletedName} (#${deletedId}) from Google Sheets.`);
      setTimeout(() => setAdminToast(''), 5000);
    } catch (err) {
      setSaveError(err.message || 'Failed to delete entry from Google Sheets.');
    } finally {
      setDeletingOrder(false);
    }
  };

  const handleSaveChanges = async e => {
    e.preventDefault();
    if (!editingOrder || savingEdit) return;

    if (!apiUrl) {
      setSaveError('VITE_APPS_SCRIPT_URL is not configured.');
      return;
    }
    if (editSummary.newTotalCakes < 1) {
      setSaveError('An order must have at least 1 cake.');
      return;
    }
    if (editSummary.hasUnpricedSelected) {
      setSaveError('One or more selected cakes do not have a confirmed price in the Google Sheet Products tab.');
      return;
    }

    const itemsPayload = catalogProducts
      .map(p => ({ id: p.id, quantity: Number(draftQty[p.id]) || 0 }))
      .filter(item => item.quantity > 0);

    const payload = {
      action: 'updateOrder',
      orderId: editingOrder.orderId,
      items: itemsPayload
    };

    if (editSummary.customerChanged) {
      const wardNum = Number(draftCustomer.ward);
      if (
        !draftCustomer.name.trim() ||
        !draftCustomer.houseName.trim() ||
        !/^[0-9+() -]{7,18}$/.test(draftCustomer.phone.trim()) ||
        !Number.isInteger(wardNum) ||
        wardNum < 1 ||
        wardNum > 30
      ) {
        setSaveError('Please enter a valid customer name, house name, phone number, and ward (1–30).');
        return;
      }
      payload.customer = {
        name: draftCustomer.name.trim(),
        houseName: draftCustomer.houseName.trim(),
        phone: draftCustomer.phone.trim(),
        ward: wardNum
      };
    }

    setSavingEdit(true);
    setSaveError('');
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data && typeof data.message === 'string' && data.message.includes('Unknown action')) {
          throw new Error(
            'Google Apps Script needs to be updated with the latest Code.gs: Open Extensions > Apps Script, paste the updated Code.gs, then Deploy > Manage deployments > Edit > Version: New version > Deploy.'
          );
        }
        throw new Error((data && data.message) || 'Could not update order in Google Sheets.');
      }

      const updatedOrder = {
        ...editingOrder,
        name: data.customer ? data.customer.name : editingOrder.name,
        houseName: data.customer ? data.customer.houseName : editingOrder.houseName,
        phone: data.customer ? data.customer.phone : editingOrder.phone,
        ward: data.customer ? data.customer.ward : editingOrder.ward,
        items: data.items || [],
        totalCakes: data.totalCakes,
        totalAmount: data.totalAmount,
        lastEditedAt: data.lastEditedAt || new Date().toLocaleString('en-IN')
      };

      onOrderUpdated(updatedOrder);
      setEditingOrder(null);
      setAdminToast(
        `✓ Saved ${updatedOrder.name}'s order (${updatedOrder.totalCakes} ${
          updatedOrder.totalCakes === 1 ? 'cake' : 'cakes'
        } • ${money(updatedOrder.totalAmount)}) to Google Sheets.`
      );
      setTimeout(() => setAdminToast(''), 5000);
    } catch (err) {
      setSaveError(err.message || 'Failed to save changes to Google Sheets.');
    } finally {
      setSavingEdit(false);
    }
  };

  const origQtyFor = productId => {
    if (!editingOrder || !Array.isArray(editingOrder.items)) return 0;
    const found = editingOrder.items.find(i => i.id === productId);
    return found ? Number(found.quantity) || 0 : 0;
  };

  const cakeDelta = editingOrder ? editSummary.newTotalCakes - editSummary.origTotalCakes : 0;
  const amountDelta = editingOrder ? editSummary.newTotalAmount - editSummary.origTotalAmount : 0;

  return (
    <div className="delivery-page admin-page">
      {/* Top Admin Banner */}
      <div className="announcement admin-announcement">
        <Edit3 size={14} />
        <span>SMYM CHEMMALAMATTOM — ADMIN ORDER EDITOR (ADD OR UPDATE CAKES)</span>
        <Church size={14} />
      </div>

      {/* Admin Header */}
      <header className="site-header delivery-header">
        <div className="brand" onClick={() => onNavigate('store')} style={{ cursor: 'pointer' }}>
          <span className="brand-mark"><TreePine size={24} /></span>
          <span>
            <b>SMYM CAKE FEST</b>
            <small>ADMIN ORDER EDITOR</small>
          </span>
        </div>
        <div className="delivery-nav-actions">
          <button
            type="button"
            className="button button-outline refresh-btn"
            onClick={onSyncSheet}
            disabled={loadingOrders}
            title="Refresh orders and live prices from Google Sheet"
          >
            <RefreshCw size={15} className={loadingOrders ? 'spin-icon' : ''} />
            <span>{loadingOrders ? 'Syncing...' : 'Sync Sheet'}</span>
          </button>
          <button
            type="button"
            className="button button-outline switch-portal-btn"
            onClick={() => onNavigate('delivery')}
          >
            <Truck size={15} />
            <span>Delivery Desk</span>
          </button>
          <button
            type="button"
            className="button button-gold return-store-btn"
            onClick={() => onNavigate('store')}
          >
            <ArrowLeft size={15} />
            <span>Customer Store</span>
          </button>
        </div>
      </header>

      {adminToast && (
        <div className="delivery-toast" role="alert">
          <CheckCircle2 size={18} />
          <span>{adminToast}</span>
        </div>
      )}

      <main className="delivery-main">
        {/* Admin Metrics */}
        <section className="delivery-metrics admin-metrics">
          <div className="metric-card">
            <span className="metric-label">TOTAL ORDERS</span>
            <strong className="metric-num">{metrics.totalOrders}</strong>
            <small className="metric-sub">Pre-orders in sheet</small>
          </div>
          <div className="metric-card metric-pending">
            <span className="metric-label">TOTAL CAKES</span>
            <strong className="metric-num">{metrics.totalCakes}</strong>
            <small className="metric-sub">Final boxes ordered</small>
          </div>
          <div className="metric-card metric-delivered">
            <span className="metric-label">TOTAL ORDER VALUE</span>
            <strong className="metric-num">{money(metrics.totalRevenue)}</strong>
            <small className="metric-sub">Auto-calculated total</small>
          </div>
          <div className="metric-card metric-gpay">
            <span className="metric-label">UPDATED ORDERS</span>
            <strong className="metric-num">{metrics.editedCount}</strong>
            <small className="metric-sub">Modified after booking</small>
          </div>
        </section>

        {/* Search & Filter Controls */}
        <section className="delivery-controls">
          <div className="search-box-wrapper">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              className="delivery-search-input"
              placeholder="Search customer by name, phone, house name, ward, or order ID..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              autoFocus
            />
            {search && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="filters-row">
            <div className="ward-filter-group">
              <label htmlFor="admin-ward-select">Ward:</label>
              <select
                id="admin-ward-select"
                className="ward-select"
                value={wardFilter}
                onChange={e => setWardFilter(e.target.value)}
              >
                <option value="">All Wards (1–30)</option>
                {Array.from({ length: 30 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    Ward {i + 1}
                  </option>
                ))}
              </select>
            </div>

            <div className="status-tabs">
              <button
                type="button"
                className={`status-tab ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                All ({orders.length})
              </button>
              <button
                type="button"
                className={`status-tab ${statusFilter === 'pending' ? 'active' : ''}`}
                onClick={() => setStatusFilter('pending')}
              >
                Pending ({orders.filter(o => (o.status || '').toLowerCase() !== 'delivered').length})
              </button>
              <button
                type="button"
                className={`status-tab ${statusFilter === 'delivered' ? 'active' : ''}`}
                onClick={() => setStatusFilter('delivered')}
              >
                Delivered ({orders.filter(o => (o.status || '').toLowerCase() === 'delivered').length})
              </button>
            </div>
          </div>
        </section>

        {fetchError && (
          <div className="notice delivery-error-notice" role="alert">
            <p>
              <b>Notice:</b> {fetchError}
            </p>
            <button
              type="button"
              className="button button-dark"
              onClick={onSyncSheet}
              style={{ marginTop: '8px' }}
            >
              Try Again
            </button>
          </div>
        )}

        {/* Orders List */}
        <section className="orders-list-section">
          <div className="orders-list-header">
            <h3>
              {loadingOrders
                ? 'Loading orders from Google Sheets…'
                : `Select an order to edit (${filteredOrders.length} ${
                    filteredOrders.length === 1 ? 'order' : 'orders'
                  })`}
            </h3>
            <small>
              Add more cakes, add new cake varieties, and automatically recalculate totals in Google Sheets and Delivery Desk.
            </small>
          </div>

          {loadingOrders && orders.length === 0 ? (
            <div className="loading-state">
              <RefreshCw size={36} className="spin-icon" />
              <p>Connecting to Google Sheet & fetching pre-orders…</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="empty-orders-state">
              <Users size={44} />
              <h4>No matching customer orders found</h4>
              <p>Try searching with another name, phone digits, or changing the ward filter.</p>
              {(search || wardFilter || statusFilter !== 'all') && (
                <button
                  type="button"
                  className="button button-gold"
                  onClick={() => {
                    setSearch('');
                    setWardFilter('');
                    setStatusFilter('all');
                  }}
                >
                  Reset all filters
                </button>
              )}
            </div>
          ) : (
            <div className="orders-grid">
              {filteredOrders.map(order => {
                const isDelivered = (order.status || '').toLowerCase() === 'delivered';
                return (
                  <article
                    key={order.orderId}
                    className={`order-row-card admin-order-card ${isDelivered ? 'is-delivered' : 'is-pending'}`}
                    onClick={() => openEditor(order)}
                  >
                    <div className="order-row-top">
                      <div className="order-customer-info">
                        <h4 className="customer-name">{order.name}</h4>
                        <div className="customer-submeta">
                          <span className="customer-house">{order.houseName}</span>
                          <span className="meta-bullet">•</span>
                          <span className="customer-phone">{order.phone}</span>
                        </div>
                      </div>
                      <div className="order-ward-badge">
                        <span>Ward</span>
                        <b>{order.ward}</b>
                      </div>
                    </div>

                    {/* Current Cake Items Preview */}
                    <div className="admin-card-cakes">
                      {order.items && order.items.length > 0 ? (
                        order.items.map(item => (
                          <span key={item.id} className="admin-cake-chip">
                            {item.name.replace(' Cake', '')} ({item.weight}) × <b>{item.quantity}</b>
                          </span>
                        ))
                      ) : (
                        <span className="admin-cake-chip muted">No cake breakdown</span>
                      )}
                    </div>

                    <div className="order-row-middle">
                      <div className="order-cakes-pill">
                        <ShoppingBag size={14} />
                        <span>
                          <b>{order.totalCakes}</b> {order.totalCakes === 1 ? 'cake' : 'cakes'}
                        </span>
                      </div>
                      <div className="order-amount-pill">
                        <span>Total:</span>
                        <b>{money(order.totalAmount)}</b>
                      </div>
                    </div>

                    <div className="order-row-bottom">
                      <div className="order-status-indicator admin-badges-row">
                        {isDelivered ? (
                          <span className="status-badge delivered-badge">
                            <CheckCircle2 size={13} />
                            <span>Delivered</span>
                          </span>
                        ) : (
                          <span className="status-badge pending-badge">
                            <Clock3 size={13} />
                            <span>Pending</span>
                          </span>
                        )}
                        {order.lastEditedAt && (
                          <span className="status-badge edited-badge" title={`Last edited: ${order.lastEditedAt}`}>
                            <Pencil size={11} />
                            <span>Edited</span>
                          </span>
                        )}
                      </div>
                      <span className="view-action-text">
                        <Edit3 size={14} />
                        <span>Edit Cakes</span>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Native <dialog> Modal for Editing Cake Order */}
      <dialog
        ref={dialogRef}
        className="delivery-modal admin-edit-dialog"
        aria-labelledby="edit-order-title"
        onCancel={handleDialogCancel}
      >
        {editingOrder && (
          <form className="admin-dialog-form" onSubmit={handleSaveChanges}>
            <div className="modal-header">
              <div>
                <div className="modal-eyebrow">
                  <span>ORDER #{editingOrder.orderId}</span>
                  <span className="meta-bullet">•</span>
                  <span>Booked {editingOrder.submittedAt || 'Pre-order'}</span>
                  {editingOrder.lastEditedAt && (
                    <>
                      <span className="meta-bullet">•</span>
                      <span className="edited-eyebrow">Edited {editingOrder.lastEditedAt}</span>
                    </>
                  )}
                </div>
                <h1 id="edit-order-title" className="admin-dialog-heading">
                  Edit Customer Cake Order
                </h1>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => {
                  if (editSummary.hasChanges && !confirm('Discard unsaved cake edits for this order?')) return;
                  closeEditor();
                }}
                aria-label="Close modal"
                disabled={savingEdit}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-scroll-content">
              {/* Customer Profile Summary + Optional Edit Toggle */}
              <div className="customer-profile-box">
                <div className="customer-profile-header">
                  <div>
                    <span className="profile-label">CUSTOMER</span>
                    <h3 className="profile-name">{draftCustomer.name || editingOrder.name}</h3>
                    <div className="admin-customer-inline-meta">
                      <span>{draftCustomer.houseName || '—'}</span>
                      <span className="meta-bullet">•</span>
                      <span className="phone-value">{draftCustomer.phone}</span>
                      {editingOrder.phone && (
                        <a href={`tel:${editingOrder.phone}`} className="phone-call-btn" title="Call Customer">
                          <Phone size={12} />
                          <span>Call</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="admin-profile-right">
                    <div className="profile-ward">
                      <span>WARD</span>
                      <b>{draftCustomer.ward || editingOrder.ward}</b>
                    </div>
                    <button
                      type="button"
                      className="toggle-customer-edit-btn"
                      onClick={() => setShowCustomerEdit(v => !v)}
                    >
                      <UserCog size={13} />
                      <span>{showCustomerEdit ? 'Hide info edit' : 'Edit info'}</span>
                    </button>
                  </div>
                </div>

                {showCustomerEdit && (
                  <div className="admin-customer-edit-grid">
                    <label className="field">
                      Full Name
                      <input
                        value={draftCustomer.name}
                        onChange={e => setDraftCustomer(c => ({ ...c, name: e.target.value }))}
                        required
                        maxLength={100}
                      />
                    </label>
                    <label className="field">
                      House Name
                      <input
                        value={draftCustomer.houseName}
                        onChange={e => setDraftCustomer(c => ({ ...c, houseName: e.target.value }))}
                        required
                        maxLength={100}
                      />
                    </label>
                    <label className="field">
                      Phone Number
                      <input
                        type="tel"
                        value={draftCustomer.phone}
                        onChange={e => setDraftCustomer(c => ({ ...c, phone: e.target.value }))}
                        required
                        maxLength={18}
                      />
                    </label>
                    <label className="field">
                      Ward Number
                      <select
                        value={draftCustomer.ward}
                        onChange={e => setDraftCustomer(c => ({ ...c, ward: e.target.value }))}
                        required
                      >
                        {Array.from({ length: 30 }, (_, i) => (
                          <option key={i + 1} value={i + 1}>
                            Ward {i + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>

              {(editingOrder.status || '').toLowerCase() === 'delivered' && (
                <div className="admin-delivered-warning">
                  <AlertTriangle size={17} />
                  <span>
                    This order is already marked <b>Delivered</b> ({editingOrder.paymentMethod || 'Paid'}). Saving changes will update the final cakes and total amount in Google Sheets.
                  </span>
                </div>
              )}

              {/* All Cakes Editor List */}
              <div className="modal-section">
                <div className="section-title-row admin-section-title-row">
                  <div className="section-title-left">
                    <ShoppingBag size={17} />
                    <h4>Cakes in This Order</h4>
                  </div>
                  <small className="admin-section-hint">
                    Use + / − to increase quantity or add another cake type
                  </small>
                </div>

                <div className="admin-cake-editor-list">
                  {catalogProducts.map(product => {
                    const qty = Number(draftQty[product.id]) || 0;
                    const origQty = origQtyFor(product.id);
                    const unitPrice = Number(product.price) || 0;
                    const changed = qty !== origQty;
                    const isNewAddition = origQty === 0 && qty > 0;

                    return (
                      <div
                        key={product.id}
                        className={`admin-cake-row ${qty > 0 ? 'is-selected' : ''} ${changed ? 'is-changed' : ''}`}
                      >
                        <div className="admin-cake-info">
                          {product.image && (
                            <img src={product.image} alt="" className="admin-cake-thumb" />
                          )}
                          <div>
                            <div className="admin-cake-name-row">
                              <span className="cake-item-name">{product.name}</span>
                              <span className="cake-item-weight-badge">{product.weight}</span>
                              {isNewAddition && <span className="admin-tag-added">Added</span>}
                              {!isNewAddition && changed && (
                                <span className="admin-tag-changed">Was {origQty}</span>
                              )}
                            </div>
                            <div className="admin-cake-unit-price">
                              {unitPrice > 0 ? (
                                <span>{money(unitPrice)} each</span>
                              ) : (
                                <span className="price-missing">Price not set in Sheet</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="admin-cake-controls">
                          <div className="quantity-control admin-qty-control">
                            <button
                              type="button"
                              aria-label={`Decrease ${product.name} ${product.weight}`}
                              onClick={() => setCakeQuantity(product.id, qty - 1)}
                              disabled={qty <= 0 || savingEdit}
                            >
                              <Minus size={14} />
                            </button>
                            <input
                              type="number"
                              min="0"
                              max="99"
                              aria-label={`${product.name} ${product.weight} quantity`}
                              className="admin-qty-input"
                              value={qty}
                              onChange={e => setCakeQuantity(product.id, e.target.value)}
                              disabled={savingEdit}
                            />
                            <button
                              type="button"
                              aria-label={`Increase ${product.name} ${product.weight}`}
                              onClick={() => setCakeQuantity(product.id, qty + 1)}
                              disabled={qty >= 99 || savingEdit}
                            >
                              <Plus size={14} />
                            </button>
                          </div>

                          <div className="admin-line-subtotal">
                            {qty > 0 && unitPrice > 0 ? money(unitPrice * qty) : '—'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Automatic Price Calculation Comparison */}
              <div className="admin-price-comparison">
                <div className="comparison-col">
                  <span className="comparison-label">CURRENT ORDER</span>
                  <strong className="comparison-value">
                    {editSummary.origTotalCakes} {editSummary.origTotalCakes === 1 ? 'cake' : 'cakes'} •{' '}
                    {money(editSummary.origTotalAmount)}
                  </strong>
                </div>
                <div className="comparison-col comparison-final">
                  <span className="comparison-label">
                    FINAL UPDATED TOTAL
                    {editSummary.cakesChanged && (cakeDelta !== 0 || amountDelta !== 0) && (
                      <span className={`delta-pill ${amountDelta >= 0 ? 'delta-up' : 'delta-down'}`}>
                        {cakeDelta > 0 ? `+${cakeDelta}` : cakeDelta} {Math.abs(cakeDelta) === 1 ? 'cake' : 'cakes'} •{' '}
                        {amountDelta > 0 ? `+${money(amountDelta)}` : money(amountDelta)}
                      </span>
                    )}
                  </span>
                  <strong className="comparison-final-amount">
                    {editSummary.newTotalCakes} {editSummary.newTotalCakes === 1 ? 'cake' : 'cakes'} •{' '}
                    {editSummary.hasUnpricedSelected ? 'Price missing' : money(editSummary.newTotalAmount)}
                  </strong>
                </div>
              </div>

              {saveError && (
                <div className="notice delivery-error-notice" role="alert" style={{ marginTop: '14px', marginBottom: 0 }}>
                  {saveError}
                </div>
              )}

              {confirmDelete && (
                <div className="admin-delete-confirm-box" role="alert">
                  <div className="admin-delete-confirm-text">
                    <AlertTriangle size={18} />
                    <div>
                      <strong>Delete this complete entry?</strong>
                      <p>
                        This will permanently remove <b>{editingOrder.name}</b> (#{editingOrder.orderId}) and all their cake quantities from Google Sheets.
                      </p>
                    </div>
                  </div>
                  <div className="admin-delete-confirm-actions">
                    <button
                      type="button"
                      className="button button-outline admin-keep-btn"
                      onClick={() => setConfirmDelete(false)}
                      disabled={deletingOrder}
                      autoFocus
                    >
                      Keep Order
                    </button>
                    <button
                      type="button"
                      className="button admin-confirm-delete-btn"
                      onClick={handleDeleteOrder}
                      disabled={deletingOrder}
                    >
                      {deletingOrder ? (
                        <>
                          <RefreshCw size={15} className="spin-icon" />
                          <span>Deleting…</span>
                        </>
                      ) : (
                        <>
                          <Trash2 size={15} />
                          <span>Yes, Delete Entry</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="admin-dialog-footer">
              <button
                type="button"
                className="button admin-delete-btn"
                onClick={() => setConfirmDelete(true)}
                disabled={savingEdit || deletingOrder || confirmDelete}
              >
                <Trash2 size={15} />
                <span>Delete Entry</span>
              </button>
              <div className="admin-footer-right">
                <button
                  type="button"
                  className="button button-outline admin-cancel-btn"
                  onClick={() => {
                    if (editSummary.hasChanges && !confirm('Discard unsaved cake edits for this order?')) return;
                    closeEditor();
                  }}
                  disabled={savingEdit || deletingOrder}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button button-dark admin-save-btn"
                  disabled={
                    savingEdit ||
                    deletingOrder ||
                    !editSummary.hasChanges ||
                    editSummary.newTotalCakes < 1 ||
                    editSummary.hasUnpricedSelected
                  }
                >
                  {savingEdit ? (
                    <>
                      <RefreshCw size={16} className="spin-icon" />
                      <span>Saving to Google Sheet…</span>
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      <span>Save Changes ({money(editSummary.newTotalAmount)})</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </dialog>

      <footer className="site-footer">
        <div className="footer-brand">
          <span className="brand-mark"><TreePine size={22} /></span>
          <span>
            <b>SMYM CHEMMALAMATTOM</b>
            <small>CHRISTMAS CAKE FEST 2026</small>
          </span>
        </div>
        <p>Admin Order Editor • 12 Apostles Church, Chemmalamattom</p>
        <div className="footer-bottom">
          <span>Volunteer Portal for Authorized Coordinators</span>
          <button
            type="button"
            className="footer-portal-link"
            onClick={() => onNavigate('delivery')}
          >
            Go to Delivery Desk
          </button>
        </div>
      </footer>
    </div>
  );
}
