import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Trophy,
  CheckCircle2,
  Circle,
  ShieldAlert,
  Swords,
  Map as MapIcon,
  Clock,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Copy,
  Check,
  Target,
  Flame,
  Crosshair,
} from 'lucide-react';
import { api } from '../services/api';
import { WR_CHAMPIONS, getChampionIconUrl } from '../data/champions';

interface ScoutingProfile {
  id: string;
  teamName: string;
  regionOrTier: string;
  threatLevel: 'S' | 'A' | 'B';
  playstyle: string;
  tendency: string;
  priorityPicks: string[];
  priorityBans: string[];
  weakness: string;
  notes: string;
}

interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

interface QuickNote {
  id: string;
  game: number;
  text: string;
  time: string;
}

const STORAGE_KEY = 'wr_hub_tournament_mode_v1';

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { id: 'c1', text: 'Comms y Discord probados (sin eco / push-to-talk listo)', done: false },
  { id: 'c2', text: 'Revisar bans clave y picks prioritarios del rival', done: false },
  { id: 'c3', text: 'Definir plan de Level 1 (invade, ward defensivo o leash)', done: false },
  { id: 'c4', text: 'Confirmar lado asignado (Azul / Rojo) y prioridad de 1er pick', done: false },
  { id: 'c5', text: 'Recordar win condition del equipo para el Mapa 1', done: false },
];

const getChampName = (id: string) =>
  WR_CHAMPIONS.find((c) => c.id === id)?.name || id;

