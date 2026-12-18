import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, CARDIO_TYPES, today, addDays, parseKey, getSetting, setSetting, trim, formatDuration } from '../db';
import { PlayIcon, PlusIcon, TrashIcon } from '../components/Icons';
import Sheet from '../components/Sheet';

const TIMER_KEY = 'gym-cardio-timer';
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const BADGE = { Run: 'RUN', Walk: 'WALK', 'Incline walk': 'INCL', Bike: 'BIKE', Row: 'ROW', StairMaster: 'STAIR', Stairs: 'STAIR', Elliptical: 'ELLIP', Swim: 'SWIM' };
const badge = (t) => BADGE[t] || t.slice(0, 4).toUpperCase();

export default function CardioPage() {
  const [filter, setFilter] = useState('All');
  const [logOpen, setLogOpen] = useState(false);
  const [prefill, setPrefill] = useState(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [timer, setTimer] = useState(() => {
    try { return JSON.parse(localStorage.getItem(TIMER_KEY)); } catch { return null; }
  });
  const [, tick] = useState(0);

  const all = useLiveQuery(() => db.cardio.orderBy('ts').reverse().toArray(), [], []);
  const goal = useLiveQuery(() => getSetting('cardioGoal', 150), [], 150);

  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [timer]);

  const t = today();
  const monday = addDays(t, -((parseKey(t).getDay() + 6) % 7));
  const week = all.filter((c) => c.date >= monday && c.date <= t);
  const weekMin = week.reduce((s, c) => s + (Number(c.minutes) || 0), 0);
  const weekKm = week.reduce((s, c) => s + (Number(c.distance) || 0), 0);
  const perDay = DAYS.map((_, i) => {
    const k = addDays(monday, i);
    return { k, min: all.filter((c) => c.date === k).reduce((s, c) => s + (Number(c.minutes) || 0), 0) };
  });
  const maxDay = Math.max(30, ...perDay.map((d) => d.min));
  const shown = (filter === 'All' ? all : all.filter((c) => c.type === filter)).slice(0, 20);

  const R = 56, C = 2 * Math.PI * R, frac = Math.min(1, weekMin / (goal || 1));

  function startTimer() {
    const v = { start: Date.now(), type: filter === 'All' ? 'Run' : filter };
    localStorage.setItem(TIMER_KEY, JSON.stringify(v));
    setTimer(v);
  }
  function stopTimer() {
    const mins = Math.max(1, Math.round((Date.now() - timer.start) / 60000));
    localStorage.removeItem(TIMER_KEY);
    setPrefill({ type: timer.type, minutes: String(mins) });
    setTimer(null);
    setLogOpen(true);
  }

  return (
    <main className="page" style={{ background: 'radial-gradient(90% 40% at 30% 10%, var(--glow-bg) 0%, rgba(11,11,14,0) 65%)' }}>
      <header className="row between" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">This week</div>
          <h1 className="title" style={{ marginTop: 4 }}>Cardio</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="icon-btn" aria-label="Log a cardio session" onClick={() => { setPrefill(null); setLogOpen(true); }}><PlusIcon /></button>
          {!timer && <button className="btn" onClick={startTimer}><PlayIcon />Start</button>}
        </div>
      </header>

      {timer && (
        <section className="card row" style={{ borderColor: 'var(--accent)', boxShadow: '0 0 24px rgba(var(--accent-rgb),.15)' }}>
          <div className="grow">
            <div className="muted small">{timer.type} in progress</div>
            <div style={{ font: "700 30px 'Space Grotesk', sans-serif", color: 'var(--accent)' }}>{formatDuration((Date.now() - timer.start) / 1000)}</div>
          </div>
          <div className="chips" style={{ maxWidth: 150, justifyContent: 'flex-end' }}>
            <select className="chip" aria-label="Activity" value={timer.type} onChange={(e) => { const v = { ...timer, type: e.target.value }; localStorage.setItem(TIMER_KEY, JSON.stringify(v)); setTimer(v); }}>
              {CARDIO_TYPES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <button className="btn" onClick={stopTimer}>Stop</button>
        </section>
      )}

      <section className="card row" style={{ gap: 18 }}>
        <button onClick={() => setGoalOpen(true)} aria-label={`${weekMin} of ${goal} minutes this week. Change goal`} style={{ position: 'relative', width: 136, height: 136, flex: 'none', background: 'none', border: 0, padding: 0 }}>
          <svg width="136" height="136" viewBox="0 0 136 136" aria-hidden="true">
            <circle cx="68" cy="68" r={R} fill="none" stroke="#24242c" strokeWidth="12" />
            <circle cx="68" cy="68" r={R} fill="none" style={{ stroke: 'var(--accent)', filter: 'drop-shadow(0 0 6px rgba(var(--accent-rgb),.5))', transition: 'stroke-dasharray .6s' }} strokeWidth="12" strokeLinecap="round"
              strokeDasharray={`${frac * C} ${C}`} transform="rotate(-90 68 68)" />
          </svg>
          <span style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <b style={{ font: "700 30px 'Space Grotesk', sans-serif", lineHeight: 1 }}>{weekMin}</b>
            <small className="muted" style={{ fontSize: 11, marginTop: 2 }}>of {goal} min</small>
          </span>
        </button>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div><b style={{ font: "700 20px 'Space Grotesk', sans-serif" }}>{trim(Math.round(weekKm * 10) / 10)} km</b><div className="muted small">Distance</div></div>
          <div><b style={{ font: "700 20px 'Space Grotesk', sans-serif" }}>{week.length}</b><div className="muted small">Sessions</div></div>
          <div><b style={{ font: "700 20px 'Space Grotesk', sans-serif" }}>{week.length ? Math.round(weekMin / week.length) : 0} min</b><div className="muted small">Average</div></div>
        </div>
      </section>

      <div className="chips">
        {['All', ...CARDIO_TYPES].map((c) => (
          <button key={c} className={'chip' + (filter === c ? ' on' : '')} onClick={() => setFilter(c)}>{c}</button>
        ))}
      </div>

      <section className="card">
        <div className="muted small" style={{ marginBottom: 10 }}>Minutes per day</div>
        <div className="row" style={{ alignItems: 'flex-end', height: 70, gap: 10 }}>
          {perDay.map((d) => (
            <div key={d.k} className="grow" title={`${d.min} min`} style={{ height: Math.max(4, (d.min / maxDay) * 70), borderRadius: 6, background: d.k > t ? '#1a1a20' : d.min ? 'var(--accent)' : '#24242c' }} />
          ))}
        </div>
        <div className="row muted" style={{ gap: 10, marginTop: 6, fontSize: 11 }}>
          {perDay.map((d, i) => <span key={d.k} className="grow" style={{ textAlign: 'center', color: d.k === t ? 'var(--text)' : undefined }}>{DAYS[i]}</span>)}
        </div>
      </section>

      <section className="list">
        <h2 style={{ fontSize: 16 }}>Recent</h2>
        {shown.length === 0 && <div className="empty">No {filter === 'All' ? 'cardio' : filter.toLowerCase()} sessions yet. Tap Start to time one, or + to log one.</div>}
        {shown.map((c) => (
          <div key={c.id} className="item">
            <div style={{ width: 40, height: 40, borderRadius: 11, background: 'var(--accent-dim)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: "700 11px 'Space Grotesk', sans-serif", flex: 'none' }}>
              {badge(c.type)}
            </div>
            <div className="grow">
              <div className="name">{c.type}</div>
              <div className="sub">
                {c.date === t ? 'Today' : parseKey(c.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                {c.distance ? ` · ${trim(c.distance)} km · ${formatDuration((c.minutes * 60) / c.distance)} /km` : ''}
              </div>
            </div>
            <div className="val">{c.minutes} min</div>
            <button className="icon-btn" style={{ width: 36, height: 36, border: 0, background: 'transparent', color: 'var(--faint)' }}
              aria-label={`Delete ${c.type} session`} onClick={() => confirm('Delete this session?') && db.cardio.delete(c.id)}>
              <TrashIcon />
            </button>
          </div>
        ))}
      </section>

      <LogCardio open={logOpen} prefill={prefill} onClose={() => setLogOpen(false)} />
      <GoalSheet open={goalOpen} goal={goal} onClose={() => setGoalOpen(false)} />
    </main>
  );
}

function LogCardio({ open, prefill, onClose }) {
  const [type, setType] = useState('Run');
  const [minutes, setMinutes] = useState('');
  const [distance, setDistance] = useState('');
  const [date, setDate] = useState(today());
  useEffect(() => {
    if (!open) return;
    setType(prefill?.type || 'Run');
    setMinutes(prefill?.minutes || '');
    setDistance('');
    setDate(today());
  }, [open, prefill]);
  async function save(e) {
    e.preventDefault();
    if (!(Number(minutes) > 0)) return;
    await db.cardio.add({ type, minutes: Number(minutes), distance: Number(distance) || 0, date, ts: Date.now() });
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} label="Log cardio">
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 22 }}>Log cardio</h2>
        <div className="chips">
          {CARDIO_TYPES.map((c) => <button type="button" key={c} className={'chip' + (type === c ? ' on' : '')} onClick={() => setType(c)}>{c}</button>)}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <label className="field">Minutes<input className="input" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} /></label>
          <label className="field">Distance (km, optional)<input className="input" inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /></label>
        </div>
        <label className="field">Date<input type="date" className="input text" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} /></label>
        <div className="row">
          <button type="button" className="btn ghost grow" onClick={onClose}>Cancel</button>
          <button className="btn grow" disabled={!(Number(minutes) > 0)}>Save</button>
        </div>
      </form>
    </Sheet>
  );
}

function GoalSheet({ open, goal, onClose }) {
  const [v, setV] = useState('');
  useEffect(() => { if (open) setV(String(goal)); }, [open, goal]);
  async function save(e) {
    e.preventDefault();
    if (!(Number(v) > 0)) return;
    await setSetting('cardioGoal', Number(v));
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} label="Weekly cardio goal">
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 22 }}>Weekly cardio goal</h2>
        <label className="field">Minutes per week<input className="input" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} /></label>
        <span className="muted small">Health guidelines suggest at least 150 minutes of moderate cardio a week.</span>
        <div className="row">
          <button type="button" className="btn ghost grow" onClick={onClose}>Cancel</button>
          <button className="btn grow" disabled={!(Number(v) > 0)}>Save</button>
        </div>
      </form>
    </Sheet>
  );
}
