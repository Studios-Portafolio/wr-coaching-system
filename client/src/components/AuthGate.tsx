import { useEffect, useState } from 'react';
import {
  Shield,
  KeyRound,
  Send,
  Loader2,
  CheckCircle2,
  LogOut,
  Users,
  Trash2,
  X,
  RefreshCw,
  Crown,
} from 'lucide-react';

const FETCH_BASE_URL = import.meta.env.PROD ? '' : 'http://localhost:4000';
const TOKEN_KEY = 'wr_coaching_session_token';
const USER_KEY = 'wr_coaching_session_user';

interface AuthGateProps {
  children: React.ReactNode;
}

interface ActiveSession {
  id: string;
  name: string;
  isAdmin: boolean;
  createdAt: number;
  expiresAt: number;
  isCurrent: boolean;
}

const daysRemaining = (expiresAt: number) => {
  const diff = Math.max(0, expiresAt - Date.now());
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
};

export default function AuthGate({ children }: AuthGateProps) {
  const [checking, setChecking] = useState(true);
  const [wakingUp, setWakingUp] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [step, setStep] = useState<'request' | 'verify'>('request');

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Panel de Accesos (solo visible para Admin)
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  useEffect(() => {
    const wakeTimer = setTimeout(() => setWakingUp(true), 2800);

    const checkSession = async () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
        clearTimeout(wakeTimer);
        setChecking(false);
        return;
      }

      try {
        const res = await fetch(`${FETCH_BASE_URL}/api/auth/verify-session`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (res.ok && data.valid) {
          setAuthenticated(true);
          setIsAdmin(Boolean(data.isAdmin));
        } else {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
        }
      } catch {
        // Si el servidor está despertando, no borrar el token de inmediato
      } finally {
        clearTimeout(wakeTimer);
        setWakingUp(false);
        setChecking(false);
      }
    };

    checkSession();
    return () => clearTimeout(wakeTimer);
  }, []);

  const fetchSessions = async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    setLoadingSessions(true);
    setAdminError(null);
    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/auth/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudieron cargar las sesiones.');
      setSessions(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setAdminError(err?.message || 'Error consultando accesos.');
    } finally {
      setLoadingSessions(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    const prev = sessions;
    setSessions((list) => list.filter((s) => s.id !== sessionId));

    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/auth/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('No se pudo revocar el acceso.');
    } catch (err: any) {
      setSessions(prev);
      setAdminError(err?.message || 'Error revocando sesión.');
    }
  };

  const openAdminPanel = () => {
    setShowAdminPanel(true);
    fetchSessions();
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    setInfo(null);

    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/auth/request-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo solicitar el código.');

      setInfo('Solicitud enviada al administrador. Pídele el código de 5 dígitos para ingresar.');
      setStep('verify');
    } catch (err: any) {
      setError(err?.message || 'Error al solicitar acceso.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length !== 5) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/auth/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Código inválido.');

      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(USER_KEY, data.name || name);
      setIsAdmin(Boolean(data.isAdmin));
      setAuthenticated(true);
    } catch (err: any) {
      setError(err?.message || 'No se pudo validar el código.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setAuthenticated(false);
    setIsAdmin(false);
    setShowAdminPanel(false);
    setStep('request');
    setCode('');
    setInfo(null);
    setError(null);
  };

  if (checking) {
    return (
      <div className="flex h-[100dvh] w-screen flex-col items-center justify-center gap-2 bg-zinc-950 px-6 text-center text-zinc-300">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
          <span>Verificando acceso...</span>
        </div>
        {wakingUp && (
          <p className="max-w-xs text-xs text-zinc-500">
            El servidor gratuito está despertando. Puede tardar unos segundos la primera vez.
          </p>
        )}
      </div>
    );
  }

  if (authenticated) {
    return (
      <div className="relative h-full w-full">
        {children}

        {/* Botones flotantes (Accesos solo para Admin + Salir) */}
        <div className="fixed bottom-[76px] right-3 z-40 flex items-center gap-1.5 lg:bottom-4 lg:right-4">
          {isAdmin && (
            <button
              onClick={openAdminPanel}
              title="Panel de Accesos (Admin)"
              className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-zinc-900/95 p-2 text-[11px] font-bold text-amber-300 shadow-lg backdrop-blur-md transition hover:border-amber-400 hover:bg-amber-500/15 lg:px-3 lg:py-1.5"
            >
              <Crown className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Accesos</span>
            </button>
          )}

          <button
            onClick={handleLogout}
            title="Cerrar sesión"
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800/90 bg-zinc-900/90 p-2 text-[11px] font-semibold text-zinc-400 shadow-lg backdrop-blur-md transition hover:border-red-500/40 hover:text-red-300 lg:px-3 lg:py-1.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Salir</span>
          </button>
        </div>

        {/* MODAL PANEL DE ACCESOS (SOLO ADMIN) */}
        {showAdminPanel && isAdmin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4">
            <div className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-2xl border border-zinc-800 bg-zinc-900 p-4 shadow-2xl sm:p-5">
              <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-zinc-100">
                      Panel de Accesos ({sessions.length})
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Sesiones activas de 30 días · Revoca el acceso al instante
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={fetchSessions}
                    disabled={loadingSessions}
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    title="Actualizar lista"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${loadingSessions ? 'animate-spin text-amber-400' : ''}`}
                    />
                  </button>
                  <button
                    onClick={() => setShowAdminPanel(false)}
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {adminError && (
                <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {adminError}
                </div>
              )}

              <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                {loadingSessions ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                    <span>Cargando sesiones activas...</span>
                  </div>
                ) : sessions.length === 0 ? (
                  <p className="py-10 text-center text-xs text-zinc-500">
                    No hay sesiones activas registradas.
                  </p>
                ) : (
                  sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-bold text-zinc-100">
                            {s.name}
                          </span>
                          {s.isAdmin ? (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                              ADMIN
                            </span>
                          ) : (
                            <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-bold text-violet-300">
                              MIEMBRO
                            </span>
                          )}
                          {s.isCurrent && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                              Tú
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] text-zinc-500">
                          Vence en {daysRemaining(s.expiresAt)} días ·{' '}
                          {new Date(s.expiresAt).toLocaleDateString('es-VE')}
                        </p>
                      </div>

                      {!s.isCurrent && (
                        <button
                          onClick={() => handleRevokeSession(s.id)}
                          className="flex shrink-0 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/25"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Revocar</span>
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-zinc-950 p-4 text-zinc-100">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-2xl backdrop-blur">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600/20 text-violet-400 ring-1 ring-violet-500/40">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-100">
            WR Esports — Coaching OS
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Plataforma privada · Acceso mensual con código de autorización
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        {info && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestCode} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Tu Nombre o IGN
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Hori#Ax2"
                required
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>Solicitar código de acceso</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('verify');
                setError(null);
              }}
              className="w-full text-center text-xs text-zinc-400 transition hover:text-violet-300"
            >
              Ya tengo un código de 5 dígitos (o Código Admin)
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Código de 5 dígitos
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                  placeholder="00000"
                  required
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-4 text-center font-mono text-lg font-bold tracking-[0.5em] text-violet-300 placeholder-zinc-600 outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || code.length !== 5}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Shield className="h-4 w-4" />
              )}
              <span>Ingresar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('request');
                setError(null);
              }}
              className="w-full text-center text-xs text-zinc-400 transition hover:text-violet-300"
            >
              Volver a solicitar otro código
            </button>
          </form>
        )}
      </div>
    </div>
  );
}