import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, today, dateKey, addDays, parseKey } from '../db';
import { BackIcon, NextIcon } from '../components/Icons';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function toggleDay(date, went) {
  return went ? db.checkins.delete(date) : db.checkins.put({ date });
}

const plural = (n) => (n === 1 ? 'day' : 'days');

export default function CalendarPage() {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sel, setSel] = useState(null);
  const went = useLiveQuery(async () => new Set((await db.checkins.toArray()).map((c) => c.date)), [], new Set());

  const t = today();
  const wentToday = went.has(t);
  const first = new Date(ym.y, ym.m, 1);
  const offset = (first.getDay() + 6) % 7; // weeks start on Monday
  const nDays = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let n = 1; n <= nDays; n++) cells.push(dateKey(new Date(ym.y, ym.m, n)));

  const monday = addDays(t, -((parseKey(t).getDay() + 6) % 7));
  const all = [...went];
  const weekCount = all.filter((k) => k >= monday && k <= t).length;
  const monthCount = all.filter((k) => k.startsWith(t.slice(0, 7))).length;
  const yearCount = all.filter((k) => k.startsWith(t.slice(0, 4))).length;

  // Last 22 weeks, Monday to Sunday columns, ending this week.
  const heat = useMemo(() => {
    const start = addDays(monday, -21 * 7);
    return Array.from({ length: 22 * 7 }, (_, i) => {
      const k = addDays(start, i);
      return { k, c: k > t ? 'transparent' : went.has(k) ? 'var(--accent)' : '#1d1d24' };
    });
  }, [went, monday, t]);

  function shift(n) {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
    setSel(null);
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

      <button className={'btn' + (wentToday ? ' ghost' : '')} style={{ height: 58, fontSize: 17, borderRadius: 18 }}
        onClick={() => toggleDay(t, wentToday)}>
        {wentToday ? '✓ You went today · tap to undo' : 'I went to the gym today'}
      </button>

      <div className="tiles">
        <div className="tile"><b>{weekCount}<span> {plural(weekCount)}</span></b><small>This week</small></div>
        <div className="tile"><b style={{ color: 'var(--accent)' }}>{monthCount}<span> {plural(monthCount)}</span></b><small>This month</small></div>
        <div className="tile"><b>{yearCount}<span> {plural(yearCount)}</span></b><small>This year</small></div>
      </div>

      <section className="card" style={{ padding: '14px 12px' }}>
        <div className="cal-head" aria-hidden="true"><div>M</div><div>T</div><div>W</div><div>T</div><div>F</div><div>S</div><div>S</div></div>
        <div className="cal-grid">
          {cells.map((k, i) => {
            if (!k) return <div key={'b' + i} />;
            const g = went.has(k);
            return (
              <button key={k}
                className={`day ${g ? 'w' : ''} ${k === t ? 'today' : ''} ${k === sel ? 'sel' : ''} ${k > t ? 'future' : ''}`}
                disabled={k > t}
                aria-label={parseKey(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + (g ? ', went to the gym' : '')}
                aria-pressed={k === sel}
                onClick={() => setSel(k === sel ? null : k)}>
                {Number(k.slice(8))}
              </button>
            );
          })}
        </div>
        <div className="legend">
          <span><i style={{ background: 'var(--accent)' }} />Went to the gym</span>
          <span><i style={{ border: '2px solid var(--text)' }} />Today</span>
        </div>
      </section>

      {sel && sel !== t && (
        <section className="card row between">
          <div>
            <b>{parseKey(sel).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</b>
            <div className="muted small">{went.has(sel) ? 'You went to the gym.' : 'Rest day.'}</div>
          </div>
          <button className={'btn small' + (went.has(sel) ? ' ghost' : '')} onClick={() => toggleDay(sel, went.has(sel))}>
            {went.has(sel) ? 'Remove' : 'I went'}
          </button>
        </section>
      )}
      {!sel && <p className="muted small" style={{ margin: 0 }}>Forgot a day? Tap it in the calendar to mark it.</p>}

      <section>
        <div className="row between small" style={{ marginBottom: 8 }}>
          <b>Last 22 weeks</b><span className="muted">{yearCount} gym {plural(yearCount)} in {now.getFullYear()}</span>
        </div>
        <div className="heat" style={{ gridTemplateColumns: 'repeat(22, minmax(0, 1fr))' }} role="img" aria-label="Days you went to the gym over the last 22 weeks">
          {heat.map((h) => <div key={h.k} style={{ background: h.c }} />)}
        </div>
      </section>
    </main>
  );
}
