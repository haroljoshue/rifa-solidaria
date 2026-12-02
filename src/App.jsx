import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Heart,
  Ticket,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  Download,
  Upload,
  Copy,
  Gift,
  Users,
  Grid3X3,
  X,
  ChevronDown,
  ChevronUp,
  Edit3,
} from 'lucide-react';

const TOTAL_TICKETS = 300;
const TICKET_PRICE = 3;
const STORAGE_KEY = 'rifa_solidaria_boletos_v1';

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
      return { error: `El boleto "${part}" no es válido. Usa números del 1 al ${TOTAL_TICKETS}.` };
    }
    if (!nums.includes(n)) nums.push(n);
  }
  return nums;
}

export default function App() {
  const [tickets, setTickets] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [name, setName] = useState('');
  const [ticketInput, setTicketInput] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState('paid');
  const [feedback, setFeedback] = useState(null);

  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [filter, setFilter] = useState('all'); // 'all' | 'free' | 'paid' | 'pending'
  const [search, setSearch] = useState('');
  const [showPrizes, setShowPrizes] = useState(false);

  const [editingTicket, setEditingTicket] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', phone: '', status: 'paid' });

  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
    } catch {
      // Ignorar si storage está lleno
    }
  }, [tickets]);

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const selectedNumbers = useMemo(() => {
    const parsed = parseTicketInput(ticketInput);
    return Array.isArray(parsed) ? parsed : [];
  }, [ticketInput]);

  const stats = useMemo(() => {
    const entries = Object.values(tickets);
    const paid = entries.filter((t) => t.status === 'paid').length;
    const pending = entries.filter((t) => t.status === 'pending').length;
    const sold = paid + pending;
    const free = TOTAL_TICKETS - sold;
    return {
      sold,
      free,
      paid,
      pending,
      collected: paid * TICKET_PRICE,
      toCollect: pending * TICKET_PRICE,
    };
  }, [tickets]);

  const allNumbers = useMemo(
    () => Array.from({ length: TOTAL_TICKETS }, (_, i) => i + 1),
    []
  );

  const filteredNumbers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allNumbers.filter((num) => {
      const entry = tickets[num];
      if (filter === 'free' && entry) return false;
      if (filter === 'paid' && entry?.status !== 'paid') return false;
      if (filter === 'pending' && entry?.status !== 'pending') return false;

      if (!q) return true;
      const numMatch = String(num).includes(q);
      const nameMatch = entry?.name?.toLowerCase().includes(q);
      const phoneMatch = entry?.phone?.toLowerCase().includes(q);
      return numMatch || nameMatch || phoneMatch;
    });
  }, [allNumbers, tickets, filter, search]);

  const soldEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.entries(tickets)
      .map(([num, data]) => ({ num: Number(num), ...data }))
      .filter((item) => {
        if (filter === 'paid' && item.status !== 'paid') return false;
        if (filter === 'pending' && item.status !== 'pending') return false;
        if (filter === 'free') return false;
        if (!q) return true;
        return (
          String(item.num).includes(q) ||
          item.name.toLowerCase().includes(q) ||
          (item.phone && item.phone.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.num - b.num);
  }, [tickets, filter, search]);

  const handleToggleSelectNumber = (num) => {
    const existing = tickets[num];
    if (existing) {
      setEditingTicket(num);
      setEditForm({
        name: existing.name,
        phone: existing.phone || '',
        status: existing.status,
      });
      return;
    }

    const current = new Set(selectedNumbers);
    if (current.has(num)) {
      current.delete(num);
    } else {
      current.add(num);
    }
    const sorted = Array.from(current).sort((a, b) => a - b);
    setTicketInput(sorted.join(', '));
  };

  const handleRegister = (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      showFeedback('error', 'Por favor escribe el nombre del participante.');
      return;
    }

    const parsed = parseTicketInput(ticketInput);
    if (parsed.error) {
      showFeedback('error', parsed.error);
      return;
    }
    if (parsed.length === 0) {
      showFeedback('error', 'Ingresa o selecciona al menos un número de boleto (1 al 300).');
      return;
    }

    const taken = parsed.filter((n) => Boolean(tickets[n]));
    if (taken.length > 0) {
      showFeedback(
        'error',
        `El/los boleto(s) ${taken.join(', ')} ya están registrados a nombre de ${tickets[taken[0]].name}.`
      );
      return;
    }

    const now = new Date().toISOString();
    const updated = { ...tickets };
    for (const n of parsed) {
      updated[n] = {
        name: cleanName,
        phone: phone.trim(),
        status,
        createdAt: now,
      };
    }

    setTickets(updated);
    setName('');
    setTicketInput('');
    setPhone('');
    showFeedback(
      'success',
      `Registrado: ${cleanName} (${parsed.length === 1 ? `Boleto #${parsed[0]}` : `${parsed.length} boletos: ${parsed.join(', ')}`}).`
    );
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingTicket) return;
    const cleanName = editForm.name.trim();
    if (!cleanName) return;

    setTickets((prev) => ({
      ...prev,
      [editingTicket]: {
        ...prev[editingTicket],
        name: cleanName,
        phone: editForm.phone.trim(),
        status: editForm.status,
      },
    }));
    setEditingTicket(null);
    showFeedback('success', `Boleto #${editingTicket} actualizado.`);
  };

  const handleReleaseTicket = (num) => {
    const owner = tickets[num]?.name || '';
    if (!window.confirm(`¿Liberar el boleto #${num} de ${owner}?`)) return;
    setTickets((prev) => {
      const next = { ...prev };
      delete next[num];
      return next;
    });
    if (editingTicket === num) setEditingTicket(null);
    showFeedback('success', `Boleto #${num} liberado.`);
  };

  const handleQuickToggleStatus = (num) => {
    setTickets((prev) => {
      const current = prev[num];
      if (!current) return prev;
      return {
        ...prev,
        [num]: {
          ...current,
          status: current.status === 'paid' ? 'pending' : 'paid',
        },
      };
    });
  };

  const handleExportCSV = () => {
    const rows = [['Boleto', 'Nombre', 'Telefono/Nota', 'Estado', 'Valor ($)']];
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
    a.download = `rifa-solidaria-participantes.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(tickets, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rifa-solidaria-respaldo.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (typeof parsed !== 'object' || Array.isArray(parsed) || parsed === null) {
          throw new Error('Formato inválido');
        }
        setTickets(parsed);
        showFeedback('success', 'Respaldo importado correctamente.');
      } catch {
        showFeedback('error', 'El archivo no es un respaldo JSON válido.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyAvailable = async () => {
    const freeNums = allNumbers.filter((n) => !tickets[n]);
    const text =
      `❤️ *Rifa Solidaria - Por una nueva oportunidad*\n` +
      `Valor del boleto: $${TICKET_PRICE}\n` +
      `Boletos disponibles (${freeNums.length}/${TOTAL_TICKETS}):\n` +
      freeNums.join(', ');
    try {
      await navigator.clipboard.writeText(text);
      showFeedback('success', 'Lista de boletos disponibles copiada para WhatsApp.');
    } catch {
      showFeedback('error', 'No se pudo copiar automáticamente.');
    }
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="hero-header">
        <div className="hero-top">
          <div>
            <div className="hero-badge">
              <Heart size={14} fill="currentColor" /> Juntos podemos hacer la diferencia
            </div>
            <h1 className="hero-title">Rifa Solidaria</h1>
            <p className="hero-subtitle">
              Por una nueva oportunidad — Registro de participantes y control de boletos (1 al 300).
            </p>
          </div>
          <div className="price-pill">
            <span>Valor del boleto</span>
            <strong>${TICKET_PRICE}</strong>
          </div>
        </div>
      </header>

      {/* Stats */}
      <section className="stats-grid" aria-label="Resumen de la rifa">
        <div className="stat-card">
          <div className="stat-label">Boletos Vendidos</div>
          <div className="stat-value">
            {stats.sold} <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-muted)' }}>/ {TOTAL_TICKETS}</span>
          </div>
          <div className="stat-sub">{stats.paid} pagados · {stats.pending} pendientes</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Disponibles</div>
          <div className="stat-value">{stats.free}</div>
          <div className="stat-sub">Listos para asignar</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Recaudado</div>
          <div className="stat-value">${stats.collected}</div>
          <div className="stat-sub">Confirmado (pagados)</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Por Cobrar</div>
          <div className="stat-value" style={{ color: 'var(--gold-600)' }}>
            ${stats.toCollect}
          </div>
          <div className="stat-sub">Boletos reservados</div>
        </div>
      </section>

      {/* Main Layout */}
      <div className="main-layout">
        {/* Left: Registration Form */}
        <aside className="card">
          <h2 className="card-title">
            <Ticket size={20} /> Registrar Participante
          </h2>

          {feedback && (
            <div className={`alert-msg ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
              {feedback.text}
            </div>
          )}

          <form onSubmit={handleRegister}>
            <div className="form-group">
              <label className="form-label" htmlFor="participant-name">
                Nombre del participante *
              </label>
              <input
                id="participant-name"
                type="text"
                className="form-input"
                placeholder="Ej. María González"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="ticket-numbers">
                Número(s) de boleto *
              </label>
              <input
                id="ticket-numbers"
                type="text"
                className="form-input"
                placeholder="Ej. 15 o 15, 16, 42"
                value={ticketInput}
                onChange={(e) => setTicketInput(e.target.value)}
              />
              <p className="form-hint">
                Escribe el número o haz clic en los boletos libres de la tabla.
              </p>

              {selectedNumbers.length > 0 && (
                <div className="selected-chips">
                  {selectedNumbers.map((n) => (
                    <button
                      type="button"
                      key={n}
                      className="ticket-chip"
                      onClick={() => handleToggleSelectNumber(n)}
                      title="Quitar selección"
                    >
                      #{n} <X size={12} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="participant-phone">
                Teléfono o nota (opcional)
              </label>
              <input
                id="participant-phone"
                type="text"
                className="form-input"
                placeholder="Ej. 099 123 4567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="form-group">
              <span className="form-label">Estado del pago</span>
              <div className="status-toggle">
                <button
                  type="button"
                  className={`status-btn ${status === 'paid' ? 'active-paid' : ''}`}
                  onClick={() => setStatus('paid')}
                >
                  <CheckCircle2 size={16} /> Pagado
                </button>
                <button
                  type="button"
                  className={`status-btn ${status === 'pending' ? 'active-pending' : ''}`}
                  onClick={() => setStatus('pending')}
                >
                  <Clock size={16} /> Pendiente
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary">
              Guardar Registro
              {selectedNumbers.length > 0 && ` ($${selectedNumbers.length * TICKET_PRICE})`}
            </button>
          </form>

          <div className="tools-bar">
            <button type="button" className="btn-secondary" onClick={handleCopyAvailable}>
              <Copy size={14} /> Copiar libres
            </button>
            <button type="button" className="btn-secondary" onClick={handleExportCSV}>
              <Download size={14} /> Excel (CSV)
            </button>
            <button type="button" className="btn-secondary" onClick={handleExportJSON}>
              <Download size={14} /> Respaldo
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} /> Cargar
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleImportJSON}
            />
          </div>
        </aside>

        {/* Right: Ticket Grid / Participants List */}
        <main className="card">
          <div className="toolbar">
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
              >
                <Grid3X3 size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                Tabla (1–300)
              </button>
              <button
                type="button"
                className={`filter-pill ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => setViewMode('list')}
              >
                <Users size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                Participantes ({stats.sold})
              </button>
            </div>

            <div className="search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar nombre o boleto..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="toolbar" style={{ marginBottom: 10 }}>
            <div className="filter-pills">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'free', label: 'Disponibles' },
                { id: 'paid', label: 'Pagados' },
                { id: 'pending', label: 'Pendientes' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`filter-pill ${filter === f.id ? 'active' : ''}`}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {viewMode === 'grid' ? (
            <>
              <div className="legend">
                <span className="legend-item">
                  <span className="legend-dot free" /> Disponible
                </span>
                <span className="legend-item">
                  <span className="legend-dot selected" /> Seleccionado
                </span>
                <span className="legend-item">
                  <span className="legend-dot paid" /> Pagado
                </span>
                <span className="legend-item">
                  <span className="legend-dot pending" /> Pendiente
                </span>
              </div>

              {filteredNumbers.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '32px 0' }}>
                  No hay boletos que coincidan con el filtro actual.
                </p>
              ) : (
                <div className="ticket-grid">
                  {filteredNumbers.map((num) => {
                    const entry = tickets[num];
                    const isSelected = selectedNumbers.includes(num);
                    let cls = 'ticket-cell';
                    if (entry?.status === 'paid') cls += ' is-paid';
                    else if (entry?.status === 'pending') cls += ' is-pending';
                    else if (isSelected) cls += ' is-selected';

                    return (
                      <button
                        key={num}
                        type="button"
                        className={cls}
                        onClick={() => handleToggleSelectNumber(num)}
                        title={
                          entry
                            ? `#${num} - ${entry.name} (${entry.status === 'paid' ? 'Pagado' : 'Pendiente'})`
                            : `Seleccionar boleto #${num}`
                        }
                      >
                        <span>{num}</span>
                        {entry && (
                          <span className="ticket-owner-mini">
                            {entry.name.split(' ')[0]}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="participants-list">
              {soldEntries.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '32px 0' }}>
                  Aún no hay participantes registrados con este filtro.
                </p>
              ) : (
                soldEntries.map((item) => (
                  <div key={item.num} className="participant-row">
                    <div className={`ticket-badge ${item.status === 'pending' ? 'pending' : ''}`}>
                      #{item.num}
                    </div>
                    <div className="participant-info">
                      <div className="participant-name">{item.name}</div>
                      <div className="participant-meta">
                        <span>{item.status === 'paid' ? 'Pagado ($3)' : 'Pendiente por pagar'}</span>
                        {item.phone && <span>· {item.phone}</span>}
                      </div>
                    </div>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        title={item.status === 'paid' ? 'Marcar como pendiente' : 'Marcar como pagado'}
                        onClick={() => handleQuickToggleStatus(item.num)}
                      >
                        {item.status === 'paid' ? <CheckCircle2 size={16} /> : <Clock size={16} />}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Editar"
                        onClick={() => handleToggleSelectNumber(item.num)}
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        title="Liberar boleto"
                        onClick={() => handleReleaseTicket(item.num)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </main>
      </div>

      {/* Prizes Collapsible */}
      <section className="card prizes-card">
        <button
          type="button"
          onClick={() => setShowPrizes((v) => !v)}
          style={{
            width: '100%',
            background: 'none',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            color: 'var(--wine-900)',
            fontWeight: 700,
            fontSize: '1.05rem',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Gift size={20} /> Premios de la Rifa ({PRIZES.length})
          </span>
          {showPrizes ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>

        {showPrizes && (
          <div className="prizes-grid">
            {PRIZES.map((prize, idx) => (
              <div key={idx} className="prize-item">
                <span>🎁</span>
                <span>{prize}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <footer
        style={{
          textAlign: 'center',
          fontSize: '0.78rem',
          color: 'var(--text-muted)',
          marginTop: 24,
        }}
      >
        Los datos se guardan automáticamente en este navegador. Usa <strong>Respaldo</strong> o{' '}
        <strong>Excel (CSV)</strong> para guardar una copia o pasarla a otro dispositivo.
      </footer>

      {/* Edit Modal */}
      {editingTicket !== null && (
        <div className="modal-backdrop" onClick={() => setEditingTicket(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title" style={{ marginBottom: 0 }}>
                Boleto #{editingTicket}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingTicket(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit}>
              <div className="form-group">
                <label className="form-label">Nombre del participante</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Teléfono o nota</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.phone}
                  onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <span className="form-label">Estado</span>
                <div className="status-toggle">
                  <button
                    type="button"
                    className={`status-btn ${editForm.status === 'paid' ? 'active-paid' : ''}`}
                    onClick={() => setEditForm((f) => ({ ...f, status: 'paid' }))}
                  >
                    <CheckCircle2 size={16} /> Pagado
                  </button>
                  <button
                    type="button"
                    className={`status-btn ${editForm.status === 'pending' ? 'active-pending' : ''}`}
                    onClick={() => setEditForm((f) => ({ ...f, status: 'pending' }))}
                  >
                    <Clock size={16} /> Pendiente
                  </button>
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                  onClick={() => handleReleaseTicket(editingTicket)}
                >
                  <Trash2 size={15} /> Liberar
                </button>
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
