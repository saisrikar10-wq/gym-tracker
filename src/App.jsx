import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import Nav from './components/Nav';
import BodyPage from './pages/BodyPage';
import MusclePage from './pages/MusclePage';
import CalendarPage from './pages/CalendarPage';
import CardioPage from './pages/CardioPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <HashRouter>
      <div className="app">
        <Routes>
          <Route path="/" element={<BodyPage />} />
          <Route path="/muscle/:name" element={<MusclePage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/cardio" element={<CardioPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Nav />
      </div>
    </HashRouter>
  );
}
