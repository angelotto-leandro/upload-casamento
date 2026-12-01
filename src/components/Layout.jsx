import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';

export default function Layout() {
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <div className="min-h-screen bg-background">
      {!isHome && <Navbar />}
      <main className={!isHome ? 'pt-16' : ''}>
        <Outlet />
      </main>
    </div>
  );
}
