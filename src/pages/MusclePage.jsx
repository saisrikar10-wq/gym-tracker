import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, MUSCLES, today, parseKey, formatSet, setScore, trim, formatDuration } from '../db';
import { BackIcon, PlusIcon, TrashIcon } from '../components/Icons';
import LineChart from '../components/LineChart';
import Sheet from '../components/Sheet';

const SUGGEST = {
  Chest: ['Bench press', 'Incline dumbbell press', 'Cable fly', 'Dips', 'Push-ups', 'Chest press machine'],
  Shoulders: ['Overhead press', 'Lateral raise', 'Rear delt fly', 'Arnold press', 'Face pull'],
  Traps: ['Shrug', 'Upright row', "Farmer's carry"],
  Biceps: ['Barbell curl', 'Dumbbell curl', 'Hammer curl', 'Preacher curl', 'Cable curl'],
  Triceps: ['Pushdown', 'Skull crusher', 'Overhead extension', 'Close-grip bench', 'Dips'],
  Forearms: ['Wrist curl', 'Reverse curl', 'Dead hang'],
  Abs: ['Plank', 'Crunch', 'Hanging leg raise', 'Cable crunch', 'Ab wheel'],
  Obliques: ['Russian twist', 'Side plank', 'Woodchopper'],
  Neck: ['Neck curl', 'Neck extension'],
  Lats: ['Pull-up', 'Lat pulldown', 'Straight-arm pulldown', 'Chin-up'],
  'Upper back': ['Barbell row', 'Seated cable row', 'Dumbbell row', 'T-bar row'],
  'Lower back': ['Deadlift', 'Back extension', 'Good morning'],
  Glutes: ['Hip thrust', 'Glute bridge', 'Bulgarian split squat', 'Cable kickback'],
  Quads: ['Back squat', 'Leg press', 'Leg extension', 'Front squat', 'Lunges'],
  Hamstrings: ['Romanian deadlift', 'Leg curl', 'Nordic curl'],
  Adductors: ['Adductor machine', 'Copenhagen plank', 'Sumo squat'],
  Calves: ['Standing calf raise', 'Seated calf raise'],
  Shins: ['Tibialis raise'],
};
const TIME_HINT = /plank|hang|hold|carry/i;
const BW_HINT = /pull-up|chin-up|dips|push-up|nordic|leg raise|back extension/i;

function daysAgo(key) {
  const n = Math.round((parseKey(today()) - parseKey(key)) / 86400000);
  return n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}

export default function MusclePage() {
  const { name } = useParams();
  const muscle = decodeURIComponent(name || '');
  const navigate = useNavigate();
  const [pick, setPick] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  const exercises = useLiveQuery(() => db.exercises.where('muscle').equals(muscle).sortBy('createdAt'), [muscle]);
  const sets = useLiveQuery(() => db.sets.where('muscle').equals(muscle).sortBy('ts'), [muscle]);

  useEffect(() => {
    if (exercises && exercises.length && !exercises.some((e) => e.id === pick)) setPick(exercises[0].id);
  }, [exercises, pick]);

  if (!MUSCLES.includes(muscle)) return <Navigate to="/" replace />;
  const ex = exercises && exercises.find((e) => e.id === pick);
  const lastDate = sets && sets.length ? sets[sets.length - 1].date : null;

  return (
    <main className="page">
      <div className="row between">
        <button className="icon-btn" aria-label="Back to body" onClick={() => navigate('/')}><BackIcon /></button>
        <span className="muted small">{lastDate ? `Last trained ${daysAgo(lastDate)}` : 'Not trained yet'}</span>
      </div>
      <div>
        <h1 className="title" style={{ fontSize: 40 }}>{muscle}</h1>
        <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          {exercises ? `${exercises.length} exercise${exercises.length === 1 ? '' : 's'}` : ''}{sets ? ` · ${sets.length} ${sets.length === 1 ? 'set' : 'sets'} logged` : ''}
        </div>
      </div>

      {exercises && exercises.length === 0 && (
        <div className="empty">
          Add the exercises you do for your {muscle.toLowerCase()}, then log your sets to track your level.
          <div style={{ marginTop: 14 }}><button className="btn" onClick={() => setAdding(true)}><PlusIcon />Add exercise</button></div>
        </div>
      )}

      {ex && <Progress ex={ex} sets={(sets || []).filter((s) => s.exerciseId === ex.id)} />}

      {exercises && exercises.length > 0 && (
        <section className="list">
          <div className="row between">
            <h2 style={{ fontSize: 16 }}>Exercises</h2>
            <button className="btn outline small" onClick={() => setAdding(true)}><PlusIcon width="14" height="14" />Add exercise</button>
          </div>
          {exercises.map((e) => {
            const own = (sets || []).filter((s) => s.exerciseId === e.id);
            const last = own[own.length - 1];
            return (
              <button key={e.id} className={'item' + (e.id === pick ? ' on' : '')} onClick={() => setPick(e.id)}>
                <div className="grow">
                  <div className="name">{e.name}</div>
                  <div className="sub">{own.length ? `${own.length} ${own.length === 1 ? 'set' : 'sets'} · last ${daysAgo(last.date)}` : 'No sets yet'}</div>
                </div>
                <div className="val">{last ? formatSet(e, last) : '—'}</div>
              </button>
            );
          })}
        </section>
      )}

      {ex && <LogSet ex={ex} />}
      {ex && <History ex={ex} sets={(sets || []).filter((s) => s.exerciseId === ex.id)} onEdit={() => setEditing(ex)} />}

      <AddExercise open={adding} muscle={muscle} existing={exercises || []} onClose={() => setAdding(false)} onAdded={(id) => setPick(id)} />
      <EditExercise ex={editing} onClose={() => setEditing(null)} />
    </main>
  );
}

