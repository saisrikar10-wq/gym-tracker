import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, MUSCLES, formatCurrent, trim } from '../db';
import { BackIcon, PlusIcon, TrashIcon } from '../components/Icons';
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

function ago(ts) {
  if (!ts) return '';
  const days = Math.floor((Date.now() - ts) / 86400000);
  return days <= 0 ? 'Updated today' : days === 1 ? 'Updated yesterday' : `Updated ${days} days ago`;
}

export default function MusclePage() {
  const { name } = useParams();
  const muscle = decodeURIComponent(name || '');
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(null); // null | { mode: 'add' } | { mode: 'edit', ex }

  const exercises = useLiveQuery(() => db.exercises.where('muscle').equals(muscle).sortBy('createdAt'), [muscle]);

  if (!MUSCLES.includes(muscle)) return <Navigate to="/" replace />;

  return (
    <main className="page">
      <div className="row between">
        <button className="icon-btn" aria-label="Back to body" onClick={() => navigate('/')}><BackIcon /></button>
      </div>
      <div>
        <h1 className="title" style={{ fontSize: 40 }}>{muscle}</h1>
        <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          {exercises ? `${exercises.length} exercise${exercises.length === 1 ? '' : 's'} · what you're currently doing` : ''}
        </div>
      </div>

      {exercises && exercises.length === 0 && (
        <div className="empty">
          Add the exercises you do for your {muscle.toLowerCase()} and the weight you're on, so you remember it next time.
          <div style={{ marginTop: 14 }}><button className="btn" onClick={() => setSheet({ mode: 'add' })}><PlusIcon />Add exercise</button></div>
        </div>
      )}

      {exercises && exercises.length > 0 && (
        <section className="list">
          {exercises.map((e) => (
            <button key={e.id} className="item" style={{ minHeight: 72 }} onClick={() => setSheet({ mode: 'edit', ex: e })}>
              <div className="grow">
                <div className="name" style={{ fontSize: 15 }}>{e.name}</div>
                <div className="sub">{ago(e.updatedAt)}</div>
              </div>
              <div className="val" style={{ fontSize: 20 }}>{formatCurrent(e)}</div>
            </button>
          ))}
          <button className="btn outline" style={{ marginTop: 4 }} onClick={() => setSheet({ mode: 'add' })}><PlusIcon width="14" height="14" />Add exercise</button>
          <p className="muted small" style={{ margin: '4px 0 0' }}>Tap an exercise to change the weight when you go up.</p>
        </section>
      )}

      <ExerciseSheet sheet={sheet} muscle={muscle} existing={exercises || []} onClose={() => setSheet(null)} />
    </main>
  );
}

function ExerciseSheet({ sheet, muscle, existing, onClose }) {
  const editing = sheet && sheet.mode === 'edit' ? sheet.ex : null;
  const [name, setName] = useState('');
  const [kind, setKind] = useState('weight');
  const [w, setW] = useState('');
  const [r, setR] = useState('');
  const [min, setMin] = useState('');
  const [sec, setSec] = useState('');

  useEffect(() => {
    if (!sheet) return;
    const e = editing || {};
    setName(e.name || '');
    setKind(e.kind || 'weight');
    setW(e.weight != null && e.weight !== '' ? trim(e.weight) : '');
    setR(e.reps != null ? String(e.reps) : '');
    setMin(e.seconds ? String(Math.floor(e.seconds / 60)) : '');
    setSec(e.seconds ? String(e.seconds % 60) : '');
  }, [sheet]);

  const taken = new Set(existing.map((e) => e.name.toLowerCase()));
  const ideas = editing ? [] : (SUGGEST[muscle] || []).filter((n) => !taken.has(n.toLowerCase()));
  function choose(n) {
    setName(n);
    setKind(TIME_HINT.test(n) ? 'time' : BW_HINT.test(n) ? 'bodyweight' : 'weight');
  }

  async function save(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const data = { name: n, kind, updatedAt: Date.now() };
    if (kind === 'time') {
      const total = (Number(min) || 0) * 60 + (Number(sec) || 0);
      Object.assign(data, { seconds: total || null, weight: null, reps: null });
    } else {
      Object.assign(data, { weight: w === '' ? (kind === 'bodyweight' ? 0 : null) : Number(w), reps: r === '' ? null : Number(r), seconds: null });
    }
    if (editing) await db.exercises.update(editing.id, data);
    else await db.exercises.add({ ...data, muscle, createdAt: Date.now() });
    onClose();
  }

  async function remove() {
    if (!confirm(`Delete ${editing.name}?`)) return;
    await db.exercises.delete(editing.id);
    onClose();
  }

  const kinds = [['weight', 'Weight × reps'], ['bodyweight', 'Bodyweight'], ['time', 'Time']];
  return (
    <Sheet open={!!sheet} onClose={onClose} label={editing ? 'Edit exercise' : 'Add exercise'}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 22 }}>{editing ? editing.name : `Add a ${muscle.toLowerCase()} exercise`}</h2>
        {ideas.length > 0 && (
          <div className="chips">
            {ideas.map((n) => <button type="button" key={n} className={'chip' + (name === n ? ' on' : '')} onClick={() => choose(n)}>{n}</button>)}
          </div>
        )}
        <label className="field">Name<input className="input text" placeholder="e.g. Bench press" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="field">How do you measure it?
          <div className="chips">
            {kinds.map(([k, label]) => <button type="button" key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{label}</button>)}
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {kind === 'time' ? (
            <>
              <label className="field">Minutes<input className="input" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} /></label>
              <label className="field">Seconds<input className="input" inputMode="numeric" value={sec} onChange={(e) => setSec(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>
            </>
          ) : (
            <>
              <label className="field">{kind === 'bodyweight' ? 'Extra kg (optional)' : 'Weight (kg)'}<input className="input" inputMode="decimal" value={w} onChange={(e) => setW(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /></label>
              <label className="field">Reps<input className="input" inputMode="numeric" value={r} onChange={(e) => setR(e.target.value.replace(/\D/g, ''))} /></label>
            </>
          )}
        </div>
        <div className="row">
          {editing && <button type="button" className="btn danger" aria-label="Delete exercise" onClick={remove}><TrashIcon /></button>}
          <button type="button" className="btn ghost grow" onClick={onClose}>Cancel</button>
          <button className="btn grow" disabled={!name.trim()}>Save</button>
        </div>
      </form>
    </Sheet>
  );
}
