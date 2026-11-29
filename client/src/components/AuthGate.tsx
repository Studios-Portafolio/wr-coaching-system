import { useEffect, useRef, useState } from 'react';
import {
  Shield,
  KeyRound,
  Send,
  Loader2,
  CheckCircle2,
  Users,
  Trash2,
  X,
  RefreshCw,
  Plus,
  Clock,
  Copy,
  Check,
  Search,
  CalendarPlus,
  Sparkles,
  Upload,
  Save,
  RotateCcw,
} from 'lucide-react';

const FETCH_BASE_URL = import.meta.env.PROD ? '' : 'http://localhost:4000';
const TOKEN_KEY = 'wr_coaching_session_token';
const USER_KEY = 'wr_coaching_session_user';
const ADMIN_KEY = 'wr_coaching_is_admin';
const BRANDING_KEY = 'wr_hub_branding';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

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

interface ClubBranding {
  clubName: string;
  clubSubtitle: string;
  logoUrl: string;
}

const DEFAULT_BRANDING: ClubBranding = {
  clubName: 'WR ESPORTS',
  clubSubtitle: 'COACHING OS',
  logoUrl: '',
};

const getTimeBreakdown = (expiresAt: number) => {
  const diff = Math.max(0, expiresAt - Date.now());
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  const pct = Math.max(2, Math.min(100, Math.round((diff / THIRTY_DAYS_MS) * 100)));
  return { days, hours, pct };
};

