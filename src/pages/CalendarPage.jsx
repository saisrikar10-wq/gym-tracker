import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, activityByDay, today, dateKey, addDays, parseKey, formatSet } from '../db';
import { BackIcon, NextIcon } from '../components/Icons';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function streaks(map) {
  const t = today();
  // Current streak: counts back from today (or yesterday, if today isn't logged yet).
  let d = map[t] ? t : addDays(t, -1);
  let cur = 0;
  while (map[d]) { cur++; d = addDays(d, -1); }
  const days = Object.keys(map).sort();
  let best = 0, run = 0, prev = null;
  days.forEach((k) => {
    run = prev && addDays(prev, 1) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  });
  return { cur, best };
}

export default function CalendarPage() {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sel, setSel] = useState(today());
  const map = useLiveQuery(activityByDay, [], {});

  const first = new Date(ym.y, ym.m, 1);
  const offset = (first.getDay() + 6) % 7; // weeks start on Monday
  const nDays = new Date(ym.y, ym.m + 1, 0).getDate();
  const t = today();
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let n = 1; n <= nDays; n++) cells.push(dateKey(new Date(ym.y, ym.m, n)));

  const monthPrefix = `${ym.y}-${String(ym.m + 1).padStart(2, '0')}`;
  const monthCount = Object.keys(map).filter((k) => k.startsWith(monthPrefix)).length;
  const { cur, best } = useMemo(() => streaks(map), [map]);
  const yearCount = Object.keys(map).filter((k) => k.startsWith(String(now.getFullYear()))).length;

  // Last 22 weeks, Monday to Sunday columns, ending this week.
  const heat = useMemo(() => {
    const mondayThisWeek = addDays(t, -((parseKey(t).getDay() + 6) % 7));
    const start = addDays(mondayThisWeek, -21 * 7);
    const out = [];
    for (let i = 0; i < 22 * 7; i++) {
      const k = addDays(start, i);
      const a = map[k];
      const lvl = k > t ? -1 : !a ? 0 : a.weights && a.cardio ? 3 : a.weights || a.cardio ? 2 : 1;
      out.push({ k, lvl });
    }
    return out;
  }, [map, t]);

  function shift(n) {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  }
  const isCurrentMonth = ym.y === now.getFullYear() && ym.m === now.getMonth();

  return (
    <main className="page">
      <header className="row between" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">{ym.y}</div>
          <h1 className="title" style={{ marginTop: 4 }}>{MONTHS[ym.m]}</h1>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button className="icon-btn" aria-label="Previous month" onClick={() => shift(-1)}><BackIcon /></button>
          <button className="icon-btn" aria-label="Next month" onClick={() => shift(1)} disabled={isCurrentMonth} style={{ opacity: isCurrentMonth ? 0.4 : 1 }}><NextIcon /></button>
        </div>
      </header>

      <div className="tiles">
        <div className="tile"><b>{monthCount}<span> {monthCount === 1 ? 'day' : 'days'}</span></b><small>This month</small></div>
        <div className="tile"><b style={{ color: 'var(--accent)' }}>{cur}<span> {cur === 1 ? 'day' : 'days'}</span></b><small>Current streak</small></div>
        <div className="tile"><b>{best}<span> {best === 1 ? 'day' : 'days'}</span></b><small>Best streak</small></div>
      </div>

      <section className="card" style={{ padding: '14px 12px' }}>
        <div className="cal-head" aria-hidden="true"><div>M</div><div>T</div><div>W</div><div>T</div><div>F</div><div>S</div><div>S</div></div>
        <div className="cal-grid">
          {cells.map((k, i) => {
            if (!k) return <div key={'b' + i} />;
            const a = map[k];
            const cls = a ? (a.weights && a.cardio ? 'wc' : a.weights ? 'w' : a.cardio ? 'c' : 'k') : '';
            return (
              <button key={k}
                className={`day ${cls} ${k === t ? 'today' : ''} ${k === sel ? 'sel' : ''} ${k > t ? 'future' : ''}`}
                aria-label={parseKey(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + (a ? ', gym day' : '')}
                aria-pressed={k === sel}
                onClick={() => setSel(k)}>
                {Number(k.slice(8))}
              </button>
            );
          })}
        </div>
        <div className="legend">
          <span><i style={{ background: 'var(--accent)' }} />Weights</span>
          <span><i style={{ background: 'var(--peach)' }} />Cardio</span>
          <span><i style={{ background: 'var(--accent-dim)' }} />Went (no log)</span>
          <span><i style={{ border: '2px solid var(--text)' }} />Today</span>
        </div>
      </section>

      <DayDetail date={sel} activity={map[sel]} />

      <section>
        <div className="row between small" style={{ marginBottom: 8 }}>
          <b>Last 22 weeks</b><span className="muted">{yearCount} gym days in {now.getFullYear()}</span>
        </div>
        <div className="heat" style={{ gridTemplateColumns: 'repeat(22, minmax(0, 1fr))' }} role="img" aria-label="How often you trained over the last 22 weeks">
          {heat.map((h) => (
            <div key={h.k} style={{ background: h.lvl < 0 ? 'transparent' : ['#1d1d24', 'var(--accent-dim)', 'var(--accent-mid)', 'var(--accent)'][h.lvl] }} />
          ))}
        </div>
      </section>
    </main>
  );
}

