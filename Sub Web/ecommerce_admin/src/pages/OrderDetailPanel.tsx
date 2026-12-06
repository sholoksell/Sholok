import { useState, useEffect } from 'react';
import { orderApi, Order } from '@/services/orderService';
import api from '@/lib/axios';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import {
  X, Truck, Package, MapPin, Phone, Mail, User, CreditCard,
  CalendarDays, FileText, Printer, RefreshCw, ChevronDown,
  Clock, CheckCircle, ExternalLink, Edit2, Plus,
} from 'lucide-react';
import TakaIcon from '@/components/TakaIcon';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Shipment {
  dbId: number; id: string; type: string; status: string;
  courier: string; trackingNumber: string;
  dispatchDate?: string; eta?: string; destination?: string;
  fulfillmentSource?: string; shipmentType?: string;
  weight?: number; packages?: number; deliveryInstructions?: string;
  products: { name: string; qty: number }[];
  events?: { status: string; note: string; timestamp: string }[];
}

interface TrackingEvent {
  status: string; note: string; timestamp: string;
}

// ── BD Geography ──────────────────────────────────────────────────────────────

const BD_GEO: Record<string, Record<string, string[]>> = {
  Dhaka: {
    Dhaka: ['Dhanmondi', 'Gulshan', 'Banani', 'Mirpur', 'Uttara', 'Mohammadpur', 'Rayer Bazar', 'Tejgaon', 'Motijheel', 'Old Dhaka'],
    Gazipur: ['Gazipur Sadar', 'Kaliakair', 'Kapasia', 'Sreepur', 'Kaliganj'],
    Narayanganj: ['Narayanganj Sadar', 'Araihazar', 'Bandar', 'Rupganj', 'Sonargaon'],
    Tangail: ['Tangail Sadar', 'Mirzapur', 'Basail', 'Kalihati', 'Madhupur'],
    Manikganj: ['Manikganj Sadar', 'Daulatpur', 'Ghior', 'Shibalaya', 'Singair'],
    Faridpur: ['Faridpur Sadar', 'Alfadanga', 'Bhanga', 'Boalmari', 'Char Bhadrasan'],
    Mymensingh: ['Mymensingh Sadar', 'Trishal', 'Muktagacha', 'Phulpur', 'Haluaghat'],
  },
  Chittagong: {
    Chittagong: ['Agrabad', 'Khulshi', 'Panchlaish', 'Halishahar', 'Nasirabad', 'Pahartali', 'Bayazid', 'Double Mooring'],
    'Cox\'s Bazar': ['Cox\'s Bazar Sadar', 'Chakaria', 'Kutubdia', 'Maheshkhali', 'Ramu', 'Teknaf', 'Ukhiya'],
    Comilla: ['Comilla Sadar', 'Brahmanpara', 'Burichang', 'Chandina', 'Chauddagram'],
    Noakhali: ['Noakhali Sadar', 'Begumganj', 'Chatkhil', 'Companiganj', 'Hatiya'],
    Feni: ['Feni Sadar', 'Chhagalnaiya', 'Daganbhuiyan', 'Parshuram', 'Sonagazi'],
  },
  Rajshahi: {
    Rajshahi: ['Rajshahi Sadar', 'Bagha', 'Bagmara', 'Charghat', 'Durgapur', 'Godagari', 'Mohanpur', 'Paba'],
    Bogra: ['Bogra Sadar', 'Adamdighi', 'Dhunat', 'Dupchanchia', 'Gabtali'],
    Pabna: ['Pabna Sadar', 'Atgharia', 'Bera', 'Bhangura', 'Chatmohar'],
    Sirajganj: ['Sirajganj Sadar', 'Belkuchi', 'Chauhali', 'Kazipur', 'Raiganj'],
  },
  Khulna: {
    Khulna: ['Khulna Sadar', 'Batiaghata', 'Dacope', 'Dumuria', 'Fultala', 'Koyra', 'Paikgacha'],
    Jessore: ['Jessore Sadar', 'Abhaynagar', 'Bagherpara', 'Chaugachha', 'Jhikargachha'],
    Satkhira: ['Satkhira Sadar', 'Assasuni', 'Debhata', 'Kalaroa', 'Kaliganj', 'Shyamnagar', 'Tala'],
    Kushtia: ['Kushtia Sadar', 'Bheramara', 'Daulatpur', 'Khoksa', 'Kumarkhali', 'Mirpur'],
  },
  Barishal: {
    Barishal: ['Barishal Sadar', 'Agailjhara', 'Babuganj', 'Bakerganj', 'Banaripara', 'Gournadi', 'Hizla', 'Mehendiganj', 'Muladi', 'Wazirpur'],
    Patuakhali: ['Patuakhali Sadar', 'Bauphal', 'Dashmina', 'Dumki', 'Galachipa', 'Kalapara', 'Mirzaganj', 'Rangabali'],
    Bhola: ['Bhola Sadar', 'Borhanuddin', 'Char Fasson', 'Daulatkhan', 'Lalmohan', 'Manpura', 'Tazumuddin'],
  },
  Sylhet: {
    Sylhet: ['Sylhet Sadar', 'Balaganj', 'Beanibazar', 'Bishwanath', 'Companiganj', 'Fenchuganj', 'Golapganj', 'Gowainghat', 'Jaintiapur', 'Kanaighat', 'Osmani Nagar', 'South Surma'],
    Moulvibazar: ['Moulvibazar Sadar', 'Barlekha', 'Juri', 'Kamalganj', 'Kulaura', 'Rajnagar', 'Sreemangal'],
    Habiganj: ['Habiganj Sadar', 'Ajmiriganj', 'Bahubal', 'Baniachong', 'Chunarughat', 'Lakhai', 'Madhabpur', 'Nabiganj'],
    Sunamganj: ['Sunamganj Sadar', 'Bishwamvarpur', 'Chhatak', 'Derai', 'Dharmapasha', 'Dowarabazar', 'Jagannathpur', 'Jamalganj', 'Shalla', 'South Sunamganj', 'Tahirpur'],
  },
  Rangpur: {
    Rangpur: ['Rangpur Sadar', 'Badarganj', 'Gangachhara', 'Kaunia', 'Mithapukur', 'Pirgachha', 'Pirganj', 'Taraganj'],
    Dinajpur: ['Dinajpur Sadar', 'Birampur', 'Birganj', 'Biral', 'Bochaganj', 'Chirirbandar', 'Fulbari', 'Ghoraghat', 'Hakimpur', 'Kaharole', 'Khansama', 'Nawabganj', 'Parbatipur'],
    Kurigram: ['Kurigram Sadar', 'Bhurungamari', 'Char Rajibpur', 'Chilmari', 'Fulbari', 'Nageshwari', 'Rajarhat', 'Rajibpur', 'Raumari', 'Ulipur'],
  },
};

