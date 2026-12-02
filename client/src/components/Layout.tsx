import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Map,
  Swords,
  Video,
  BarChart3,
  Users,
  Trophy,
  Shield,
  Crown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Clock,
  ChevronRight,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { socket } from '../lib/socket';

type ThemeId = 'hextech' | 'worlds' | 'titanium';

interface ClubBranding {
  clubName: string;
  clubSubtitle: string;
  logoUrl: string;
}

interface OnlineUser {
  name: string;
  isAdmin: boolean;
  module: string;
}

const FETCH_BASE_URL = import.meta.env.PROD ? '' : 'http://localhost:4000';
const BRANDING_KEY = 'wr_hub_branding';

const DEFAULT_BRANDING: ClubBranding = {
  clubName: 'WR ESPORTS',
  clubSubtitle: 'COACHING OS',
  logoUrl: '',
};

const THEMES: Array<{ id: ThemeId; name: string; dot: string; ring: string }> = [
  { id: 'hextech', name: 'Hextech', dot: '#f59e0b', ring: 'rgba(245,158,11,0.55)' },
  { id: 'worlds', name: 'Worlds', dot: '#0ea5e9', ring: 'rgba(14,165,233,0.55)' },
  { id: 'titanium', name: 'Titanium', dot: '#f8fafc', ring: 'rgba(248,250,252,0.5)' },
];

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Pizarra Táctica',
    shortLabel: 'Pizarra',
    sub: 'Playbook 3D & Rotaciones',
    icon: Map,
    end: true,
  },
  {
    to: '/draft',
    label: 'Draft Fearless',
    shortLabel: 'Draft',
    sub: 'Meta Asia · Bo3 / Bo5',
    icon: Swords,
  },
  {
    to: '/vods',
    label: 'Sala VOD',
    shortLabel: 'VODs',
    sub: 'Streams & Análisis',
    icon: Video,
  },
  {
    to: '/scrims',
    label: 'Scrims & Scouting',
    shortLabel: 'Scrims',
    sub: 'Macro & Rivales',
    icon: BarChart3,
  },
  {
    to: '/roster',
    label: 'Plantilla & Pool',
    shortLabel: 'Roster',
    sub: 'Titulares, Staff & Agenda',
    icon: Users,
  },
  {
    to: '/torneo',
    label: 'Día de Torneo',
    shortLabel: 'Torneo',
    sub: 'Checklist & Serie en Vivo',
    icon: Trophy,
  },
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

  const [branding, setBranding] = useState<ClubBranding>(() => {
    try {
      const saved = localStorage.getItem(BRANDING_KEY);
      if (saved) return { ...DEFAULT_BRANDING, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_BRANDING;
  });

  const [collapsed, setCollapsed] = useState(false);
  const [clock, setClock] = useState(format24h);
  const [onlineCount, setOnlineCount] = useState(1);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [showOnlineMenu, setShowOnlineMenu] = useState(false);
  const [socketConnected, setSocketConnected] = useState(socket.connected);
  const onlineMenuRef = useRef<HTMLDivElement | null>(null);

  const userName = localStorage.getItem('wr_coaching_session_user') || 'Coach';
  const isAdmin = localStorage.getItem('wr_coaching_is_admin') === 'true';
  const userInitials =
    userName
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

  // Cerrar dropdown de conectados al hacer clic afuera
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (onlineMenuRef.current && !onlineMenuRef.current.contains(e.target as Node)) {
        setShowOnlineMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Sincronización de Branding
  useEffect(() => {
    const applyBranding = (incoming: any) => {
      if (!incoming) return;
      const next: ClubBranding = {
        clubName: incoming.clubName || DEFAULT_BRANDING.clubName,
        clubSubtitle: incoming.clubSubtitle || DEFAULT_BRANDING.clubSubtitle,
        logoUrl: incoming.logoUrl || '',
      };
      setBranding(next);
      localStorage.setItem(BRANDING_KEY, JSON.stringify(next));
    };

    fetch(`${FETCH_BASE_URL}/api/branding`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.clubName) applyBranding(data);
      })
      .catch(() => {});

    const onLocalBranding = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) applyBranding(detail);
    };

    window.addEventListener('wr:branding-updated', onLocalBranding);
    socket.on('branding:updated', applyBranding);

    return () => {
      window.removeEventListener('wr:branding-updated', onLocalBranding);
      socket.off('branding:updated', applyBranding);
    };
  }, []);

  // Presencia realista: identificar usuario + módulo actual
  useEffect(() => {
    const identify = () => {
      socket.emit('presence:identify', {
        name: userName,
        isAdmin,
        module: currentNav.label,
      });
    };

    const onConnect = () => {
      setSocketConnected(true);
      identify();
    };
    const onDisconnect = () => setSocketConnected(false);
    const onPresenceList = (data: { count: number; users: OnlineUser[] }) => {
      if (typeof data?.count === 'number') setOnlineCount(Math.max(1, data.count));
      if (Array.isArray(data?.users)) setOnlineUsers(data.users);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('presence:list', onPresenceList);

    if (socket.connected) {
      setSocketConnected(true);
      identify();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('presence:list', onPresenceList);
    };
  }, [userName, isAdmin, currentNav.label]);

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
      className="notranslate flex h-[100dvh] w-screen flex-col overflow-hidden bg-zinc-950 text-slate-100 lg:flex-row"
    >
      {/* HEADER MÓVIL */}
      <header
        className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5 py-2.5 backdrop-blur-2xl lg:hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 88%, transparent)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl border shadow-sm"
            style={{
              background: 'linear-gradient(135deg, var(--accent-soft), rgba(255,255,255,0.03))',
              borderColor: 'var(--border-accent)',
              color: 'var(--accent-text)',
            }}
          >
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.clubName}
                className="h-full w-full object-cover"
              />
            ) : (
              <Shield className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-extrabold tracking-tight text-white">
              {branding.clubName}
            </h1>
            <p className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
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
            className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-200 transition active:scale-95"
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
              className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-500/35 bg-amber-500/15 text-amber-300"
              title="Panel Admin (Accesos y Branding)"
            >
              <Crown className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            onClick={triggerLogout}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-slate-400 transition hover:border-red-500/40 hover:text-red-300"
            title="Cerrar sesión"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* SIDEBAR PC */}
      <aside
        className={`relative hidden shrink-0 flex-col justify-between border-r border-white/[0.06] backdrop-blur-2xl transition-all duration-300 lg:flex ${
          collapsed ? 'w-[74px] px-2.5 py-3.5' : 'w-[244px] px-3.5 py-4'
        }`}
        style={{
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--bg-surface) 92%, transparent) 0%, rgba(9,9,11,0.96) 100%)',
        }}
      >
        <div>
          <div
            className={`mb-6 flex items-center ${
              collapsed ? 'justify-center' : 'justify-between px-1'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border shadow-lg"
                style={{
                  background:
                    'linear-gradient(135deg, var(--accent-soft), rgba(255,255,255,0.02))',
                  borderColor: 'var(--border-accent)',
                  color: 'var(--accent-text)',
                  boxShadow: '0 8px 24px -8px var(--border-accent)',
                }}
              >
                {branding.logoUrl ? (
                  <img
                    src={branding.logoUrl}
                    alt={branding.clubName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Shield className="h-4 w-4" />
                )}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <h1 className="truncate text-[13px] font-extrabold tracking-tight text-white">
                    {branding.clubName}
                  </h1>
                  <p className="truncate text-[10px] font-semibold tracking-wider text-slate-400">
                    {branding.clubSubtitle}
                  </p>
                </div>
              )}
            </div>

            {!collapsed && (
              <button
                onClick={() => setCollapsed(true)}
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200"
                title="Contraer barra lateral"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <button
              onClick={() => setCollapsed(false)}
              className="mb-4 flex w-full items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] py-2 text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
              title="Expandir barra lateral"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          {!collapsed && (
            <div className="mb-2.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              Navegación
            </div>
          )}

          <nav className="space-y-1">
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
                      collapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-2.5 py-2'
                    } rounded-xl border transition-all duration-200 ${
                      isActive
                        ? 'text-white shadow-sm'
                        : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                    }`
                  }
                  style={({ isActive }) =>
                    isActive
                      ? {
                          background:
                            'linear-gradient(90deg, var(--accent-soft) 0%, rgba(255,255,255,0.02) 100%)',
                          borderColor: 'var(--border-accent)',
                        }
                      : undefined
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                          isActive
                            ? 'bg-white/[0.10] shadow-inner'
                            : 'bg-white/[0.03] group-hover:bg-white/[0.07]'
                        }`}
                      >
                        <Icon
                          className="h-4 w-4"
                          style={{ color: isActive ? 'var(--accent-text)' : undefined }}
                        />
                      </div>

                      {!collapsed && (
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold leading-tight">
                            {item.label}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] text-slate-500">
                            {item.sub}
                          </p>
                        </div>
                      )}

                      {!collapsed && isActive && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: 'var(--accent-primary)',
                            boxShadow: '0 0 10px var(--accent-primary)',
                          }}
                        />
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom: Perfil limpio + acciones integradas */}
        <div className="border-t border-white/[0.06] pt-3">
          <div
            className={`flex items-center ${
              collapsed
                ? 'flex-col gap-2'
                : 'justify-between gap-2 rounded-xl bg-white/[0.025] p-2'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-extrabold"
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
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-bold text-white">{userName}</p>
                  </div>
                  <p className="text-[10px] font-medium text-slate-400">
                    {isAdmin ? 'Administrador' : 'Miembro'}
                  </p>
                </div>
              )}
            </div>

            <div className={`flex items-center gap-1 ${collapsed ? 'flex-col' : ''}`}>
              {isAdmin && (
                <button
                  onClick={openAdminPanel}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 transition hover:bg-amber-500/20"
                  title="Panel Admin (Accesos y Branding)"
                >
                  <Crown className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                onClick={triggerLogout}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-slate-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                title="Cerrar sesión"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* COLUMNA DERECHA: TOPBAR GLOBAL + CONTENIDO */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header
          className="relative z-30 hidden h-12 shrink-0 items-center justify-between border-b border-white/[0.06] px-5 backdrop-blur-2xl lg:flex"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 65%, transparent)',
          }}
        >
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-500">{branding.clubName}</span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
            <div className="flex items-center gap-2">
              <CurrentIcon
                className="h-3.5 w-3.5"
                style={{ color: 'var(--accent-text)' }}
              />
              <span className="font-bold text-white">{currentNav.label}</span>
            </div>
            <span className="ml-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-slate-400">
              {currentNav.sub}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
              {THEMES.map((t) => {
                const active = theme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTheme(t.id)}
                    title={`Tema ${t.name}`}
                    className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                      active
                        ? 'bg-white/[0.10] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: t.dot,
                        boxShadow: active ? `0 0 8px ${t.dot}` : undefined,
                      }}
                    />
                    {active && <span>{t.name}</span>}
                  </button>
                );
              })}
            </div>

            <div className="h-4 w-px bg-white/[0.08]" />

            {/* Botón En Vivo con Lista Realista de Conectados */}
            <div ref={onlineMenuRef} className="relative">
              <button
                onClick={() => setShowOnlineMenu((v) => !v)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                  socketConnected
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                    : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                }`}
                title="Ver quién está conectado ahora"
              >
                {socketConnected ? (
                  <Wifi className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3 animate-pulse" />
                )}
                <span>
                  {socketConnected ? `${onlineCount} en vivo` : 'Conectando...'}
                </span>
              </button>

              {showOnlineMenu && (
                <div className="absolute right-0 top-10 z-50 w-64 rounded-xl border border-zinc-800 bg-zinc-900/95 p-2.5 shadow-2xl backdrop-blur-xl">
                  <div className="mb-2 flex items-center justify-between border-b border-zinc-800 pb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Conectados ahora ({onlineCount})
                    </span>
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  </div>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto">
                    {onlineUsers.length === 0 ? (
                      <p className="py-2 text-center text-[11px] text-zinc-500">
                        Solo tú estás en línea
                      </p>
                    ) : (
                      onlineUsers.map((u, idx) => (
                        <div
                          key={`${u.name}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950/70 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                              <span className="truncate text-xs font-semibold text-zinc-100">
                                {u.name}
                              </span>
                              {u.isAdmin && (
                                <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[8px] font-bold text-amber-300">
                                  ADMIN
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate pl-3 text-[10px] text-zinc-500">
                              En {u.module}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-300">
              <Clock className="h-3 w-3 text-slate-500" />
              <span>{clock}</span>
            </div>
          </div>
        </header>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-2 sm:p-3 lg:overflow-hidden lg:p-3.5">
          <Outlet />
        </main>
      </div>

      {/* BARRA INFERIOR MÓVIL */}
      <nav
        className="grid shrink-0 grid-cols-6 border-t border-white/[0.07] px-1 py-1.5 backdrop-blur-2xl lg:hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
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
                  isActive ? 'text-white' : 'text-slate-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={`flex h-7 w-9 items-center justify-center rounded-full transition ${
                      isActive ? 'shadow-sm' : ''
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
                  <span className="truncate text-[9.5px] font-semibold">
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