const formatDateTime = (ms: number) =>
  new Date(ms).toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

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

  // Branding del Club
  const [branding, setBranding] = useState<ClubBranding>(() => {
    try {
      const saved = localStorage.getItem(BRANDING_KEY);
      if (saved) return { ...DEFAULT_BRANDING, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_BRANDING;
  });

  // Panel Admin (Pestañas: Sesiones | Branding)
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminTab, setAdminTab] = useState<'sessions' | 'branding'>('sessions');
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [extendingId, setExtendingId] = useState<string | null>(null);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);

  // Generador rápido de código
  const [inviteName, setInviteName] = useState('');
  const [generatingCode, setGeneratingCode] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<{ code: string; name: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Formulario de Branding
  const [bName, setBName] = useState(branding.clubName);
  const [bSubtitle, setBSubtitle] = useState(branding.clubSubtitle);
  const [bLogoUrl, setBLogoUrl] = useState(branding.logoUrl);
  const [savingBranding, setSavingBranding] = useState(false);
  const [brandingSavedMsg, setBrandingSavedMsg] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const syncBrandingLocally = (next: ClubBranding) => {
    setBranding(next);
    setBName(next.clubName);
    setBSubtitle(next.clubSubtitle);
    setBLogoUrl(next.logoUrl);
    localStorage.setItem(BRANDING_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('wr:branding-updated', { detail: next }));
  };

  useEffect(() => {
    fetch(`${FETCH_BASE_URL}/api/branding`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.clubName) {
          syncBrandingLocally({
            clubName: data.clubName,
            clubSubtitle: data.clubSubtitle || DEFAULT_BRANDING.clubSubtitle,
            logoUrl: data.logoUrl || '',
          });
        }
      })
      .catch(() => {});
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

  const handleLogout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(ADMIN_KEY);
    setAuthenticated(false);
    setIsAdmin(false);
    setShowAdminPanel(false);
    setStep('request');
    setCode('');
    setInfo(null);
    setError(null);
  };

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
          const adminFlag = Boolean(data.isAdmin);
          localStorage.setItem(ADMIN_KEY, adminFlag ? 'true' : 'false');
          if (data.name) localStorage.setItem(USER_KEY, data.name);
          setAuthenticated(true);
          setIsAdmin(adminFlag);
        } else {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          localStorage.removeItem(ADMIN_KEY);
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

  useEffect(() => {
    const onOpenAdmin = () => {
      setShowAdminPanel(true);
      setAdminTab('sessions');
      setGeneratedCode(null);
      setBrandingSavedMsg(false);
      fetchSessions();
    };
    const onLogout = () => handleLogout();

    window.addEventListener('wr:open-admin', onOpenAdmin);
    window.addEventListener('wr:logout', onLogout);
    return () => {
      window.removeEventListener('wr:open-admin', onOpenAdmin);
      window.removeEventListener('wr:logout', onLogout);
    };
  }, []);

  const handleExtendSession = async (sessionId: string, days = 30) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    setExtendingId(sessionId);
    setAdminError(null);

    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/auth/sessions/${sessionId}/extend`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ days }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo extender el acceso.');

      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, expiresAt: data.expiresAt } : s))
      );
    } catch (err: any) {
      setAdminError(err?.message || 'Error extendiendo sesión.');
    } finally {
      setExtendingId(null);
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

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem(TOKEN_KEY);
    const cleanName = inviteName.trim();
    if (!token || !cleanName) return;

    setGeneratingCode(true);
    setAdminError(null);
    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/auth/generate-code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: cleanName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo generar el código.');

      setGeneratedCode({ code: data.code, name: data.name });
      setInviteName('');
    } catch (err: any) {
      setAdminError(err?.message || 'Error generando código.');
    } finally {
      setGeneratingCode(false);
    }
  };

  const copyGeneratedCode = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(
        `🔐 Código de acceso ${branding.clubName} para ${generatedCode.name}: ${generatedCode.code} (válido 15 min)`
      );
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setAdminError('El logo debe pesar menos de 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBLogoUrl(reader.result);
        setAdminError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;

    setSavingBranding(true);
    setAdminError(null);
    setBrandingSavedMsg(false);

    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/branding`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          clubName: bName.trim() || DEFAULT_BRANDING.clubName,
          clubSubtitle: bSubtitle.trim() || DEFAULT_BRANDING.clubSubtitle,
          logoUrl: bLogoUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar el branding.');

      syncBrandingLocally(data.branding);
      setBrandingSavedMsg(true);
      setTimeout(() => setBrandingSavedMsg(false), 2500);
    } catch (err: any) {
      setAdminError(err?.message || 'Error guardando branding.');
    } finally {
      setSavingBranding(false);
    }
  };

  const handleResetBranding = () => {
    setBName(DEFAULT_BRANDING.clubName);
    setBSubtitle(DEFAULT_BRANDING.clubSubtitle);
    setBLogoUrl('');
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

      const adminFlag = Boolean(data.isAdmin);
      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(USER_KEY, data.name || name);
      localStorage.setItem(ADMIN_KEY, adminFlag ? 'true' : 'false');
      setIsAdmin(adminFlag);
      setAuthenticated(true);
    } catch (err: any) {
      setError(err?.message || 'No se pudo validar el código.');
    } finally {
      setLoading(false);
    }
  };

  const filteredSessions = sessions.filter((s) =>
    s.name.toLowerCase().includes(adminSearch.toLowerCase())
  );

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

        {/* MODAL PANEL ADMIN (ACCESOS + BRANDING DEL CLUB) */}
        {showAdminPanel && isAdmin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4">
            <div className="flex max-h-[88dvh] w-full max-w-xl flex-col rounded-2xl border border-zinc-800 bg-zinc-900 p-4 shadow-2xl sm:p-5">
              {/* Header + Pestañas */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex rounded-xl border border-zinc-800 bg-zinc-950 p-0.5">
                    <button
                      onClick={() => setAdminTab('sessions')}
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        adminTab === 'sessions'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Accesos ({sessions.length})</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('branding')}
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        adminTab === 'branding'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Branding del Club</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {adminTab === 'sessions' && (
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
                  )}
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

              {adminTab === 'sessions' ? (
                <>
                  <form
                    onSubmit={handleGenerateInvite}
                    className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5"
                  >
                    <input
                      type="text"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="IGN para generar código directo..."
                      className="min-w-[160px] flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={generatingCode || !inviteName.trim()}
                      className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-40"
                    >
                      {generatingCode ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>Generar Código</span>
                    </button>
                  </form>

                  {generatedCode && (
                    <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2">
                      <div className="text-xs text-emerald-200">
                        Código para <strong>{generatedCode.name}</strong>:{' '}
                        <span className="ml-1 rounded bg-zinc-950 px-2 py-0.5 font-mono text-sm font-extrabold tracking-widest text-amber-300">
                          {generatedCode.code}
                        </span>
                      </div>
                      <button
                        onClick={copyGeneratedCode}
                        className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                      >
                        {copiedCode ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedCode ? 'Copiado' : 'Copiar'}</span>
                      </button>
                    </div>
                  )}

                  <div className="relative mb-3">
                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      type="text"
                      value={adminSearch}
                      onChange={(e) => setAdminSearch(e.target.value)}
                      placeholder="Buscar miembro por nombre o IGN..."
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
                    />
                    {adminSearch && (
                      <button
                        onClick={() => setAdminSearch('')}
                        className="absolute right-2.5 top-2 text-zinc-500 hover:text-zinc-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                    {loadingSessions ? (
                      <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400">
                        <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                        <span>Cargando sesiones activas...</span>
                      </div>
                    ) : filteredSessions.length === 0 ? (
                      <p className="py-10 text-center text-xs text-zinc-500">
                        No se encontraron sesiones activas.
                      </p>
                    ) : (
                      filteredSessions.map((s) => {
                        const { days, hours, pct } = getTimeBreakdown(s.expiresAt);
                        const barColor =
                          days <= 3
                            ? 'bg-red-500'
                            : days <= 7
                            ? 'bg-amber-400'
                            : 'bg-emerald-400';

                        return (
                          <div
                            key={s.id}
                            className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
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

                                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-400">
                                  <span className="flex items-center gap-1 font-mono font-semibold text-zinc-200">
                                    <Clock className="h-3 w-3 text-amber-400" />
                                    {days}d {hours}h restantes
                                  </span>
                                  <span>Vence: {formatDateTime(s.expiresAt)}</span>
                                  <span className="text-zinc-500">
                                    Ingresó: {new Date(s.createdAt).toLocaleDateString('es-VE')}
                                  </span>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  onClick={() => handleExtendSession(s.id, 30)}
                                  disabled={extendingId === s.id}
                                  title="Sumar 30 días adicionales a esta cuenta"
                                  className="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
                                >
                                  {extendingId === s.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <CalendarPlus className="h-3 w-3" />
                                  )}
                                  <span>+30d</span>
                                </button>

                                {!s.isCurrent && (
                                  <button
                                    onClick={() => handleRevokeSession(s.id)}
                                    className="flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/25"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span className="hidden sm:inline">Revocar</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                              <div
                                className={`h-full rounded-full transition-all ${barColor}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              ) : (
                /* PESTAÑA DE BRANDING DEL CLUB */
                <form onSubmit={handleSaveBranding} className="space-y-4 overflow-y-auto pr-1">
                  {/* Vista previa en vivo */}
                  <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300">
                      {bLogoUrl ? (
                        <img
                          src={bLogoUrl}
                          alt="Logo del Club"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Shield className="h-6 w-6" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold tracking-tight text-white">
                        {bName.trim() || DEFAULT_BRANDING.clubName}
                      </p>
                      <p className="truncate text-[10px] font-bold uppercase tracking-widest text-amber-400">
                        {bSubtitle.trim() || DEFAULT_BRANDING.clubSubtitle}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-300">
                        Nombre del Club
                      </label>
                      <input
                        type="text"
                        value={bName}
                        onChange={(e) => setBName(e.target.value)}
                        placeholder="Ej: NEXORA ESPORTS"
                        className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-300">
                        Subtítulo
                      </label>
                      <input
                        type="text"
                        value={bSubtitle}
                        onChange={(e) => setBSubtitle(e.target.value)}
                        placeholder="Ej: COACHING OS"
                        className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">
                      Logo del Club (Enlace o Subir Imagen)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={bLogoUrl}
                        onChange={(e) => setBLogoUrl(e.target.value)}
                        placeholder="https://... o sube una imagen"
                        className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500"
                      />
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                      >
                        <Upload className="h-3.5 w-3.5 text-amber-400" />
                        <span>Subir</span>
                      </button>
                    </div>
                  </div>

                  {brandingSavedMsg && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Branding actualizado en vivo para todo el equipo.</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={handleResetBranding}
                      className="flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restaurar</span>
                    </button>

                    <button
                      type="submit"
                      disabled={savingBranding}
                      className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
                    >
                      {savingBranding ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>{savingBranding ? 'Guardando...' : 'Guardar Branding'}</span>
                    </button>
                  </div>
                </form>
              )}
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
          <div className="mb-3 flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-violet-600/20 text-violet-400 ring-1 ring-violet-500/40">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.clubName}
                className="h-full w-full object-cover"
              />
            ) : (
              <Shield className="h-6 w-6" />
            )}
          </div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-100">
            {branding.clubName} — {branding.clubSubtitle}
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