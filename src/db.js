// Everything is stored on the phone (IndexedDB). Nothing is sent anywhere.
import Dexie from 'dexie';

export const db = new Dexie('gym-tracker');
db.version(1).stores({
  // kind: 'weight' (kg × reps), 'bodyweight' (extra kg × reps), 'time' (seconds)
  exercises: '++id, muscle, createdAt',
  sets: '++id, exerciseId, muscle, date, ts',
  cardio: '++id, type, date, ts',
  checkins: 'date',
  settings: 'key',
});
// v2: an exercise stores what you're currently doing (weight/reps or time) directly,
// and gym days come only from the calendar's "I went" button.
db.version(2)
  .stores({ exercises: '++id, muscle, createdAt, updatedAt' })
  .upgrade(async (tx) => {
    const sets = await tx.table('sets').toArray();
    const latest = {};
    sets.forEach((s) => { if (!latest[s.exerciseId] || s.ts > latest[s.exerciseId].ts) latest[s.exerciseId] = s; });
    await tx.table('exercises').toCollection().modify((ex) => {
      const s = latest[ex.id];
      if (s) { ex.weight = s.weight; ex.reps = s.reps; ex.seconds = s.seconds; ex.updatedAt = s.ts; }
      else ex.updatedAt = ex.createdAt;
    });
    // Days you logged sets on count as days you went.
    const days = [...new Set(sets.map((s) => s.date))];
    await tx.table('checkins').bulkPut(days.map((date) => ({ date })));
  });

export const MUSCLES = [
  'Chest', 'Shoulders', 'Traps', 'Biceps', 'Triceps', 'Forearms', 'Abs', 'Obliques', 'Neck',
  'Lats', 'Upper back', 'Lower back', 'Glutes', 'Quads', 'Hamstrings', 'Adductors', 'Calves', 'Shins',
];

export const CARDIO_TYPES = ['Run', 'Walk', 'Incline walk', 'StairMaster', 'Elliptical', 'Bike', 'Row', 'Swim', 'Other'];

export function today() {
  return dateKey(new Date());
}

export function dateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(k, n) {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function hasValue(ex) {
  return ex.kind === 'time' ? !!ex.seconds : ex.reps != null && ex.reps !== '';
}

// What you're currently doing for an exercise, e.g. "75 kg × 5".
export function formatCurrent(ex) {
  return hasValue(ex) ? formatSet(ex, ex) : 'Not set yet';
}

export function formatSet(ex, s) {
  if (!s) return 'Not set yet';
  if (ex.kind === 'time') return formatDuration(s.seconds);
  if (ex.kind === 'bodyweight') return `${s.weight ? '+' + trim(s.weight) + ' kg' : 'Bodyweight'} × ${s.reps}`;
  return `${trim(s.weight)} kg × ${s.reps}`;
}

export function setScore(ex, s) {
  // Used to find a personal best: heaviest weight, then most reps; longest time for timed exercises.
  if (ex.kind === 'time') return s.seconds || 0;
  return (Number(s.weight) || 0) * 1000 + (Number(s.reps) || 0);
}

export function formatDuration(sec) {
  sec = Math.round(sec || 0);
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function trim(n) {
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
}

export async function getSetting(key, fallback) {
  const row = await db.settings.get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  return db.settings.put({ key, value });
}

export function requestPersistence() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

export async function exportBackup() {
  const data = {
    app: 'gym-tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    exercises: await db.exercises.toArray(),
    sets: await db.sets.toArray(),
    cardio: await db.cardio.toArray(),
    checkins: await db.checkins.toArray(),
    settings: await db.settings.toArray(),
  };
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'gym-tracker') throw new Error('This is not a Gym Tracker backup file.');
  await db.transaction('rw', db.exercises, db.sets, db.cardio, db.checkins, db.settings, async () => {
    await Promise.all([db.exercises.clear(), db.sets.clear(), db.cardio.clear(), db.checkins.clear(), db.settings.clear()]);
    await db.exercises.bulkAdd(data.exercises || []);
    await db.sets.bulkAdd(data.sets || []);
    await db.cardio.bulkAdd(data.cardio || []);
    await db.checkins.bulkAdd(data.checkins || []);
    await db.settings.bulkAdd(data.settings || []);
  });
}
