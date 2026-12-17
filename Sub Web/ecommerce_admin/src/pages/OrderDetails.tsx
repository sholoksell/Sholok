import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { orderApi, Order } from '@/services/orderService';
import api from '@/lib/axios';
import { customerDetailsLines, customerDetailsHtml, escapeHtml, deliveryInstructionsOf } from '@/lib/customerDetails';
import { CustomerDetailsBlock, DeliveryInstructionsBlock } from '@/components/orders/CustomerDetails';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import {
  ArrowLeft, Printer, FileText, Truck, StickyNote, X, Package,
  MapPin, Phone, Mail, User, CreditCard, ChevronDown,
  CheckCircle, Clock, Edit, RefreshCw, ExternalLink, AlertCircle,
  Bell, ArrowUpDown, ArrowRight,
} from 'lucide-react';
import TakaIcon from '@/components/TakaIcon';

// ── Status config ────────────────────────────────────────────────────────────

const statusConfig: Record<string, { label: string; className: string }> = {
  pending:          { label: 'Pending',          className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300' },
  confirmed:        { label: 'Confirmed',         className: 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300' },
  processing:       { label: 'Processing',        className: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
  shipped:          { label: 'Shipped',           className: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300' },
  out_for_delivery: { label: 'Out for Delivery',  className: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' },
  delivered:        { label: 'Delivered',         className: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' },
  cancelled:        { label: 'Cancelled',         className: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
  refunded:         { label: 'Refunded',          className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' },
};

const paymentStatusConfig: Record<string, { label: string; className: string }> = {
  pending:            { label: 'Pending',            className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300' },
  partially_paid:     { label: 'Partially Paid',     className: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' },
  paid:               { label: 'Paid',               className: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' },
  failed:             { label: 'Failed',             className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' },
  refunded:           { label: 'Refunded',           className: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
  partially_refunded: { label: 'Partially Refunded', className: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' },
};

const shipmentStatusColor: Record<string, string> = {
  'Pending':              'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
  'Preparing':            'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  'Shipment Created':     'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300',
  'Pickup Scheduled':     'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
  'Picked Up':            'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
  'In Transit':           'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
  'Out for Delivery':     'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  'Delivered':            'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  'Delivery Failed':      'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  'Delivery Rescheduled': 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300',
  'Return to Sender':     'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
  'Returned':             'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  'Cancelled':            'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
  'Completed':            'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  'Refunded':             'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400',
};

const ALL_ORDER_STATUSES = ['pending','confirmed','processing','shipped','out_for_delivery','delivered','cancelled','refunded'];
const ALL_PAYMENT_STATUSES = ['pending','partially_paid','paid','failed','refunded','partially_refunded'];
const ALL_SHIPMENT_STATUSES = ['Pending','Preparing','Shipment Created','Pickup Scheduled','Picked Up','In Transit','Out for Delivery','Delivered','Delivery Failed','Delivery Rescheduled','Return to Sender','Returned','Cancelled','Completed','Refunded'];

const defaultCfg = { label: 'Unknown', className: 'bg-muted text-muted-foreground' };

const COURIERS = ['Pathao Courier','Steadfast','RedX','Sundarban Courier','SA Poribahan','Paperfly','eCourier','Kargo','Sholok Delivery','Other'];
const FULFILLMENT_SOURCES = ['Sholok Warehouse #01','Sholok Warehouse #02','Vendor Warehouse','Drop Shipping'];
const SHIPMENT_TYPES = ['Sholok Fulfillment','Vendor Fulfillment','Third-Party Fulfillment'];

const BD_GEO: Record<string, Record<string, string[]>> = {
  Dhaka: {
    Dhaka: ['Dhanmondi','Gulshan','Banani','Mirpur','Uttara','Mohammadpur','Rayer Bazar','Tejgaon','Motijheel','Old Dhaka','Khilgaon','Badda','Rampura','Jatrabari','Demra','Lalbagh','Hazaribagh'],
    Gazipur: ['Gazipur Sadar','Kaliakair','Kapasia','Sreepur','Kaliganj'],
    Narayanganj: ['Narayanganj Sadar','Araihazar','Bandar','Rupganj','Sonargaon'],
    Tangail: ['Tangail Sadar','Mirzapur','Basail','Kalihati','Madhupur'],
    Manikganj: ['Manikganj Sadar','Daulatpur','Ghior','Shibalaya','Singair'],
    Faridpur: ['Faridpur Sadar','Alfadanga','Bhanga','Boalmari'],
    Mymensingh: ['Mymensingh Sadar','Trishal','Muktagacha','Phulpur','Haluaghat'],
    Kishoreganj: ['Kishoreganj Sadar','Bajitpur','Bhairab','Hossainpur','Itna'],
    Narsingdi: ['Narsingdi Sadar','Belabo','Monohardi','Palash','Raipura','Shibpur'],
  },
  Chittagong: {
    Chittagong: ['Agrabad','Khulshi','Panchlaish','Halishahar','Nasirabad','Pahartali','Bayazid','Double Mooring','Kotwali','Boalkhali'],
    "Cox's Bazar": ["Cox's Bazar Sadar",'Chakaria','Kutubdia','Maheshkhali','Ramu','Teknaf','Ukhiya'],
    Comilla: ['Comilla Sadar','Brahmanpara','Burichang','Chandina','Chauddagram'],
    Noakhali: ['Noakhali Sadar','Begumganj','Chatkhil','Companiganj','Hatiya'],
    Feni: ['Feni Sadar','Chhagalnaiya','Daganbhuiyan','Parshuram','Sonagazi'],
    Lakshmipur: ['Lakshmipur Sadar','Raipur','Ramganj','Ramgati'],
    Chandpur: ['Chandpur Sadar','Faridganj','Haimchar','Haziganj','Kachua','Matlab North','Matlab South','Shahrasti'],
  },
  Rajshahi: {
    Rajshahi: ['Rajshahi Sadar','Bagha','Bagmara','Charghat','Durgapur','Godagari','Mohanpur','Paba'],
    Bogra: ['Bogra Sadar','Adamdighi','Dhunat','Dupchanchia','Gabtali'],
    Pabna: ['Pabna Sadar','Atgharia','Bera','Bhangura','Chatmohar'],
    Sirajganj: ['Sirajganj Sadar','Belkuchi','Chauhali','Kazipur','Raiganj'],
    Natore: ['Natore Sadar','Bagatipara','Baraigram','Gurudaspur','Lalpur','Singra'],
    Naogaon: ['Naogaon Sadar','Atrai','Badalgachhi','Dhamoirhat','Manda','Niamatpur','Patnitala','Porsha','Raninagar','Sapahar'],
  },
  Khulna: {
    Khulna: ['Khulna Sadar','Batiaghata','Dacope','Dumuria','Fultala','Koyra','Paikgacha'],
    Jessore: ['Jessore Sadar','Abhaynagar','Bagherpara','Chaugachha','Jhikargachha'],
    Satkhira: ['Satkhira Sadar','Assasuni','Debhata','Kalaroa','Kaliganj','Shyamnagar','Tala'],
    Kushtia: ['Kushtia Sadar','Bheramara','Daulatpur','Khoksa','Kumarkhali','Mirpur'],
    Narail: ['Narail Sadar','Kalia','Lohagara'],
    Bagerhat: ['Bagerhat Sadar','Chitalmari','Fakirhat','Kachua','Mollahat','Mongla','Morrelganj','Rampal','Sarankhola'],
  },
  Barishal: {
    Barishal: ['Barishal Sadar','Agailjhara','Babuganj','Bakerganj','Banaripara','Gournadi','Hizla','Mehendiganj','Muladi','Wazirpur'],
    Patuakhali: ['Patuakhali Sadar','Bauphal','Dashmina','Dumki','Galachipa','Kalapara','Mirzaganj','Rangabali'],
    Bhola: ['Bhola Sadar','Borhanuddin','Char Fasson','Daulatkhan','Lalmohan','Manpura','Tazumuddin'],
    Barguna: ['Barguna Sadar','Amtali','Bamna','Betagi','Patharghata','Taltali'],
  },
  Sylhet: {
    Sylhet: ['Sylhet Sadar','Balaganj','Beanibazar','Bishwanath','Companiganj','Fenchuganj','Golapganj','Gowainghat','Jaintiapur','Kanaighat','Osmani Nagar','South Surma'],
    Moulvibazar: ['Moulvibazar Sadar','Barlekha','Juri','Kamalganj','Kulaura','Rajnagar','Sreemangal'],
    Habiganj: ['Habiganj Sadar','Ajmiriganj','Bahubal','Baniachong','Chunarughat','Lakhai','Madhabpur','Nabiganj'],
    Sunamganj: ['Sunamganj Sadar','Bishwamvarpur','Chhatak','Derai','Dharmapasha','Dowarabazar','Jagannathpur','Jamalganj','Shalla','South Sunamganj','Tahirpur'],
  },
  Rangpur: {
    Rangpur: ['Rangpur Sadar','Badarganj','Gangachhara','Kaunia','Mithapukur','Pirgachha','Pirganj','Taraganj'],
    Dinajpur: ['Dinajpur Sadar','Birampur','Birganj','Biral','Bochaganj','Chirirbandar','Fulbari','Ghoraghat','Hakimpur','Kaharole','Khansama','Nawabganj','Parbatipur'],
    Kurigram: ['Kurigram Sadar','Bhurungamari','Char Rajibpur','Chilmari','Fulbari','Nageshwari','Rajarhat','Raumari','Ulipur'],
    Lalmonirhat: ['Lalmonirhat Sadar','Aditmari','Hatibandha','Kaliganj','Patgram'],
    Nilphamari: ['Nilphamari Sadar','Dimla','Domar','Jaldhaka','Kishoreganj','Saidpur'],
    Gaibandha: ['Gaibandha Sadar','Fulchhari','Gobindaganj','Palashbari','Sadullapur','Saghata','Sundarganj'],
  },
  Mymensingh: {
    Mymensingh: ['Mymensingh Sadar','Trishal','Muktagacha','Phulpur','Haluaghat','Gaffargaon','Gauripur','Ishwarganj','Nandail','Fulbaria'],
    Netrokona: ['Netrokona Sadar','Atpara','Barhatta','Durgapur','Kendua','Khaliajuri','Kalmakanda','Madan','Mohanganj','Purbadhala'],
    Jamalpur: ['Jamalpur Sadar','Baksiganj','Dewanganj','Islampur','Madarganj','Melandaha','Sarishabari'],
    Sherpur: ['Sherpur Sadar','Jhenaigati','Nakla','Nalitabari','Sreebardi'],
  },
};
const BD_DIVISIONS = Object.keys(BD_GEO);
const getDistricts = (div: string) => Object.keys(BD_GEO[div] || {});
const getAreas = (div: string, dist: string) => BD_GEO[div]?.[dist] || [];

// ── Helpers ──────────────────────────────────────────────────────────────────

const imgSrc = (url?: string) => {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return url.startsWith('/') ? url : `/${url}`;
};

const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString('en-BD', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
const fmtDateTime = (d?: string) => d ? new Date(d).toLocaleString('en-BD', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

// ── Shipment type ────────────────────────────────────────────────────────────

interface Shipment {
  dbId: string;
  id: string;
  type: string;
  status: string;
  courier: string;
  trackingNumber: string;
  dispatchDate?: string;
  eta?: string;
  destination?: string;
  products: { name: string; qty: number; sku?: string; warehouse?: string }[];
  weight?: string;
  packages?: string;
  deliveryCharge?: number;
  warehouse?: string;
  rawDispatchDate?: string;
  rawEta?: string;
  trackingEvents?: { status: string; description?: string; location?: string; created_at: string }[];
  notes?: string;
}

// ── Component ────────────────────────────────────────────────────────────────

export default function OrderDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Shipments
  const [shipments, setShipments] = useState<Shipment[]>([]);

  // Create Shipment modal
  const [createShipOpen, setCreateShipOpen] = useState(false);
  const [createShipLoading, setCreateShipLoading] = useState(false);
  const defaultShipForm = () => ({ courierName: '', trackingNumber: '', dispatchDate: '', estimatedDeliveryDate: '', notes: '', selectedItems: [] as number[] });
  const [createShipForm, setCreateShipForm] = useState(defaultShipForm());

  // Update Shipment Status modal
  const [shipStatusOpen, setShipStatusOpen] = useState(false);
  const [activeShipIdx, setActiveShipIdx] = useState(0);
  const [shipStatusVal, setShipStatusVal] = useState('');
  const [shipStatusSaving, setShipStatusSaving] = useState(false);

  // View / Track / Edit Shipment modals
  const [viewShipOpen, setViewShipOpen] = useState(false);
  const [trackShipOpen, setTrackShipOpen] = useState(false);
  const [editShipOpen, setEditShipOpen] = useState(false);
  const [editShipSaving, setEditShipSaving] = useState(false);
  const [editShipForm, setEditShipForm] = useState({ courierName: '', trackingNumber: '', dispatchDate: '', estimatedDeliveryDate: '', deliveryCharge: '', notes: '' });

  // Edit Delivery Address modal — cascading dropdowns
  const [editAddrOpen, setEditAddrOpen] = useState(false);
  const [editAddrSaving, setEditAddrSaving] = useState(false);
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrDivision, setAddrDivision] = useState('');
  const [addrDistrict, setAddrDistrict] = useState('');
  const [addrArea, setAddrArea] = useState('');
  const [addrZip, setAddrZip] = useState('');
  const [addrType, setAddrType] = useState<'HOME'|'OFFICE'>('HOME');
  // Legacy flat form kept for save handler
  const [editAddrForm, setEditAddrForm] = useState({
    name: '', phone: '', street: '', city: '', state: '', zipCode: '', country: 'Bangladesh',
  });

  // Add Note
  const [noteText, setNoteText] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);

  // Status change modal — with notification channels
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState('');
  const [statusNotifyEmail, setStatusNotifyEmail] = useState(true);
  const [statusNotifySms, setStatusNotifySms] = useState(true);
  const [statusNotifyPush, setStatusNotifyPush] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  // Payment Status modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [pendingPayStatus, setPendingPayStatus] = useState('');
  const [payMethod, setPayMethod] = useState('');
  const [payReference, setPayReference] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payModalSaving, setPayModalSaving] = useState(false);

  // Shipment status modal — with notification channels
  const [shipNotifyMode, setShipNotifyMode] = useState<'notify'|'silent'>('notify');
  const [shipNotifyEmail, setShipNotifyEmail] = useState(true);
  const [shipNotifySms, setShipNotifySms] = useState(true);
  const [shipNotifyPush, setShipNotifyPush] = useState(false);
  const [shipStatusNote, setShipStatusNote] = useState('');

  // Enhanced create shipment form
  const [shipFulfillmentSource, setShipFulfillmentSource] = useState('Sholok Warehouse #01');
  const [shipType, setShipType] = useState('Sholok Fulfillment');
  const [shipWeight, setShipWeight] = useState('');
  const [shipPackages, setShipPackages] = useState('1');

  // Customer Info modal
  const [customerInfoOpen, setCustomerInfoOpen] = useState(false);

  // Invoice modal
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);

  // ── Load order ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (!id) return;
    loadOrder(id);
  }, [id]);

  const loadOrder = async (orderId: string) => {
    setLoading(true);
    setError('');
    try {
      const data = await orderApi.getById(orderId);
      setOrder(data);
      setNoteText((data as any).notes || '');
      await loadShipments(data._id, data.items, data.shippingAddress);
    } catch {
      setError('Failed to load order details. The order may not exist or you may not have permission.');
    } finally {
      setLoading(false);
    }
  };

  const loadShipments = async (
    orderId: string,
    items: Order['items'],
    shippingAddress: Order['shippingAddress'],
  ) => {
    try {
      const res = await api.get(`/shipments/order/${orderId}`);
      const rows: any[] = Array.isArray(res.data) ? res.data : [];
      setShipments(rows.map(r => ({
        dbId: r._id,
        id: r.shipmentNumber || `SHP-${r._id}`,
        type: r.sourceLabel || r.sourceType || 'Sholok Fulfillment',
        status: r.status ? r.status.charAt(0).toUpperCase() + r.status.slice(1).replace(/_/g, ' ') : 'Pending',
        courier: r.courierName || '—',
        trackingNumber: r.trackingNumber || '—',
        dispatchDate: r.dispatchDate ? fmtDate(r.dispatchDate) : '—',
        eta: r.estimatedDeliveryDate ? fmtDate(r.estimatedDeliveryDate) : '—',
        destination: [shippingAddress?.area, shippingAddress?.city].filter(Boolean).join(', ') || '—',
        products: (r.items || []).length > 0
          ? r.items.map((it: any) => ({ name: it.product_name || it.productName || '—', qty: it.quantity || 1, sku: it.sku || '—', warehouse: it.warehouse || it.fulfillmentSource || '' }))
          : items.map(i => ({ name: i.productName, qty: i.quantity, sku: (i as any).sku || '—', warehouse: (i as any).warehouse || '' })),
        weight: (r.totalWeightKg || r.weight || r.weight_kg) ? `${r.totalWeightKg || r.weight || r.weight_kg} KG` : undefined,
        packages: r.packages || r.packageCount ? `${r.packages || r.packageCount} Package${(r.packages || r.packageCount) === 1 ? '' : 's'}` : undefined,
        deliveryCharge: r.deliveryCharge || r.delivery_charge || 0,
        warehouse: r.warehouse || r.fulfillmentSource || r.vendorName || '',
        rawDispatchDate: r.dispatchDate ? r.dispatchDate.toString().slice(0,10) : '',
        rawEta: r.estimatedDeliveryDate ? r.estimatedDeliveryDate.toString().slice(0,10) : '',
        trackingEvents: r.trackingEvents || [],
        notes: r.notes || '',
      })));
    } catch {
      setShipments([]);
    }
  };

  // Orders list "Create Shipment" links here so there is a single (latest) Create Shipment form.
  useEffect(() => {
    if (!order || searchParams.get('createShipment') !== '1') return;
    setCreateShipForm({ ...defaultShipForm(), selectedItems: order.items.map((_, i) => i) });
    setCreateShipOpen(true);
    const next = new URLSearchParams(searchParams); next.delete('createShipment');
    setSearchParams(next, { replace: true });
  }, [order]);

  // ── Mutations ────────────────────────────────────────────────────────────

  const handleUpdateStatus = async (status: string) => {
    if (!order) return;
    try {
      const updated = await orderApi.updateStatus(order._id, status);
      setOrder(updated);
      toast.success('Order status updated');
      setStatusModalOpen(false);
    } catch {
      toast.error('Failed to update status');
    }
  };

  const handleUpdatePaymentStatus = async (paymentStatus: string) => {
    if (!order) return;
    try {
      const updated = await orderApi.updatePaymentStatus(order._id, paymentStatus);
      setOrder(updated);
      toast.success('Payment status updated');
    } catch {
      toast.error('Failed to update payment status');
    }
  };

  const handleSaveAddress = async () => {
    if (!order) return;
    setEditAddrSaving(true);
    try {
      const updated = await orderApi.update(order._id, { shippingAddress: editAddrForm as any });
      setOrder(updated);
      toast.success('Delivery address updated');
      setEditAddrOpen(false);
    } catch {
      toast.error('Failed to update address');
    } finally {
      setEditAddrSaving(false);
    }
  };

  const openEditAddr = () => {
    if (!order) return;
    const a = order.shippingAddress;
    const name = a?.name || (order.customerId as any)?.name || '';
    const phone = a?.phone || (order.customerId as any)?.phone || '';
    setAddrName(name); setAddrPhone(phone);
    setAddrStreet(a?.street || '');
    setAddrZip(a?.zipCode || '');
    // Try to match division/district
    const foundDiv = BD_DIVISIONS.find(d => d === a?.state) || '';
    setAddrDivision(foundDiv);
    const foundDist = foundDiv ? (getDistricts(foundDiv).find(d => d === a?.city) || '') : '';
    setAddrDistrict(foundDist);
    setAddrArea((a as any)?.area || '');
    setAddrType('HOME');
    setEditAddrForm({ name, phone, street: a?.street || '', city: a?.city || '', state: a?.state || '', zipCode: a?.zipCode || '', country: 'Bangladesh' });
    setEditAddrOpen(true);
  };

  const handleSaveAddressEnhanced = async () => {
    if (!order) return;
    if (!addrName || !addrPhone) { toast.error('Name and phone are required'); return; }
    setEditAddrSaving(true);
    try {
      const form = {
        name: addrName, phone: addrPhone, street: addrStreet,
        city: addrDistrict || editAddrForm.city,
        state: addrDivision || editAddrForm.state,
        zipCode: addrZip, country: 'Bangladesh',
        area: addrArea, addressType: addrType,
      };
      const updated = await orderApi.update(order._id, { shippingAddress: form as any });
      setOrder(updated);
      toast.success('Delivery address updated');
      setEditAddrOpen(false);
    } catch {
      toast.error('Failed to update address');
    } finally { setEditAddrSaving(false); }
  };

  const openPayModal = () => {
    if (!order) return;
    setPendingPayStatus(order.paymentStatus);
    setPayMethod(order.paymentMethod || 'Cash on Delivery');
    setPayAmount(String(order.total));
    setPayReference(''); setPayNote('');
    setPayModalOpen(true);
  };

  const handleSavePayModal = async () => {
    if (!order) return;
    setPayModalSaving(true);
    try {
      const updated = await orderApi.updatePaymentStatus(order._id, pendingPayStatus);
      setOrder(updated);
      toast.success('Payment status updated');
      setPayModalOpen(false);
    } catch {
      toast.error('Failed to update payment status');
    } finally { setPayModalSaving(false); }
  };

  const handleEditShipment = async () => {
    const ship = shipments[activeShipIdx];
    if (!ship) return;
    setEditShipSaving(true);
    try {
      await api.put(`/shipments/${ship.dbId}`, {
        courier_name: editShipForm.courierName || null,
        tracking_number: editShipForm.trackingNumber || null,
        dispatch_date: editShipForm.dispatchDate || null,
        estimated_delivery_date: editShipForm.estimatedDeliveryDate || null,
        delivery_charge: editShipForm.deliveryCharge ? Number(editShipForm.deliveryCharge) : null,
        notes: editShipForm.notes || null,
      });
      await loadShipments(order!._id, order!.items, order!.shippingAddress);
      toast.success('Shipment updated');
      setEditShipOpen(false);
    } catch {
      toast.error('Failed to update shipment');
    } finally {
      setEditShipSaving(false);
    }
  };

  const handleCreateShipment = async () => {
    if (!order || createShipLoading) return;
    if (!createShipForm.courierName.trim()) { toast.error('Courier name is required'); return; }
    if (createShipForm.selectedItems.length === 0) { toast.error('Select at least one product'); return; }
    const weight = shipWeight.trim() === '' ? null : Number(shipWeight);
    if (weight !== null && (!isFinite(weight) || weight <= 0)) { toast.error('Enter a valid shipment weight'); return; }
    setCreateShipLoading(true);
    try {
      const items = createShipForm.selectedItems.map(idx => {
        const it: any = order.items[idx];
        const pid = it.productId && typeof it.productId === 'object' ? it.productId._id : it.productId;
        return { order_item_id: it._id || null, product_id: pid || null, product_name: it.productName, quantity: it.quantity, weight_kg: weight !== null ? weight / createShipForm.selectedItems.length : 0.5 };
      });
      const sourceType = shipType.startsWith('Vendor') ? 'vendor' : shipType.startsWith('Third') ? 'third_party' : 'warehouse';
      await api.post('/shipments', {
        order_id: order._id,
        source_type: sourceType,
        source_label: shipFulfillmentSource,
        courier_name: createShipForm.courierName,
        tracking_number: createShipForm.trackingNumber || null,
        dispatch_date: createShipForm.dispatchDate || null,
        delivery_date: createShipForm.dispatchDate || null,
        estimated_delivery_date: createShipForm.estimatedDeliveryDate || null,
        total_weight_kg: weight,
        notes: createShipForm.notes || null,
        items,
      });
      toast.success('Shipment created successfully');
      setCreateShipOpen(false);
      await loadShipments(order._id, order.items, order.shippingAddress);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Failed to create shipment');
    } finally {
      setCreateShipLoading(false);
    }
  };

  const handleUpdateShipmentStatus = async () => {
    const ship = shipments[activeShipIdx];
    if (!ship) return;
    setShipStatusSaving(true);
    try {
      if (ship.dbId) {
        await api.put(`/shipments/${ship.dbId}/status`, { status: shipStatusVal });
      }
      setShipments(prev => prev.map((s, i) => i === activeShipIdx ? { ...s, status: shipStatusVal } : s));
      toast.success('Shipment status updated');
      setShipStatusOpen(false);
    } catch {
      toast.error('Failed to update shipment status');
    } finally {
      setShipStatusSaving(false);
    }
  };

  const handleSaveNote = async () => {
    if (!order) return;
    setNoteSaving(true);
    try {
      await orderApi.updateNote(order._id, noteText);
      setOrder(prev => prev ? { ...prev, notes: noteText } : null);
      toast.success('Note saved');
    } catch {
      toast.error('Failed to save note');
    } finally {
      setNoteSaving(false);
    }
  };

  const toggleShipItem = (idx: number) => {
    setCreateShipForm(f => ({
      ...f,
      selectedItems: f.selectedItems.includes(idx)
        ? f.selectedItems.filter(i => i !== idx)
        : [...f.selectedItems, idx],
    }));
  };

  // ── Document generation ──────────────────────────────────────────────────

  const openInvoice = () => {
    if (!order) return;
    window.open(`${import.meta.env.VITE_API_URL}/invoice/${order.orderNumber}`, '_blank');
  };

  const openPackingSlip = () => {
    if (!order) return;
    const shp = shipments[0];
    const addr = order.shippingAddress;
    const shipTo = customerDetailsHtml(addr as any, customerName());
    const instr = deliveryInstructionsOf(addr, order);
    const instrHtml = instr ? `<div class="section"><div class="label">Delivery Instructions</div><p>${escapeHtml(instr).replace(/\r?\n/g, '<br>')}</p></div>` : '';
    const rows = (shp ? shp.products : order.items.map(i => ({ name: i.productName, qty: i.quantity })))
      .map((p, i) => `<tr><td>${i+1}</td><td>${escapeHtml(p.name)}</td><td>${p.qty}</td></tr>`)
      .join('');
    const html = `<!DOCTYPE html><html><head><title>Packing Slip — ${order.orderNumber}</title>
<style>body{font-family:sans-serif;max-width:600px;margin:30px auto;padding:20px;color:#111}
h2{margin-bottom:4px}p{margin:4px 0}table{width:100%;border-collapse:collapse;margin-top:16px}
th,td{border:1px solid #ddd;padding:8px 10px;text-align:left}th{background:#f5f5f5;font-size:12px}
.header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #000;padding-bottom:12px;margin-bottom:16px}
.logo{font-size:22px;font-weight:800;letter-spacing:1px}
.section{margin:14px 0}.label{font-size:11px;color:#666;text-transform:uppercase;font-weight:700}
.no-print{margin-bottom:16px}@media print{.no-print{display:none}}</style></head><body>
<div class="no-print"><button onclick="window.print()">🖨️ Print</button></div>
<div class="header"><div class="logo">SHOLOK</div><div style="text-align:right"><h2 style="margin:0">PACKING SLIP</h2><p style="color:#666">#${order.orderNumber}</p></div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
<div><div class="label">Customer Details</div>
${shipTo}</div>
<div><div class="label">Order Details</div>
<p>Order: <strong>#${order.orderNumber}</strong></p>
<p>Date: ${new Date(order.createdAt).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'})}</p>
${shp ? `<p>Courier: <strong>${shp.courier}</strong></p><p>Tracking: <strong>${shp.trackingNumber}</strong></p>` : ''}
</div></div>
<table><thead><tr><th>#</th><th>Product</th><th>Qty</th></tr></thead><tbody>${rows}</tbody></table>
${instrHtml}
<p style="margin-top:24px;font-size:12px;color:#999;border-top:1px solid #eee;padding-top:12px">Thank you for shopping with Sholok! · support@sholok.com</p>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  const openShippingLabel = () => {
    if (!order) return;
    const shp = shipments[0];
    const addr = order.shippingAddress;
    const toLines = customerDetailsLines(addr as any, customerName());
    const html = `<!DOCTYPE html><html><head><title>Shipping Label — ${order.orderNumber}</title>
<style>body{font-family:sans-serif;margin:0;padding:20px;color:#111}
.label-box{border:2px solid #000;max-width:400px;padding:0;border-radius:4px;margin:0 auto}
.from{background:#f5f5f5;padding:12px 16px;border-bottom:2px solid #000;font-size:12px}
.to{padding:16px;border-bottom:1px dashed #999}
.to h2{margin:0 0 8px;font-size:28px;font-weight:900}
.barcode{font-family:monospace;font-size:14px;letter-spacing:3px;text-align:center;padding:10px 16px;font-weight:700;border-bottom:1px solid #ddd}
.footer{padding:12px 16px;font-size:11px;color:#666;display:flex;justify-content:space-between}
.no-print{margin-bottom:16px}@media print{.no-print{display:none}}</style></head><body>
<div class="no-print"><button onclick="window.print()">🖨️ Print Label</button></div>
<div class="label-box">
<div class="from"><strong>FROM: SHOLOK</strong><br>support@sholok.com<br>Bangladesh</div>
<div class="to"><h2>TO:</h2>
${toLines.map((l, i) => i === 0 ? `<p style="margin:0;font-size:16px;font-weight:700">${escapeHtml(l.text)}</p>` : `<p style="margin:4px 0;font-size:13px">${escapeHtml(l.text)}</p>`).join('')}
</div>
<div class="barcode">| ${order.orderNumber} |</div>
<div class="footer">
<span>Order: #${order.orderNumber}</span>
${shp ? `<span>${shp.courier} · ${shp.trackingNumber}</span>` : '<span>Sholok Fulfillment</span>'}
</div>
</div></body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  // ── Customer name helper ─────────────────────────────────────────────────

  const customerName = () => {
    if (!order) return '—';
    if (typeof order.customerId === 'object' && order.customerId) return (order.customerId as any).name || '—';
    return order.shippingAddress?.name || '—';
  };

  // ── Render guards ────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <RefreshCw className="w-8 h-8 text-primary animate-spin" />
        <p className="text-muted-foreground">Loading order details…</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <AlertCircle className="w-10 h-10 text-destructive" />
        <p className="text-muted-foreground text-center max-w-md">{error || 'Order not found.'}</p>
        <Button onClick={() => navigate('/orders')} variant="outline">
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to Orders
        </Button>
      </div>
    );
  }

  const sCfg = statusConfig[order.status] ?? defaultCfg;
  const pCfg = paymentStatusConfig[order.paymentStatus] ?? defaultCfg;
  const addr = order.shippingAddress;

  // ── Main render ──────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 animate-fade-in pb-10">

      {/* ── Breadcrumb ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <button
          onClick={() => navigate('/orders')}
          className="hover:text-primary transition-colors font-medium flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Orders
        </button>
        <span>/</span>
        <span className="font-bold text-foreground">{order.orderNumber}</span>
      </div>

      {/* ── Order Header ───────────────────────────────────────────────────── */}
      <Card className="glass-card border-border">
        <CardContent className="p-5">
          <div className="flex justify-between items-start gap-5 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Order <span className="text-primary">{order.orderNumber}</span>
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                <strong className="text-foreground">Order Date:</strong>{' '}
                {fmtDateTime(order.createdAt)}
              </p>
              <div className="flex items-center flex-wrap gap-2 mt-3">
                <span className="text-xs font-semibold text-muted-foreground">Order:</span>
                <Badge className={`${sCfg.className} border-0`}>{sCfg.label}</Badge>
                <span className="text-xs font-semibold text-muted-foreground">Payment:</span>
                <Badge className={`${pCfg.className} border-0`}>{pCfg.label}</Badge>
                <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-0">
                  Fulfillment: {(order as any).trackingNumber ? 'Shipped' : order.status === 'processing' ? 'Processing' : 'Pending'}
                </Badge>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={openInvoice}>
                <Printer className="w-3.5 h-3.5 mr-1.5" /> Print
              </Button>
              <Button size="sm" variant="outline" onClick={() => setInvoiceModalOpen(true)}>
                <FileText className="w-3.5 h-3.5 mr-1.5" /> Invoice
              </Button>
              <Button size="sm" onClick={() => {
                if (!order) return;
                setCreateShipForm({ ...defaultShipForm(), selectedItems: order.items.map((_, i) => i) });
                setCreateShipOpen(true);
              }}>
                <Truck className="w-3.5 h-3.5 mr-1.5" /> Create Shipment
              </Button>
              <Button size="sm" variant="outline" onClick={() => {
                setPendingStatus(order.status);
                setStatusNote(`Your Sholok order #${order.orderNumber} status has been updated.`);
                setStatusNotifyEmail(true); setStatusNotifySms(true); setStatusNotifyPush(true);
                setStatusModalOpen(true);
              }}>
                Change Status
              </Button>
              <Button size="sm" variant="destructive" onClick={() => {
                if (!confirm('Cancel this order?')) return;
                handleUpdateStatus('cancelled');
              }}>
                Cancel Order
              </Button>
            </div>
          </div>

          {/* Meta row */}
          <div className="grid grid-cols-2 md:grid-cols-5 mt-5 pt-5 border-t border-border divide-x divide-border">
            {[
              { label: 'Customer', value: customerName() },
              { label: 'Total Products', value: `${order.items.length} Product${order.items.length !== 1 ? 's' : ''}` },
              { label: 'Total Shipments', value: `${shipments.length} Shipment${shipments.length !== 1 ? 's' : ''}` },
              { label: 'Payment Method', value: order.paymentMethod?.replace(/_/g, ' ') || '—' },
              { label: 'Grand Total', value: `৳${order.total.toLocaleString()}` },
            ].map((m, i) => (
              <div key={i} className={`px-4 py-1 ${i === 0 ? 'pl-0' : ''}`}>
                <span className="block text-xs text-muted-foreground mb-1">{m.label}</span>
                <span className="font-semibold text-sm">{m.value}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── Two-column layout ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6">

        {/* ── Left column ──────────────────────────────────────────────────── */}
        <div className="space-y-6">

          {/* Customer Information */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <User className="w-4 h-4 text-primary" /> Customer Information
                </CardTitle>
                <Button size="sm" variant="outline" onClick={() => setCustomerInfoOpen(true)}>
                  <User className="w-3 h-3 mr-1" /> View Customer
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="font-semibold">{customerName()}</span>
              </div>
              {typeof order.customerId === 'object' && order.customerId && (
                <>
                  {(order.customerId as any).email && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="w-3.5 h-3.5" />
                      <span>{(order.customerId as any).email}</span>
                    </div>
                  )}
                  {(order.customerId as any).phone && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Phone className="w-3.5 h-3.5" />
                      <span>{(order.customerId as any).phone}</span>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          {/* Delivery Address */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary" /> Customer Details
                </CardTitle>
                <Button size="sm" variant="outline" onClick={openEditAddr}>
                  <Edit className="w-3 h-3 mr-1" /> Edit
                </Button>
              </div>
            </CardHeader>
            <CardContent className="text-sm space-y-1.5">
              <div className="flex items-start gap-2">
                <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-4 h-4 text-red-500" />
                </div>
                <CustomerDetailsBlock address={addr} fallbackName={customerName()} className="space-y-0.5" />
              </div>
              <DeliveryInstructionsBlock text={deliveryInstructionsOf(addr, order)} className="pl-10 pt-2" />
              {addr?.city && (
                <div className="mt-2 ml-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-xs font-semibold text-green-700 dark:text-green-300">
                  <CheckCircle className="w-3 h-3" /> Delivery Area Covered
                </div>
              )}
            </CardContent>
          </Card>

          {/* Order Items */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Package className="w-4 h-4 text-primary" /> Order Items ({order.items.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground w-8">#</th>
                      <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground">Product</th>
                      <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground">SKU</th>
                      <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground">Ownership</th>
                      <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground">Vendor / Warehouse</th>
                      <th className="text-center px-3 py-2.5 text-xs font-semibold text-muted-foreground">Qty</th>
                      <th className="text-right px-3 py-2.5 text-xs font-semibold text-muted-foreground">Unit Price</th>
                      <th className="text-right px-3 py-2.5 text-xs font-semibold text-muted-foreground">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {order.items.map((item, idx) => {
                      const ex = item as any;
                      const sku = ex.sku || ex.productId?.sku || '—';
                      const isVendor = ex.vendorId || ex.ownership === 'vendor';
                      const ownerLabel = isVendor ? 'Vendor Owned' : 'Sholok Owned';
                      const ownerClass = isVendor ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300';
                      const warehouse = ex.warehouse || ex.fulfillmentSource || (isVendor ? (ex.vendorName || 'Vendor') : 'Sholok Warehouse #01');
                      return (
                      <tr key={idx} className="hover:bg-muted/20 transition-colors">
                        <td className="px-3 py-3 text-xs text-muted-foreground font-mono">{String(idx + 1).padStart(2, '0')}</td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-3">
                            {item.productImage && (
                              <img
                                src={imgSrc(item.productImage)}
                                alt={item.productName}
                                className="w-10 h-10 rounded-lg object-cover border border-border flex-shrink-0"
                                onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                              />
                            )}
                            <div>
                              <p className="font-medium text-sm">{item.productName}</p>
                              {item.variantName && <p className="text-xs text-muted-foreground">{item.variantName}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs font-mono text-muted-foreground">{sku}</td>
                        <td className="px-3 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${ownerClass}`}>{ownerLabel}</span>
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground">{warehouse}</td>
                        <td className="px-3 py-3 text-center font-semibold">{item.quantity}</td>
                        <td className="px-3 py-3 text-right text-sm">৳{item.price.toLocaleString()}</td>
                        <td className="px-3 py-3 text-right font-semibold text-sm">৳{item.total.toLocaleString()}</td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Shipments */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Truck className="w-4 h-4 text-primary" /> Shipments
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">{shipments.length} Shipment{shipments.length !== 1 ? 's' : ''} created for this Order</p>
                </div>
                <Button size="sm" className="bg-[#1a3c2b] hover:bg-[#1a3c2b]/90 text-white" onClick={() => {
                  setCreateShipForm({ ...defaultShipForm(), selectedItems: order.items.map((_, i) => i) });
                  setShipFulfillmentSource('Sholok Warehouse #01'); setShipType('Sholok Fulfillment');
                  setShipWeight(''); setShipPackages('1');
                  setCreateShipOpen(true);
                }}>
                  + Create Shipment
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 pb-1">
              {shipments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">No shipments created yet.</p>
              ) : (
                <div className="space-y-4 px-4 pb-4">
                  {shipments.map((ship, idx) => {
                    const isVendorType = ship.type.includes('Vendor');
                    const typeCls = isVendorType
                      ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300'
                      : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300';
                    const statusCls = shipmentStatusColor[ship.status] || 'bg-muted text-muted-foreground';
                    const isDelivered = ship.status === 'Delivered';
                    const dotColor = isDelivered ? 'bg-green-500' : ship.status === 'In Transit' ? 'bg-purple-500' : ship.status === 'Preparing' ? 'bg-blue-500' : 'bg-yellow-500';
                    return (
                      <div key={idx} className="border border-border rounded-xl overflow-hidden bg-card">
                        {/* Header */}
                        <div className="flex justify-between items-center px-4 py-3 border-b border-border">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm">{ship.id}</span>
                            <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${typeCls}`}>{ship.type}</span>
                          </div>
                          <span className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusCls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                            {ship.status}
                          </span>
                        </div>
                        {/* Row 1: Warehouse, Weight, Packages, Delivery Charge */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 px-4 py-3 border-b border-border text-xs">
                          <div>
                            <span className="text-muted-foreground block mb-0.5">{isVendorType ? 'Vendor' : 'Warehouse'}</span>
                            <span className="font-medium">{ship.warehouse || (isVendorType ? 'Vendor' : 'Sholok Warehouse #01')}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block mb-0.5">Weight</span>
                            <span className="font-medium">{ship.weight || '—'}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block mb-0.5">Packages</span>
                            <span className="font-medium">{ship.packages || '—'}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block mb-0.5">Delivery Charge</span>
                            <span className="font-medium">{ship.deliveryCharge ? `৳${ship.deliveryCharge}` : '—'}</span>
                          </div>
                        </div>
                        {/* Row 2: Courier, Tracking, Dispatch Date, ETA */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 px-4 py-3 border-b border-border text-xs">
                          <div>
                            <span className="text-muted-foreground block mb-0.5">Courier</span>
                            <span className="font-medium">{ship.courier}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block mb-0.5">Tracking</span>
                            <span className="font-mono font-medium">{ship.trackingNumber}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block mb-0.5">Dispatch Date</span>
                            <span className="font-medium">{ship.dispatchDate}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block mb-0.5">ETA</span>
                            <span className="font-medium">{ship.eta}</span>
                          </div>
                        </div>
                        {/* Products in this shipment */}
                        {ship.products.length > 0 && (
                          <div className="px-4 py-3 border-b border-border">
                            <p className="text-[10px] font-bold text-muted-foreground tracking-widest uppercase mb-2">Products in this Shipment</p>
                            <div className="space-y-1.5">
                              {ship.products.map((p, pi) => (
                                <div key={pi} className="flex items-center justify-between text-xs">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-medium">{p.name}</span>
                                    <ExternalLink className="w-3 h-3 text-muted-foreground" />
                                  </div>
                                  <span className="text-muted-foreground">Qty: {p.qty}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {/* Footer: destination + action buttons */}
                        <div className="flex items-center justify-between px-4 py-3 flex-wrap gap-2">
                          <span className="text-xs text-muted-foreground">
                            {isDelivered ? 'Delivered to:' : 'Destination:'}{' '}
                            <strong className="text-foreground">{ship.destination}</strong>
                          </span>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" className="text-xs h-7 px-3" onClick={() => { setActiveShipIdx(idx); setViewShipOpen(true); }}>View Details</Button>
                            <Button size="sm" variant="outline" className="text-xs h-7 px-3" onClick={() => {
                              setActiveShipIdx(idx);
                              setShipStatusVal(ship.status);
                              setShipNotifyMode('notify');
                              setShipNotifyEmail(true); setShipNotifySms(true); setShipNotifyPush(false);
                              setShipStatusNote(`Your shipment #${ship.id} status has been updated.`);
                              setShipStatusOpen(true);
                            }}>Change Status</Button>
                            <Button size="sm" variant="outline" className="text-xs h-7 px-3" onClick={() => {
                              setActiveShipIdx(idx);
                              setEditShipForm({
                                courierName: ship.courier === '—' ? '' : ship.courier,
                                trackingNumber: ship.trackingNumber === '—' ? '' : ship.trackingNumber,
                                dispatchDate: (ship as any).rawDispatchDate || '',
                                estimatedDeliveryDate: (ship as any).rawEta || '',
                                deliveryCharge: ship.deliveryCharge ? String(ship.deliveryCharge) : '',
                                notes: (ship as any).notes || '',
                              });
                              setEditShipOpen(true);
                            }}>Edit</Button>
                            <Button size="sm" variant="outline" className="text-xs h-7 px-3" onClick={() => { setActiveShipIdx(idx); setTrackShipOpen(true); }}>Tracking</Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Order Timeline */}
          {(() => {
            // Timeline = the order's creation + EVERY recorded status change (oldest -> newest), shown newest first.
            // History is only ever appended to; earlier events must never disappear when the status changes.
            const hist = (order.statusHistory || []).map((h: any) => ({
              status: h.status as string,
              title: h.status.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
              note: h.note || '',
              date: h.date || h.updatedAt || order.createdAt,
            }));
            const hasCreatedRow = hist.length > 0 && hist[0].status === 'pending';
            const chronological: { title: string; note: string; date: string }[] = [];
            if (hasCreatedRow) {
              const first = hist.shift()!;
              chronological.push({ title: 'Order Created', note: first.note && first.note !== 'Order placed' ? first.note : 'Customer placed the order.', date: first.date });
            } else {
              chronological.push({ title: 'Order Created', note: 'Customer placed the order.', date: order.createdAt });
              if (hist.length === 0 && order.status !== 'pending') {
                chronological.push({ title: 'Order Confirmed', note: 'Order was confirmed by the system.', date: order.createdAt });
              }
            }
            hist.forEach(h => chronological.push({ title: h.title, note: h.note, date: h.date }));
            const shipEvents: { title: string; note: string; date: string }[] = [];
            shipments.filter(s => s.status === 'Delivered').forEach(s => {
              shipEvents.push({ title: `${s.id} Delivered`, note: `${s.type} shipment successfully delivered.`, date: order.deliveredAt || order.updatedAt || order.createdAt });
            });
            if (shipments.length > 0 && hist.length === 0) {
              shipEvents.push({ title: `${shipments.length} Shipment${shipments.length !== 1 ? 's' : ''} Created`, note: 'Order products were divided into shipments based on fulfillment source.', date: order.createdAt });
            }
            const allEvents = (order.statusHistory || []).length === 0 ? [...shipEvents, ...chronological.reverse()] : chronological.reverse();
            return (
              <Card className="glass-card border-border">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" /> Order Timeline
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Complete order activity history — newest activity appears first</p>
                </CardHeader>
                <CardContent>
                  <div className="relative">
                    <div className="absolute left-3.5 top-0 bottom-0 w-px bg-border" />
                    <div className="space-y-4">
                      {allEvents.map((h, i) => (
                        <div key={i} className="flex gap-4 relative">
                          <div className="w-7 h-7 rounded-full bg-green-100 dark:bg-green-900/30 border-2 border-green-500 flex items-center justify-center flex-shrink-0 z-10">
                            <CheckCircle className="w-3.5 h-3.5 text-green-600" />
                          </div>
                          <div className="pt-0.5 flex-1">
                            <p className="font-semibold text-sm">{h.title}</p>
                            {h.note && <p className="text-xs text-green-600 dark:text-green-400">{h.note}</p>}
                            <p className="text-xs text-muted-foreground mt-0.5">{fmtDateTime(h.date)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          {/* Order Notes */}
          <Card className="glass-card border-border" id="orderNotesSection">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-primary" /> Order Notes
              </CardTitle>
              <p className="text-xs text-muted-foreground">Visible only to Admin</p>
            </CardHeader>
            <CardContent className="space-y-3">
              {order.notes && noteText !== order.notes && (
                <div className="p-3 rounded-lg bg-muted/40 text-sm">
                  <p className="whitespace-pre-wrap">{order.notes}</p>
                </div>
              )}
              <textarea
                id="orderNoteTA"
                value={noteText}
                onChange={e => setNoteText(e.target.value)}
                placeholder="Write an order note..."
                rows={4}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setNoteText('')}>Clear</Button>
                <Button
                  size="sm"
                  className="bg-[#1a3c2b] hover:bg-[#1a3c2b]/90 text-white"
                  onClick={handleSaveNote}
                  disabled={noteSaving}
                >
                  {noteSaving ? 'Saving…' : 'Add order Note'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Delivery Address Change Notification History */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-sm font-semibold">Delivery Address Change Notification History</CardTitle>
                  <p className="text-xs text-muted-foreground mt-1">Delivery address change notifications sent to the customer</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800 font-semibold flex-shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500" /> 0 of 0 Records
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <span className="text-xs text-muted-foreground">Type, channel, message, status and date/time</span>
                <div className="sm:ml-auto">
                  <input
                    type="text"
                    placeholder="Search history..."
                    className="px-3 py-1.5 text-xs border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 w-40"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <select className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background">
                  <option>All channels</option>
                  <option>Email</option>
                  <option>SMS</option>
                  <option>Push</option>
                </select>
                <select className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background">
                  <option>All statuses</option>
                  <option>Sent</option>
                  <option>Failed</option>
                  <option>Pending</option>
                </select>
                <select className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background">
                  <option>Newest first</option>
                  <option>Oldest first</option>
                </select>
                <Button size="sm" variant="outline" className="text-xs h-7">Reset</Button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40">
                    <tr>
                      {['Notification Type','Channel','Message','Status','Date & Time'].map(h => (
                        <th key={h} className="text-left px-3 py-2.5 font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-muted-foreground">No notification history found.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ── Right column ─────────────────────────────────────────────────── */}
        <div className="space-y-5">

          {/* Order Summary */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>৳{(order.subtotal || 0).toLocaleString()}</span>
              </div>
              {(order.deliveryCharge ?? order.shipping) > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Delivery Charge</span>
                  <span>৳{(order.deliveryCharge ?? order.shipping).toLocaleString()}</span>
                </div>
              )}
              {order.tax > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tax</span>
                  <span>৳{order.tax.toLocaleString()}</span>
                </div>
              )}
              {order.discount > 0 && (
                <div className="flex justify-between text-green-600 dark:text-green-400">
                  <span>Discount</span>
                  <span>-৳{order.discount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-base pt-2 border-t border-border">
                <span>Grand Total</span>
                <span className="text-primary">৳{order.total.toLocaleString()}</span>
              </div>
            </CardContent>
          </Card>

          {/* Payment Information */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-primary" /> Payment Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Method</span>
                <span className="font-medium capitalize">{order.paymentMethod?.replace(/_/g, ' ') || '—'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Status</span>
                <Badge className={`${pCfg.className} border-0 text-xs`}>{pCfg.label}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Grand Total</span>
                <span className="font-semibold">৳{order.total.toLocaleString()}</span>
              </div>
              {order.paymentStatus === 'paid' && (
                <div className="p-2 rounded-lg bg-green-50 dark:bg-green-900/20 text-xs text-green-700 dark:text-green-300 font-medium">
                  ✓ Payment received in full
                </div>
              )}
              {order.paymentStatus === 'pending' && order.paymentMethod?.toLowerCase().includes('cod') && (
                <div className="p-2 rounded-lg bg-yellow-50 dark:bg-yellow-900/20 text-xs text-yellow-700 dark:text-yellow-300">
                  Cash on Delivery: Payment remains <strong>Pending</strong> until delivery is completed.
                </div>
              )}
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Paid Amount</span>
                <span>৳{order.paymentStatus === 'paid' ? order.total.toLocaleString() : '0'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Due Amount</span>
                <span>৳{order.paymentStatus === 'paid' ? '0' : order.total.toLocaleString()}</span>
              </div>
              <Button size="sm" variant="outline" className="w-full mt-1" onClick={openPayModal}>
                <CreditCard className="w-3.5 h-3.5 mr-1.5" /> Update Payment Status
              </Button>
            </CardContent>
          </Card>

          {/* Fulfillment */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Package className="w-4 h-4 text-primary" /> Fulfillment
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-2">
              {(() => {
                const hasVendor = order.items.some(it => (it as any).vendorId || (it as any).ownership === 'vendor');
                const hasSholok = order.items.some(it => !(it as any).vendorId && (it as any).ownership !== 'vendor');
                const fulfillLabel = hasVendor && hasSholok ? 'Mixed Fulfillment' : hasVendor ? 'Vendor Fulfillment' : 'Sholok Fulfillment';
                return (
                  <Badge className={`text-xs mb-1 ${hasVendor && hasSholok ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' : hasVendor ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'}`}>
                    {fulfillLabel}
                  </Badge>
                );
              })()}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sholok</span>
                <span className="text-xs">Sholok Warehouse #01</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Items</span>
                <span>{order.items.length} item{order.items.length !== 1 ? 's' : ''}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Shipments</span>
                <span>{shipments.length}</span>
              </div>
              {order.deliveredAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Delivered</span>
                  <span>{fmtDate(order.deliveredAt)}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tracking Summary */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Truck className="w-4 h-4 text-primary" /> Tracking Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-3">
              {[
                { label: 'Delivered', status: 'Delivered' },
                { label: 'In Transit', status: 'In Transit' },
                { label: 'Preparing', status: 'Preparing' },
                { label: 'Pending', status: 'Pending' },
              ].map(({ label, status }) => {
                const count = shipments.filter(s => s.status === status).length;
                if (count === 0) return null;
                return (
                  <div key={status} className="flex justify-between items-center">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-bold text-sm">{count} Shipment{count !== 1 ? 's' : ''}</span>
                  </div>
                );
              })}
              {shipments.length === 0 && <p className="text-xs text-muted-foreground">No shipments yet.</p>}
            </CardContent>
          </Card>

          {/* Return & Refund */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-muted-foreground" /> Return &amp; Refund
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Return Status</span>
                <span className="font-bold">
                  {order.status === 'refunded' ? 'Refunded' : order.status === 'cancelled' ? 'Cancelled' : 'None'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Refund Amount</span>
                <span className="font-bold">৳{order.status === 'refunded' ? order.total.toLocaleString() : '0'}</span>
              </div>
              {order.cancellationReason && (
                <div>
                  <span className="text-muted-foreground block mb-1 text-xs">Reason</span>
                  <p className="text-xs bg-muted/40 p-2 rounded-lg">{order.cancellationReason}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Order Documents */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" /> Order Documents
              </CardTitle>
              <p className="text-xs text-muted-foreground">Shipment-level packing slips and shipping labels, order invoices, and payment records for the customer and each fulfillment party.</p>
              <div className="mt-2">
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                  {shipments.length} Shipment{shipments.length !== 1 ? 's' : ''} · {shipments.length + 1} Payment Records
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { label: 'Packing Slips', sub: `${shipments.length || 1} Packing Slips — 1 per Shipment`, emoji: '📦', view: openPackingSlip, print: openPackingSlip },
                { label: 'Shipping Labels', sub: `${shipments.length || 1} Shipping Labels — 1 per Shipment`, emoji: '🏷️', view: openShippingLabel, print: openShippingLabel },
                { label: 'Order Invoices', sub: `${shipments.length || 1} Invoices`, emoji: '📄', view: () => setInvoiceModalOpen(true), print: openInvoice },
                { label: 'Payment Records', sub: `1 customer payment record + ${shipments.length} fulfillment records`, emoji: '💳', view: openInvoice, print: openInvoice },
              ].map((doc, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/20 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-base flex-shrink-0">{doc.emoji}</span>
                    <div className="min-w-0">
                      <p className="font-medium text-sm">{doc.label}</p>
                      <p className="text-xs text-muted-foreground truncate">{doc.sub}</p>
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0 ml-2">
                    <button onClick={doc.view} className="p-1.5 rounded hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors" title="View">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={doc.print} className="p-1.5 rounded hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors" title="Print">
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                <strong>Document guide:</strong> Each shipment has its own packing slip and shipping label, and each fulfillment group has its own invoice. Payment Records include 1 customer-level record and 1 record for each of the fulfillment parties.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Change Order Status Modal ────────────────────────────────────────── */}
      <Dialog open={statusModalOpen} onOpenChange={setStatusModalOpen}>
        <DialogContent className="max-w-md p-0 overflow-hidden gap-0 [&>button]:hidden">
          <DialogTitle className="sr-only">Change Order Status</DialogTitle>
          {/* Custom header */}
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
              <ArrowUpDown className="w-4 h-4 text-foreground" />
            </div>
            <div>
              <h2 className="font-semibold text-base">Change Order Status</h2>
              <p className="text-xs text-muted-foreground">Order #{order.orderNumber}</p>
            </div>
            <button onClick={() => setStatusModalOpen(false)} className="ml-auto p-1 rounded hover:bg-muted transition-colors">
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
          <div className="p-5 space-y-4 text-sm">
            {/* Notification alert */}
            <div className="flex items-start gap-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg px-3 py-2.5">
              <Bell className="w-4 h-4 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-xs text-yellow-800 dark:text-yellow-300">Customer Notification</p>
                <p className="text-xs text-yellow-700 dark:text-yellow-400 mt-0.5">Changing the order status can notify the customer immediately.</p>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1.5">New Order Status</label>
              <select
                value={pendingStatus}
                onChange={e => setPendingStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm"
              >
                {ALL_ORDER_STATUSES.map(s => (
                  <option key={s} value={s}>{statusConfig[s]?.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-2">Notify Customer</label>
              <div className="grid grid-cols-3 gap-2">
                {([['Email', statusNotifyEmail, setStatusNotifyEmail],
                   ['SMS', statusNotifySms, setStatusNotifySms],
                   ['Push', statusNotifyPush, setStatusNotifyPush]] as const).map(([label, val, setter]) => (
                  <label key={label} className="flex items-center gap-2.5 px-3 py-2.5 border border-border rounded-lg cursor-pointer hover:bg-muted/30 transition-colors">
                    <span className={`w-4 h-4 rounded flex-shrink-0 flex items-center justify-center border-2 transition-colors ${val ? 'bg-green-500 border-green-500' : 'border-muted-foreground bg-background'}`}>
                      {val && <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 12 10" fill="none"><path d="M1 5l3.5 3.5L11 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                    </span>
                    <input type="checkbox" checked={val} onChange={e => (setter as any)(e.target.checked)} className="hidden" />
                    <span className="text-sm font-medium">{label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Customer Message</label>
              <textarea
                className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background resize-none h-20 focus:outline-none focus:ring-2 focus:ring-primary/30"
                value={statusNote} onChange={e => setStatusNote(e.target.value)}
              />
            </div>
          </div>
          {/* Footer */}
          <div className="border-t border-border">
            <div className="px-5 py-2 bg-muted/30 text-xs">
              Current status: <span className="font-semibold text-primary">{sCfg.label}</span>
              <span className="mx-1.5 text-muted-foreground">→</span>
              New status: <span className="font-semibold text-primary">{statusConfig[pendingStatus]?.label || pendingStatus}</span>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3">
              <Button variant="outline" onClick={() => {
                setPendingStatus(order.status);
                setStatusNote(`Your Sholok order #${order.orderNumber} status has been updated.`);
                setStatusNotifyEmail(true); setStatusNotifySms(true); setStatusNotifyPush(true);
              }}>Reset</Button>
              <Button variant="outline" onClick={() => setStatusModalOpen(false)}>Cancel</Button>
              <Button
                className="bg-[#1a3c2b] hover:bg-[#1a3c2b]/90 text-white"
                onClick={() => handleUpdateStatus(pendingStatus)}
              >
                Save &amp; Notify Customer
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Payment Status Modal ─────────────────────────────────────────────── */}
      <Dialog open={payModalOpen} onOpenChange={setPayModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Update Payment Status</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Payment Status</label>
              <select className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-foreground text-sm"
                value={pendingPayStatus} onChange={e => setPendingPayStatus(e.target.value)}>
                {ALL_PAYMENT_STATUSES.map(s => <option key={s} value={s}>{paymentStatusConfig[s]?.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Payment Method</label>
              <select className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-foreground text-sm"
                value={payMethod} onChange={e => setPayMethod(e.target.value)}>
                {['Cash on Delivery','bKash','Nagad','Rocket','Bank Transfer','Credit/Debit Card'].map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Transaction / Reference ID</label>
              <Input placeholder="e.g. TXN-12345" value={payReference} onChange={e => setPayReference(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Amount (৳)</label>
              <Input type="number" value={payAmount} onChange={e => setPayAmount(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Note / Reason</label>
              <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background resize-none h-14 focus:outline-none focus:ring-2 focus:ring-primary/30"
                placeholder="Reason for manual payment status update…"
                value={payNote} onChange={e => setPayNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSavePayModal} disabled={payModalSaving}>
              {payModalSaving ? 'Saving…' : 'Update Payment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit Delivery Address Modal ────────────────────────────────────── */}
      <Dialog open={editAddrOpen} onOpenChange={setEditAddrOpen}>
        <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto p-0 gap-0 [&>button]:hidden">
          <DialogTitle className="sr-only">Change Delivery Address</DialogTitle>
          {/* Custom header */}
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border flex-shrink-0">
            <div className="w-9 h-9 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
              <MapPin className="w-4 h-4 text-red-600" />
            </div>
            <div>
              <h2 className="font-semibold text-base">Change Delivery Address</h2>
              <p className="text-xs text-muted-foreground">Order #{order.orderNumber}</p>
            </div>
            <button onClick={() => setEditAddrOpen(false)} className="ml-auto p-1 rounded hover:bg-muted transition-colors">
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
          <div className="p-5 space-y-4 text-sm">
            {/* Info box */}
            <div className="rounded-lg bg-muted/50 border border-border px-3 py-2.5 text-xs text-muted-foreground">
              Admin can update the delivery destination below. After saving the new address, the Customer Notification composer will open so the Customer can be informed via Email, SMS and/or Push Notification.
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Recipient Name</label>
                <Input value={addrName} onChange={e => setAddrName(e.target.value)} placeholder="Full name" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Mobile Number</label>
                <Input value={addrPhone} onChange={e => setAddrPhone(e.target.value)} placeholder="+880 1XXXXXXXXX" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Division / Region</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={addrDivision}
                  onChange={e => { setAddrDivision(e.target.value); setAddrDistrict(''); setAddrArea(''); }}>
                  <option value="">Select…</option>
                  {BD_DIVISIONS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">City / District</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={addrDistrict} disabled={!addrDivision}
                  onChange={e => { setAddrDistrict(e.target.value); setAddrArea(''); }}>
                  <option value="">Select…</option>
                  {getDistricts(addrDivision).map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Area</label>
              <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                value={addrArea} disabled={!addrDistrict}
                onChange={e => setAddrArea(e.target.value)}>
                <option value="">Select…</option>
                {getAreas(addrDivision, addrDistrict).map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Address</label>
              <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background resize-none h-16 focus:outline-none focus:ring-2 focus:ring-primary/30"
                placeholder="House #, Road #, Area details"
                value={addrStreet} onChange={e => setAddrStreet(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-2">Select a label for effective delivery</label>
              <div className="grid grid-cols-2 gap-2">
                {(['OFFICE','HOME'] as const).map(t => (
                  <label key={t} className={`flex items-center gap-2 px-4 py-2.5 border rounded-lg cursor-pointer transition-colors ${addrType === t ? 'border-primary/50 bg-primary/5' : 'border-border'}`}>
                    <input type="radio" name="addrTypeOD" checked={addrType === t} onChange={() => setAddrType(t)} className="accent-primary" />
                    <span className="text-sm font-medium">{t}</span>
                  </label>
                ))}
              </div>
            </div>
            {/* Two-column address preview */}
            <div className="flex items-stretch gap-2">
              <div className="flex-1 rounded-lg border-2 border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/10 p-3 text-xs space-y-0.5">
                <p className="text-[10px] font-bold text-red-600 dark:text-red-400 uppercase tracking-wider mb-1.5">Current Address</p>
                <p><span className="text-muted-foreground">Recipient:</span> {addr?.name || customerName()}</p>
                <p><span className="text-muted-foreground">Mobile:</span> {addr?.phone || '—'}</p>
                {addr?.street && <p>{addr.street}</p>}
                {(addr as any)?.area && <p><span className="text-muted-foreground">Area:</span> {(addr as any).area}</p>}
                <p><span className="text-muted-foreground">City / District:</span> {addr?.city || '—'}</p>
                <p><span className="text-muted-foreground">Division:</span> {addr?.state || '—'}</p>
                <p><span className="text-muted-foreground">Label:</span> {(addr as any)?.addressType || 'HOME'}</p>
              </div>
              <div className="flex items-center flex-shrink-0">
                <div className="w-7 h-7 rounded-full bg-green-500 flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5 text-white" />
                </div>
              </div>
              <div className="flex-1 rounded-lg border-2 border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/10 p-3 text-xs space-y-0.5">
                <p className="text-[10px] font-bold text-green-600 dark:text-green-400 uppercase tracking-wider mb-1.5">New Address</p>
                <p><span className="text-muted-foreground">Recipient:</span> {addrName || addr?.name || customerName()}</p>
                <p><span className="text-muted-foreground">Mobile:</span> {addrPhone || addr?.phone || '—'}</p>
                {addrStreet && <p>{addrStreet}</p>}
                {addrArea && <p><span className="text-muted-foreground">Area:</span> {addrArea}</p>}
                <p><span className="text-muted-foreground">City / District:</span> {addrDistrict || addr?.city || '—'}</p>
                <p><span className="text-muted-foreground">Division:</span> {addrDivision || addr?.state || '—'}</p>
                <p><span className="text-muted-foreground">Label:</span> {addrType}</p>
              </div>
            </div>
          </div>
          <div className="border-t border-border flex justify-end gap-2 px-5 py-3">
            <Button variant="outline" onClick={() => openEditAddr()}>Reset</Button>
            <Button variant="outline" onClick={() => setEditAddrOpen(false)}>Cancel</Button>
            <Button
              className="bg-[#1a3c2b] hover:bg-[#1a3c2b]/90 text-white"
              onClick={handleSaveAddressEnhanced}
              disabled={editAddrSaving || !addrName.trim() || !addrPhone.trim()}
            >
              {editAddrSaving ? 'Saving…' : 'Save Address & Notify'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Create Shipment Modal ──────────────────────────────────────────── */}
      <Dialog open={createShipOpen} onOpenChange={setCreateShipOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Create Shipment
              <span className="text-xs text-muted-foreground font-normal">Order #{order.orderNumber}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            {/* Products first */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-muted-foreground">Select Products</label>
                <span className={`text-xs font-bold ${createShipForm.selectedItems.length > 0 ? 'text-green-600' : 'text-muted-foreground'}`}>
                  {createShipForm.selectedItems.length} Selected
                </span>
              </div>
              <div className="border border-border rounded-lg divide-y divide-border overflow-hidden">
                {order.items.map((item, idx) => {
                  const ex = item as any;
                  const sku = ex.sku || ex.productId?.sku || '—';
                  const wh = ex.warehouse || ex.fulfillmentSource || (ex.vendorId ? (ex.vendorName || 'Vendor') : 'Sholok Warehouse #01');
                  const isChecked = createShipForm.selectedItems.includes(idx);
                  return (
                    <label key={idx} className={`flex items-start gap-3 px-3 py-2.5 cursor-pointer transition-colors ${isChecked ? 'bg-green-50 dark:bg-green-900/10' : 'hover:bg-muted/30'}`}>
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleShipItem(idx)}
                        className="mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-xs leading-tight">{item.productName}{item.variantName ? ` — ${item.variantName}` : ''}</p>
                        <p className="text-muted-foreground text-xs mt-0.5">SKU: {sku} · Qty: {item.quantity} · {wh}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Fulfillment Source</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={shipFulfillmentSource} onChange={e => setShipFulfillmentSource(e.target.value)}>
                  {FULFILLMENT_SOURCES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Shipment Type</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={shipType} onChange={e => setShipType(e.target.value)}>
                  {SHIPMENT_TYPES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Shipment Weight</label>
                <Input type="number" placeholder="e.g. 5.5" value={shipWeight} onChange={e => setShipWeight(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Number of Packages</label>
                <Input type="number" min="1" value={shipPackages} onChange={e => setShipPackages(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Delivery Date</label>
                <Input type="date" value={createShipForm.dispatchDate} onChange={e => setCreateShipForm(f => ({ ...f, dispatchDate: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Courier / Delivery Partner</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={createShipForm.courierName}
                  onChange={e => setCreateShipForm(f => ({ ...f, courierName: e.target.value }))}>
                  <option value="">Select Courier</option>
                  {COURIERS.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Tracking Number</label>
              <Input
                value={createShipForm.trackingNumber}
                onChange={e => setCreateShipForm(f => ({ ...f, trackingNumber: e.target.value }))}
                placeholder="Enter tracking number"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Delivery Instructions</label>
              <Input value={createShipForm.notes} onChange={e => setCreateShipForm(f => ({ ...f, notes: e.target.value }))} placeholder="Optional delivery instructions" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => {
              setCreateShipForm({ ...defaultShipForm(), selectedItems: order.items.map((_, i) => i) });
              setShipWeight(''); setShipPackages('1');
            }}>Reset</Button>
            <Button variant="outline" onClick={() => setCreateShipOpen(false)}>Cancel</Button>
            <Button
              className="bg-[#1a3c2b] hover:bg-[#1a3c2b]/90 text-white"
              onClick={handleCreateShipment}
              disabled={createShipLoading || !createShipForm.courierName.trim() || createShipForm.selectedItems.length === 0}
            >
              {createShipLoading ? 'Creating…' : 'Create Shipment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Customer Information Modal ──────────────────────────────────────── */}
      <Dialog open={customerInfoOpen} onOpenChange={setCustomerInfoOpen}>
        <DialogContent className="max-w-xl p-0 gap-0 [&>button]:hidden">
          <DialogTitle className="sr-only">Customer Information</DialogTitle>
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-semibold text-base">Customer — {customerName()}</h2>
              <p className="text-xs text-primary">Order #{order.orderNumber}</p>
            </div>
            <button onClick={() => setCustomerInfoOpen(false)} className="ml-auto p-1 rounded hover:bg-muted transition-colors">
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
          <div className="p-5 grid grid-cols-2 gap-5 text-sm">
            {/* Left: Customer Info */}
            <div>
              <p className="font-semibold text-sm mb-3">Customer Information</p>
              <div className="space-y-2.5">
                {[
                  { label: 'Name', value: customerName() },
                  { label: 'Customer ID', value: (typeof order.customerId === 'object' && order.customerId ? (order.customerId as any)._id : order.customerId) || 'CUS-000000' },
                  { label: 'Mobile', value: (typeof order.customerId === 'object' ? (order.customerId as any)?.phone : null) || addr?.phone || '—' },
                  { label: 'Email', value: (typeof order.customerId === 'object' ? (order.customerId as any)?.email : null) || 'customer@example.com' },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between items-baseline border-b border-border pb-2">
                    <span className="text-muted-foreground text-xs">{label}</span>
                    <span className="font-medium text-xs text-right max-w-[55%] break-all">{value}</span>
                  </div>
                ))}
              </div>
            </div>
            {/* Right: Delivery & Order */}
            <div>
              <p className="font-semibold text-sm mb-3">Delivery &amp; Order</p>
              <div className="space-y-2.5">
                {[
                  { label: 'Recipient', value: addr?.name || customerName() },
                  { label: 'Address', value: customerDetailsLines(addr as any).filter(l => ['address','location','division','landmark'].includes(l.key)).map(l => l.text).join('\n') || '—' },
                  { label: 'Current Order', value: `#${order.orderNumber}` },
                  { label: 'Order Status', value: sCfg.label },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between items-baseline border-b border-border pb-2 gap-2">
                    <span className="text-muted-foreground text-xs flex-shrink-0">{label}</span>
                    <span className="font-medium text-xs text-right whitespace-pre-line">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="border-t border-border flex justify-end gap-2 px-5 py-3">
            <Button variant="outline" onClick={() => setCustomerInfoOpen(false)}>Close</Button>
            <Button className="bg-blue-600 hover:bg-blue-700 text-white" onClick={openInvoice}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> Print
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Invoice Modal ──────────────────────────────────────────────────────── */}
      <Dialog open={invoiceModalOpen} onOpenChange={setInvoiceModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0 gap-0 [&>button]:hidden">
          <DialogTitle className="sr-only">Invoice</DialogTitle>
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border flex-shrink-0">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-semibold text-base">Invoice — #{order.orderNumber}</h2>
              <p className="text-xs text-muted-foreground">Order #{order.orderNumber}</p>
            </div>
            <button onClick={() => setInvoiceModalOpen(false)} className="ml-auto p-1 rounded hover:bg-muted transition-colors">
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
          <div className="p-6">
            <div className="border border-border rounded-xl p-6 bg-white dark:bg-card text-sm">
              {/* Invoice header */}
              <div className="flex justify-between items-start border-b border-border pb-5 mb-5">
                <div className="text-2xl font-black tracking-widest text-primary">SHOLOK</div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-foreground">INVOICE</p>
                  <p className="text-orange-500 font-semibold text-sm mt-1">Order #{order.orderNumber}</p>
                </div>
              </div>
              {/* Customer + Invoice details */}
              <div className="grid grid-cols-2 gap-6 mb-6">
                <div className="border border-border rounded-lg p-3">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Customer Details</p>
                  <CustomerDetailsBlock address={addr} fallbackName={customerName()} className="space-y-0.5" textClassName="text-xs" />
                </div>
                <div className="border border-border rounded-lg p-3">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Invoice Details</p>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between"><span className="text-muted-foreground">Order ID:</span><span className="font-semibold">{order.orderNumber}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Order Date:</span><span>{fmtDateTime(order.createdAt)}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Payment Method:</span><span>{order.paymentMethod?.replace(/_/g, ' ') || 'Cash on Delivery'}</span></div>
                    <div className="flex justify-between items-center"><span className="text-muted-foreground">Payment Status:</span>
                      <span className={`text-xs px-2 py-0.5 rounded ${pCfg.className}`}>{pCfg.label}</span>
                    </div>
                  </div>
                </div>
              </div>
              {/* Items table */}
              <table className="w-full text-xs mb-5">
                <thead>
                  <tr className="border-b border-border">
                    {['#','Item Description','Variant','Qty','Unit Price','Amount'].map(h => (
                      <th key={h} className={`py-2 font-semibold text-muted-foreground text-[10px] uppercase ${h === '#' ? 'text-left w-6' : h === 'Variant' || h === 'Item Description' ? 'text-left' : 'text-right'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {order.items.map((item, i) => {
                    const ex = item as any;
                    const sku = ex.sku || ex.productId?.sku || '';
                    return (
                      <tr key={i}>
                        <td className="py-2.5 text-muted-foreground">{i + 1}</td>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium">{item.productName}</p>
                          {sku && <p className="text-muted-foreground text-[10px]">SKU: {sku}</p>}
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{item.variantName || '—'}</td>
                        <td className="py-2.5 text-right">{item.quantity}</td>
                        <td className="py-2.5 text-right">৳{item.price.toLocaleString()}</td>
                        <td className="py-2.5 text-right font-semibold text-orange-600">৳{item.total.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {/* T&C + Totals */}
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <DeliveryInstructionsBlock text={deliveryInstructionsOf(addr, order)} className="mb-4" />
                  <p className="font-semibold text-sm mb-2">Terms &amp; Conditions</p>
                  <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                    <li>This is a system-generated invoice.</li>
                    <li>Please retain this invoice for your records.</li>
                    <li>Product return/refund is subject to Sholok's return policy.</li>
                    <li>COD orders must be paid at the time of delivery.</li>
                    <li>Delivery time may vary depending on location.</li>
                  </ul>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>৳{(order.subtotal || 0).toLocaleString()}</span></div>
                  {(order.deliveryCharge ?? order.shipping) > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Delivery Charge</span><span>৳{(order.deliveryCharge ?? order.shipping).toLocaleString()}</span></div>}
                  <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span>৳{(order.discount || 0).toLocaleString()}</span></div>
                  <div className="flex justify-between font-bold text-base pt-2 border-t border-border mt-1">
                    <span>Grand Total</span>
                    <span className="text-orange-600">৳{order.total.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="border-t border-border flex justify-end gap-2 px-5 py-3">
            <Button variant="outline" onClick={() => setInvoiceModalOpen(false)}>Close</Button>
            <Button className="bg-blue-600 hover:bg-blue-700 text-white" onClick={openInvoice}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> Print
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── View Shipment Details Modal ───────────────────────────────────── */}
      <Dialog open={viewShipOpen} onOpenChange={setViewShipOpen}>
        <DialogContent className="max-w-lg p-0 gap-0 [&>button]:hidden">
          <DialogTitle className="sr-only">Shipment Details</DialogTitle>
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-semibold text-base">Shipment Details</h2>
              <p className="text-xs text-muted-foreground">{shipments[activeShipIdx]?.id}</p>
            </div>
            <button onClick={() => setViewShipOpen(false)} className="ml-auto p-1 rounded hover:bg-muted transition-colors">
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
          <div className="p-5 space-y-4 text-sm">
            {shipments[activeShipIdx] && (() => {
              const s = shipments[activeShipIdx];
              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {([
                      { label: 'Shipment #', value: s.id },
                      { label: 'Status', value: s.status },
                      { label: 'Courier', value: s.courier },
                      { label: 'Tracking #', value: s.trackingNumber },
                      { label: 'Dispatch Date', value: s.dispatchDate },
                      { label: 'Est. Delivery', value: s.eta },
                      { label: 'Delivery Charge', value: s.deliveryCharge ? `৳${s.deliveryCharge.toLocaleString()}` : '—' },
                      { label: 'Type', value: s.type },
                    ] as const).map(({ label, value }) => (
                      <div key={label} className="border-b border-border pb-2">
                        <span className="text-muted-foreground block text-[10px] uppercase tracking-wider">{label}</span>
                        <span className="font-medium">{value || '—'}</span>
                      </div>
                    ))}
                  </div>
                  {s.products?.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-2">Products ({s.products.length})</p>
                      <div className="border border-border rounded-lg divide-y divide-border overflow-hidden text-xs">
                        {s.products.map((p, i) => (
                          <div key={i} className="flex justify-between items-center px-3 py-2">
                            <span className="font-medium truncate mr-2">{p.name}</span>
                            <span className="text-muted-foreground flex-shrink-0">Qty: {p.qty}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(s as any).notes && (
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1">Notes</p>
                      <p className="text-xs bg-muted/40 rounded px-3 py-2">{(s as any).notes}</p>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
          <div className="border-t border-border flex justify-end gap-2 px-5 py-3">
            <Button variant="outline" onClick={() => setViewShipOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Shipment Tracking Modal ────────────────────────────────────────── */}
      <Dialog open={trackShipOpen} onOpenChange={setTrackShipOpen}>
        <DialogContent className="max-w-lg p-0 gap-0 [&>button]:hidden">
          <DialogTitle className="sr-only">Shipment Tracking</DialogTitle>
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-semibold text-base">Tracking</h2>
              <p className="text-xs text-muted-foreground">{shipments[activeShipIdx]?.id}</p>
            </div>
            <button onClick={() => setTrackShipOpen(false)} className="ml-auto p-1 rounded hover:bg-muted transition-colors">
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
          <div className="p-5 space-y-4 text-sm">
            {shipments[activeShipIdx] && (() => {
              const s = shipments[activeShipIdx];
              const events: any[] = (s as any).trackingEvents || [];
              return (
                <>
                  <div className="rounded-lg bg-muted/40 border border-border px-4 py-3 text-xs flex flex-col gap-1.5">
                    <div className="flex justify-between"><span className="text-muted-foreground">Courier</span><span className="font-semibold">{s.courier}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Tracking #</span><span className="font-semibold font-mono">{s.trackingNumber}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Status</span><span className="font-semibold">{s.status}</span></div>
                  </div>
                  {events.length > 0 ? (
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-3">Tracking History</p>
                      <div className="relative pl-5">
                        <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />
                        {events.map((ev: any, i: number) => (
                          <div key={i} className="relative mb-4 last:mb-0">
                            <div className="absolute -left-[13px] top-1 w-3 h-3 rounded-full bg-primary border-2 border-background" />
                            <p className="font-semibold text-xs">{(ev.status || '').replace(/_/g, ' ').replace(/\w/g, (c: string) => c.toUpperCase())}</p>
                            {ev.description && <p className="text-xs text-muted-foreground mt-0.5">{ev.description}</p>}
                            {ev.location && <p className="text-xs text-muted-foreground">📍 {ev.location}</p>}
                            <p className="text-[10px] text-muted-foreground mt-0.5">{ev.created_at ? new Date(ev.created_at).toLocaleString('en-BD') : ''}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      <Truck className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <p className="text-sm font-medium">No tracking events yet</p>
                      <p className="text-xs mt-1">Tracking events will appear once the courier updates the shipment status.</p>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
          <div className="border-t border-border flex justify-end gap-2 px-5 py-3">
            <Button variant="outline" onClick={() => setTrackShipOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Edit Shipment Modal ─────────────────────────────────────────────── */}
      <Dialog open={editShipOpen} onOpenChange={setEditShipOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Edit Shipment
              <span className="text-xs text-muted-foreground font-normal">{shipments[activeShipIdx]?.id}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Courier / Delivery Partner</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={editShipForm.courierName}
                  onChange={e => setEditShipForm(f => ({ ...f, courierName: e.target.value }))}>
                  <option value="">Select Courier</option>
                  {COURIERS.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Tracking Number</label>
                <Input value={editShipForm.trackingNumber} onChange={e => setEditShipForm(f => ({ ...f, trackingNumber: e.target.value }))} placeholder="Enter tracking number" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Dispatch Date</label>
                <Input type="date" value={editShipForm.dispatchDate} onChange={e => setEditShipForm(f => ({ ...f, dispatchDate: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Est. Delivery Date</label>
                <Input type="date" value={editShipForm.estimatedDeliveryDate} onChange={e => setEditShipForm(f => ({ ...f, estimatedDeliveryDate: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Delivery Charge (৳)</label>
              <Input type="number" value={editShipForm.deliveryCharge} onChange={e => setEditShipForm(f => ({ ...f, deliveryCharge: e.target.value }))} placeholder="0" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Notes</label>
              <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background resize-none h-16 focus:outline-none focus:ring-2 focus:ring-primary/30"
                placeholder="Delivery notes or instructions"
                value={editShipForm.notes} onChange={e => setEditShipForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditShipOpen(false)}>Cancel</Button>
            <Button
              className="bg-[#1a3c2b] hover:bg-[#1a3c2b]/90 text-white"
              onClick={handleEditShipment}
              disabled={editShipSaving}
            >
              {editShipSaving ? 'Saving…' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Update Shipment Status Modal ───────────────────────────────────── */}
      <Dialog open={shipStatusOpen} onOpenChange={setShipStatusOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Update Shipment Status</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <p className="text-muted-foreground text-xs">Shipment: {shipments[activeShipIdx]?.id} · {shipments[activeShipIdx]?.courier}</p>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1.5">New Status</label>
              <select
                value={shipStatusVal}
                onChange={e => setShipStatusVal(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-foreground text-sm"
              >
                {ALL_SHIPMENT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            {shipments[activeShipIdx] && (
              <div className="rounded-md bg-muted/40 px-3 py-2 text-xs">
                <span className="font-medium">{shipments[activeShipIdx].status}</span>
                <span className="mx-2 text-muted-foreground">→</span>
                <span className="font-medium">{shipStatusVal}</span>
              </div>
            )}
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Notification Mode</label>
              <select className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-foreground text-sm"
                value={shipNotifyMode} onChange={e => setShipNotifyMode(e.target.value as 'notify'|'silent')}>
                <option value="notify">Notify Customer</option>
                <option value="silent">Update Silently</option>
              </select>
            </div>
            {shipNotifyMode === 'notify' && (
              <>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-2">Notify Via</label>
                  <div className="grid grid-cols-3 gap-2">
                    {([['Email', shipNotifyEmail, setShipNotifyEmail],
                       ['SMS', shipNotifySms, setShipNotifySms],
                       ['Push', shipNotifyPush, setShipNotifyPush]] as const).map(([label, val, setter]) => (
                      <label key={label} className="flex items-center gap-2.5 px-3 py-2.5 border border-border rounded-lg cursor-pointer hover:bg-muted/30 transition-colors">
                        <span className={`w-4 h-4 rounded flex-shrink-0 flex items-center justify-center border-2 transition-colors ${val ? 'bg-green-500 border-green-500' : 'border-muted-foreground bg-background'}`}>
                          {val && <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 12 10" fill="none"><path d="M1 5l3.5 3.5L11 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                        </span>
                        <input type="checkbox" checked={val} onChange={e => (setter as any)(e.target.checked)} className="hidden" />
                        <span className="text-sm font-medium">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1">Customer Message</label>
                  <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background resize-none h-14 focus:outline-none focus:ring-2 focus:ring-primary/30"
                    value={shipStatusNote} onChange={e => setShipStatusNote(e.target.value)} />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShipStatusOpen(false)}>Cancel</Button>
            <Button onClick={handleUpdateShipmentStatus} disabled={shipStatusSaving}>
              {shipStatusSaving ? 'Saving…' : 'Update'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
