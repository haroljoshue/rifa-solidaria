import { useState, useEffect, useRef } from 'react';

const SPIN_MS = 13000;
const SIZE = 900;
const COLORS = ['#7a1329', '#f9e6ea', '#9b1c31', '#e2b4be'];

function drawWheel(canvas, entries) {
  const ctx = canvas.getContext('2d');
  const c = SIZE / 2;
  const r = c - 6;
  ctx.clearRect(0, 0, SIZE, SIZE);

  if (!entries.length) {
    ctx.fillStyle = '#f9e6ea';
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const step = (Math.PI * 2) / entries.length;
  const fontSize = Math.min(26, Math.max(7, r * step * 0.7));

  entries.forEach((entry, i) => {
    const start = -Math.PI / 2 + i * step;
    // Evita que el último segmento quede del mismo color que el primero
    let color = i % COLORS.length;
    if (i === entries.length - 1 && color === 0 && i > 0) color = 1;

    ctx.fillStyle = COLORS[color];
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, r, start, start + step);
    ctx.fill();

    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(start + step / 2);
    ctx.fillStyle = color % 2 === 0 ? '#ffffff' : '#5c0d1e';
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const label = entries.length <= 40 ? `#${entry.n} ${entry.name.slice(0, 16)}` : `${entry.n}`;
    ctx.fillText(label, r - 12, 0);
    ctx.restore();
  });
}

function randomIndex(length) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % length;
}

const WIN_EMOJIS = ['🎉', '🥳', '🏆', '🎊', '❤️', '👏'];
const OUT_EMOJIS = ['😢', '👋', '💔', '😅', '🙈'];
// Premio ya sorteado antes del en vivo: solo se presenta
const PRESENTED = { n: 215, name: 'Daniel Chala' };

// Explosión de emojis (y confeti para el ganador)
function Confetti({ emojis, confetti = false }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const width = (canvas.width = window.innerWidth);
    const height = (canvas.height = window.innerHeight);
    const colors = ['#7a1329', '#f59e0b', '#ec4899', '#22c55e', '#3b82f6', '#fde047'];
    const bursts = [
      [0.5, 0.45, 0],
      [0.2, 0.3, 500],
      [0.8, 0.3, 900],
      [0.35, 0.6, 1400],
      [0.65, 0.6, 1800],
    ];
    let pieces = [];
    let frame;
    let last = performance.now();
    const begin = last;

    // Cada emoji se dibuja una sola vez; en cada cuadro solo se copia la imagen
    const sprites = new Map(
      emojis.map((emoji) => {
        const sprite = document.createElement('canvas');
        sprite.width = sprite.height = 96;
        const sctx = sprite.getContext('2d');
        sctx.font = '72px sans-serif';
        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.fillText(emoji, 48, 52);
        return [emoji, sprite];
      })
    );

    const explode = (x, y) => {
      for (let i = 0; i < (confetti ? 70 : 12); i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 11;
        pieces.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 4,
          size: 5 + Math.random() * 7,
          spin: Math.random() * Math.PI,
          color: colors[i % colors.length],
          round: i % 3 === 0,
          emoji: !confetti || i % 10 === 0 ? emojis[Math.floor(Math.random() * emojis.length)] : null,
        });
      }
    };

    const tick = (now) => {
      const dt = Math.min((now - last) / 16.7, 3);
      last = now;
      while (bursts.length && now - begin >= bursts[0][2]) {
        const [x, y] = bursts.shift();
        explode(x * width, y * height);
      }

      ctx.clearRect(0, 0, width, height);
      pieces = pieces.filter((p) => p.y < height + 20);
      for (const p of pieces) {
        p.vx *= 0.98 ** dt;
        p.vy = p.vy * 0.98 ** dt + 0.25 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.spin += 0.2 * dt;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.fillStyle = p.color;
        if (p.emoji) {
          ctx.rotate(-p.spin + Math.sin(p.spin) * 0.4);
          const side = p.size * 3.8;
          ctx.drawImage(sprites.get(p.emoji), -side / 2, -side / 2, side, side);
        } else if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, (p.size / 2) * (1 + Math.abs(Math.cos(p.spin))));
        }
        ctx.restore();
      }

      if (pieces.length || bursts.length) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [emojis, confetti]);

  return <canvas ref={ref} className="confetti" aria-hidden="true" />;
}