function Progress({ ex, sets }) {
  const points = useMemo(() => {
    const best = {};
    sets.forEach((s) => {
      const v = ex.kind === 'time' ? s.seconds : Number(s.weight) || 0;
      if (best[s.date] === undefined || v > best[s.date]) best[s.date] = v;
    });
    return Object.keys(best).sort().slice(-12).map((d) => ({ d, v: best[d] }));
  }, [ex, sets]);
  const last = sets[sets.length - 1];
  const pr = sets.reduce((b, s) => (!b || setScore(ex, s) > setScore(ex, b) ? s : b), null);
  let delta = '';
  if (points.length >= 2) {
    const diff = points[points.length - 1].v - points[0].v;
    if (diff) delta = ex.kind === 'time' ? `${diff > 0 ? '+' : '−'}${formatDuration(Math.abs(diff))}` : `${diff > 0 ? '+' : '−'}${trim(Math.abs(diff))} kg`;
  }
  return (
    <section className="card">
      <div className="row between" style={{ alignItems: 'baseline' }}>
        <span className="muted" style={{ fontSize: 13 }}>{ex.name} · current level</span>
        {delta && <span className="small" style={{ color: delta.startsWith('+') ? 'var(--accent)' : 'var(--accent-soft)', fontWeight: 600 }}>{delta} since start</span>}
      </div>
      <div style={{ font: "700 32px 'Space Grotesk', sans-serif", margin: '4px 0 2px' }}>{last ? formatSet(ex, last) : 'No sets yet'}</div>
      {pr && <div className="muted small" style={{ marginBottom: 10 }}>Best ever: {formatSet(ex, pr)}</div>}
      <LineChart points={points} label={`${ex.name} progress`} />
    </section>
  );
}

