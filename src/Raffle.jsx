import { useState, useEffect, useRef } from 'react';

const SPIN_MS = 7000;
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

export default function Raffle({ tickets }) {
  const [entries, setEntries] = useState([]);
  const [winner, setWinner] = useState(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [count, setCount] = useState(1);
  const canvasRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    drawWheel(canvasRef.current, entries);
  }, [entries]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // El ganador anterior sale de la ruleta antes de la siguiente jugada
  const remaining = () => entries.filter((e) => e.n !== winner?.n);

  const generate = () => {
    if (entries.length && !window.confirm('¿Generar de nuevo? Se reinicia la ruleta actual.')) return;
    setEntries(
      Object.entries(tickets)
        .filter(([, t]) => t.status === 'paid')
        .map(([n, t]) => ({ n: Number(n), name: t.name }))
    );
    setWinner(null);
  };

  const eliminate = () => {
    const pool = remaining();
    const amount = Number(count);
    if (!Number.isInteger(amount) || amount < 1 || amount >= pool.length) {
      window.alert(`Puedes eliminar entre 1 y ${Math.max(pool.length - 1, 0)} participantes.`);
      return;
    }
    if (!window.confirm(`¿Eliminar ${amount} participante(s) al azar?`)) return;
    for (let i = 0; i < amount; i += 1) pool.splice(randomIndex(pool.length), 1);
    setEntries(pool);
    setWinner(null);
  };

  const spin = () => {
    const pool = remaining();
    if (!pool.length) return;
    const index = randomIndex(pool.length);
    const target = 360 - ((index + 0.5) * 360) / pool.length;
    setEntries(pool);
    setWinner(pool[index]);
    setSpinning(true);
    setRotation((current) => current - (current % 360) + 360 * 8 + target);
    timer.current = setTimeout(() => setSpinning(false), SPIN_MS);
  };

  const total = entries.length;

  return (
    <section className="panel raffle">
      <h2 className="panel-title">Sorteo en vivo</h2>

      <div className="raffle-controls">
        <button type="button" className="btn-ghost" disabled={spinning} onClick={generate}>
          Generar ruleta
        </button>
        <input
          type="number"
          className="input raffle-count"
          min="1"
          value={count}
          onChange={(e) => setCount(e.target.value)}
          aria-label="Cantidad a eliminar"
        />
        <button type="button" className="btn-ghost" disabled={spinning || !total} onClick={eliminate}>
          Eliminar participantes
        </button>
        <button type="button" className="btn-primary" disabled={spinning || !total} onClick={spin}>
          Girar ganador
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
            transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.8, 0.12, 1)` : 'none',
          }}
        />
      </div>

      <p className="raffle-status" aria-live="polite">
        {spinning && 'Girando...'}
        {!spinning && winner && (
          <strong className="raffle-winner">
            Ganador: #{winner.n} {winner.name}
          </strong>
        )}
        {!spinning && !winner &&
          (total ? `${total} participantes en la ruleta` : 'Genera la ruleta con los boletos pagados.')}
      </p>
    </section>
  );
}