export default function TournamentMode() {
  const navigate = useNavigate();

  const [profiles, setProfiles] = useState<ScoutingProfile[]>([]);
  const [selectedRivalId, setSelectedRivalId] = useState<string>('');
  const [seriesFormat, setSeriesFormat] = useState<'Bo3' | 'Bo5'>('Bo3');
  const [ourScore, setOurScore] = useState(0);
  const [enemyScore, setEnemyScore] = useState(0);
  const [currentGame, setCurrentGame] = useState(1);

  const [checklist, setChecklist] = useState<ChecklistItem[]>(DEFAULT_CHECKLIST);
  const [newCheckText, setNewCheckText] = useState('');

  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [newNoteText, setNewNoteText] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Temporizador entre mapas (descanso / draft prep: 5 min por defecto)
  const [breakSeconds, setBreakSeconds] = useState(300);
  const [timerActive, setTimerActive] = useState(false);

  // Cargar estado guardado localmente
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.selectedRivalId) setSelectedRivalId(parsed.selectedRivalId);
        if (parsed.seriesFormat) setSeriesFormat(parsed.seriesFormat);
        if (typeof parsed.ourScore === 'number') setOurScore(parsed.ourScore);
        if (typeof parsed.enemyScore === 'number') setEnemyScore(parsed.enemyScore);
        if (typeof parsed.currentGame === 'number') setCurrentGame(parsed.currentGame);
        if (Array.isArray(parsed.checklist)) setChecklist(parsed.checklist);
        if (Array.isArray(parsed.notes)) setNotes(parsed.notes);
      }
    } catch {}
  }, []);

  // Guardar cambios localmente
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          selectedRivalId,
          seriesFormat,
          ourScore,
          enemyScore,
          currentGame,
          checklist,
          notes,
        })
      );
    } catch {}
  }, [selectedRivalId, seriesFormat, ourScore, enemyScore, currentGame, checklist, notes]);

  // Cargar rivales desde Scouting (Supabase)
  useEffect(() => {
    api.scouting
      .getAll()
      .then((res) => {
        if (Array.isArray(res)) {
          setProfiles(res);
          if (res.length > 0 && !selectedRivalId) {
            setSelectedRivalId(String(res[0].id));
          }
        }
      })
      .catch(() => {});
  }, []);

  // Temporizador
  useEffect(() => {
    if (!timerActive) return;
    const interval = setInterval(() => {
      setBreakSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [timerActive]);

  const activeRival = useMemo(
    () => profiles.find((p) => String(p.id) === String(selectedRivalId)) || null,
    [profiles, selectedRivalId]
  );

  const maxGames = seriesFormat === 'Bo3' ? 3 : 5;
  const completedChecks = checklist.filter((c) => c.done).length;
  const checkPct = checklist.length
    ? Math.round((completedChecks / checklist.length) * 100)
    : 0;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const toggleCheck = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  };

  const addCheckItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckText.trim()) return;
    setChecklist((prev) => [
      ...prev,
      { id: `c-${Date.now()}`, text: newCheckText.trim(), done: false },
    ]);
    setNewCheckText('');
  };

  const removeCheckItem = (id: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  const addQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    const now = new Date().toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    setNotes((prev) => [
      { id: `n-${Date.now()}`, game: currentGame, text: newNoteText.trim(), time: now },
      ...prev,
    ]);
    setNewNoteText('');
  };

  const removeNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const resetSeries = () => {
    setOurScore(0);
    setEnemyScore(0);
    setCurrentGame(1);
    setChecklist(DEFAULT_CHECKLIST);
    setNotes([]);
    setBreakSeconds(300);
    setTimerActive(false);
  };

  const copyTournamentSummary = async () => {
    const rivalName = activeRival ? activeRival.teamName : 'Rival';
    const lines = [
      `🏆 **RESUMEN DÍA DE TORNEO (${seriesFormat})**`,
      `⚔️ **Nosotros ${ourScore} - ${enemyScore} ${rivalName}** (Mapa actual: M${currentGame})`,
    ];
    if (notes.length > 0) {
      lines.push('', '📝 **Notas clave de la serie:**');
      [...notes].reverse().forEach((n) => {
        lines.push(`• [Mapa ${n.game} · ${n.time}] ${n.text}`);
      });
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {}
  };

  return (
    <div
      translate="no"
      className="notranslate flex flex-col gap-3 pb-6 lg:h-full lg:overflow-hidden lg:pb-0"
    >
      {/* Barra Superior: Marcador de Serie + Accesos Rápidos */}
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
            <Trophy className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-zinc-100">Modo Día de Torneo</h2>
            <p className="text-[11px] text-zinc-400">
              Centro de mando en vivo · Scouting, Checklist y Notas entre mapas
            </p>
          </div>

          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
            {(['Bo3', 'Bo5'] as const).map((fmt) => (
              <button
                key={fmt}
                onClick={() => setSeriesFormat(fmt)}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                  seriesFormat === fmt
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>

        {/* Marcador Interactivo */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5">
            <span className="text-[11px] font-bold text-blue-400">NOSOTROS</span>
            <button
              onClick={() => setOurScore((s) => Math.max(0, s - 1))}
              className="h-6 w-6 rounded bg-zinc-900 text-xs font-bold text-zinc-400 hover:bg-zinc-800"
            >
              -
            </button>
            <span className="w-5 text-center font-mono text-base font-extrabold text-white">
              {ourScore}
            </span>
            <button
              onClick={() => setOurScore((s) => Math.min(maxGames, s + 1))}
              className="h-6 w-6 rounded bg-blue-600/20 text-xs font-bold text-blue-300 hover:bg-blue-600/30"
            >
              +
            </button>

            <span className="mx-1 text-xs font-bold text-zinc-600">VS</span>

            <button
              onClick={() => setEnemyScore((s) => Math.max(0, s - 1))}
              className="h-6 w-6 rounded bg-zinc-900 text-xs font-bold text-zinc-400 hover:bg-zinc-800"
            >
              -
            </button>
            <span className="w-5 text-center font-mono text-base font-extrabold text-white">
              {enemyScore}
            </span>
            <button
              onClick={() => setEnemyScore((s) => Math.min(maxGames, s + 1))}
              className="h-6 w-6 rounded bg-red-600/20 text-xs font-bold text-red-300 hover:bg-red-600/30"
            >
              +
            </button>
            <span className="max-w-[90px] truncate text-[11px] font-bold text-red-400">
              {activeRival ? activeRival.teamName : 'RIVAL'}
            </span>
          </div>

          <button
            onClick={() => navigate('/draft')}
            className="flex items-center gap-1.5 rounded-xl bg-violet-600/20 px-3 py-2 text-xs font-semibold text-violet-300 ring-1 ring-violet-500/40 hover:bg-violet-600/30"
          >
            <Swords className="h-3.5 w-3.5" />
            <span>Ir a Draft</span>
          </button>

          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600/20 px-3 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-600/30"
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Pizarra</span>
          </button>

          <button
            onClick={resetSeries}
            title="Reiniciar serie completa"
            className="rounded-xl bg-zinc-800 p-2 text-zinc-400 hover:bg-zinc-700 hover:text-red-400"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Contenido Principal (3 Columnas en PC) */}
      <div className="grid grid-cols-1 gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:overflow-hidden">
        {/* COLUMNA 1: SCOUTING DEL RIVAL EN VIVO */}
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 lg:min-h-0 lg:overflow-y-auto">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-red-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                Ficha del Rival
              </h3>
            </div>
            <select
              value={selectedRivalId}
              onChange={(e) => setSelectedRivalId(e.target.value)}
              className="max-w-[160px] rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-zinc-100 outline-none focus:border-amber-500"
            >
              {profiles.length === 0 ? (
                <option value="">Sin rivales en Scouting</option>
              ) : (
                profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.teamName}
                  </option>
                ))
              )}
            </select>
          </div>

          {activeRival ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  Tier {activeRival.threatLevel}
                </span>
                <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                  {activeRival.playstyle}
                </span>
                <span className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                  <Target className="h-3 w-3" /> {activeRival.tendency}
                </span>
              </div>

              <div className="rounded-xl border border-red-500/20 bg-zinc-950/70 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase text-red-400">
                  <Flame className="h-3.5 w-3.5" /> Bans Obligatorios
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeRival.priorityBans?.length ? (
                    activeRival.priorityBans.map((id) => (
                      <div key={id} className="flex flex-col items-center gap-1">
                        <img
                          src={getChampionIconUrl(id)}
                          alt={id}
                          className="h-9 w-9 rounded-lg border border-red-500/50 object-cover grayscale"
                        />
                        <span className="text-[9px] font-medium text-zinc-400">
                          {getChampName(id)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="text-xs text-zinc-500">Sin bans cargados.</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/20 bg-zinc-950/70 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase text-emerald-400">
                  <Crosshair className="h-3.5 w-3.5" /> Sus Picks Prioritarios
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeRival.priorityPicks?.length ? (
                    activeRival.priorityPicks.map((id) => (
                      <div key={id} className="flex flex-col items-center gap-1">
                        <img
                          src={getChampionIconUrl(id)}
                          alt={id}
                          className="h-9 w-9 rounded-lg border border-emerald-500/50 object-cover"
                        />
                        <span className="text-[9px] font-medium text-zinc-300">
                          {getChampName(id)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="text-xs text-zinc-500">Sin picks cargados.</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                <p className="text-[10px] font-bold uppercase text-amber-400">
                  Cómo castigarlos
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                  {activeRival.weakness}
                </p>
              </div>

              {activeRival.notes && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                  <p className="text-[10px] font-bold uppercase text-zinc-400">
                    Notas de Scouting
                  </p>
                  <p className="mt-1 text-xs italic text-zinc-300">"{activeRival.notes}"</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center text-xs text-zinc-500">
              <ShieldAlert className="h-7 w-7 text-zinc-700" />
              <p>Crea una ficha en Scrims & Scouting para ver al rival aquí.</p>
            </div>
          )}
        </div>

        {/* COLUMNA 2: CHECKLIST PRE-PARTIDA + TEMPORIZADOR DE DESCANSO */}
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 lg:min-h-0 lg:overflow-hidden">
          {/* Temporizador entre mapas */}
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-amber-400" />
              <div>
                <p className="text-[10px] font-bold uppercase text-zinc-400">
                  Timer entre mapas
                </p>
                <p
                  className={`font-mono text-lg font-extrabold leading-tight ${
                    breakSeconds <= 30 ? 'text-red-400' : 'text-zinc-100'
                  }`}
                >
                  {formatTimer(breakSeconds)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setTimerActive((v) => !v)}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                  timerActive
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                }`}
              >
                {timerActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{timerActive ? 'Pausar' : 'Iniciar'}</span>
              </button>
              <button
                onClick={() => {
                  setTimerActive(false);
                  setBreakSeconds(300);
                }}
                className="rounded-lg bg-zinc-800 px-2 py-1.5 font-mono text-[11px] font-bold text-zinc-300 hover:bg-zinc-700"
                title="Reiniciar a 5 minutos"
              >
                5m
              </button>
            </div>
          </div>

          {/* Checklist */}
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
              Checklist Pre-Partida
            </h3>
            <span className="font-mono text-xs font-bold text-emerald-400">
              {completedChecks}/{checklist.length} ({checkPct}%)
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${checkPct}%` }}
            />
          </div>

          <form onSubmit={addCheckItem} className="flex gap-1.5">
            <input
              value={newCheckText}
              onChange={(e) => setNewCheckText(e.target.value)}
              placeholder="Añadir punto al checklist..."
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={!newCheckText.trim()}
              className="rounded-lg bg-emerald-600 px-2.5 text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="space-y-1.5 overflow-y-auto pr-1 lg:flex-1">
            {checklist.map((item) => (
              <div
                key={item.id}
                onClick={() => toggleCheck(item.id)}
                className={`group flex cursor-pointer items-start justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                  item.done
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-zinc-400 line-through'
                    : 'border-zinc-800 bg-zinc-950/70 text-zinc-200 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-start gap-2">
                  {item.done ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-600" />
                  )}
                  <span className="text-xs leading-snug">{item.text}</span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    removeCheckItem(item.id);
                  }}
                  className="text-zinc-600 hover:text-red-400 lg:opacity-0 lg:group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* COLUMNA 3: NOTAS RÁPIDAS ENTRE MAPAS */}
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 lg:min-h-0 lg:overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
              Notas de Serie ({notes.length})
            </h3>
            <button
              onClick={copyTournamentSummary}
              className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-700"
            >
              {copiedSummary ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>{copiedSummary ? 'Copiado' : 'Discord'}</span>
            </button>
          </div>

          {/* Selector de Mapa actual */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-zinc-400">Mapa:</span>
            {Array.from({ length: maxGames }, (_, i) => i + 1).map((g) => (
              <button
                key={g}
                onClick={() => setCurrentGame(g)}
                className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition ${
                  currentGame === g
                    ? 'bg-violet-600 text-white'
                    : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                M{g}
              </button>
            ))}
          </div>

          <form onSubmit={addQuickNote} className="flex gap-1.5">
            <input
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder={`Nota rápida para Mapa ${currentGame}...`}
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              disabled={!newNoteText.trim()}
              className="rounded-lg bg-violet-600 px-3 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="space-y-2 overflow-y-auto pr-1 lg:flex-1">
            {notes.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Anota ajustes rápidos entre mapas (ej: "Banear su Lee Sin en M2", "Cuidar dive bot al min 3").
              </p>
            ) : (
              notes.map((n) => (
                <div
                  key={n.id}
                  className="group rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5"
                >
                  <div className="mb-1 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-violet-600/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-300">
                        M{n.game}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500">{n.time}</span>
                    </div>
                    <button
                      onClick={() => removeNote(n.id)}
                      className="text-zinc-600 hover:text-red-400 lg:opacity-0 lg:group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-zinc-200">{n.text}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}