import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { orderApi, Order } from '@/services/orderService';
import api from '@/lib/axios';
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
  products: { name: string; qty: number }[];
}

// ── Component ────────────────────────────────────────────────────────────────

export default function OrderDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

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
        destination: [shippingAddress?.city, shippingAddress?.state].filter(Boolean).join(', ') || '—',
        products: (r.items || []).length > 0
          ? r.items.map((it: any) => ({ name: it.product_name || it.productName || '—', qty: it.quantity || 1 }))
          : items.map(i => ({ name: i.productName, qty: i.quantity })),
      })));
    } catch {
      setShipments([]);
    }
  };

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
    setAddrArea('');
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

  const handleCreateShipment = async () => {
    if (!order) return;
    if (!createShipForm.courierName.trim()) { toast.error('Courier name is required'); return; }
    setCreateShipLoading(true);
    try {
      const items = createShipForm.selectedItems.map(idx => {
        const it = order.items[idx];
        return { product_id: it.productId || null, product_name: it.productName, quantity: it.quantity, weight_kg: 0.5 };
      });
      await api.post('/shipments', {
        order_id: order._id,
        courier_name: createShipForm.courierName,
        tracking_number: createShipForm.trackingNumber || null,
        dispatch_date: createShipForm.dispatchDate || null,
        estimated_delivery_date: createShipForm.estimatedDeliveryDate || null,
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
    const addrLines = [
      addr?.street,
      addr?.city && `District: ${addr.city}`,
      addr?.state && `Area: ${addr.state}`,
      addr?.zipCode && `Postcode: ${addr.zipCode}`,
    ].filter(Boolean).join('<br>');
    const rows = (shp ? shp.products : order.items.map(i => ({ name: i.productName, qty: i.quantity })))
      .map((p, i) => `<tr><td>${i+1}</td><td>${p.name}</td><td>${p.qty}</td></tr>`)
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
<div><div class="label">Ship To</div>
<p><strong>${addr?.name || (order.customerId as any)?.name || '—'}</strong></p>
<p>${addr?.phone || ''}</p><p>${addrLines}</p></div>
<div><div class="label">Order Details</div>
<p>Order: <strong>#${order.orderNumber}</strong></p>
<p>Date: ${new Date(order.createdAt).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'})}</p>
${shp ? `<p>Courier: <strong>${shp.courier}</strong></p><p>Tracking: <strong>${shp.trackingNumber}</strong></p>` : ''}
</div></div>
<table><thead><tr><th>#</th><th>Product</th><th>Qty</th></tr></thead><tbody>${rows}</tbody></table>
<p style="margin-top:24px;font-size:12px;color:#999;border-top:1px solid #eee;padding-top:12px">Thank you for shopping with Sholok! · support@sholok.com</p>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  const openShippingLabel = () => {
    if (!order) return;
    const shp = shipments[0];
    const addr = order.shippingAddress;
    const toName = addr?.name || (order.customerId as any)?.name || '—';
    const toAddr = [addr?.street, addr?.state, addr?.city].filter(Boolean).join(', ');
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
<p style="margin:0;font-size:16px;font-weight:700">${toName}</p>
<p style="margin:4px 0;font-size:13px">${addr?.phone || ''}</p>
<p style="margin:4px 0;font-size:13px">${toAddr}</p>
${addr?.zipCode ? `<p style="margin:4px 0;font-size:13px">Postcode: ${addr.zipCode}</p>` : ''}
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
              <Button size="sm" variant="outline" onClick={openInvoice}>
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
                setStatusNotifyEmail(true); setStatusNotifySms(true); setStatusNotifyPush(false);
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
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <User className="w-4 h-4 text-primary" /> Customer Information
              </CardTitle>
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
                  <MapPin className="w-4 h-4 text-primary" /> Delivery Address
                </CardTitle>
                <Button size="sm" variant="outline" onClick={openEditAddr}>
                  <Edit className="w-3 h-3 mr-1" /> Edit
                </Button>
              </div>
            </CardHeader>
            <CardContent className="text-sm space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-4 h-4 text-red-500" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Recipient</p>
                  <p className="font-semibold">{addr?.name || customerName()}</p>
                </div>
              </div>
              {addr?.phone && <p className="text-muted-foreground text-xs pl-10 flex items-center gap-1"><Phone className="w-3 h-3" /> {addr.phone}</p>}
              {addr?.street && <p className="text-xs text-muted-foreground pl-10">{addr.street}</p>}
              {(addr as any)?.area && <p className="text-xs text-muted-foreground pl-10">Area: {(addr as any).area}</p>}
              {addr?.city && <p className="text-xs text-muted-foreground pl-10">City / District: {addr.city}</p>}
              {addr?.state && <p className="text-xs text-muted-foreground pl-10">Division: {addr.state}</p>}
              {(addr as any)?.addressType && <p className="text-xs text-muted-foreground pl-10">Label: {(addr as any).addressType}</p>}
              {addr?.zipCode && <p className="text-xs text-muted-foreground pl-10">Postcode: {addr.zipCode}</p>}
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
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Truck className="w-4 h-4 text-primary" /> Shipments ({shipments.length})
                </CardTitle>
                <Button size="sm" onClick={() => {
                  setCreateShipForm({ ...defaultShipForm(), selectedItems: order.items.map((_, i) => i) });
                  setCreateShipOpen(true);
                }}>
                  + New Shipment
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {shipments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">No shipments created yet.</p>
              ) : (
                <div className="space-y-3">
                  {shipments.map((ship, idx) => (
                    <div key={idx} className="border border-border rounded-xl p-4 space-y-3 bg-muted/10">
                      <div className="flex justify-between items-start flex-wrap gap-2">
                        <div>
                          <p className="font-semibold text-sm">{ship.id}</p>
                          <p className="text-xs text-muted-foreground">{ship.type}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${shipmentStatusColor[ship.status] || 'bg-muted text-muted-foreground'}`}>
                            {ship.status}
                          </span>
                          <Button size="sm" variant="outline" onClick={() => {
                            setActiveShipIdx(idx);
                            setShipStatusVal(ship.status);
                            setShipNotifyMode('notify');
                            setShipNotifyEmail(true); setShipNotifySms(true); setShipNotifyPush(false);
                            setShipStatusNote(`Your shipment #${ship.id} status has been updated.`);
                            setShipStatusOpen(true);
                          }}>
                            Update Status
                          </Button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                        <div>
                          <span className="text-muted-foreground block">Courier</span>
                          <span className="font-medium">{ship.courier}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Tracking #</span>
                          <span className="font-medium font-mono">{ship.trackingNumber}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Dispatch</span>
                          <span className="font-medium">{ship.dispatchDate}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">ETA</span>
                          <span className="font-medium">{ship.eta}</span>
                        </div>
                      </div>
                      {ship.products.length > 0 && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">Items:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {ship.products.map((p, pi) => (
                              <span key={pi} className="text-xs bg-muted px-2 py-0.5 rounded-full">
                                {p.name} ×{p.qty}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Order Timeline */}
          {(order.statusHistory || []).length > 0 && (
            <Card className="glass-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary" /> Order Timeline
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="relative">
                  <div className="absolute left-3.5 top-0 bottom-0 w-px bg-border" />
                  <div className="space-y-4">
                    {[...(order.statusHistory || [])].reverse().map((h, i) => (
                      <div key={i} className="flex gap-4 relative">
                        <div className="w-7 h-7 rounded-full bg-primary/10 border-2 border-primary flex items-center justify-center flex-shrink-0 z-10">
                          <CheckCircle className="w-3.5 h-3.5 text-primary" />
                        </div>
                        <div className="pt-0.5 flex-1">
                          <p className="font-semibold text-sm capitalize">{h.status.replace(/_/g, ' ')}</p>
                          {h.note && <p className="text-xs text-muted-foreground">{h.note}</p>}
                          <p className="text-xs text-muted-foreground mt-0.5">{fmtDateTime(h.date)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Order Notes */}
          <Card className="glass-card border-border" id="orderNotesSection">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-primary" /> Order Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {order.notes && (
                <div className="p-3 rounded-lg bg-muted/40 text-sm">
                  <p className="whitespace-pre-wrap">{order.notes}</p>
                </div>
              )}
              <textarea
                id="orderNoteTA"
                value={noteText}
                onChange={e => setNoteText(e.target.value)}
                placeholder="Add an internal note…"
                rows={3}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <Button
                size="sm"
                onClick={handleSaveNote}
                disabled={noteSaving || noteText === (order.notes || '')}
              >
                {noteSaving ? 'Saving…' : 'Save Note'}
              </Button>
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
          {((order as any).trackingNumber || (order as any).courierName) && (
            <Card className="glass-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Truck className="w-4 h-4 text-primary" /> Tracking
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-2">
                {(order as any).courierName && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Courier</span>
                    <span className="font-medium">{(order as any).courierName}</span>
                  </div>
                )}
                {(order as any).trackingNumber && (
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Tracking #</span>
                    <span className="font-mono font-medium text-xs">{(order as any).trackingNumber}</span>
                  </div>
                )}
                {(order as any).estimatedDeliveryDate && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Est. Delivery</span>
                    <span>{fmtDate((order as any).estimatedDeliveryDate)}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Return & Refund */}
          {(order.status === 'cancelled' || order.status === 'refunded') && (
            <Card className="glass-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-destructive" /> Return & Refund
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <span className="font-medium capitalize">{order.status}</span>
                </div>
                {order.cancellationReason && (
                  <div>
                    <span className="text-muted-foreground block mb-1">Reason</span>
                    <p className="text-xs bg-muted/40 p-2 rounded-lg">{order.cancellationReason}</p>
                  </div>
                )}
                {order.cancelledAt && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Date</span>
                    <span>{fmtDate(order.cancelledAt)}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Order Documents */}
          <Card className="glass-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" /> Documents
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { label: 'Order Invoice', action: openInvoice, icon: <FileText className="w-3.5 h-3.5" /> },
                { label: 'Packing Slip', action: openPackingSlip, icon: <Package className="w-3.5 h-3.5" /> },
                { label: 'Shipping Label', action: openShippingLabel, icon: <Truck className="w-3.5 h-3.5" /> },
              ].map((doc, i) => (
                <button
                  key={i}
                  onClick={doc.action}
                  className="w-full flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/40 transition-colors text-sm text-left"
                >
                  <span className="flex items-center gap-2">
                    {doc.icon}
                    {doc.label}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Change Status Modal ──────────────────────────────────────────────── */}
      <Dialog open={statusModalOpen} onOpenChange={setStatusModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Change Order Status</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1.5">New Status</label>
              <select
                value={pendingStatus}
                onChange={e => setPendingStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-foreground text-sm"
              >
                {ALL_ORDER_STATUSES.map(s => (
                  <option key={s} value={s}>{statusConfig[s]?.label}</option>
                ))}
              </select>
            </div>
            <div className="rounded-md bg-muted/40 px-3 py-2 text-xs">
              <span className="font-medium">{sCfg.label}</span>
              <span className="mx-2 text-muted-foreground">→</span>
              <span className="font-medium">{statusConfig[pendingStatus]?.label || pendingStatus}</span>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-2">Notify Customer Via</label>
              <div className="flex gap-4">
                {([['Email', statusNotifyEmail, setStatusNotifyEmail],
                   ['SMS', statusNotifySms, setStatusNotifySms],
                   ['Push', statusNotifyPush, setStatusNotifyPush]] as const).map(([label, val, setter]) => (
                  <label key={label} className="flex items-center gap-1.5 cursor-pointer text-sm">
                    <input type="checkbox" checked={val} onChange={e => (setter as any)(e.target.checked)} className="rounded" />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Customer Message</label>
              <textarea
                className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background resize-none h-16 focus:outline-none focus:ring-2 focus:ring-primary/30"
                value={statusNote} onChange={e => setStatusNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatusModalOpen(false)}>Cancel</Button>
            <Button
              onClick={() => handleUpdateStatus(pendingStatus)}
              disabled={pendingStatus === order.status}
            >
              Update Status
            </Button>
          </DialogFooter>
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
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="w-4 h-4" /> Change Delivery Address
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {/* Current address preview */}
            {addr && (
              <div className="rounded-md bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                <div className="font-semibold mb-0.5">Current Address</div>
                <div>{[addr.name, addr.phone, addr.street, addr.city, addr.state].filter(Boolean).join(' · ')}</div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Recipient Name *</label>
                <Input value={addrName} onChange={e => setAddrName(e.target.value)} placeholder="Full name" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Mobile Number *</label>
                <Input value={addrPhone} onChange={e => setAddrPhone(e.target.value)} placeholder="01XXXXXXXXX" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Division</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={addrDivision}
                  onChange={e => { setAddrDivision(e.target.value); setAddrDistrict(''); setAddrArea(''); }}>
                  <option value="">Select…</option>
                  {BD_DIVISIONS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">District</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={addrDistrict} disabled={!addrDivision}
                  onChange={e => { setAddrDistrict(e.target.value); setAddrArea(''); }}>
                  <option value="">Select…</option>
                  {getDistricts(addrDivision).map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Area / Thana</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={addrArea} disabled={!addrDistrict}
                  onChange={e => setAddrArea(e.target.value)}>
                  <option value="">Select…</option>
                  {getAreas(addrDivision, addrDistrict).map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">House / Flat / Road</label>
              <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background resize-none h-14 focus:outline-none focus:ring-2 focus:ring-primary/30"
                placeholder="House #, Road #, Area details"
                value={addrStreet} onChange={e => setAddrStreet(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Postcode</label>
                <Input value={addrZip} onChange={e => setAddrZip(e.target.value)} placeholder="1216" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Address Type</label>
                <div className="flex gap-4 mt-2">
                  {(['HOME','OFFICE'] as const).map(t => (
                    <label key={t} className="flex items-center gap-1.5 cursor-pointer text-sm">
                      <input type="radio" name="addrTypeOD" checked={addrType === t} onChange={() => setAddrType(t)} />
                      {t}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            {/* New address preview */}
            {(addrDistrict || addrStreet) && (
              <div className="rounded-md bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-3 py-2 text-xs text-green-700 dark:text-green-300">
                <div className="font-semibold mb-0.5">New Address</div>
                <div>{[addrName, addrPhone, addrStreet, addrArea, addrDistrict, addrDivision].filter(Boolean).join(', ')}</div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditAddrOpen(false)}>Cancel</Button>
            <Button
              onClick={handleSaveAddressEnhanced}
              disabled={editAddrSaving || !addrName.trim() || !addrPhone.trim()}
            >
              {editAddrSaving ? 'Saving…' : 'Save Address'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Create Shipment Modal ──────────────────────────────────────────── */}
      <Dialog open={createShipOpen} onOpenChange={setCreateShipOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="w-4 h-4" /> Create Shipment — {order.orderNumber}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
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
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Weight (kg)</label>
                <Input type="number" placeholder="e.g. 1.5" value={shipWeight} onChange={e => setShipWeight(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Packages</label>
                <Input type="number" min="1" value={shipPackages} onChange={e => setShipPackages(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Courier *</label>
                <select className="w-full border border-border rounded-lg px-2 py-2 text-sm bg-background"
                  value={createShipForm.courierName}
                  onChange={e => setCreateShipForm(f => ({ ...f, courierName: e.target.value }))}>
                  <option value="">Select courier…</option>
                  {COURIERS.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Tracking #</label>
                <Input
                  value={createShipForm.trackingNumber}
                  onChange={e => setCreateShipForm(f => ({ ...f, trackingNumber: e.target.value }))}
                  placeholder="Optional tracking ID"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Dispatch Date</label>
                <Input type="date" value={createShipForm.dispatchDate} onChange={e => setCreateShipForm(f => ({ ...f, dispatchDate: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Est. Delivery</label>
                <Input type="date" value={createShipForm.estimatedDeliveryDate} onChange={e => setCreateShipForm(f => ({ ...f, estimatedDeliveryDate: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Items in this Shipment *</label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto border border-border rounded-lg p-2">
                {order.items.map((item, idx) => (
                  <label key={idx} className="flex items-center gap-2 p-2 rounded hover:bg-muted/30 cursor-pointer">
                    <Checkbox
                      checked={createShipForm.selectedItems.includes(idx)}
                      onCheckedChange={() => toggleShipItem(idx)}
                    />
                    <span className="flex-1 text-xs">{item.productName}{item.variantName ? ` — ${item.variantName}` : ''}</span>
                    <span className="text-xs text-muted-foreground font-semibold">×{item.quantity}</span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-1">{createShipForm.selectedItems.length} item(s) selected</p>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">Notes</label>
              <Input value={createShipForm.notes} onChange={e => setCreateShipForm(f => ({ ...f, notes: e.target.value }))} placeholder="Internal notes" />
            </div>
            <div className="p-3 rounded-lg bg-muted/40 text-xs space-y-1">
              <p className="font-semibold text-muted-foreground">Shipping To:</p>
              <p>{addr?.name || customerName()}</p>
              <p>{addr?.phone}</p>
              <p>{[addr?.street, addr?.state, addr?.city].filter(Boolean).join(', ')}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateShipOpen(false)}>Cancel</Button>
            <Button
              onClick={handleCreateShipment}
              disabled={createShipLoading || !createShipForm.courierName.trim() || createShipForm.selectedItems.length === 0}
            >
              {createShipLoading ? 'Creating…' : <><Truck className="w-4 h-4 mr-1.5" />Create Shipment</>}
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
                  <div className="flex gap-4">
                    {([['Email', shipNotifyEmail, setShipNotifyEmail],
                       ['SMS', shipNotifySms, setShipNotifySms],
                       ['Push', shipNotifyPush, setShipNotifyPush]] as const).map(([label, val, setter]) => (
                      <label key={label} className="flex items-center gap-1.5 cursor-pointer text-sm">
                        <input type="checkbox" checked={val} onChange={e => (setter as any)(e.target.checked)} />
                        {label}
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
