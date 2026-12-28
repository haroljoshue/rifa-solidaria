import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  Download,
  Upload,
  Copy,
  Gift,
  X,
  Edit3,
  Lock,
  LogOut,
  RefreshCw,
  ArrowLeft,
  Phone,
  Check,
  Landmark,
  ChevronDown,
  ChevronUp,
  ImageDown,
  Calendar,
  HandHeart,
  Share2,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import Raffle from './Raffle';

const TOTAL_TICKETS = 300;
const TICKET_PRICE = 3;
const ADMIN_PIN = '2005';
const ADMIN_SESSION_KEY = 'rifa_solidaria_admin_auth';
const NOTICE_SESSION_KEY = 'rifa_solidaria_date_notice';
const CONTACT_NUMBERS = ['098 100 3367', '098 943 3362', '098 170 4533'];

const PRIZES = [
  '3 órdenes de consumo ($50, $25 y $25) en Lowri Co.',
  'Un edredón',
  'Una orden de consumo en cafetería Masai Mara',
  'Kit de limpieza Wip Wip Boom',
  'Splash y crema de Victoria Secret',
  'Una billetera Tommy de hombre',
  'Una licuadora Oster',
  'Un perfume de hombre Yambal',
];

function drawRoundedRect(ctx, x, y, w, h, radii) {
  let tl = 0;
  let tr = 0;
  let br = 0;
  let bl = 0;
  if (Array.isArray(radii)) {
    [tl = 0, tr = 0, br = 0, bl = 0] = radii;
  } else {
    tl = tr = br = bl = Number(radii) || 0;
  }
  const maxR = Math.min(w / 2, h / 2);
  tl = Math.min(tl, maxR);
  tr = Math.min(tr, maxR);
  br = Math.min(br, maxR);
  bl = Math.min(bl, maxR);

  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] || 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function isIOSorSafariMobile() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return iOS;
}

function parseTicketInput(input) {
  if (!input.trim()) return [];
  const parts = input
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const nums = [];
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 1 || n > TOTAL_TICKETS) {
      return { error: `El número "${part}" no es válido (usa del 1 al ${TOTAL_TICKETS}).` };
    }
    if (!nums.includes(n)) nums.push(n);
  }
  return nums;
}

function getViewFromUrl() {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path === '/envivo' || hash === '#envivo') return 'live';
  return path === '/admin' || hash === '#admin' ? 'admin' : 'register';
}

