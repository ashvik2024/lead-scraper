import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/logo.svg';

const nav = [
  { to: '/dashboard', label: 'Dashboard',    icon: '⊞' },
  { to: '/scrape',    label: 'New Scrape',   icon: '⟳' },
  { to: '/jobs',      label: 'All Jobs',     icon: '≡' },
  { to: '/leads',     label: 'All Leads',    icon: '✉' },
  { to: '/settings',  label: 'Integrations', icon: '⚙' },
];

function Avatar({ user, size = 'md' }) {
  const dim = size === 'sm' ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm';

  if (user?.avatar) {
    return (
      <img
        src={user.avatar}
        alt={user.name || 'User'}
        className={`${dim} rounded-full object-cover shrink-0`}
        referrerPolicy="no-referrer"
      />
    );
  }

  const initials = (user?.name || user?.email || '?')
    .split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className={`${dim} rounded-full bg-blue-600 flex items-center justify-center font-semibold text-white shrink-0`}>
      {initials}
    </div>
  );
}

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate         = useNavigate();
  const [open, setOpen]  = useState(false);
  const menuRef          = useRef(null);

  useEffect(() => {
    function handler(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  async function handleLogout() {
    setOpen(false);
    await logout();
    toast.success('Signed out');
    navigate('/login');
  }

  return (
    <aside className="w-56 shrink-0 bg-gray-900 text-gray-100 flex flex-col min-h-screen">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-gray-800">
        <img src={logo} alt="Contact Finder" />
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {nav.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/dashboard'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              }`
            }
          >
            <span className="text-base w-4 text-center">{icon}</span>
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User profile */}
      <div className="border-t border-gray-800 p-3" ref={menuRef}>
        <button
          onClick={() => setOpen(o => !o)}
          className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-gray-800 transition-colors text-left relative"
        >
          <Avatar user={user} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{user?.name || 'User'}</p>
            <p className="text-xs text-gray-500 truncate">{user?.email}</p>
          </div>
          <span className="text-gray-500 text-xs">{open ? '▲' : '▼'}</span>
        </button>

        {open && (
          <div className="mt-1 bg-gray-800 border border-gray-700 rounded-xl overflow-hidden shadow-xl">
            <div className="px-4 py-3 border-b border-gray-700">
              <p className="text-xs font-medium text-white">{user?.name}</p>
              <p className="text-xs text-gray-500 truncate">{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:bg-gray-800 hover:text-red-300 transition-colors"
            >
              <span>↩</span>
              Sign out
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