export default function Raffle({ tickets }) {
  const [entries, setEntries] = useState([]);
  const [result, setResult] = useState(null); // { entry, out }
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [saved, setSaved] = useState(null); // ruleta real mientras se presenta
  const canvasRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    drawWheel(canvasRef.current, entries);
  }, [entries]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // Quien ya salió (eliminado o ganador) se quita antes de la siguiente jugada
  const remaining = () => entries.filter((e) => e.n !== result?.entry.n);

  const generate = () => {
    if (entries.length && !window.confirm('¿Generar de nuevo? Se reinicia la ruleta actual.')) return;
    setEntries(paidEntries());
    setResult(null);
  };

  const paidEntries = () =>
    Object.entries(tickets)
      .filter(([, t]) => t.status === 'paid')
      .map(([n, t]) => ({ n: Number(n), name: t.name }));

  const spinTo = (pool, index, out) => {
    const target = 360 - ((index + 0.5) * 360) / pool.length;
    setEntries(pool);
    setResult({ entry: pool[index], out });
    setSpinning(true);
    setRotation((current) => current - (current % 360) + 360 * 8 + target);
    timer.current = setTimeout(() => setSpinning(false), SPIN_MS);
  };

  // Presentación del premio ya sorteado; al cerrarla vuelve la ruleta real
  const togglePresentation = () => {
    if (saved) {
      setEntries(saved.entries);
      setResult(saved.result);
      setSaved(null);
      return;
    }
    setSaved({ entries, result });
    const { n, name } = PRESENTED;
    const pool = [...paidEntries().filter((e) => e.n !== n), { n, name }].sort((a, b) => a.n - b.n);
    setEntries(pool);
    setResult(null);
  };

  const spinPresentation = () =>
    spinTo(entries, entries.findIndex((e) => e.n === PRESENTED.n), false);

  // out = true elimina al que salga; false lo declara ganador
  const spin = (out) => {
    const pool = remaining();
    if (!pool.length || (out && pool.length < 2)) return;
    spinTo(pool, randomIndex(pool.length), out);
  };

  const total = entries.length;
  const left = remaining().length;

  return (
    <section className="panel raffle">
      <h2 className="panel-title">Sorteo en vivo</h2>

      <div className="raffle-controls">
        <button type="button" className="btn-ghost" disabled={spinning || Boolean(saved)} onClick={generate}>
          Generar ruleta
        </button>
        <button type="button" className="btn-ghost" disabled={spinning || Boolean(saved) || left < 2} onClick={() => spin(true)}>
          Eliminar participante
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={spinning || (saved ? Boolean(result) : !left)}
          onClick={saved ? spinPresentation : () => spin(false)}
        >
          {saved ? 'Girar (ya sorteado)' : 'Girar ganador'}
        </button>
      </div>

      <div className="raffle-wheel">
        <div className="raffle-pointer" />
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.3, 0.05, 0.08, 1)` : 'none',
          }}
        />
      </div>

      {!spinning && result && (
        <Confetti
          key={result.entry.n}
          emojis={result.out ? OUT_EMOJIS : WIN_EMOJIS}
          confetti={!result.out}
        />
      )}

      <p className="raffle-status" aria-live="polite">
        {spinning && 'Girando...'}
        {!spinning && result && (
          <strong key={result.entry.n} className="raffle-winner">
            {result.out ? 'Eliminado' : saved ? 'Ganador ' : 'Ganador'}: #{result.entry.n} {result.entry.name}
          </strong>
        )}
        {!spinning && !result &&
          (total ? `${total} participantes en la ruleta` : 'Genera la ruleta con los boletos pagados.')}
      </p>

      <button type="button" className="present-btn" disabled={spinning} onClick={togglePresentation}>
        {saved ? '✕' : '🎁'}
      </button>
    </section>
  );
}