function LogSet({ ex }) {
  const [w, setW] = useState('');
  const [r, setR] = useState('');
  const [min, setMin] = useState('');
  const [sec, setSec] = useState('');
  const [date, setDate] = useState(today());
  const [flash, setFlash] = useState('');

  // Pre-fill with the last set so logging the same weight again is one tap.
  useEffect(() => {
    let live = true;
    db.sets.where('exerciseId').equals(ex.id).last().then((s) => {
      if (!live) return;
      setW(s && s.weight != null ? trim(s.weight) : '');
      setR(s && s.reps != null ? String(s.reps) : '');
      setMin(s && s.seconds ? String(Math.floor(s.seconds / 60)) : '');
      setSec(s && s.seconds ? String(s.seconds % 60) : '');
      setFlash('');
    });
    return () => { live = false; };
  }, [ex.id]);

  const isTime = ex.kind === 'time';
  const valid = isTime ? (Number(min) || 0) * 60 + (Number(sec) || 0) > 0 : Number(r) > 0 && (ex.kind === 'bodyweight' || Number(w) > 0);

  async function save(e) {
    e.preventDefault();
    if (!valid) return;
    const prev = await db.sets.where('exerciseId').equals(ex.id).toArray();
    const s = { exerciseId: ex.id, muscle: ex.muscle, date, ts: Date.now() };
    if (isTime) s.seconds = (Number(min) || 0) * 60 + (Number(sec) || 0);
    else { s.weight = Number(w) || 0; s.reps = Number(r); }
    await db.sets.add(s);
    const best = prev.reduce((m, p) => Math.max(m, setScore(ex, p)), 0);
    setFlash(prev.length && setScore(ex, s) > best ? 'New personal best!' : 'Saved');
    setTimeout(() => setFlash(''), 2200);
  }

  return (
    <form className="card" onSubmit={save}>
      <div className="row between" style={{ marginBottom: 10 }}>
        <span className="muted small">Log a set · <b style={{ color: 'var(--text)' }}>{ex.name}</b></span>
        {flash && <span className="small" style={{ color: flash.startsWith('New') ? 'var(--accent)' : 'var(--muted)', fontWeight: 700 }}>{flash}</span>}
      </div>
      <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
        {isTime ? (
          <>
            <label className="field">Minutes<input className="input" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} /></label>
            <label className="field">Seconds<input className="input" inputMode="numeric" value={sec} onChange={(e) => setSec(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>
          </>
        ) : (
          <>
            <label className="field">{ex.kind === 'bodyweight' ? 'Extra kg' : 'Weight (kg)'}<input className="input" inputMode="decimal" placeholder={ex.kind === 'bodyweight' ? '0' : ''} value={w} onChange={(e) => setW(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /></label>
            <label className="field">Reps<input className="input" inputMode="numeric" value={r} onChange={(e) => setR(e.target.value.replace(/\D/g, ''))} /></label>
          </>
        )}
        <button className="btn" type="submit" disabled={!valid}>Save</button>
      </div>
      <label className="field" style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        Date
        <input type="date" className="input text" style={{ height: 36, width: 'auto' }} value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} />
      </label>
    </form>
  );
}

function History({ ex, sets, onEdit }) {
  const byDay = {};
  [...sets].reverse().forEach((s) => (byDay[s.date] ||= []).push(s));
  const days = Object.keys(byDay).slice(0, 8);
  return (
    <section className="list">
      <div className="row between">
        <h2 style={{ fontSize: 16 }}>History</h2>
        <button className="btn ghost small" onClick={onEdit}>Edit exercise</button>
      </div>
      {days.length === 0 && <div className="muted small">Your sets will show up here.</div>}
      {days.map((d) => (
        <div key={d} className="card" style={{ padding: '10px 14px' }}>
          <div className="muted small" style={{ marginBottom: 6 }}>{parseKey(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</div>
          {byDay[d].map((s) => (
            <div key={s.id} className="row between" style={{ minHeight: 36 }}>
              <span style={{ fontWeight: 600 }}>{formatSet(ex, s)}</span>
              <button className="icon-btn" style={{ width: 36, height: 36, border: 0, background: 'transparent', color: 'var(--faint)' }}
                aria-label={`Delete set ${formatSet(ex, s)}`}
                onClick={() => confirm('Delete this set?') && db.sets.delete(s.id)}>
                <TrashIcon />
              </button>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

function KindPicker({ kind, setKind }) {
  const kinds = [['weight', 'Weight × reps'], ['bodyweight', 'Bodyweight'], ['time', 'Time']];
  return (
    <div className="chips">
      {kinds.map(([k, label]) => (
        <button type="button" key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{label}</button>
      ))}
    </div>
  );
}

function AddExercise({ open, muscle, existing, onClose, onAdded }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('weight');
  useEffect(() => { if (open) { setName(''); setKind('weight'); } }, [open]);
  const taken = new Set(existing.map((e) => e.name.toLowerCase()));
  const ideas = (SUGGEST[muscle] || []).filter((n) => !taken.has(n.toLowerCase()));
  function choose(n) {
    setName(n);
    setKind(TIME_HINT.test(n) ? 'time' : BW_HINT.test(n) ? 'bodyweight' : 'weight');
  }
  async function add(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const id = await db.exercises.add({ muscle, name: n, kind, createdAt: Date.now() });
    onAdded(id);
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} label="Add exercise">
      <form onSubmit={add} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 22 }}>Add a {muscle.toLowerCase()} exercise</h2>
        {ideas.length > 0 && (
          <div className="chips">
            {ideas.map((n) => <button type="button" key={n} className={'chip' + (name === n ? ' on' : '')} onClick={() => choose(n)}>{n}</button>)}
          </div>
        )}
        <label className="field">Name<input className="input text" placeholder="e.g. Bench press" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="field">How do you measure it?<KindPicker kind={kind} setKind={setKind} /></div>
        <div className="row">
          <button type="button" className="btn ghost grow" onClick={onClose}>Cancel</button>
          <button className="btn grow" disabled={!name.trim()}>Add</button>
        </div>
      </form>
    </Sheet>
  );
}

function EditExercise({ ex, onClose }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('weight');
  useEffect(() => { if (ex) { setName(ex.name); setKind(ex.kind); } }, [ex]);
  async function save(e) {
    e.preventDefault();
    if (!name.trim()) return;
    await db.exercises.update(ex.id, { name: name.trim(), kind });
    onClose();
  }
  async function remove() {
    if (!confirm(`Delete ${ex.name} and all its sets? This can't be undone.`)) return;
    await db.transaction('rw', db.exercises, db.sets, async () => {
      await db.sets.where('exerciseId').equals(ex.id).delete();
      await db.exercises.delete(ex.id);
    });
    onClose();
  }
  return (
    <Sheet open={!!ex} onClose={onClose} label="Edit exercise">
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 22 }}>Edit exercise</h2>
        <label className="field">Name<input className="input text" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="field">How do you measure it?<KindPicker kind={kind} setKind={setKind} /></div>
        <div className="row">
          <button type="button" className="btn danger" onClick={remove}><TrashIcon />Delete</button>
          <span className="grow" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={!name.trim()}>Save</button>
        </div>
      </form>
    </Sheet>
  );
}
