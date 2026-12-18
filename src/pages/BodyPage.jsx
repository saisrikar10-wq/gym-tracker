import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import BodyViewer from '../body/BodyViewer';
import { db, formatSet } from '../db';
import { GearIcon, SpinIcon, TapIcon } from '../components/Icons';

function useMuscleSummary(muscle) {
  return useLiveQuery(async () => {
    if (!muscle) return null;
    const exercises = await db.exercises.where('muscle').equals(muscle).toArray();
    if (!exercises.length) return { count: 0 };
    const sets = await db.sets.where('muscle').equals(muscle).sortBy('ts');
    const last = sets[sets.length - 1];
    const ex = last ? exercises.find((e) => e.id === last.exerciseId) : exercises[0];
    return { count: exercises.length, line: ex ? `${ex.name} · ${formatSet(ex, last && last.exerciseId === ex.id ? last : null)}` : '' };
  }, [muscle]);
}

export default function BodyPage() {
  const [selected, setSelected] = useState(null);
  const [state, setState] = useState('loading');
  const navigate = useNavigate();
  const summary = useMuscleSummary(selected);
  const d = new Date();
  const dateLine = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <main className="page body-page">
      <header className="row between" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">{dateLine}</div>
          <h1 className="title" style={{ marginTop: 6 }}>Your body</h1>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <span className="row muted small" style={{ gap: 6 }}><SpinIcon style={{ stroke: 'var(--accent)' }} />Drag to spin</span>
          <Link to="/settings" className="icon-btn" aria-label="Settings and backup"><GearIcon /></Link>
        </div>
      </header>

      <div className="body-stage">
        <div className="floor" />
        <BodyViewer
          selected={selected}
          onSelect={setSelected}
          onReady={() => setState('ready')}
          onError={() => setState('error')}
        />
        {state === 'loading' && (
          <div className="loading"><div className="spinner" />Loading your body…</div>
        )}
        {state === 'error' && (
          <div className="loading" style={{ pointerEvents: 'auto' }}>
            Couldn't load the 3D body.
            <button className="btn ghost small" onClick={() => location.reload()}>Try again</button>
          </div>
        )}
      </div>

      <div className="body-bottom">
        {selected ? (
          <div className="pick-card" key={selected}>
            <div className="dot" />
            <div className="grow">
              <h3>{selected}</h3>
              <div className="muted small" style={{ marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {summary === undefined ? '…' : summary && summary.count ? summary.line : 'Not tracked yet'}
              </div>
            </div>
            <button className="btn" onClick={() => navigate('/muscle/' + encodeURIComponent(selected))}>
              {summary && summary.count ? 'Open' : 'Track'}
            </button>
          </div>
        ) : (
          <div className="hint-card"><TapIcon />Tap a muscle to light it up</div>
        )}
      </div>
    </main>
  );
}
