import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Map,
  Swords,
  Video,
  BarChart3,
  Users,
  Shield,
  Palette,
  Radio,
  Sparkles,
  Crown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Clock,
} from 'lucide-react';
import { socket } from '../lib/socket';

type ThemeId = 'hextech' | 'worlds' | 'titanium';

const THEMES: Array<{ id: ThemeId; name: string; dot: string; ring: string }> = [
  { id: 'hextech', name: 'Hextech', dot: '#f59e0b', ring: 'rgba(245,158,11,0.55)' },
  { id: 'worlds', name: 'Worlds', dot: '#0ea5e9', ring: 'rgba(14,165,233,0.55)' },
  { id: 'titanium', name: 'Titanium', dot: '#f8fafc', ring: 'rgba(248,250,252,0.5)' },
];

const NAV_ITEMS = [
  { to: '/', label: 'Pizarra Táctica', shortLabel: 'Pizarra', sub: 'Playbook 3D & Rotaciones', icon: Map, end: true },
  { to: '/draft', label: 'Draft Fearless', shortLabel: 'Draft', sub: 'Meta Asia · Bo3 / Bo5', icon: Swords },
  { to: '/vods', label: 'Sala VOD', shortLabel: 'VODs', sub: 'Streams & Análisis', icon: Video },
  { to: '/scrims', label: 'Scrims & Scouting', shortLabel: 'Scrims', sub: 'Macro & Rivales', icon: BarChart3 },
  { to: '/roster', label: 'Plantilla & Pool', shortLabel: 'Roster', sub: 'Titulares, Staff & Agenda', icon: Users },
];

const format24h = () =>
  new Date().toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

