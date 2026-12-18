// Small progress chart: one point per day, the best set of that day.
export default function LineChart({ points, height = 90, label }) {
  if (points.length < 2) {
    return <div className="muted small" style={{ height, display: 'flex', alignItems: 'center' }}>Log this exercise on two different days to see your progress line.</div>;
  }
  const W = 320, H = height, pad = 8;
  const vals = points.map((p) => p.v);
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const xy = points.map((p, i) => [pad + (i * (W - pad * 2)) / (points.length - 1), H - pad - ((p.v - lo) / span) * (H - pad * 2 - 6)]);
  const line = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const last = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={label} style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id="lc" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--accent)' }} stopOpacity=".35" />
          <stop offset="1" style={{ stopColor: 'var(--accent)' }} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${last[0]} ${H} L${xy[0][0]} ${H} Z`} fill="url(#lc)" />
      <path d={line} fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="5" fill="#0B0B0E" style={{ stroke: 'var(--accent)' }} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