export default function App() {
  const [tickets, setTickets] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [dbError, setDbError] = useState('');

  // Vistas: 'register' | 'admin' (/admin o /#admin) | 'live' (/envivo, solo admin)
  const [activeView, setActiveView] = useState(getViewFromUrl);

  useEffect(() => {
    const syncRoute = () => setActiveView(getViewFromUrl());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const goToPublic = () => {
    window.history.pushState({}, '', '/');
    setActiveView('register');
  };

  const goTo = (view, path) => {
    window.history.pushState({}, '', path);
    setActiveView(view);
  };
  const [showPrizesModal, setShowPrizesModal] = useState(false);
  const [showDateNotice, setShowDateNotice] = useState(() => {
    try {
      return sessionStorage.getItem(NOTICE_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const dismissDateNotice = () => {
    setShowDateNotice(false);
    try {
      sessionStorage.setItem(NOTICE_SESSION_KEY, '1');
    } catch {
      // ignorar
    }
  };

  // Registration form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [ticketInput, setTicketInput] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [rangeFilter, setRangeFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(100);
  const [publicQuery, setPublicQuery] = useState('');
  const [copiedAvailable, setCopiedAvailable] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [lastRegistration, setLastRegistration] = useState(null);
  const [imagePreviewModal, setImagePreviewModal] = useState(null);
  const formSectionRef = useRef(null);

  // Admin state
  const [isAdminAuth, setIsAdminAuth] = useState(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [adminFilter, setAdminFilter] = useState('all'); // 'all' | 'recent' | 'paid' | 'pending'
  const [search, setSearch] = useState('');
  const [editingTicket, setEditingTicket] = useState(null);
  const [editForm, setEditForm] = useState({
    ticketNumber: 1,
    name: '',
    phone: '',
    status: 'paid',
  });

  // Private Donations state (Admin only)
  const [donations, setDonations] = useState([]);
  const [donorName, setDonorName] = useState('');
  const [donationAmount, setDonationAmount] = useState('');
  const [donationNote, setDonationNote] = useState('');
  const [donationError, setDonationError] = useState('');
  const [savingDonation, setSavingDonation] = useState(false);

  const fileInputRef = useRef(null);

  const fetchDonations = useCallback(async () => {
    const { data, error } = await supabase
      .from('donations')
      .select('id, donor_name, amount, note, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        setDonationError('Falta crear la tabla "donations" en el SQL Editor de Supabase.');
      }
      return;
    }
    setDonations(data || []);
    setDonationError('');
  }, []);

  const fetchTickets = useCallback(async () => {
    const { data, error } = await supabase
      .from('tickets')
      .select('ticket_number, name, phone, status, created_at')
      .order('ticket_number', { ascending: true });

    if (error) {
      setDbError(
        error.code === '42P01' || error.message?.includes('does not exist')
          ? 'Falta crear la tabla "tickets" en el SQL Editor de Supabase.'
          : 'No se pudo conectar con la base de datos.'
      );
      setLoading(false);
      return;
    }

    const mapped = {};
    for (const row of data || []) {
      mapped[row.ticket_number] = {
        name: row.name,
        phone: row.phone || '',
        status: row.status,
        createdAt: row.created_at,
      };
    }
    setTickets(mapped);
    setDbError('');
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    async function initLoad() {
      const { data, error } = await supabase
        .from('tickets')
        .select('ticket_number, name, phone, status, created_at')
        .order('ticket_number', { ascending: true });

      if (!active) return;

      if (error) {
        setDbError(
          error.code === '42P01' || error.message?.includes('does not exist')
            ? 'Falta crear la tabla "tickets" en el SQL Editor de Supabase.'
            : 'No se pudo conectar con la base de datos.'
        );
        setLoading(false);
        return;
      }

      const mapped = {};
      for (const row of data || []) {
        mapped[row.ticket_number] = {
          name: row.name,
          phone: row.phone || '',
          status: row.status,
          createdAt: row.created_at,
        };
      }
      setTickets(mapped);
      setDbError('');
      setLoading(false);
    }

    initLoad();
    fetchDonations();

    const channel = supabase
      .channel('tickets-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        () => {
          fetchTickets();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [fetchTickets, fetchDonations]);

  const showNotice = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const selectedNumbers = useMemo(() => {
    const parsed = parseTicketInput(ticketInput);
    return Array.isArray(parsed) ? parsed : [];
  }, [ticketInput]);

  const allNumbers = useMemo(
    () => Array.from({ length: TOTAL_TICKETS }, (_, i) => i + 1),
    []
  );

  const visibleNumbers = useMemo(() => {
    if (rangeFilter === '1-100') return allNumbers.slice(0, 100);
    if (rangeFilter === '101-200') return allNumbers.slice(100, 200);
    if (rangeFilter === '201-300') return allNumbers.slice(200, 300);
    return allNumbers.slice(0, visibleCount);
  }, [allNumbers, rangeFilter, visibleCount]);

  const stats = useMemo(() => {
    const entries = Object.values(tickets);
    const paid = entries.filter((t) => t.status === 'paid').length;
    const pending = entries.filter((t) => t.status === 'pending').length;
    const sold = paid + pending;
    return {
      sold,
      free: TOTAL_TICKETS - sold,
      paid,
      pending,
      collected: paid * TICKET_PRICE,
      toCollect: pending * TICKET_PRICE,
    };
  }, [tickets]);

  const totalDonations = useMemo(
    () => donations.reduce((acc, d) => acc + Number(d.amount || 0), 0),
    [donations]
  );

  const handleAddDonation = async (e) => {
    e.preventDefault();
    const cleanName = donorName.trim();
    const numAmount = Number(donationAmount);
    if (!cleanName) {
      setDonationError('Ingresa el nombre del donante.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setDonationError('Ingresa un monto válido mayor a 0.');
      return;
    }

    setSavingDonation(true);
    setDonationError('');
    const { data, error } = await supabase
      .from('donations')
      .insert([{ donor_name: cleanName, amount: numAmount, note: donationNote.trim() }])
      .select('id, donor_name, amount, note, created_at')
      .single();
    setSavingDonation(false);

    if (error) {
      setDonationError(
        error.code === '42P01' || error.message?.includes('does not exist')
          ? 'Falta crear la tabla "donations" en el SQL Editor de Supabase.'
          : 'No se pudo guardar la donación.'
      );
      return;
    }

    setDonations((prev) => [data, ...prev]);
    setDonorName('');
    setDonationAmount('');
    setDonationNote('');
  };

  const handleDeleteDonation = async (id, nameLabel) => {
    if (!window.confirm(`¿Eliminar la donación de ${nameLabel}?`)) return;
    const { error } = await supabase.from('donations').delete().eq('id', id);
    if (!error) {
      setDonations((prev) => prev.filter((d) => d.id !== id));
    } else {
      alert('No se pudo eliminar la donación.');
    }
  };

  const publicLookup = useMemo(() => {
    const q = publicQuery.trim();
    if (!q) return null;
    const asNum = Number(q);
    if (/^\d+$/.test(q) && asNum >= 1 && asNum <= TOTAL_TICKETS) {
      const entry = tickets[asNum];
      return {
        type: 'number',
        num: asNum,
        entry: entry || null,
      };
    }
    const lower = q.toLowerCase();
    const matches = Object.entries(tickets)
      .map(([num, data]) => ({ num: Number(num), ...data }))
      .filter((item) => item.name.toLowerCase().includes(lower))
      .sort((a, b) => a.num - b.num)
      .slice(0, 20);

    const byOwnerMap = new Map();
    for (const m of matches) {
      const key = m.name.trim().toLowerCase();
      if (!byOwnerMap.has(key)) {
        byOwnerMap.set(key, { name: m.name, numbers: [] });
      }
      byOwnerMap.get(key).numbers.push(m.num);
    }
    const multiGroups = Array.from(byOwnerMap.values()).filter((g) => g.numbers.length > 1);

    return {
      type: 'name',
      matches,
      multiGroups,
    };
  }, [publicQuery, tickets]);

  const adminRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.entries(tickets)
      .map(([num, data]) => ({ num: Number(num), ...data }))
      .filter((item) => {
        if (adminFilter === 'paid' && item.status !== 'paid') return false;
        if (adminFilter === 'pending' && item.status !== 'pending') return false;
        if (!q) return true;
        return (
          String(item.num).includes(q) ||
          item.name.toLowerCase().includes(q) ||
          (item.phone && item.phone.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (adminFilter === 'recent') {
          const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          if (tb !== ta) return tb - ta;
        }
        return a.num - b.num;
      });
  }, [tickets, adminFilter, search]);

  const handleToggleSelectNumber = (num) => {
    if (tickets[num]) {
      showNotice('error', `El boleto #${num} ya está ocupado. Elige otro disponible.`);
      return;
    }
    const current = new Set(selectedNumbers);
    if (current.has(num)) current.delete(num);
    else current.add(num);
    const sorted = Array.from(current).sort((a, b) => a - b);
    setTicketInput(sorted.join(', '));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      showNotice('error', 'Por favor ingresa tu nombre.');
      return;
    }

    const parsed = parseTicketInput(ticketInput);
    if (parsed.error) {
      showNotice('error', parsed.error);
      return;
    }
    if (parsed.length === 0) {
      showNotice('error', 'Selecciona o escribe al menos un número de boleto disponible.');
      return;
    }

    const taken = parsed.filter((n) => Boolean(tickets[n]));
    if (taken.length > 0) {
      showNotice('error', `El boleto #${taken.join(', #')} ya está ocupado. Elige otro disponible.`);
      return;
    }

    setSubmitting(true);
    const rows = parsed.map((n) => ({
      ticket_number: n,
      name: cleanName,
      phone: phone.trim(),
      status: 'pending',
    }));

    const { error } = await supabase.from('tickets').insert(rows);
    setSubmitting(false);

    if (error) {
      if (error.code === '23505') {
        showNotice('error', 'Uno de los boletos elegidos acaba de ser ocupado por otra persona. Actualizando lista...');
        fetchTickets();
      } else {
        showNotice('error', 'No se pudo guardar el registro. Verifica tu conexión o la tabla en Supabase.');
      }
      return;
    }

    await fetchTickets();
    setLastRegistration({
      name: cleanName,
      phone: phone.trim(),
      numbers: [...parsed].sort((a, b) => a - b),
      total: parsed.length * TICKET_PRICE,
    });
    setName('');
    setPhone('');
    setTicketInput('');
    showNotice(
      'success',
      `¡Gracias ${cleanName}! Apartaste ${
        parsed.length === 1 ? `el boleto #${parsed[0]}` : `${parsed.length} boletos (#${parsed.join(', #')})`
      } — Total: $${parsed.length * TICKET_PRICE}.`
    );
  };

  const handleTogglePaid = async (num) => {
    const current = tickets[num];
    if (!current) return;
    const nextStatus = current.status === 'paid' ? 'pending' : 'paid';

    setTickets((prev) => ({
      ...prev,
      [num]: { ...current, status: nextStatus },
    }));

    const { error } = await supabase
      .from('tickets')
      .update({ status: nextStatus })
      .eq('ticket_number', num);

    if (error) {
      fetchTickets();
    }
  };

  const handleReleaseTicket = async (num) => {
    const owner = tickets[num]?.name || '';
    if (!window.confirm(`¿Liberar el boleto #${num} de ${owner}?`)) return;

    const { error } = await supabase
      .from('tickets')
      .delete()
      .eq('ticket_number', num);

    if (!error) {
      setTickets((prev) => {
        const next = { ...prev };
        delete next[num];
        return next;
      });
    } else {
      alert('No se pudo liberar el boleto.');
    }
  };

  const openEditModal = (item) => {
    setEditingTicket(item.num);
    setEditForm({
      ticketNumber: item.num,
      name: item.name,
      phone: item.phone || '',
      status: item.status,
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTicket) return;
    const cleanName = editForm.name.trim();
    if (!cleanName) return;
    const targetNum = Number(editForm.ticketNumber);

    if (targetNum !== editingTicket && tickets[targetNum]) {
      alert(`El boleto #${targetNum} ya está ocupado.`);
      return;
    }

    const { error } = await supabase
      .from('tickets')
      .update({
        ticket_number: targetNum,
        name: cleanName,
        phone: editForm.phone.trim(),
        status: editForm.status,
      })
      .eq('ticket_number', editingTicket);

    if (error) {
      if (error.code === '23505') {
        alert(`El boleto #${targetNum} acaba de ser ocupado. Elige otro.`);
        fetchTickets();
      } else {
        alert('No se pudieron guardar los cambios.');
      }
      return;
    }

    setTickets((prev) => {
      const next = { ...prev };
      const oldEntry = next[editingTicket] || {};
      if (targetNum !== editingTicket) {
        delete next[editingTicket];
      }
      next[targetNum] = {
        ...oldEntry,
        name: cleanName,
        phone: editForm.phone.trim(),
        status: editForm.status,
      };
      return next;
    });
    setEditingTicket(null);
  };

  const handleExportCSV = () => {
    const rows = [['Boleto', 'Nombre', 'Telefono', 'Estado', 'Valor ($)']];
    for (let i = 1; i <= TOTAL_TICKETS; i++) {
      const t = tickets[i];
      if (t) {
        rows.push([
          i,
          `"${t.name.replace(/"/g, '""')}"`,
          `"${(t.phone || '').replace(/"/g, '""')}"`,
          t.status === 'paid' ? 'Pagado' : 'Pendiente',
          TICKET_PRICE,
        ]);
      }
    }
    const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rifa-solidaria-participantes.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(tickets, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rifa-solidaria-respaldo.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (typeof parsed !== 'object' || Array.isArray(parsed) || parsed === null) {
          throw new Error('Formato inválido');
        }
        const rows = Object.entries(parsed).map(([num, data]) => ({
          ticket_number: Number(num),
          name: data.name,
          phone: data.phone || '',
          status: data.status === 'paid' ? 'paid' : 'pending',
        }));
        if (rows.length > 0) {
          const { error } = await supabase
            .from('tickets')
            .upsert(rows, { onConflict: 'ticket_number' });
          if (error) throw error;
          await fetchTickets();
        }
      } catch {
        alert('No se pudo importar el respaldo JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText('2205451992');
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2500);
    } catch {
      alert('No se pudo copiar el número de cuenta.');
    }
  };

  const triggerCanvasDownload = (canvas, filename, title = 'Imagen de boletos') => {
    const dataUrl = canvas.toDataURL('image/png');
    const blob = dataUrlToBlob(dataUrl);

    if (isIOSorSafariMobile()) {
      setImagePreviewModal({ dataUrl, blob, filename, title });
      return;
    }

    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 15000);
  };

  const handleShareOrSavePreview = async () => {
    if (!imagePreviewModal) return;
    const { blob, filename, title } = imagePreviewModal;
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title,
        });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }

    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
  };

  const handleDownloadTableImage = () => {
    const W = 1080;
    const H = 1320;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fondo crema cálido
    ctx.fillStyle = '#fdf8f4';
    ctx.fillRect(0, 0, W, H);

    // Header guinda redondeado
    const drawRoundRect = (x, y, w, h, r) => {
      drawRoundedRect(ctx, x, y, w, h, r);
    };

    drawRoundRect(36, 28, W - 72, 132, 24);
    ctx.fillStyle = '#7a1329';
    ctx.fill();

    ctx.fillStyle = '#fbcfe8';
    ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JUNTOS PODEMOS HACER LA DIFERENCIA', W / 2, 64);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText('Rifa Solidaria', W / 2, 112);

    ctx.fillStyle = '#fce7f3';
    ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(
      `Por una nueva oportunidad  ·  Boleto $${TICKET_PRICE}  ·  Disponibles: ${stats.free}/${TOTAL_TICKETS}`,
      W / 2,
      144
    );

    // Leyenda
    ctx.textAlign = 'left';
    ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';

    // Disponible
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#9b1c31';
    ctx.lineWidth = 2;
    drawRoundRect(340, 178, 24, 24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#23181b';
    ctx.fillText('Disponible', 374, 197);

    // Ocupado
    ctx.fillStyle = '#7a1329';
    drawRoundRect(560, 178, 24, 24, 5);
    ctx.fill();
    ctx.fillStyle = '#23181b';
    ctx.fillText('Ocupado / Vendido', 594, 197);

    // Cuadrícula 10 x 30 (1 al 300)
    const startX = 40;
    const startY = 220;
    const gridW = W - 80;
    const cols = 10;
    const rows = 30;
    const cellW = gridW / cols;
    const cellH = 32;

    // Borde exterior de la tabla
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(startX, startY, gridW, rows * cellH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < TOTAL_TICKETS; i++) {
      const num = i + 1;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * cellW;
      const y = startY + row * cellH;
      const isTaken = Boolean(tickets[num]);

      if (isTaken) {
        ctx.fillStyle = '#7a1329';
        ctx.fillRect(x, y, cellW, cellH);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, cellW, cellH);
      }

      ctx.strokeStyle = '#b95c6f';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, cellW, cellH);

      ctx.font = 'bold 19px "Plus Jakarta Sans", Arial, sans-serif';
      if (isTaken) {
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillText(String(num), x + cellW / 2, y + cellH / 2 + 1);
        // Línea diagonal / tachado sutil
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 16, y + cellH / 2);
        ctx.lineTo(x + cellW - 16, y + cellH / 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#23181b';
        ctx.fillText(String(num), x + cellW / 2, y + cellH / 2 + 1);
      }
    }

    // Marco exterior grueso
    ctx.strokeStyle = '#7a1329';
    ctx.lineWidth = 3;
    ctx.strokeRect(startX, startY, gridW, rows * cellH);

    // Footer solidario
    drawRoundRect(36, 1204, W - 72, 86, 20);
    ctx.fillStyle = '#7a1329';
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText('¡Gracias por ser parte de esta causa!', W / 2, 1244);

    ctx.fillStyle = '#fbcfe8';
    ctx.font = '500 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Dios bendiga cada gesto de apoyo', W / 2, 1272);

    triggerCanvasDownload(canvas, 'rifa-solidaria-boletos.png', 'Tabla de Boletos');
  };

  const handleDownloadTicketsImage = (reg) => {
    if (!reg) return;
    const cols = 4;
    const rowsCount = Math.ceil(reg.numbers.length / cols);
    const W = 940;
    const H = 720 + rowsCount * 96;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const roundRect = (x, y, w, h, r) => {
      drawRoundedRect(ctx, x, y, w, h, r);
    };

    // Fondo exterior crema
    ctx.fillStyle = '#f5ecee';
    ctx.fillRect(0, 0, W, H);

    // Sombra suave del boleto
    ctx.save();
    ctx.shadowColor = 'rgba(92, 13, 30, 0.14)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    roundRect(36, 36, W - 72, H - 72, 26);
    ctx.fillStyle = '#fffdf9';
    ctx.fill();
    ctx.restore();

    // Borde exterior guinda
    roundRect(36, 36, W - 72, H - 72, 26);
    ctx.strokeStyle = '#e2b4be';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Marco interior decorativo
    roundRect(48, 48, W - 96, H - 96, 18);
    ctx.strokeStyle = '#f3dce0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Header degradado guinda
    const grad = ctx.createLinearGradient(48, 48, W - 48, 210);
    grad.addColorStop(0, '#5c0d1e');
    grad.addColorStop(0.55, '#7a1329');
    grad.addColorStop(1, '#9b1c31');

    ctx.save();
    roundRect(48, 48, W - 96, 168, [18, 18, 0, 0]);
    ctx.clip();
    ctx.fillStyle = grad;
    ctx.fillRect(48, 48, W - 96, 168);

    // Detalle decorativo sutil en el header
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.arc(W - 90, 80, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Badge superior
    roundRect(W / 2 - 150, 66, 300, 28, 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('BOLETO OFICIAL · RIFA SOLIDARIA', W / 2, 85);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('Rifa Solidaria', W / 2, 136);

    ctx.fillStyle = '#fce7f3';
    ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Por una nueva oportunidad  ·  Sorteo: 28 de diciembre · 20h00', W / 2, 168);

    ctx.fillStyle = '#fde68a';
    ctx.font = '600 15px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('En vivo por TikTok: @lowrico (Lowri Co.)', W / 2, 194);

    // Datos del participante
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8b6e75';
    ctx.font = 'bold 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('NOMBRE DEL PARTICIPANTE', 80, 254);

    ctx.fillStyle = '#23181b';
    ctx.font = 'bold 28px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(reg.name, 80, 288);

    // Pastilla Total a pagar
    roundRect(W - 260, 238, 180, 62, 14);
    ctx.fillStyle = '#fdf4f6';
    ctx.fill();
    ctx.strokeStyle = '#e2b4be';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b6e75';
    ctx.font = 'bold 12px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('TOTAL ($3 C/U)', W - 170, 258);

    ctx.fillStyle = '#7a1329';
    ctx.font = 'bold 26px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`$${reg.total}`, W - 170, 288);

    // Línea perforada con muescas laterales tipo ticket
    const perfY = 326;
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = '#d8bfc5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, perfY);
    ctx.lineTo(W - 64, perfY);
    ctx.stroke();
    ctx.restore();

    // Muescas izquierda y derecha
    ctx.fillStyle = '#f5ecee';
    ctx.beginPath();
    ctx.arc(36, perfY, 16, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W - 36, perfY, 16, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.fill();

    ctx.strokeStyle = '#e2b4be';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(36, perfY, 16, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W - 36, perfY, 16, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();

    // Título sección boletos
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7a1329';
    ctx.font = 'bold 14px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(
      `TUS NÚMEROS DE BOLETO (${reg.numbers.length})`,
      80,
      366
    );

    // Fichas de boletos estilo ticket
    const gridW = W - 160;
    const gap = 14;
    const boxW = (gridW - gap * (cols - 1)) / cols;
    const boxH = 78;
    const startY = 384;

    reg.numbers.forEach((num, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 80 + col * (boxW + gap);
      const y = startY + row * (boxH + gap);

      roundRect(x, y, boxW, boxH, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#7a1329';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Banda superior de la ficha
      ctx.save();
      roundRect(x, y, boxW, 22, [14, 14, 0, 0]);
      ctx.clip();
      ctx.fillStyle = '#7a1329';
      ctx.fillRect(x, y, boxW, 22);
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fce7f3';
      ctx.font = 'bold 10px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('BOLETO', x + boxW / 2, y + 12);

      ctx.fillStyle = '#23181b';
      ctx.font = 'bold 30px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`#${String(num).padStart(3, '0')}`, x + boxW / 2, y + 51);
    });

    // Caja datos de pago
    const payY = startY + rowsCount * (boxH + gap) + 18;
    roundRect(80, payY, W - 160, 146, 16);
    ctx.fillStyle = '#fdf8f4';
    ctx.fill();
    ctx.strokeStyle = '#eadadd';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#7a1329';
    ctx.font = 'bold 14px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('DATOS PARA TRANSFERENCIA BANCARIA', 104, payY + 32);

    ctx.fillStyle = '#23181b';
    ctx.font = 'bold 17px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Banco Pichincha  ·  Cuenta de ahorros: 2205451992', 104, payY + 64);

    ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Titular: Henry Iván Ipiales Martínez', 104, payY + 90);

    ctx.fillStyle = '#6b565c';
    ctx.font = '500 15px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Enviar comprobante: ${CONTACT_NUMBERS.join('  ·  ')}`, 104, payY + 122);

    // Pie
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7a1329';
    ctx.font = 'italic bold 17px Georgia, serif';
    ctx.fillText('¡Gracias por tu solidaridad! Dios bendiga cada gesto de apoyo.', W / 2, H - 68);

    triggerCanvasDownload(
      canvas,
      `boletos-rifa-${reg.numbers.join('-')}.png`,
      `Boletos de ${reg.name}`
    );
  };

  const handleCopyAvailable = async () => {
    const freeNums = allNumbers.filter((n) => !tickets[n]);
    const text =
      `❤️ *Rifa Solidaria — Por una nueva oportunidad*\n` +
      `🎟️ Valor del boleto: $${TICKET_PRICE}\n` +
      `📋 Números disponibles (${freeNums.length}/${TOTAL_TICKETS}):\n` +
      `${freeNums.join(', ')}\n\n` +
      `📞 Contacto / Pagos:\n` +
      CONTACT_NUMBERS.map((c) => `• ${c}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAvailable(true);
      setTimeout(() => setCopiedAvailable(false), 2500);
    } catch {
      alert('No se pudo copiar al portapapeles.');
    }
  };

  return (
    <div>
      {/* Header */}
      {!(activeView === 'live' && isAdminAuth) && (
        <header className="topbar">
          <div className="topbar-inner">
            <div className="brand">
              <div>
                <div className="brand-eyebrow">Por una nueva oportunidad</div>
                <div className="brand-title">Rifa Solidaria</div>
                <div className="brand-sub">Boleto ${TICKET_PRICE} · 300 números</div>
              </div>
            </div>

            <div className="topbar-right">
              <div className="header-stat-pill">
                <span>Disponibles:</span>
                <strong>
                  {stats.free}/{TOTAL_TICKETS}
                </strong>
              </div>

              <button
                type="button"
                className="prizes-trigger"
                onClick={() => setShowPrizesModal(true)}
                title="Ver premios"
              >
                <Gift size={15} /> <span>Premios</span>
              </button>

              {activeView === 'admin' && (
                <button
                  type="button"
                  className="prizes-trigger"
                  onClick={goToPublic}
                >
                  <ArrowLeft size={15} /> <span>Volver al registro</span>
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <main className="container">
        {dbError && (
          <div className="notice error" style={{ marginBottom: 20 }}>
            {dbError}
          </div>
        )}

        {activeView === 'register' ? (
          /* VIEW 1: PARTICIPANT REGISTRATION + AVAILABLE NUMBERS */
          <div>
            <section className="lookup-card" aria-label="Consultar boleto">
              <div className="lookup-row">
                <span className="lookup-label">
                  <Search size={16} color="var(--accent)" /> Consultar boleto
                </span>
                <div className="lookup-input-wrap">
                  <Search size={15} className="lookup-icon" />
                  <input
                    type="text"
                    placeholder="Busca por número (1–300) o tu nombre..."
                    value={publicQuery}
                    onChange={(e) => setPublicQuery(e.target.value)}
                  />
                  {publicQuery && (
                    <button
                      type="button"
                      className="lookup-clear"
                      onClick={() => setPublicQuery('')}
                      aria-label="Limpiar búsqueda"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>

              {publicLookup && (
                <div className="lookup-results">
                  {publicLookup.type === 'number' ? (
                    publicLookup.entry ? (
                      <div className="lookup-item">
                        <div>
                          <span className="ticket-tag" style={{ marginRight: 8 }}>
                            #{publicLookup.num}
                          </span>
                          <strong>{publicLookup.entry.name}</strong>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span
                            className="badge"
                            style={{
                              cursor: 'default',
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)',
                              borderColor: 'var(--accent-border)',
                            }}
                          >
                            Registrado
                          </span>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() =>
                              handleDownloadTicketsImage({
                                name: publicLookup.entry.name,
                                numbers: [publicLookup.num],
                                total: TICKET_PRICE,
                              })
                            }
                          >
                            <Download size={14} /> Descargar boleto
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="lookup-item">
                        <div>
                          <span className="ticket-tag" style={{ marginRight: 8 }}>
                            #{publicLookup.num}
                          </span>
                          <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                            Disponible (${TICKET_PRICE})
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => {
                            if (!selectedNumbers.includes(publicLookup.num)) {
                              handleToggleSelectNumber(publicLookup.num);
                            }
                            setPublicQuery('');
                          }}
                        >
                          Elegir #{publicLookup.num}
                        </button>
                      </div>
                    )
                  ) : publicLookup.matches.length === 0 ? (
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      No se encontraron boletos registrados con ese nombre.
                    </div>
                  ) : (
                    <>
                      {publicLookup.multiGroups?.map((g) => (
                        <div
                          key={g.name}
                          className="lookup-item"
                          style={{
                            background: 'var(--accent-soft)',
                            border: '1px solid var(--accent-border)',
                          }}
                        >
                          <div>
                            <strong>{g.name}</strong>{' '}
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                              ({g.numbers.length} boletos: #{g.numbers.join(', #')})
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn-ghost"
                            style={{ background: '#fff' }}
                            onClick={() =>
                              handleDownloadTicketsImage({
                                name: g.name,
                                numbers: g.numbers,
                                total: g.numbers.length * TICKET_PRICE,
                              })
                            }
                          >
                            <Download size={14} /> Descargar todos ({g.numbers.length})
                          </button>
                        </div>
                      ))}

                      {publicLookup.matches.map((item) => (
                        <div key={item.num} className="lookup-item">
                          <div>
                            <span className="ticket-tag" style={{ marginRight: 8 }}>
                              #{item.num}
                            </span>
                            <strong>{item.name}</strong>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span
                              className="badge"
                              style={{
                                cursor: 'default',
                                background: 'var(--accent-soft)',
                                color: 'var(--accent)',
                                borderColor: 'var(--accent-border)',
                              }}
                            >
                              Registrado
                            </span>
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() =>
                                handleDownloadTicketsImage({
                                  name: item.name,
                                  numbers: [item.num],
                                  total: TICKET_PRICE,
                                })
                              }
                            >
                              <Download size={14} /> Descargar boleto
                            </button>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </section>

            <div className="register-layout">
            <div className="register-side" ref={formSectionRef}>
              <button
                type="button"
                className="flyer-compact"
                onClick={() => setShowPrizesModal(true)}
              >
                <img src="/flyer.jpg" alt="Flyer Rifa Solidaria" />
                <div>
                  <div className="flyer-compact-title">Ver premios y detalles</div>
                  <div className="flyer-compact-sub">
                    8 premios · Boleto ${TICKET_PRICE} · Toca para ampliar
                  </div>
                </div>
              </button>

              <section className="panel">
              <div className="panel-header">
                <h1 className="panel-title">Registrar participación</h1>
                <p className="panel-desc">
                  Ingresa tu nombre y elige tus números disponibles.
                </p>
              </div>

              {feedback && (
                <div className={`notice ${feedback.type}`}>{feedback.text}</div>
              )}

              <form onSubmit={handleRegister}>
                <div className="field">
                  <label className="label" htmlFor="reg-name">
                    Nombre completo
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    className="input"
                    placeholder="Ej. María González"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="label" htmlFor="reg-phone">
                    <span>Número de teléfono</span>
                    <span className="label-opt">Opcional</span>
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    className="input"
                    placeholder="Ej. 099 123 4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="label" htmlFor="reg-tickets">
                    <span>Boletos elegidos</span>
                    <span className="label-opt">
                      {loading ? 'Cargando...' : `${stats.free} disponibles`}
                    </span>
                  </label>
                  <input
                    id="reg-tickets"
                    type="text"
                    className="input"
                    placeholder="Toca en la tabla o escribe (ej. 15, 22)"
                    value={ticketInput}
                    onChange={(e) => setTicketInput(e.target.value)}
                  />
                  <p className="hint">Valor por boleto: ${TICKET_PRICE}</p>

                  {selectedNumbers.length > 0 && (
                    <div className="chips">
                      {selectedNumbers.map((n) => (
                        <button
                          key={n}
                          type="button"
                          className="chip"
                          onClick={() => handleToggleSelectNumber(n)}
                        >
                          #{n} <X size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {selectedNumbers.length > 0 && (
                  <div className="summary-box">
                    <span>
                      {selectedNumbers.length}{' '}
                      {selectedNumbers.length === 1 ? 'boleto' : 'boletos'}
                    </span>
                    <strong>Total: ${selectedNumbers.length * TICKET_PRICE}</strong>
                  </div>
                )}

                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? 'Guardando...' : 'Confirmar registro'}
                </button>
              </form>
            </section>

              <section className="payment-card" aria-label="Datos para pago">
                <div className="payment-head">
                  <div className="payment-title">
                    <Landmark size={16} color="var(--accent)" /> Datos para transferencia
                  </div>
                  <button type="button" className="btn-ghost" onClick={handleCopyAccount}>
                    {copiedAccount ? (
                      <>
                        <Check size={13} color="var(--success)" /> ¡Copiada!
                      </>
                    ) : (
                      <>
                        <Copy size={13} /> Copiar cuenta
                      </>
                    )}
                  </button>
                </div>
                <div className="payment-rows">
                  <div className="payment-row">
                    <span>Banco</span>
                    <strong>Banco Pichincha</strong>
                  </div>
                  <div className="payment-row">
                    <span>Tipo</span>
                    <strong>Cuenta de ahorros</strong>
                  </div>
                  <div className="payment-row">
                    <span>Número</span>
                    <strong>2205451992</strong>
                  </div>
                  <div className="payment-row">
                    <span>Titular</span>
                    <strong>Henry Iván Ipiales Martínez</strong>
                  </div>
                </div>
              </section>

              <div
                className="flyer-card"
                onClick={() => setShowPrizesModal(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setShowPrizesModal(true);
                }}
              >
                <img
                  src="/flyer.jpg"
                  alt="Rifa Solidaria - Por una nueva oportunidad"
                  className="flyer-img"
                />
                <div className="flyer-caption">Toca la imagen para ver los premios en grande</div>
              </div>
            </div>

            <section className="panel">
              <div className="grid-toolbar">
                <div>
                  <h2 className="panel-title">Boletos disponibles (1–300)</h2>
                  <p className="panel-desc">
                    Toca uno o varios números blancos para seleccionarlos.
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleCopyAvailable}
                  >
                    {copiedAvailable ? (
                      <>
                        <Check size={14} color="var(--success)" /> ¡Copiado!
                      </>
                    ) : (
                      <>
                        <Copy size={14} /> Copiar disponibles
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="legend" style={{ marginBottom: 12 }}>
                <span className="legend-item">
                  <span className="dot free" /> Disponible ({stats.free})
                </span>
                <span className="legend-item">
                  <span className="dot selected" /> Elegido
                </span>
                <span className="legend-item">
                  <span className="dot taken" /> Ocupado
                </span>
              </div>

              <div className="range-pills">
                {[
                  { id: 'all', label: 'Todos (1–300)' },
                  { id: '1-100', label: '1–100' },
                  { id: '101-200', label: '101–200' },
                  { id: '201-300', label: '201–300' },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`pill ${rangeFilter === r.id ? 'active' : ''}`}
                    onClick={() => setRangeFilter(r.id)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              <div className="ticket-grid">
                {visibleNumbers.map((num) => {
                  const isTaken = Boolean(tickets[num]);
                  const isSelected = selectedNumbers.includes(num);
                  let cls = 'ticket-btn';
                  if (isTaken) cls += ' is-taken';
                  else if (isSelected) cls += ' is-selected';

                  return (
                    <button
                      key={num}
                      type="button"
                      aria-disabled={isTaken}
                      className={cls}
                      onClick={() => handleToggleSelectNumber(num)}
                      title={isTaken ? `Boleto #${num} ocupado` : `Elegir boleto #${num}`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>

              {rangeFilter === 'all' && (
                <div className="show-more-wrap">
                  {visibleCount < TOTAL_TICKETS && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setVisibleCount((c) => Math.min(TOTAL_TICKETS, c + 100))}
                    >
                      <ChevronDown size={15} /> Mostrar más ({Math.min(100, TOTAL_TICKETS - visibleCount)} más)
                    </button>
                  )}
                  {visibleCount > 100 && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setVisibleCount(100)}
                    >
                      <ChevronUp size={15} /> Mostrar solo 100
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
          </div>
        ) : !isAdminAuth ? (
          /* ADMIN AUTH SCREEN */
          <div className="auth-wrap">
            <section className="panel">
              <div className="auth-icon">
                <Lock size={20} />
              </div>
              <div className="panel-header">
                <h1 className="panel-title">Acceso de Administrador</h1>
                <p className="panel-desc">
                  Ingresa la contraseña para gestionar participantes y pagos.
                </p>
              </div>

              {pinError && <div className="notice error">{pinError}</div>}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (pinInput.trim() === ADMIN_PIN) {
                    setIsAdminAuth(true);
                    setPinInput('');
                    setPinError('');
                    try {
                      sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
                    } catch {
                      // ignorar
                    }
                  } else {
                    setPinError('Contraseña incorrecta.');
                  }
                }}
              >
                <div className="field">
                  <label className="label" htmlFor="admin-pin">
                    Contraseña
                  </label>
                  <input
                    id="admin-pin"
                    type="password"
                    className="input"
                    placeholder="••••"
                    autoFocus
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      if (pinError) setPinError('');
                    }}
                  />
                </div>
                <button type="submit" className="btn-primary">
                  Entrar al panel
                </button>
              </form>
            </section>
          </div>
        ) : activeView === 'live' ? (
          /* VIEW 3: SORTEO EN VIVO (solo admin) */
          <div className="live-page">
            <button type="button" className="btn-ghost live-back" onClick={() => goTo('admin', '/admin')}>
              <ArrowLeft size={14} /> Panel
            </button>
            <Raffle tickets={tickets} />
          </div>
        ) : (
          /* VIEW 2: ADMIN DASHBOARD */
          <div>
            <section className="stats-row">
              <div className="stat-box">
                <div className="stat-label">Boletos Vendidos</div>
                <div className="stat-num">
                  {stats.sold}{' '}
                  <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                    / {TOTAL_TICKETS}
                  </span>
                </div>
                <div className="stat-sub">
                  {stats.paid} pagados · {stats.pending} pendientes
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Disponibles</div>
                <div className="stat-num">{stats.free}</div>
                <div className="stat-sub">Números libres</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Recaudado</div>
                <div className="stat-num" style={{ color: 'var(--success)' }}>
                  ${stats.collected}
                </div>
                <div className="stat-sub">Confirmado como pagado</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Por Cobrar</div>
                <div className="stat-num" style={{ color: 'var(--warning)' }}>
                  ${stats.toCollect}
                </div>
                <div className="stat-sub">Pendiente de pago</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Donaciones (Privado)</div>
                <div className="stat-num" style={{ color: 'var(--accent)' }}>
                  ${totalDonations}
                </div>
                <div className="stat-sub">
                  {donations.length} {donations.length === 1 ? 'aporte' : 'aportes'} · Total: $
                  {stats.collected + totalDonations}
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="admin-toolbar">
                <div className="admin-filters">
                  {[
                    { id: 'all', label: `Todos (${stats.sold})` },
                    { id: 'recent', label: 'Últimos' },
                    { id: 'paid', label: `Pagados (${stats.paid})` },
                    { id: 'pending', label: `Pendientes (${stats.pending})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`pill ${adminFilter === f.id ? 'active' : ''}`}
                      onClick={() => setAdminFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="search-wrap">
                  <Search size={15} />
                  <input
                    type="text"
                    placeholder="Buscar participante o #..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div className="admin-actions">
                  <button type="button" className="btn-ghost" onClick={() => goTo('live', '/envivo')}>
                    Sorteo en vivo
                  </button>
                  <button type="button" className="btn-ghost" onClick={fetchTickets} title="Actualizar">
                    <RefreshCw size={14} />
                  </button>
                  <button type="button" className="btn-ghost" onClick={handleCopyAvailable}>
                    <Copy size={14} /> Copiar libres
                  </button>
                  <button type="button" className="btn-ghost" onClick={handleDownloadTableImage}>
                    <ImageDown size={14} /> Imagen tabla
                  </button>
                  <button type="button" className="btn-ghost" onClick={handleExportCSV}>
                    <Download size={14} /> Excel
                  </button>
                  <button type="button" className="btn-ghost" onClick={handleExportJSON}>
                    <Download size={14} /> Respaldo
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={14} /> Cargar
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setIsAdminAuth(false);
                      try {
                        sessionStorage.removeItem(ADMIN_SESSION_KEY);
                      } catch {
                        // ignorar
                      }
                    }}
                    title="Bloquear panel de administrador"
                  >
                    <LogOut size={14} /> Bloquear
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    style={{ display: 'none' }}
                    onChange={handleImportJSON}
                  />
                </div>
              </div>

              {loading ? (
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '36px 0' }}>
                  Cargando participantes...
                </p>
              ) : adminRows.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '36px 0' }}>
                  No hay participantes registrados con este filtro.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Boleto</th>
                        <th>Participante</th>
                        <th>Teléfono</th>
                        <th>Estado (clic para cambiar)</th>
                        <th style={{ textAlign: 'right' }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminRows.map((item) => (
                        <tr key={item.num}>
                          <td>
                            <span className="ticket-tag">#{item.num}</span>
                          </td>
                          <td style={{ fontWeight: 600 }}>{item.name}</td>
                          <td style={{ color: 'var(--text-muted)' }}>
                            {item.phone || '—'}
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`badge ${item.status === 'paid' ? 'paid' : 'pending'}`}
                              onClick={() => handleTogglePaid(item.num)}
                              title="Clic para cambiar entre Pagado y Pendiente"
                            >
                              {item.status === 'paid' ? (
                                <>
                                  <CheckCircle2 size={13} /> Pagado
                                </>
                              ) : (
                                <>
                                  <Clock size={13} /> Pendiente
                                </>
                              )}
                            </button>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="row-btns">
                              <button
                                type="button"
                                className="icon-btn"
                                title="Editar"
                                onClick={() => openEditModal(item)}
                              >
                                <Edit3 size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Liberar boleto"
                                onClick={() => handleReleaseTicket(item.num)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Private Donations Section (Admin only) */}
            <section className="panel" style={{ marginTop: 20 }}>
              <div className="panel-header">
                <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <HandHeart size={18} color="var(--accent)" /> Registro de Donaciones (Solo Admin)
                </h2>
                <p className="panel-desc">
                  Control privado de aportes voluntarios fuera de los boletos.
                </p>
              </div>

              {donationError && (
                <div className="notice error" style={{ marginBottom: 14 }}>
                  {donationError}
                </div>
              )}

              <form className="donation-form" onSubmit={handleAddDonation}>
                <div>
                  <label className="label" htmlFor="donor-name">
                    Nombre del donante
                  </label>
                  <input
                    id="donor-name"
                    type="text"
                    className="input"
                    placeholder="Ej. Familia Pérez"
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="donor-amount">
                    Monto ($)
                  </label>
                  <input
                    id="donor-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    className="input"
                    placeholder="Ej. 20"
                    value={donationAmount}
                    onChange={(e) => setDonationAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="donor-note">
                    <span>Nota</span>
                    <span className="label-opt">Opcional</span>
                  </label>
                  <input
                    id="donor-note"
                    type="text"
                    className="input"
                    placeholder="Ej. Transferencia Pichincha"
                    value={donationNote}
                    onChange={(e) => setDonationNote(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ width: 'auto', padding: '11px 18px' }}
                  disabled={savingDonation}
                >
                  {savingDonation ? 'Guardando...' : 'Agregar'}
                </button>
              </form>

              {donations.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px 0' }}>
                  Aún no hay donaciones registradas.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Monto</th>
                        <th>Donante</th>
                        <th>Nota</th>
                        <th style={{ textAlign: 'right' }}>Eliminar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {donations.map((d) => (
                        <tr key={d.id}>
                          <td>
                            <span className="ticket-tag" style={{ color: 'var(--success)' }}>
                              ${Number(d.amount)}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600 }}>{d.donor_name}</td>
                          <td style={{ color: 'var(--text-muted)' }}>{d.note || '—'}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Eliminar donación"
                              onClick={() => handleDeleteDonation(d.id, d.donor_name)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {activeView !== 'live' && (
          <footer className="contact-footer">
            <span>¿Dudas o comprobantes de pago? Contáctanos:</span>
            <div className="contact-list">
              {CONTACT_NUMBERS.map((num) => (
                <a
                  key={num}
                  href={`tel:${num.replace(/\s+/g, '')}`}
                  className="contact-link"
                >
                  <Phone size={13} /> {num}
                </a>
              ))}
            </div>
          </footer>
        )}
      </main>

      {/* Mobile Bottom Feedback Toast */}
      {activeView === 'register' && feedback && (
        <div
          className={`notice ${feedback.type} mobile-toast ${
            selectedNumbers.length > 0 ? 'above-bar' : ''
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Mobile Sticky Selection Bar */}
      {activeView === 'register' && selectedNumbers.length > 0 && (
        <div className="mobile-sticky-bar">
          <div className="mobile-sticky-info">
            <strong>
              {selectedNumbers.length}{' '}
              {selectedNumbers.length === 1 ? 'boleto' : 'boletos'} · $
              {selectedNumbers.length * TICKET_PRICE}
            </strong>
            <span>#{selectedNumbers.join(', #')}</span>
          </div>
          <button
            type="button"
            className="mobile-sticky-btn"
            onClick={() => {
              formSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            Continuar
          </button>
        </div>
      )}

      {/* iOS / Mobile Safari Image Save & Share Modal */}
      {imagePreviewModal && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 70 }}
          onClick={() => setImagePreviewModal(null)}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 440, maxHeight: '90vh', overflowY: 'auto', textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h3 className="panel-title">{imagePreviewModal.title}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setImagePreviewModal(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <img
              src={imagePreviewModal.dataUrl}
              alt={imagePreviewModal.title}
              style={{
                width: '100%',
                height: 'auto',
                borderRadius: 12,
                border: '1px solid var(--border)',
                marginBottom: 12,
              }}
            />

            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 14 }}>
              Toca el botón de abajo y elige <strong>Guardar imagen</strong>, o mantén presionada la imagen para guardarla en tus Fotos.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="btn-primary"
                onClick={handleShareOrSavePreview}
              >
                <Share2 size={16} /> Guardar o Compartir imagen
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ justifyContent: 'center', padding: '10px' }}
                onClick={() => setImagePreviewModal(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Registration Confirmation + Download Tickets PNG Modal */}
      {lastRegistration && (
        <div className="modal-backdrop" onClick={() => setLastRegistration(null)}>
          <div
            className="modal-card"
            style={{ textAlign: 'center', maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setLastRegistration(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <div
              className="auth-icon"
              style={{
                margin: '0 auto 12px',
                width: 52,
                height: 52,
                background: 'var(--success-soft)',
                color: 'var(--success)',
              }}
            >
              <CheckCircle2 size={26} />
            </div>
            <h3 className="panel-title" style={{ fontSize: '1.18rem', marginBottom: 6 }}>
              ¡Registro confirmado!
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: 14 }}>
              Gracias <strong>{lastRegistration.name}</strong>. Tus boletos quedaron apartados para el sorteo del{' '}
              <strong>28 de diciembre</strong>.
            </p>

            <div className="chips" style={{ justifyContent: 'center', marginBottom: 14 }}>
              {lastRegistration.numbers.map((n) => (
                <span key={n} className="chip" style={{ cursor: 'default' }}>
                  #{n}
                </span>
              ))}
            </div>

            <div className="summary-box" style={{ marginBottom: 16 }}>
              <span>
                {lastRegistration.numbers.length}{' '}
                {lastRegistration.numbers.length === 1 ? 'boleto' : 'boletos'}
              </span>
              <strong>Total: ${lastRegistration.total}</strong>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleDownloadTicketsImage(lastRegistration)}
              >
                <Download size={16} /> Descargar boletos (PNG)
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ justifyContent: 'center', padding: '10px' }}
                onClick={() => setLastRegistration(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Date Notice Modal */}
      {activeView === 'register' && showDateNotice && (
        <div className="modal-backdrop" onClick={dismissDateNotice}>
          <div
            className="modal-card"
            style={{ textAlign: 'center', maxWidth: 400 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="icon-btn"
                onClick={dismissDateNotice}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <div
              className="auth-icon"
              style={{ margin: '0 auto 14px', width: 52, height: 52 }}
            >
              <Calendar size={24} />
            </div>
            <h3 className="panel-title" style={{ fontSize: '1.2rem', marginBottom: 8 }}>
              ¡Sorteo: 28 de diciembre · 20h00!
            </h3>
            <p
              style={{
                fontSize: '0.9rem',
                color: 'var(--text-muted)',
                marginBottom: 14,
                lineHeight: 1.55,
              }}
            >
              La rifa solidaria se realizará el{' '}
              <strong style={{ color: 'var(--accent)' }}>28 de diciembre a las 20h00</strong>{' '}
              en vivo por la cuenta de TikTok de{' '}
              <strong style={{ color: 'var(--text)' }}>Lowri Co.</strong>
            </p>
            <a
              href="https://www.tiktok.com/@lowrico"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost"
              style={{
                justifyContent: 'center',
                width: '100%',
                marginBottom: 12,
                textDecoration: 'none',
                padding: '9px 12px',
              }}
            >
              Ir a TikTok (@lowrico)
            </a>
            <button type="button" className="btn-primary" onClick={dismissDateNotice}>
              Entendido, elegir boletos
            </button>
          </div>
        </div>
      )}

      {/* Prizes Modal */}
      {showPrizesModal && (
        <div className="modal-backdrop" onClick={() => setShowPrizesModal(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 480, maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h3 className="panel-title">Premios de la Rifa</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowPrizesModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <img
              src="/flyer.jpg"
              alt="Flyer Rifa Solidaria"
              className="flyer-img"
              style={{ marginBottom: 14 }}
            />
            <ul className="prizes-list">
              {PRIZES.map((prize, i) => (
                <li key={i}>{prize}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Edit Participant Modal */}
      {editingTicket !== null && (
        <div className="modal-backdrop" onClick={() => setEditingTicket(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 className="panel-title">Editar boleto #{editingTicket}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingTicket(null)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit}>
              <div className="field">
                <label className="label" htmlFor="edit-ticket-num">
                  Número de boleto
                </label>
                <select
                  id="edit-ticket-num"
                  className="input"
                  value={editForm.ticketNumber}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, ticketNumber: Number(e.target.value) }))
                  }
                >
                  <option value={editingTicket}>
                    #{editingTicket} (actual)
                  </option>
                  {allNumbers
                    .filter((n) => n !== editingTicket && !tickets[n])
                    .map((n) => (
                      <option key={n} value={n}>
                        #{n} — Disponible
                      </option>
                    ))}
                </select>
              </div>

              <div className="field">
                <label className="label">Nombre completo</label>
                <input
                  type="text"
                  className="input"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>

              <div className="field">
                <label className="label">Teléfono</label>
                <input
                  type="text"
                  className="input"
                  value={editForm.phone}
                  onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </div>

              <div className="field">
                <span className="label">Estado del pago</span>
                <div className="status-toggle">
                  <button
                    type="button"
                    className={`status-opt ${editForm.status === 'paid' ? 'active-paid' : ''}`}
                    onClick={() => setEditForm((f) => ({ ...f, status: 'paid' }))}
                  >
                    <CheckCircle2 size={15} /> Pagado
                  </button>
                  <button
                    type="button"
                    className={`status-opt ${editForm.status === 'pending' ? 'active-pending' : ''}`}
                    onClick={() => setEditForm((f) => ({ ...f, status: 'pending' }))}
                  >
                    <Clock size={15} /> Pendiente
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary">
                Guardar cambios
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