function DayDetail({ date, activity }) {
  const info = useLiveQuery(async () => {
    const sets = await db.sets.where('date').equals(date).toArray();
    const cardio = await db.cardio.where('date').equals(date).toArray();
    const exIds = [...new Set(sets.map((s) => s.exerciseId))];
    const exs = await db.exercises.bulkGet(exIds);
    const byEx = exIds.map((id, i) => {
      const own = sets.filter((s) => s.exerciseId === id);
      return { ex: exs[i], count: own.length, top: own.reduce((b, s) => (!b || (s.weight || s.seconds || 0) > (b.weight || b.seconds || 0) ? s : b), null) };
    }).filter((r) => r.ex);
    return { byEx, cardio };
  }, [date]);
  const label = date === today() ? 'Today' : parseKey(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const future = date > today();
  const logged = info && (info.byEx.length || info.cardio.length);

  async function toggleCheckin() {
    if (activity && activity.checkin) await db.checkins.delete(date);
    else await db.checkins.put({ date });
  }

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="row between">
        <b>{label}</b>
        {!future && !logged && (
          <button className="btn small" style={activity && activity.checkin ? {} : { background: 'var(--surface-2)', color: 'var(--text)' }} onClick={toggleCheckin}>
            {activity && activity.checkin ? 'Went to the gym ✓' : 'I went to the gym'}
          </button>
        )}
      </div>
      {future && <span className="muted small">Nothing yet.</span>}
      {!future && info && !logged && <span className="muted small">{activity && activity.checkin ? 'Marked as a gym day.' : 'Rest day. Log sets on a muscle page, or tap the button if you went.'}</span>}
      {info && info.byEx.map((r) => (
        <Link key={r.ex.id} to={'/muscle/' + encodeURIComponent(r.ex.muscle)} className="row between" style={{ minHeight: 30 }}>
          <span><span style={{ color: 'var(--accent)', fontWeight: 700 }}>{r.ex.muscle}</span> · {r.ex.name}</span>
          <span className="muted small">{r.count} {r.count === 1 ? 'set' : 'sets'} · {formatSet(r.ex, r.top)}</span>
        </Link>
      ))}
      {info && info.cardio.map((c) => (
        <div key={c.id} className="row between" style={{ minHeight: 30 }}>
          <span><span style={{ color: 'var(--peach)', fontWeight: 700 }}>Cardio</span> · {c.type}</span>
          <span className="muted small">{c.minutes} min{c.distance ? ` · ${c.distance} km` : ''}</span>
        </div>
      ))}
    </section>
  );
}