const DIVISIONS = Object.keys(BD_GEO);
const getDistricts = (div: string) => Object.keys(BD_GEO[div] || {});
const getAreas = (div: string, dist: string) => BD_GEO[div]?.[dist] || [];

// ── Status helpers ─────────────────────────────────────────────────────────────

const statusConfig: Record<string, { label: string; className: string }> = {
  pending:          { label: 'Pending',          className: 'bg-warning/20 text-warning' },
  confirmed:        { label: 'Confirmed',         className: 'bg-chart-2/20 text-chart-2' },
  processing:       { label: 'Processing',        className: 'bg-chart-1/20 text-chart-1' },
  shipped:          { label: 'Shipped',           className: 'bg-chart-3/20 text-chart-3' },
  out_for_delivery: { label: 'Out for Delivery',  className: 'bg-chart-5/20 text-chart-5' },
  delivered:        { label: 'Delivered',         className: 'bg-success/20 text-success' },
  cancelled:        { label: 'Cancelled',         className: 'bg-muted text-muted-foreground' },
  returned:         { label: 'Returned',          className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' },
  refunded:         { label: 'Refunded',          className: 'bg-destructive/20 text-destructive' },
};
const payStatusConfig: Record<string, { label: string; className: string }> = {
  pending:            { label: 'Pending',            className: 'bg-warning/20 text-warning' },
  partially_paid:     { label: 'Partially Paid',     className: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' },
  paid:               { label: 'Paid',               className: 'bg-success/20 text-success' },
  failed:             { label: 'Failed',             className: 'bg-destructive/20 text-destructive' },
  refunded:           { label: 'Refunded',           className: 'bg-muted text-muted-foreground' },
  partially_refunded: { label: 'Partially Refunded', className: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
};
const shipStatusColor: Record<string, string> = {
  'Pending': 'bg-yellow-100 text-yellow-800', 'Preparing': 'bg-blue-100 text-blue-700',
  'Shipment Created': 'bg-indigo-100 text-indigo-700', 'Pickup Scheduled': 'bg-orange-100 text-orange-700',
  'Picked Up': 'bg-orange-100 text-orange-800', 'In Transit': 'bg-purple-100 text-purple-700',
  'Out for Delivery': 'bg-blue-100 text-blue-800', 'Delivered': 'bg-green-100 text-green-700',
  'Delivery Failed': 'bg-red-100 text-red-700', 'Delivery Rescheduled': 'bg-yellow-100 text-yellow-700',
  'Return to Sender': 'bg-rose-100 text-rose-700', 'Returned': 'bg-red-100 text-red-800',
  'Cancelled': 'bg-gray-100 text-gray-600', 'Completed': 'bg-green-100 text-green-800',
  'Refunded': 'bg-gray-100 text-gray-700',
};

const ALL_ORDER_STATUSES = ['pending','confirmed','processing','shipped','out_for_delivery','delivered','cancelled','returned','refunded'];
const ALL_PAY_STATUSES = ['pending','partially_paid','paid','failed','refunded','partially_refunded'];
const ALL_SHIP_STATUSES = ['Pending','Preparing','Shipment Created','Pickup Scheduled','Picked Up','In Transit','Out for Delivery','Delivered','Delivery Failed','Delivery Rescheduled','Return to Sender','Returned','Cancelled','Completed','Refunded'];
const COURIERS = ['Pathao Courier','Steadfast','RedX','Sundarban Courier','SA Poribahan','Paperfly','eCourier','Kargo','Sholok Delivery','Other'];
const FULFILLMENT_SOURCES = ['Sholok Warehouse #01','Sholok Warehouse #02','Vendor Warehouse','Drop Shipping'];
const SHIPMENT_TYPES = ['Sholok Fulfillment','Vendor Fulfillment','Third-Party Fulfillment'];

const imgSrc = (url?: string) => {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return url.startsWith('/') ? url : `/${url}`;
};

const fmt = (n?: number) => typeof n === 'number' ? n.toLocaleString('en-BD') : '0';

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  initialOrder: Order;
  onClose: () => void;
  onOrderUpdated: (o: Order) => void;
}

export default function OrderDetailPanel({ initialOrder, onClose, onOrderUpdated }: Props) {
  const [order, setOrder] = useState<Order>(initialOrder);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [shipmentsLoading, setShipmentsLoading] = useState(false);

  // Order status modal
  const [orderStatusOpen, setOrderStatusOpen] = useState(false);
  const [newOrderStatus, setNewOrderStatus] = useState('');
  const [orderNotifyEmail, setOrderNotifyEmail] = useState(true);
  const [orderNotifySms, setOrderNotifySms] = useState(true);
  const [orderNotifyPush, setOrderNotifyPush] = useState(false);
  const [orderStatusNote, setOrderStatusNote] = useState('');
  const [orderStatusSaving, setOrderStatusSaving] = useState(false);

  // Payment status modal
  const [payStatusOpen, setPayStatusOpen] = useState(false);
  const [newPayStatus, setNewPayStatus] = useState('');
  const [payMethod, setPayMethod] = useState('');
  const [payReference, setPayReference] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payStatusSaving, setPayStatusSaving] = useState(false);

  // Edit address modal
  const [editAddrOpen, setEditAddrOpen] = useState(false);
  const [addrDivision, setAddrDivision] = useState('');
  const [addrDistrict, setAddrDistrict] = useState('');
  const [addrArea, setAddrArea] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrType, setAddrType] = useState<'HOME'|'OFFICE'>('HOME');
  const [addrSaving, setAddrSaving] = useState(false);

  // Create shipment modal
  const [createShipOpen, setCreateShipOpen] = useState(false);
  const [shipForm, setShipForm] = useState({
    fulfillmentSource: 'Sholok Warehouse #01', shipmentType: 'Sholok Fulfillment',
    weight: '', packages: '1', deliveryDate: '', courier: '', trackingNumber: '',
    deliveryInstructions: '', selectedItems: [] as number[],
  });
  const [createShipLoading, setCreateShipLoading] = useState(false);

  // Shipment status modal
  const [shipStatusOpen, setShipStatusOpen] = useState(false);
  const [activeShipIdx, setActiveShipIdx] = useState(0);
  const [newShipStatus, setNewShipStatus] = useState('');
  const [shipNotifyMode, setShipNotifyMode] = useState<'notify'|'silent'>('notify');
  const [shipNotifyEmail, setShipNotifyEmail] = useState(true);
  const [shipNotifySms, setShipNotifySms] = useState(true);
  const [shipNotifyPush, setShipNotifyPush] = useState(false);
  const [shipStatusNote, setShipStatusNote] = useState('');
  const [shipStatusSaving, setShipStatusSaving] = useState(false);

  // Shipment details modal
  const [shipDetailOpen, setShipDetailOpen] = useState(false);
  const [activeShipDetail, setActiveShipDetail] = useState<Shipment | null>(null);

  // Tracking events modal
  const [trackEventsOpen, setTrackEventsOpen] = useState(false);
  const [activeTrackShip, setActiveTrackShip] = useState<Shipment | null>(null);
  const [addEventNote, setAddEventNote] = useState('');
  const [addEventStatus, setAddEventStatus] = useState('');

  // Invoice modal
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  useEffect(() => {
    setOrder(initialOrder);
    loadShipments(initialOrder._id);
  }, [initialOrder._id]);

  const loadShipments = async (orderId: string) => {
    setShipmentsLoading(true);
    try {
      const res = await api.get(`/shipments/order/${orderId}`);
      setShipments(res.data || []);
    } catch {
      setShipments([]);
    } finally {
      setShipmentsLoading(false);
    }
  };

  const updateLocalOrder = (patch: Partial<Order>) => {
    const updated = { ...order, ...patch };
    setOrder(updated);
    onOrderUpdated(updated);
  };

  // ── Order Status Save ──────────────────────────────────────────────────────

  const handleSaveOrderStatus = async () => {
    if (!newOrderStatus) return;
    setOrderStatusSaving(true);
    try {
      await orderApi.updateStatus(order._id, newOrderStatus as Order['status']);
      updateLocalOrder({ status: newOrderStatus as Order['status'] });
      toast.success(`Order status updated to ${statusConfig[newOrderStatus]?.label || newOrderStatus}`);
      setOrderStatusOpen(false);
    } catch {
      toast.error('Failed to update order status');
    } finally {
      setOrderStatusSaving(false);
    }
  };

  // ── Payment Status Save ────────────────────────────────────────────────────

  const handleSavePayStatus = async () => {
    if (!newPayStatus) return;
    setPayStatusSaving(true);
    try {
      await orderApi.updatePaymentStatus(order._id, newPayStatus as Order['paymentStatus']);
      updateLocalOrder({ paymentStatus: newPayStatus as Order['paymentStatus'] });
      toast.success('Payment status updated');
      setPayStatusOpen(false);
    } catch {
      toast.error('Failed to update payment status');
    } finally {
      setPayStatusSaving(false);
    }
  };

  // ── Address Save ───────────────────────────────────────────────────────────

  const handleSaveAddress = async () => {
    if (!addrName || !addrPhone || !addrDistrict) {
      toast.error('Name, phone and district are required');
      return;
    }
    setAddrSaving(true);
    try {
      const addressStr = [addrStreet, addrArea, addrDistrict, addrDivision].filter(Boolean).join(', ');
      await orderApi.update(order._id, {
        shippingAddress: {
          ...order.shippingAddress,
          name: addrName, phone: addrPhone,
          street: addrStreet, city: addrDistrict,
          state: addrDivision, fullAddress: addressStr,
          addressType: addrType,
        } as any,
      });
      updateLocalOrder({
        shippingAddress: {
          ...order.shippingAddress,
          name: addrName, phone: addrPhone,
          street: addrStreet, city: addrDistrict, state: addrDivision,
        } as any,
      });
      toast.success('Delivery address updated');
      setEditAddrOpen(false);
    } catch {
      toast.error('Failed to update address');
    } finally {
      setAddrSaving(false);
    }
  };

  // ── Create Shipment ────────────────────────────────────────────────────────

  const handleCreateShipment = async () => {
    if (!shipForm.courier) { toast.error('Select a courier'); return; }
    setCreateShipLoading(true);
    try {
      const payload = {
        orderId: order._id,
        fulfillmentSource: shipForm.fulfillmentSource,
        shipmentType: shipForm.shipmentType,
        weight: parseFloat(shipForm.weight) || undefined,
        packages: parseInt(shipForm.packages) || 1,
        estimatedDeliveryDate: shipForm.deliveryDate,
        courierName: shipForm.courier,
        trackingNumber: shipForm.trackingNumber,
        deliveryInstructions: shipForm.deliveryInstructions,
        products: (order.items || [])
          .filter((_, i) => shipForm.selectedItems.length === 0 || shipForm.selectedItems.includes(i))
          .map(it => ({ name: (it as any).name || (it as any).productId?.name || 'Item', qty: it.quantity || 1 })),
      };
      await api.post('/shipments', payload);
      toast.success('Shipment created');
      setCreateShipOpen(false);
      setShipForm({ fulfillmentSource: 'Sholok Warehouse #01', shipmentType: 'Sholok Fulfillment', weight: '', packages: '1', deliveryDate: '', courier: '', trackingNumber: '', deliveryInstructions: '', selectedItems: [] });
      loadShipments(order._id);
    } catch {
      toast.error('Failed to create shipment');
    } finally {
      setCreateShipLoading(false);
    }
  };

  // ── Shipment Status Update ─────────────────────────────────────────────────

  const handleSaveShipStatus = async () => {
    const ship = shipments[activeShipIdx];
    if (!ship || !newShipStatus) return;
    setShipStatusSaving(true);
    try {
      await api.put(`/shipments/${ship.dbId}/status`, {
        status: newShipStatus,
        note: shipStatusNote,
        notifyCustomer: shipNotifyMode === 'notify',
        channels: { email: shipNotifyEmail, sms: shipNotifySms, push: shipNotifyPush },
      });
      setShipments(prev => prev.map((s, i) => i === activeShipIdx ? { ...s, status: newShipStatus } : s));
      toast.success('Shipment status updated');
      setShipStatusOpen(false);
    } catch {
      toast.error('Failed to update shipment status');
    } finally {
      setShipStatusSaving(false);
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────────

  const openEditAddress = () => {
    const a = order.shippingAddress as any;
    setAddrName(a?.name || '');
    setAddrPhone(a?.phone || '');
    setAddrStreet(a?.street || '');
    const foundDiv = DIVISIONS.find(d => d === a?.state) || '';
    setAddrDivision(foundDiv);
    const foundDist = foundDiv ? (getDistricts(foundDiv).find(d => d === a?.city) || '') : '';
    setAddrDistrict(foundDist);
    setAddrArea('');
    setAddrType((a?.addressType as 'HOME'|'OFFICE') || 'HOME');
    setEditAddrOpen(true);
  };

  const openOrderStatusModal = () => {
    setNewOrderStatus(order.status);
    setOrderStatusNote(`Your Sholok order #${order.orderNumber} status has been updated.`);
    setOrderStatusOpen(true);
  };

  const openPayStatusModal = () => {
    setNewPayStatus(order.paymentStatus || 'pending');
    setPayMethod(order.paymentMethod || 'Cash on Delivery');
    setPayAmount(String(order.total || 0));
    setPayNote('');
    setPayReference('');
    setPayStatusOpen(true);
  };

  const openShipStatus = (idx: number) => {
    setActiveShipIdx(idx);
    setNewShipStatus(shipments[idx]?.status || 'Pending');
    setShipStatusNote(`Your shipment #${shipments[idx]?.id} status has been updated.`);
    setShipNotifyMode('notify');
    setShipStatusOpen(true);
  };

  const addr = order.shippingAddress as any;
  const addrDisplay = addr
    ? [addr.street || addr.address, addr.city, addr.state].filter(Boolean).join(', ')
    : '—';

  const orderSC = statusConfig[order.status] || { label: order.status, className: 'bg-muted text-muted-foreground' };
  const orderPC = payStatusConfig[order.paymentStatus || 'pending'] || { label: order.paymentStatus, className: 'bg-muted text-muted-foreground' };

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Panel */}
      <div className="relative ml-auto w-full max-w-4xl bg-background shadow-2xl flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold">Order #{order.orderNumber}</h2>
            <Badge className={`text-xs ${orderSC.className}`}>{orderSC.label}</Badge>
            <Badge className={`text-xs ${orderPC.className}`}>{orderPC.label}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setInvoiceOpen(true)}>
              <FileText className="h-4 w-4 mr-1" /> Invoice
            </Button>
            <Button size="icon" variant="ghost" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* Summary row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground mb-1">Order Date</div>
              <div className="font-medium text-sm">{new Date(order.createdAt).toLocaleDateString('en-BD')}</div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground mb-1">Total Amount</div>
              <div className="font-semibold text-sm flex items-center gap-1">
                <TakaIcon className="h-3.5 w-3.5" />{fmt(order.total)}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground mb-1">Payment Method</div>
              <div className="font-medium text-sm">{order.paymentMethod || '—'}</div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground mb-1">Items</div>
              <div className="font-medium text-sm">{order.items?.length || 0} item(s)</div>
            </div>
          </div>

          {/* Status actions */}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={openOrderStatusModal}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> Change Order Status
            </Button>
            <Button size="sm" variant="outline" onClick={openPayStatusModal}>
              <CreditCard className="h-3.5 w-3.5 mr-1" /> Update Payment Status
            </Button>
            <Button size="sm" variant="outline" onClick={openEditAddress}>
              <MapPin className="h-3.5 w-3.5 mr-1" /> Edit Address
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCreateShipOpen(true)}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Create Shipment
            </Button>
          </div>

          {/* Order items */}
          <div className="rounded-lg border overflow-hidden">
            <div className="px-4 py-3 border-b bg-muted/30 font-medium text-sm">Order Items</div>
            <div className="divide-y">
              {(order.items || []).map((item: any, i: number) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  {item.image && (
                    <img src={imgSrc(item.image)} alt="" className="h-12 w-12 object-cover rounded border" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">
                      {item.name || item.productId?.name || `Item ${i + 1}`}
                    </div>
                    {item.variant && <div className="text-xs text-muted-foreground">{item.variant}</div>}
                  </div>
                  <div className="text-sm text-muted-foreground">×{item.quantity || 1}</div>
                  <div className="text-sm font-medium flex items-center gap-1">
                    <TakaIcon className="h-3 w-3" />
                    {fmt((item.price || 0) * (item.quantity || 1))}
                  </div>
                </div>
              ))}
            </div>
            <div className="px-4 py-3 border-t bg-muted/10 space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="flex items-center gap-1"><TakaIcon className="h-3 w-3" />{fmt(order.subtotal)}</span>
              </div>
              {(order.deliveryCharge || order.shipping) ? (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Delivery Charge</span>
                  <span className="flex items-center gap-1"><TakaIcon className="h-3 w-3" />{fmt(order.deliveryCharge || (order as any).shipping)}</span>
                </div>
              ) : null}
              {order.discount ? (
                <div className="flex justify-between text-sm text-green-600">
                  <span>Discount</span>
                  <span>−<TakaIcon className="h-3 w-3 inline" />{fmt(order.discount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between font-semibold pt-1 border-t">
                <span>Total</span>
                <span className="flex items-center gap-1"><TakaIcon className="h-3.5 w-3.5" />{fmt(order.total)}</span>
              </div>
            </div>
          </div>

          {/* Delivery address */}
          <div className="rounded-lg border overflow-hidden">
            <div className="px-4 py-3 border-b bg-muted/30 flex items-center justify-between">
              <span className="font-medium text-sm">Delivery Address</span>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={openEditAddress}>
                <Edit2 className="h-3 w-3 mr-1" /> Edit
              </Button>
            </div>
            <div className="px-4 py-3 space-y-1 text-sm">
              {addr?.name && <div className="flex items-center gap-2"><User className="h-3.5 w-3.5 text-muted-foreground" />{addr.name}</div>}
              {addr?.phone && <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-muted-foreground" />{addr.phone}</div>}
              {addrDisplay && <div className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-muted-foreground" />{addrDisplay}</div>}
            </div>
          </div>

          {/* Shipments */}
          <div className="rounded-lg border overflow-hidden">
            <div className="px-4 py-3 border-b bg-muted/30 flex items-center justify-between">
              <span className="font-medium text-sm">Shipments ({shipments.length})</span>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setCreateShipOpen(true)}>
                <Plus className="h-3 w-3 mr-1" /> Add
              </Button>
            </div>
            {shipmentsLoading ? (
              <div className="px-4 py-6 text-center text-sm text-muted-foreground">Loading shipments…</div>
            ) : shipments.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-muted-foreground">No shipments yet</div>
            ) : (
              <div className="divide-y">
                {shipments.map((ship, idx) => (
                  <div key={idx} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm">{ship.courier || 'Shipment'}</span>
                          <Badge className={`text-xs ${shipStatusColor[ship.status] || 'bg-muted text-muted-foreground'}`}>
                            {ship.status}
                          </Badge>
                        </div>
                        {ship.trackingNumber && (
                          <div className="text-xs text-muted-foreground mt-0.5">Tracking: {ship.trackingNumber}</div>
                        )}
                        {ship.eta && (
                          <div className="text-xs text-muted-foreground">ETA: {ship.eta}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button size="sm" variant="ghost" className="h-7 text-xs"
                          onClick={() => { setActiveShipDetail(ship); setShipDetailOpen(true); }}>
                          Details
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 text-xs"
                          onClick={() => { setActiveTrackShip(ship); setTrackEventsOpen(true); }}>
                          Tracking
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 text-xs"
                          onClick={() => openShipStatus(idx)}>
                          Update Status
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Customer info */}
          {order.customerId && (
            <div className="rounded-lg border overflow-hidden">
              <div className="px-4 py-3 border-b bg-muted/30 font-medium text-sm">Customer</div>
              <div className="px-4 py-3 space-y-1 text-sm">
                {(order.customerId as any).name && (
                  <div className="flex items-center gap-2"><User className="h-3.5 w-3.5 text-muted-foreground" />{(order.customerId as any).name}</div>
                )}
                {(order.customerId as any).email && (
                  <div className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-muted-foreground" />{(order.customerId as any).email}</div>
                )}
                {(order.customerId as any).phone && (
                  <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-muted-foreground" />{(order.customerId as any).phone}</div>
                )}
              </div>
            </div>
          )}

          {/* Notes */}
          {order.notes && (
            <div className="rounded-lg border p-4">
              <div className="font-medium text-sm mb-2">Order Notes</div>
              <p className="text-sm text-muted-foreground">{order.notes}</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Order Status Modal ──────────────────────────────────────────────── */}
      <Dialog open={orderStatusOpen} onOpenChange={setOrderStatusOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Change Order Status</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">New Status</label>
              <select className="w-full border rounded-md px-3 py-2 text-sm bg-background"
                value={newOrderStatus} onChange={e => setNewOrderStatus(e.target.value)}>
                {ALL_ORDER_STATUSES.map(s => (
                  <option key={s} value={s}>{statusConfig[s]?.label || s}</option>
                ))}
              </select>
            </div>
            <div className="rounded-md bg-muted/40 px-3 py-2 text-xs">
              <span className="font-medium">{statusConfig[order.status]?.label || order.status}</span>
              <span className="mx-2">→</span>
              <span className="font-medium">{statusConfig[newOrderStatus]?.label || newOrderStatus}</span>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Notify Customer Via</label>
              <div className="flex gap-4">
                {[['email', orderNotifyEmail, setOrderNotifyEmail],
                  ['sms', orderNotifySms, setOrderNotifySms],
                  ['push', orderNotifyPush, setOrderNotifyPush]].map(([label, val, setter]) => (
                  <label key={label as string} className="flex items-center gap-1.5 cursor-pointer text-sm capitalize">
                    <input type="checkbox" checked={val as boolean} onChange={e => (setter as any)(e.target.checked)} className="rounded" />
                    {label as string}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Customer Message</label>
              <textarea className="w-full border rounded-md px-3 py-2 text-sm bg-background resize-none h-20"
                value={orderStatusNote} onChange={e => setOrderStatusNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOrderStatusOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveOrderStatus} disabled={orderStatusSaving}>
              {orderStatusSaving ? 'Saving…' : 'Update Status'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Payment Status Modal ────────────────────────────────────────────── */}
      <Dialog open={payStatusOpen} onOpenChange={setPayStatusOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Update Payment Status</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">Payment Status</label>
              <select className="w-full border rounded-md px-3 py-2 text-sm bg-background"
                value={newPayStatus} onChange={e => setNewPayStatus(e.target.value)}>
                {ALL_PAY_STATUSES.map(s => (
                  <option key={s} value={s}>{payStatusConfig[s]?.label || s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Payment Method</label>
              <select className="w-full border rounded-md px-3 py-2 text-sm bg-background"
                value={payMethod} onChange={e => setPayMethod(e.target.value)}>
                <option>Cash on Delivery</option>
                <option>bKash</option>
                <option>Nagad</option>
                <option>Rocket</option>
                <option>Bank Transfer</option>
                <option>Credit/Debit Card</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Transaction / Reference ID</label>
              <Input placeholder="e.g. TXN-12345" value={payReference} onChange={e => setPayReference(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Amount (৳)</label>
              <Input type="number" value={payAmount} onChange={e => setPayAmount(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Note / Reason</label>
              <textarea className="w-full border rounded-md px-3 py-2 text-sm bg-background resize-none h-16"
                placeholder="Reason for manual payment status update…"
                value={payNote} onChange={e => setPayNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayStatusOpen(false)}>Cancel</Button>
            <Button onClick={handleSavePayStatus} disabled={payStatusSaving}>
              {payStatusSaving ? 'Saving…' : 'Update Payment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit Address Modal ──────────────────────────────────────────────── */}
      <Dialog open={editAddrOpen} onOpenChange={setEditAddrOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Change Delivery Address</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            {/* Current address preview */}
            <div className="rounded-md bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              <div className="font-medium mb-0.5">Current Address</div>
              <div>{[addr?.name, addr?.phone, addrDisplay].filter(Boolean).join(' · ')}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium mb-1 block">Recipient Name</label>
                <Input value={addrName} onChange={e => setAddrName(e.target.value)} placeholder="Full name" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">Mobile Number</label>
                <Input value={addrPhone} onChange={e => setAddrPhone(e.target.value)} placeholder="01XXXXXXXXX" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium mb-1 block">Division</label>
                <select className="w-full border rounded-md px-2 py-2 text-sm bg-background"
                  value={addrDivision}
                  onChange={e => { setAddrDivision(e.target.value); setAddrDistrict(''); setAddrArea(''); }}>
                  <option value="">Select…</option>
                  {DIVISIONS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">District</label>
                <select className="w-full border rounded-md px-2 py-2 text-sm bg-background"
                  value={addrDistrict} disabled={!addrDivision}
                  onChange={e => { setAddrDistrict(e.target.value); setAddrArea(''); }}>
                  <option value="">Select…</option>
                  {getDistricts(addrDivision).map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">Area</label>
                <select className="w-full border rounded-md px-2 py-2 text-sm bg-background"
                  value={addrArea} disabled={!addrDistrict}
                  onChange={e => setAddrArea(e.target.value)}>
                  <option value="">Select…</option>
                  {getAreas(addrDivision, addrDistrict).map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">House / Flat / Road</label>
              <textarea className="w-full border rounded-md px-3 py-2 text-sm bg-background resize-none h-16"
                value={addrStreet} onChange={e => setAddrStreet(e.target.value)}
                placeholder="House #, Road #, Area details" />
            </div>
            <div>
              <label className="text-xs font-medium mb-2 block">Address Type</label>
              <div className="flex gap-4">
                {(['HOME','OFFICE'] as const).map(t => (
                  <label key={t} className="flex items-center gap-1.5 cursor-pointer text-sm">
                    <input type="radio" name="addrType" checked={addrType === t} onChange={() => setAddrType(t)} />
                    {t}
                  </label>
                ))}
              </div>
            </div>
            {/* New address preview */}
            {(addrDistrict || addrStreet) && (
              <div className="rounded-md bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-3 py-2 text-xs text-green-700 dark:text-green-300">
                <div className="font-medium mb-0.5">New Address</div>
                <div>{[addrName, addrPhone, addrStreet, addrArea, addrDistrict, addrDivision].filter(Boolean).join(', ')}</div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditAddrOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveAddress} disabled={addrSaving}>
              {addrSaving ? 'Saving…' : 'Save Address'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Create Shipment Modal ───────────────────────────────────────────── */}
      <Dialog open={createShipOpen} onOpenChange={setCreateShipOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Create Shipment</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium mb-1 block">Fulfillment Source</label>
                <select className="w-full border rounded-md px-2 py-2 text-sm bg-background"
                  value={shipForm.fulfillmentSource}
                  onChange={e => setShipForm(f => ({ ...f, fulfillmentSource: e.target.value }))}>
                  {FULFILLMENT_SOURCES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">Shipment Type</label>
                <select className="w-full border rounded-md px-2 py-2 text-sm bg-background"
                  value={shipForm.shipmentType}
                  onChange={e => setShipForm(f => ({ ...f, shipmentType: e.target.value }))}>
                  {SHIPMENT_TYPES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium mb-1 block">Weight (kg)</label>
                <Input type="number" placeholder="e.g. 1.5" value={shipForm.weight}
                  onChange={e => setShipForm(f => ({ ...f, weight: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">Number of Packages</label>
                <Input type="number" min="1" value={shipForm.packages}
                  onChange={e => setShipForm(f => ({ ...f, packages: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">Estimated Delivery Date</label>
              <Input type="date" value={shipForm.deliveryDate}
                onChange={e => setShipForm(f => ({ ...f, deliveryDate: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">Courier *</label>
              <select className="w-full border rounded-md px-2 py-2 text-sm bg-background"
                value={shipForm.courier}
                onChange={e => setShipForm(f => ({ ...f, courier: e.target.value }))}>
                <option value="">Select courier…</option>
                {COURIERS.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">Tracking Number</label>
              <Input placeholder="Enter tracking number" value={shipForm.trackingNumber}
                onChange={e => setShipForm(f => ({ ...f, trackingNumber: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">Delivery Instructions</label>
              <textarea className="w-full border rounded-md px-3 py-2 text-sm bg-background resize-none h-16"
                placeholder="Special delivery instructions…"
                value={shipForm.deliveryInstructions}
                onChange={e => setShipForm(f => ({ ...f, deliveryInstructions: e.target.value }))} />
            </div>
            {/* Product selection */}
            {(order.items || []).length > 0 && (
              <div>
                <label className="text-xs font-medium mb-2 block">Include Items (leave all unchecked = all items)</label>
                <div className="space-y-1 max-h-32 overflow-y-auto border rounded-md p-2">
                  {(order.items || []).map((item: any, i: number) => (
                    <label key={i} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input type="checkbox"
                        checked={shipForm.selectedItems.includes(i)}
                        onChange={e => setShipForm(f => ({
                          ...f, selectedItems: e.target.checked
                            ? [...f.selectedItems, i]
                            : f.selectedItems.filter(x => x !== i),
                        }))} />
                      {item.name || item.productId?.name || `Item ${i+1}`} ×{item.quantity || 1}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateShipOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateShipment} disabled={createShipLoading}>
              {createShipLoading ? 'Creating…' : 'Create Shipment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Shipment Status Modal ───────────────────────────────────────────── */}
      <Dialog open={shipStatusOpen} onOpenChange={setShipStatusOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Update Shipment Status</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            {shipments[activeShipIdx] && (
              <div className="text-sm text-muted-foreground">
                Shipment: {shipments[activeShipIdx].courier} · {shipments[activeShipIdx].trackingNumber}
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1 block">New Status</label>
              <select className="w-full border rounded-md px-3 py-2 text-sm bg-background"
                value={newShipStatus} onChange={e => setNewShipStatus(e.target.value)}>
                {ALL_SHIP_STATUSES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            {shipments[activeShipIdx] && (
              <div className="rounded-md bg-muted/40 px-3 py-2 text-xs">
                <span className="font-medium">{shipments[activeShipIdx].status}</span>
                <span className="mx-2">→</span>
                <span className="font-medium">{newShipStatus}</span>
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1 block">Notification Mode</label>
              <select className="w-full border rounded-md px-3 py-2 text-sm bg-background"
                value={shipNotifyMode} onChange={e => setShipNotifyMode(e.target.value as 'notify'|'silent')}>
                <option value="notify">Notify Customer</option>
                <option value="silent">Update Silently</option>
              </select>
            </div>
            {shipNotifyMode === 'notify' && (
              <>
                <div>
                  <label className="text-sm font-medium mb-2 block">Notify Via</label>
                  <div className="flex gap-4">
                    {[['Email', shipNotifyEmail, setShipNotifyEmail],
                      ['SMS', shipNotifySms, setShipNotifySms],
                      ['Push', shipNotifyPush, setShipNotifyPush]].map(([label, val, setter]) => (
                      <label key={label as string} className="flex items-center gap-1.5 cursor-pointer text-sm">
                        <input type="checkbox" checked={val as boolean} onChange={e => (setter as any)(e.target.checked)} />
                        {label as string}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Customer Message</label>
                  <textarea className="w-full border rounded-md px-3 py-2 text-sm bg-background resize-none h-16"
                    value={shipStatusNote} onChange={e => setShipStatusNote(e.target.value)} />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShipStatusOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveShipStatus} disabled={shipStatusSaving}>
              {shipStatusSaving ? 'Saving…' : 'Update Status'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Shipment Details Modal ──────────────────────────────────────────── */}
      <Dialog open={shipDetailOpen} onOpenChange={setShipDetailOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Shipment Details</DialogTitle></DialogHeader>
          {activeShipDetail && (
            <div className="space-y-3 py-2 text-sm">
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <div><span className="text-muted-foreground">Courier:</span><div className="font-medium">{activeShipDetail.courier || '—'}</div></div>
                <div><span className="text-muted-foreground">Tracking #:</span><div className="font-medium">{activeShipDetail.trackingNumber || '—'}</div></div>
                <div><span className="text-muted-foreground">Status:</span>
                  <div><Badge className={`text-xs mt-0.5 ${shipStatusColor[activeShipDetail.status] || 'bg-muted text-muted-foreground'}`}>{activeShipDetail.status}</Badge></div>
                </div>
                <div><span className="text-muted-foreground">Type:</span><div className="font-medium">{activeShipDetail.shipmentType || activeShipDetail.type || '—'}</div></div>
                {activeShipDetail.dispatchDate && <div><span className="text-muted-foreground">Dispatch:</span><div>{activeShipDetail.dispatchDate}</div></div>}
                {activeShipDetail.eta && <div><span className="text-muted-foreground">ETA:</span><div>{activeShipDetail.eta}</div></div>}
                {activeShipDetail.weight && <div><span className="text-muted-foreground">Weight:</span><div>{activeShipDetail.weight} kg</div></div>}
                {activeShipDetail.packages && <div><span className="text-muted-foreground">Packages:</span><div>{activeShipDetail.packages}</div></div>}
                {activeShipDetail.fulfillmentSource && <div className="col-span-2"><span className="text-muted-foreground">Fulfillment Source:</span><div>{activeShipDetail.fulfillmentSource}</div></div>}
                {activeShipDetail.deliveryInstructions && <div className="col-span-2"><span className="text-muted-foreground">Instructions:</span><div>{activeShipDetail.deliveryInstructions}</div></div>}
              </div>
              {activeShipDetail.products?.length > 0 && (
                <div>
                  <div className="font-medium mb-1">Items in Shipment</div>
                  <div className="border rounded-md divide-y">
                    {activeShipDetail.products.map((p, i) => (
                      <div key={i} className="px-3 py-2 flex justify-between">
                        <span>{p.name}</span><span className="text-muted-foreground">×{p.qty}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setShipDetailOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Tracking Events Modal ───────────────────────────────────────────── */}
      <Dialog open={trackEventsOpen} onOpenChange={setTrackEventsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Tracking Events</DialogTitle></DialogHeader>
          {activeTrackShip && (
            <div className="space-y-3 py-2">
              <div className="text-sm text-muted-foreground">
                {activeTrackShip.courier} · {activeTrackShip.trackingNumber || 'No tracking #'}
              </div>
              <div className="border rounded-md divide-y max-h-64 overflow-y-auto">
                {(activeTrackShip.events || []).length === 0 ? (
                  <div className="px-4 py-6 text-center text-sm text-muted-foreground">No events yet</div>
                ) : (
                  (activeTrackShip.events || []).map((ev, i) => (
                    <div key={i} className="px-3 py-2">
                      <div className="flex items-center justify-between">
                        <Badge className={`text-xs ${shipStatusColor[ev.status] || 'bg-muted text-muted-foreground'}`}>{ev.status}</Badge>
                        <span className="text-xs text-muted-foreground">{new Date(ev.timestamp).toLocaleString('en-BD')}</span>
                      </div>
                      {ev.note && <div className="text-xs mt-1 text-muted-foreground">{ev.note}</div>}
                    </div>
                  ))
                )}
              </div>
              <div className="border-t pt-3 space-y-2">
                <div className="font-medium text-sm">Add Event</div>
                <select className="w-full border rounded-md px-2 py-2 text-sm bg-background"
                  value={addEventStatus} onChange={e => setAddEventStatus(e.target.value)}>
                  <option value="">Select status…</option>
                  {ALL_SHIP_STATUSES.map(s => <option key={s}>{s}</option>)}
                </select>
                <Input placeholder="Note (optional)" value={addEventNote}
                  onChange={e => setAddEventNote(e.target.value)} />
                <Button size="sm" disabled={!addEventStatus} onClick={() => {
                  if (!addEventStatus) return;
                  const ev: TrackingEvent = { status: addEventStatus, note: addEventNote, timestamp: new Date().toISOString() };
                  setActiveTrackShip(prev => prev ? { ...prev, events: [...(prev.events || []), ev] } : prev);
                  setAddEventStatus(''); setAddEventNote('');
                }}>Add</Button>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setTrackEventsOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Invoice Modal ───────────────────────────────────────────────────── */}
      <Dialog open={invoiceOpen} onOpenChange={setInvoiceOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              Invoice #{order.orderNumber}
              <Button size="sm" variant="outline" onClick={() => window.open(`/invoice/${order.orderNumber}`, '_blank')}>
                <ExternalLink className="h-3.5 w-3.5 mr-1" /> Open Full
              </Button>
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-6">
              <div>
                <div className="font-semibold text-base mb-1">SHOLOK</div>
                <div className="text-muted-foreground">sholok.com.bd</div>
              </div>
              <div className="text-right">
                <div className="font-semibold">Invoice #{order.orderNumber}</div>
                <div className="text-muted-foreground">{new Date(order.createdAt).toLocaleDateString('en-BD')}</div>
                <Badge className={`mt-1 text-xs ${orderSC.className}`}>{orderSC.label}</Badge>
              </div>
            </div>
            {addr && (
              <div>
                <div className="font-medium mb-1">Deliver To</div>
                <div className="text-muted-foreground">{[addr.name, addr.phone, addrDisplay].filter(Boolean).join(' · ')}</div>
              </div>
            )}
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left py-2 px-2 font-medium">Item</th>
                  <th className="text-center py-2 px-2 font-medium">Qty</th>
                  <th className="text-right py-2 px-2 font-medium">Price</th>
                  <th className="text-right py-2 px-2 font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(order.items || []).map((item: any, i: number) => (
                  <tr key={i}>
                    <td className="py-2 px-2">{item.name || item.productId?.name || `Item ${i+1}`}</td>
                    <td className="py-2 px-2 text-center">{item.quantity || 1}</td>
                    <td className="py-2 px-2 text-right">৳{fmt(item.price)}</td>
                    <td className="py-2 px-2 text-right">৳{fmt((item.price || 0) * (item.quantity || 1))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t pt-3 space-y-1 text-right">
              <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>৳{fmt(order.subtotal)}</span></div>
              {(order.deliveryCharge || (order as any).shipping) ? <div className="flex justify-between"><span className="text-muted-foreground">Delivery</span><span>৳{fmt(order.deliveryCharge || (order as any).shipping)}</span></div> : null}
              {order.discount ? <div className="flex justify-between text-green-600"><span>Discount</span><span>−৳{fmt(order.discount)}</span></div> : null}
              <div className="flex justify-between font-semibold text-base border-t pt-1"><span>Total</span><span>৳{fmt(order.total)}</span></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInvoiceOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
