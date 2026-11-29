import { useEffect, useState } from 'react';
import { Shield, KeyRound, Send, Loader2, CheckCircle2, LogOut } from 'lucide-react';

const FETCH_BASE_URL = import.meta.env.PROD ? '' : 'http://localhost:4000';
const TOKEN_KEY = 'wr_coaching_session_token';
const USER_KEY = 'wr_coaching_session_user';

interface AuthGateProps {
  children: React.ReactNode;
}

export default function AuthGate({ children }: AuthGateProps) {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [step, setStep] = useState<'request' | 'verify'>('request');

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const checkSession = async () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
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
        } else {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
        }
      } catch {
        // Si el servidor está despertando, no borrar token de inmediato
      } finally {
        setChecking(false);
      }
    };

    checkSession();
  }, []);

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
    setStep('request');
    setCode('');
    setInfo(null);
    setError(null);
  };

  if (checking) {
    return (
      <div className="flex h-[100dvh] w-screen items-center justify-center bg-zinc-950 text-zinc-300">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
          <span>Verificando acceso mensual...</span>
        </div>
      </div>
    );
  }

  if (authenticated) {
    return (
      <div className="relative h-full w-full">
        {children}
        <button
          onClick={handleLogout}
          title="Cerrar sesión"
          className="fixed bottom-[76px] right-3 z-40 flex items-center gap-1.5 rounded-xl border border-zinc-800/90 bg-zinc-900/90 p-2 text-[11px] font-semibold text-zinc-400 shadow-lg backdrop-blur-md transition hover:border-red-500/40 hover:text-red-300 lg:bottom-4 lg:right-4 lg:px-3 lg:py-1.5"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Salir</span>
        </button>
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
              Ya tengo un código de 5 dígitos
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
              <span>Ingresar (Acceso por 30 días)</span>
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