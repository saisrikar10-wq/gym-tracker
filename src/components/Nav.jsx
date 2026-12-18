import { NavLink, useLocation } from 'react-router-dom';
import { BodyIcon, CalIcon, PulseIcon } from './Icons';

export default function Nav() {
  const { pathname } = useLocation();
  const bodyActive = pathname === '/' || pathname.startsWith('/muscle');
  return (
    <nav className="nav" aria-label="Main">
      <NavLink to="/" className={bodyActive ? 'active' : ''} end><BodyIcon />Body</NavLink>
      <NavLink to="/calendar"><CalIcon />Calendar</NavLink>
      <NavLink to="/cardio" className={({ isActive }) => (isActive ? 'active cardio' : '')}><PulseIcon />Cardio</NavLink>
    </nav>
  );
}