export default function Layout() {
  const location = useLocation();

  const [theme, setTheme] = useState<ThemeId>(() => {
    const saved = localStorage.getItem('wr_hub_theme') as ThemeId | null;
    return saved && ['hextech', 'worlds', 'titanium'].includes(saved) ? saved : 'hextech';
  });

  const [collapsed, setCollapsed] = useState(false);
  const [clock, setClock] = useState(format24h);
  const [onlineCount, setOnlineCount] = useState(1);
  const [socketConnected, setSocketConnected] = useState(socket.connected);

  const userName = localStorage.getItem('wr_coaching_session_user') || 'Coach';
  const isAdmin = localStorage.getItem('wr_coaching_is_admin') === 'true';
  const userInitials = userName
    .split(/[\s#]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('') || 'WR';

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    ) || NAV_ITEMS[0];
  const CurrentIcon = currentNav.icon;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('wr_hub_theme', theme);
  }, [theme]);

  useEffect(() => {
    const interval = setInterval(() => setClock(format24h()), 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const onConnect = () => {
      setSocketConnected(true);
      socket.emit('presence:ping');
    };
    const onDisconnect = () => setSocketConnected(false);
    const onPresence = (count: number) => {
      if (typeof count === 'number' && count >= 1) setOnlineCount(count);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('presence:count', onPresence);

    if (socket.connected) {
      setSocketConnected(true);
      socket.emit('presence:ping');
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('presence:count', onPresence);
    };
  }, []);

  const cycleTheme = () => {
    const idx = THEMES.findIndex((t) => t.id === theme);
    const next = THEMES[(idx + 1) % THEMES.length];
    setTheme(next.id);
  };

  const openAdminPanel = () => window.dispatchEvent(new CustomEvent('wr:open-admin'));
  const triggerLogout = () => window.dispatchEvent(new CustomEvent('wr:logout'));

  const currentThemeObj = THEMES.find((t) => t.id === theme) || THEMES[0];

  return (
    <div
      translate="no"
      className="notranslate flex h-[100dvh] w-screen flex-col overflow-hidden text-slate-100 lg:flex-row"
    >
      {/* HEADER MÓVIL */}
      <header
        className="flex shrink-0 items-center justify-between border-b px-3 py-2 backdrop-blur-2xl lg:hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--border-accent)',
              color: 'var(--accent-text)',
            }}
          >
            <Shield className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-extrabold tracking-tight text-white">
              WR ESPORTS
            </h1>
            <p
              className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-text)' }}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketConnected ? 'bg-emerald-400' : 'animate-pulse bg-amber-400'
                }`}
              />
              <span>{socketConnected ? `${onlineCount} en vivo` : 'Conectando...'}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={cycleTheme}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-slate-200 active:scale-95"
            title="Cambiar tema visual"
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: currentThemeObj.dot }}
            />
            <span>{currentThemeObj.name}</span>
          </button>

          {isAdmin && (
            <button
              onClick={openAdminPanel}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300"
              title="Panel de Accesos (Admin)"
            >
              <Crown className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            onClick={triggerLogout}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400 hover:border-red-500/40 hover:text-red-300"
            title="Cerrar sesión"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* SIDEBAR PC (Colapsable y elegante) */}
      <aside
        className={`relative hidden shrink-0 flex-col justify-between border-r p-3 backdrop-blur-2xl transition-all duration-200 lg:flex ${
          collapsed ? 'w-[76px]' : 'w-64 p-4'
        }`}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 86%, transparent)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'inset -1px 0 0 0 var(--border-highlight)',
        }}
      >
        <div>
          {/* Logo + Botón Colapsar */}
          <div
            className={`mb-5 flex items-center ${
              collapsed ? 'justify-center' : 'justify-between'
            } gap-2`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-lg"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--border-accent)',
                  color: 'var(--accent-text)',
                  boxShadow: '0 0 24px -6px var(--border-accent)',
                }}
              >
                <Shield className="h-4.5 w-4.5" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <h1 className="truncate text-[13px] font-extrabold tracking-tight text-white">
                    WR ESPORTS
                  </h1>
                  <p
                    className="flex items-center gap-1 whitespace-nowrap text-[9px] font-bold uppercase tracking-widest"
                    style={{ color: 'var(--accent-text)' }}
                  >
                    <Sparkles className="h-2.5 w-2.5 shrink-0" />
                    <span>COACHING OS</span>
                  </p>
                </div>
              )}
            </div>

            {!collapsed && (
              <button
                onClick={() => setCollapsed(true)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
                title="Contraer menú"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <button
              onClick={() => setCollapsed(false)}
              className="mb-4 flex w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] py-2 text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
              title="Expandir menú"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          {!collapsed && (
            <div className="mb-2 px-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Módulos
            </div>
          )}

          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `group relative flex items-center ${
                      collapsed ? 'justify-center px-2' : 'gap-3 px-3'
                    } rounded-xl border py-2.5 transition-all ${
                      isActive
                        ? 'shadow-lg'
                        : 'border-transparent text-slate-400 hover:border-white/[0.06] hover:bg-white/[0.04] hover:text-slate-100'
                    }`
                  }
                  style={({ isActive }) =>
                    isActive
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--border-accent)',
                          color: '#ffffff',
                          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)',
                        }
                      : undefined
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span
                          className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full"
                          style={{
                            backgroundColor: 'var(--accent-primary)',
                            boxShadow: '0 0 12px var(--accent-primary)',
                          }}
                        />
                      )}
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                          isActive
                            ? 'bg-white/[0.10]'
                            : 'bg-white/[0.03] group-hover:bg-white/[0.07]'
                        }`}
                      >
                        <Icon
                          className="h-4 w-4 transition"
                          style={{
                            color: isActive ? 'var(--accent-text)' : undefined,
                          }}
                        />
                      </div>
                      {!collapsed && (
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold leading-tight">
                            {item.label}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] text-slate-500">
                            {item.sub}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Footer del Sidebar: Temas + Tarjeta de Perfil/Sesión */}
        <div className="space-y-2.5">
          {!collapsed && (
            <div
              className="rounded-xl border p-2.5"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-base) 74%, transparent)',
                borderColor: 'var(--border-subtle)',
                boxShadow: 'inset 0 1px 0 var(--border-highlight)',
              }}
            >
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Palette className="h-3 w-3" style={{ color: 'var(--accent-text)' }} />
                <span>Estilo Visual</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {THEMES.map((t) => {
                  const active = theme === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTheme(t.id)}
                      className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[10px] font-semibold transition ${
                        active
                          ? 'text-white'
                          : 'border-transparent bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-200'
                      }`}
                      style={
                        active
                          ? {
                              borderColor: t.ring,
                              backgroundColor: 'rgba(255,255,255,0.08)',
                            }
                          : undefined
                      }
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: t.dot }}
                      />
                      <span>{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tarjeta de Usuario + Accesos + Salir (sin solapar el contenido) */}
          <div
            className="rounded-xl border p-2.5"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-base) 78%, transparent)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'inset 0 1px 0 var(--border-highlight)',
            }}
          >
            <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[11px] font-extrabold"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--border-accent)',
                  color: 'var(--accent-text)',
                }}
                title={userName}
              >
                {userInitials}
              </div>

              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-bold text-slate-100">{userName}</p>
                    {isAdmin && (
                      <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[8px] font-extrabold text-amber-300">
                        ADMIN
                      </span>
                    )}
                  </div>
                  <p className="flex items-center gap-1 truncate text-[10px] text-slate-400">
                    <Radio
                      className={`h-2.5 w-2.5 shrink-0 ${
                        socketConnected ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    />
                    <span>
                      {socketConnected
                        ? `${onlineCount} ${onlineCount === 1 ? 'en vivo' : 'en vivo'}`
                        : 'Reconectando...'}
                    </span>
                  </p>
                </div>
              )}
            </div>

            {!collapsed && (
              <div className={`mt-2.5 grid gap-1.5 ${isAdmin ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {isAdmin && (
                  <button
                    onClick={openAdminPanel}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 py-1.5 text-[11px] font-bold text-amber-300 transition hover:bg-amber-500/20"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    <span>Accesos</span>
                  </button>
                )}
                <button
                  onClick={triggerLogout}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] py-1.5 text-[11px] font-semibold text-slate-300 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Salir</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* COLUMNA DERECHA: TOPBAR GLOBAL (PC) + CONTENIDO */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* TOPBAR GLOBAL PC */}
        <header
          className="hidden shrink-0 items-center justify-between border-b px-5 py-2.5 backdrop-blur-2xl lg:flex"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 72%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-7 w-7 items-center justify-center rounded-lg border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-accent)',
                color: 'var(--accent-text)',
              }}
            >
              <CurrentIcon className="h-3.5 w-3.5" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-extrabold tracking-tight text-white">
                {currentNav.label}
              </span>
              <span className="text-[11px] text-slate-500">· {currentNav.sub}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-slate-300">
              <span className="relative flex h-2 w-2">
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                    socketConnected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    socketConnected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              </span>
              <span>
                {socketConnected ? `${onlineCount} en vivo` : 'Despertando...'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] font-bold text-slate-300">
              <Clock className="h-3 w-3 text-slate-400" />
              <span>{clock}</span>
            </div>

            {collapsed && isAdmin && (
              <button
                onClick={openAdminPanel}
                className="flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 transition hover:bg-amber-500/25"
              >
                <Crown className="h-3.5 w-3.5" />
                <span>Accesos</span>
              </button>
            )}

            {collapsed && (
              <button
                onClick={triggerLogout}
                className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-red-500/40 hover:text-red-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Salir</span>
              </button>
            )}
          </div>
        </header>

        {/* ÁREA PRINCIPAL */}
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-2 sm:p-3 lg:overflow-hidden lg:p-4">
          <Outlet />
        </main>
      </div>

      {/* BARRA INFERIOR MÓVIL */}
      <nav
        className="grid shrink-0 grid-cols-5 border-t px-1 py-1.5 backdrop-blur-2xl lg:hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
          borderColor: 'var(--border-subtle)',
          paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))',
        }}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 transition ${
                  isActive ? 'text-white' : 'text-slate-400'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={`flex h-7 w-10 items-center justify-center rounded-lg transition ${
                      isActive ? 'bg-white/10' : ''
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-text)',
                          }
                        : undefined
                    }
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="truncate text-[10px] font-semibold">
                    {item.shortLabel}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}