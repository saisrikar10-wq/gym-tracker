import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { exportBackup, importBackup, today } from '../db';
import { BackIcon } from '../components/Icons';
import { THEMES, getTheme, applyTheme } from '../theme';

export default function SettingsPage() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [msg, setMsg] = useState('');
  const [theme, setTheme] = useState(getTheme());

  async function save() {
    const blob = await exportBackup();
    const name = `gym-backup-${today()}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Gym Tracker backup' }); setMsg('Backup ready.'); return; } catch { /* cancelled: fall back to download */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setMsg('Backup downloaded.');
  }

  async function restore(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!confirm('Restoring replaces everything in the app with the backup. Continue?')) return;
    try { await importBackup(f); setMsg('Backup restored.'); } catch (err) { setMsg(err.message || 'That file could not be read.'); }
  }

  return (
    <main className="page">
      <div className="row"><button className="icon-btn" aria-label="Back" onClick={() => navigate(-1)}><BackIcon /></button></div>
      <h1 className="title">Settings</h1>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 17 }}>Colours</h2>
        <div className="list">
          {THEMES.map((t) => (
            <button key={t.id} className={'item' + (theme === t.id ? ' on' : '')} aria-pressed={theme === t.id}
              onClick={() => { applyTheme(t.id); setTheme(t.id); }}>
              <span className="row" style={{ gap: 6 }}>
                {t.swatch.map((c) => <span key={c} style={{ width: 22, height: 22, borderRadius: 7, background: c }} />)}
              </span>
              <span className="grow name">{t.name}</span>
              {theme === t.id && <span className="small" style={{ color: 'var(--accent-soft)', fontWeight: 700 }}>In use</span>}
            </button>
          ))}
        </div>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 17 }}>Backup</h2>
        <p className="muted small" style={{ margin: 0 }}>Everything is saved on this phone only. Save a backup now and then, so you don't lose your lifts if you clear the browser or change phones.</p>
        <div className="row">
          <button className="btn grow" onClick={save}>Save backup</button>
          <button className="btn ghost grow" onClick={() => fileRef.current.click()}>Restore</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={restore} />
        </div>
        {msg && <span className="small" style={{ color: 'var(--peach)' }}>{msg}</span>}
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 style={{ fontSize: 17 }}>3D body credits</h2>
        <p className="muted small" style={{ margin: 0, lineHeight: 1.5 }}>
          The 3D body is adapted from <a href="https://www.z-anatomy.com" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-soft)' }}>Z-Anatomy</a> (CC BY-SA 4.0),
          which is based on BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International.
          Changes: muscles grouped by gym muscle, simplified for phones. The adapted model is shared under CC BY-SA 4.0.
        </p>
      </section>
    </main>
  );
}
