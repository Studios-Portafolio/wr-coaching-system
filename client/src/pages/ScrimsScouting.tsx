import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Plus,
  Trash2,
  ShieldAlert,
  Trophy,
  X,
  Search,
  Users,
  Clock,
  Flame,
  Swords,
  ChevronDown,
  ChevronUp,
  Download,
  Target,
  Award,
  Loader2,
  Sparkles,
  Edit3,
  Copy,
  Check,
  TrendingUp,
  Activity,
  Crosshair,
} from 'lucide-react';
import {
  WR_CHAMPIONS,
  getChampionIconUrl,
  type LaneType,
} from '../data/champions';
import { api } from '../services/api';

type SideType = 'blue' | 'red';
type ResultType = 'win' | 'loss';
type PlaystyleType =
  | 'Early Aggro'
  | 'Objective / Macro'
  | 'Teamfight / Scaling'
  | 'Splitpush / Pick';
type MapTendency = 'Play for Bot' | 'Play for Top' | 'Mid-JG Skirmish' | 'Invade Lv1-2';

interface ScrimMatch {
  id: string;
  date: string;
  opponent: string;
  side: SideType;
  result: ResultType;
  durationMins: number;
  patch: string;
  kills: number;
  deaths: number;
  goldDiff8m: number;
  firstBlood: boolean;
  firstDragon: boolean;
  firstHerald: boolean;
  barons: number;
  ourComp: [string, string, string, string, string];
  enemyComp: [string, string, string, string, string];
  mvp: string;
  focusGoal: string;
  notes: string;
}

interface ScoutingProfile {
  id: string;
  teamName: string;
  regionOrTier: string;
  threatLevel: 'S' | 'A' | 'B';
  playstyle: PlaystyleType;
  tendency: MapTendency;
  priorityPicks: string[];
  priorityBans: string[];
  weakness: string;
  notes: string;
}

const FETCH_BASE_URL = import.meta.env.PROD ? '' : 'http://localhost:4000';
const DRAFT_TO_SCRIM_KEY = 'wr_hub_draft_to_scrim';
const ROLES: LaneType[] = ['TOP', 'JG', 'MID', 'ADC', 'SUP'];

const INITIAL_SCRIMS_TEMPLATE: Omit<ScrimMatch, 'id'>[] = [
  {
    date: '2026-11-22',
    opponent: 'Apex Academy',
    side: 'blue',
    result: 'win',
    durationMins: 16,
    patch: '6.0',
    kills: 19,
    deaths: 8,
    goldDiff8m: 2100,
    firstBlood: true,
    firstDragon: true,
    firstHerald: true,
    barons: 1,
    ourComp: ['Aatrox', 'LeeSin', 'Orianna', 'Kaisa', 'Nautilus'],
    enemyComp: ['Renekton', 'Vi', 'Ahri', 'Lucian', 'Lulu'],
    mvp: 'JG (Lee Sin)',
    focusGoal: 'Setup de 1er Dragón y rotación de Mid',
    notes: 'Excelente control de visión 45s antes del primer dragón. Castigamos bien su falta de frontlane.',
  },
  {
    date: '2026-11-22',
    opponent: 'Apex Academy',
    side: 'red',
    result: 'loss',
    durationMins: 21,
    patch: '6.0',
    kills: 11,
    deaths: 17,
    goldDiff8m: -1400,
    firstBlood: false,
    firstDragon: false,
    firstHerald: true,
    barons: 0,
    ourComp: ['Camille', 'JarvanIV', 'Syndra', 'Ezreal', 'Karma'],
    enemyComp: ['Ornn', 'Viego', 'Galio', 'Jinx', 'Thresh'],
    mvp: 'TOP (Camille)',
    focusGoal: 'Ejecución de 1-3-1 en mid game',
    notes: 'Forzamos pelea en río sin prioridad de mid. Faltó respetar el reset de Viego.',
  },
];

const INITIAL_SCOUTING_TEMPLATE: Omit<ScoutingProfile, 'id'>[] = [
  {
    teamName: 'Apex Academy',
    regionOrTier: 'Sovereign / Tier 2',
    threatLevel: 'A',
    playstyle: 'Early Aggro',
    tendency: 'Invade Lv1-2',
    priorityPicks: ['LeeSin', 'Renekton', 'Lucian', 'Vi'],
    priorityBans: ['Lulu', 'Orianna', 'Nautilus'],
    weakness: 'Si no sacan +1.5k de oro antes del min 8, pierden orden en teamfights.',
    notes: 'Su jungla suele hacer pathing de Red hacia Botlane para dive al nivel 3.',
  },
];

const PLAYSTYLE_BADGE: Record<PlaystyleType, string> = {
  'Early Aggro': 'bg-red-500/15 text-red-300 border-red-500/30',
  'Objective / Macro': 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  'Teamfight / Scaling': 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  'Splitpush / Pick': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

const THREAT_BADGE: Record<'S' | 'A' | 'B', string> = {
  S: 'bg-red-500/20 text-red-300 border-red-500/40',
  A: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  B: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
};

const getChampName = (id: string) =>
  WR_CHAMPIONS.find((c) => c.id === id)?.name || id;

const formatGold = (val: number) => {
  const abs = Math.abs(val);
  const sign = val > 0 ? '+' : val < 0 ? '-' : '';
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1)}k`;
  return `${sign}${abs}`;
};

const normalizeComp = (arr: any): [string, string, string, string, string] => {
  const list = Array.isArray(arr) ? arr : [];
  return [
    list[0] || 'Aatrox',
    list[1] || 'LeeSin',
    list[2] || 'Ahri',
    list[3] || 'Kaisa',
    list[4] || 'Thresh',
  ];
};

const normalizeScrim = (raw: any): ScrimMatch => ({
  id: String(raw.id),
  date: raw.date || new Date().toISOString().slice(0, 10),
  opponent: raw.opponent || 'Rival',
  side: raw.side === 'red' ? 'red' : 'blue',
  result: raw.result === 'loss' ? 'loss' : 'win',
  durationMins: Number(raw.durationMins) || 17,
  patch: raw.patch || '6.0',
  kills: Number(raw.kills) || 0,
  deaths: Number(raw.deaths) || 0,
  goldDiff8m: Number(raw.goldDiff8m) || 0,
  firstBlood: Boolean(raw.firstBlood),
  firstDragon: Boolean(raw.firstDragon),
  firstHerald: Boolean(raw.firstHerald),
  barons: Number(raw.barons) || 0,
  ourComp: normalizeComp(raw.ourComp),
  enemyComp: normalizeComp(raw.enemyComp),
  mvp: raw.mvp || 'Equipo',
  focusGoal: raw.focusGoal || 'Ejecución general',
  notes: raw.notes || '',
});

const normalizeScouting = (raw: any): ScoutingProfile => ({
  id: String(raw.id),
  teamName: raw.teamName || 'Equipo Rival',
  regionOrTier: raw.regionOrTier || 'Competitivo',
  threatLevel: (['S', 'A', 'B'].includes(raw.threatLevel) ? raw.threatLevel : 'A') as
    | 'S'
    | 'A'
    | 'B',
  playstyle: (raw.playstyle || 'Early Aggro') as PlaystyleType,
  tendency: (raw.tendency || 'Play for Bot') as MapTendency,
  priorityPicks: Array.isArray(raw.priorityPicks) ? raw.priorityPicks : [],
  priorityBans: Array.isArray(raw.priorityBans) ? raw.priorityBans : [],
  weakness: raw.weakness || 'Por analizar.',
  notes: raw.notes || '',
});

// Componente de anillo radial SVG para métricas de macro
function MetricRing({
  label,
  value,
  color,
  sub,
}: {
  label: string;
  value: number;
  color: string;
  sub?: string;
}) {
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.max(0, Math.min(100, value)) / 100) * c;

  return (
    <div className="flex flex-col items-center rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-2.5 text-center">
      <div className="relative flex h-14 w-14 items-center justify-center">
        <svg className="h-14 w-14 -rotate-90" viewBox="0 0 60 60">
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="5"
          />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeDasharray={c}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute font-mono text-xs font-extrabold text-zinc-100">
          {value}%
        </span>
      </div>
      <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
        {label}
      </p>
      {sub && <p className="text-[9px] text-zinc-500">{sub}</p>}
    </div>
  );
}

export default function ScrimsScouting() {
  const [activeTab, setActiveTab] = useState<'scrims' | 'analytics' | 'scouting'>('scrims');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [scrims, setScrims] = useState<ScrimMatch[]>([]);
  const [profiles, setProfiles] = useState<ScoutingProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtros Scrims
  const [opponentFilter, setOpponentFilter] = useState('');
  const [sideFilter, setSideFilter] = useState<'all' | SideType>('all');
  const [resultFilter, setResultFilter] = useState<'all' | ResultType>('all');

  // Filtros Analítica (Campeones)
  const [champSearch, setChampSearch] = useState('');
  const [champRoleFilter, setChampRoleFilter] = useState<'ALL' | LaneType>('ALL');
  const [champListTab, setChampListTab] = useState<'ours' | 'enemy'>('ours');

  // Modal Scrim (Crear / Editar)
  const [showScrimModal, setShowScrimModal] = useState(false);
  const [editingScrimId, setEditingScrimId] = useState<string | null>(null);
  const [fDate, setFDate] = useState(new Date().toISOString().slice(0, 10));
  const [fOpponent, setFOpponent] = useState('');
  const [fSide, setFSide] = useState<SideType>('blue');
  const [fResult, setFResult] = useState<ResultType>('win');
  const [fDuration, setFDuration] = useState('17');
  const [fPatch, setFPatch] = useState('6.0');
  const [fKills, setFKills] = useState('15');
  const [fDeaths, setFDeaths] = useState('10');
  const [fGoldDiff, setFGoldDiff] = useState('1200');
  const [fFirstBlood, setFFirstBlood] = useState(true);
  const [fFirstDragon, setFFirstDragon] = useState(true);
  const [fFirstHerald, setFFirstHerald] = useState(false);
  const [fBarons, setFBarons] = useState('1');
  const [fOurComp, setFOurComp] = useState<[string, string, string, string, string]>([
    'Aatrox',
    'LeeSin',
    'Ahri',
    'Kaisa',
    'Thresh',
  ]);
  const [fEnemyComp, setFEnemyComp] = useState<[string, string, string, string, string]>([
    'Renekton',
    'Vi',
    'Orianna',
    'Ezreal',
    'Nautilus',
  ]);
  const [fMvp, setFMvp] = useState('');
  const [fFocusGoal, setFFocusGoal] = useState('');
  const [fNotes, setFNotes] = useState('');

  // Modal Scouting (Crear / Editar)
  const [scoutSearch, setScoutSearch] = useState('');
  const [showScoutModal, setShowScoutModal] = useState(false);
  const [editingScoutId, setEditingScoutId] = useState<string | null>(null);
  const [sTeam, setSTeam] = useState('');
  const [sTier, setSTier] = useState('Sovereign / Tier 2');
  const [sThreat, setSThreat] = useState<'S' | 'A' | 'B'>('A');
  const [sStyle, setSStyle] = useState<PlaystyleType>('Early Aggro');
  const [sTendency, setSTendency] = useState<MapTendency>('Play for Bot');
  const [sPicks, setSPicks] = useState<string[]>(['LeeSin', 'Kaisa']);
  const [sBans, setSBans] = useState<string[]>(['Lulu', 'Thresh']);
  const [sPickToAdd, setSPickToAdd] = useState('Aatrox');
  const [sBanToAdd, setSBanToAdd] = useState('Yuumi');
  const [sWeakness, setSWeakness] = useState('');
  const [sNotes, setSNotes] = useState('');

  // Precargar composiciones si vienen desde Draft Fearless
  useEffect(() => {
    const raw = localStorage.getItem(DRAFT_TO_SCRIM_KEY);
    if (!raw) return;
    localStorage.removeItem(DRAFT_TO_SCRIM_KEY);
    try {
      const parsed = JSON.parse(raw);
      setEditingScrimId(null);
      setFDate(new Date().toISOString().slice(0, 10));
      if (parsed.opponent) setFOpponent(String(parsed.opponent));
      if (parsed.side === 'red' || parsed.side === 'blue') setFSide(parsed.side);
      if (Array.isArray(parsed.ourComp)) setFOurComp(normalizeComp(parsed.ourComp));
      if (Array.isArray(parsed.enemyComp)) setFEnemyComp(normalizeComp(parsed.enemyComp));
      setActiveTab('scrims');
      setShowScrimModal(true);
    } catch {}
  }, []);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const [scrimsRes, scoutingRes] = await Promise.all([
          api.scrims.getAll(),
          api.scouting.getAll(),
        ]);
        if (!active) return;
        setScrims(Array.isArray(scrimsRes) ? scrimsRes.map(normalizeScrim) : []);
        setProfiles(
          Array.isArray(scoutingRes) ? scoutingRes.map(normalizeScouting) : []
        );
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || 'No se pudieron cargar los datos desde el servidor.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const total = scrims.length;
    const wins = scrims.filter((s) => s.result === 'win').length;
    const winrate = total ? Math.round((wins / total) * 100) : 0;

    const blue = scrims.filter((s) => s.side === 'blue');
    const blueWr = blue.length
      ? Math.round((blue.filter((s) => s.result === 'win').length / blue.length) * 100)
      : 0;

    const red = scrims.filter((s) => s.side === 'red');
    const redWr = red.length
      ? Math.round((red.filter((s) => s.result === 'win').length / red.length) * 100)
      : 0;

    const fbRate = total
      ? Math.round((scrims.filter((s) => s.firstBlood).length / total) * 100)
      : 0;
    const fdRate = total
      ? Math.round((scrims.filter((s) => s.firstDragon).length / total) * 100)
      : 0;
    const fhRate = total
      ? Math.round((scrims.filter((s) => s.firstHerald).length / total) * 100)
      : 0;

    const avgDur = total
      ? (scrims.reduce((a, s) => a + s.durationMins, 0) / total).toFixed(1)
      : '0.0';
    const avgGold8 = total
      ? Math.round(scrims.reduce((a, s) => a + s.goldDiff8m, 0) / total)
      : 0;

    const totalKills = scrims.reduce((a, s) => a + s.kills, 0);
    const totalDeaths = scrims.reduce((a, s) => a + s.deaths, 0);
    const kdRatio = totalDeaths > 0 ? (totalKills / totalDeaths).toFixed(2) : totalKills.toFixed(1);

    // Todos los campeones nuestros (SIN límite de 8) + roles jugados
    const champMap = new Map<
      string,
      { games: number; wins: number; roles: Set<LaneType> }
    >();
    scrims.forEach((m) => {
      m.ourComp.forEach((cId, idx) => {
        if (!cId) return;
        const curr = champMap.get(cId) || { games: 0, wins: 0, roles: new Set<LaneType>() };
        curr.games += 1;
        if (m.result === 'win') curr.wins += 1;
        if (ROLES[idx]) curr.roles.add(ROLES[idx]);
        champMap.set(cId, curr);
      });
    });

    const allOurChamps = Array.from(champMap.entries())
      .map(([id, data]) => ({
        id,
        name: getChampName(id),
        games: data.games,
        wins: data.wins,
        losses: data.games - data.wins,
        wr: Math.round((data.wins / data.games) * 100),
        roles: Array.from(data.roles),
      }))
      .sort((a, b) => b.games - a.games || b.wr - a.wr || a.name.localeCompare(b.name));

    // Todos los campeones rivales enfrentados
    const enemyChampMap = new Map<
      string,
      { games: number; winsAgainst: number; roles: Set<LaneType> }
    >();
    scrims.forEach((m) => {
      m.enemyComp.forEach((cId, idx) => {
        if (!cId) return;
        const curr = enemyChampMap.get(cId) || {
          games: 0,
          winsAgainst: 0,
          roles: new Set<LaneType>(),
        };
        curr.games += 1;
        if (m.result === 'win') curr.winsAgainst += 1;
        if (ROLES[idx]) curr.roles.add(ROLES[idx]);
        enemyChampMap.set(cId, curr);
      });
    });

    const allEnemyChamps = Array.from(enemyChampMap.entries())
      .map(([id, data]) => ({
        id,
        name: getChampName(id),
        games: data.games,
        wins: data.winsAgainst,
        losses: data.games - data.winsAgainst,
        wr: Math.round((data.winsAgainst / data.games) * 100),
        roles: Array.from(data.roles),
      }))
      .sort((a, b) => b.games - a.games || a.wr - b.wr || a.name.localeCompare(b.name));

    // H2H por rival
    const oppMap = new Map<string, { games: number; wins: number }>();
    scrims.forEach((m) => {
      const key = m.opponent.trim();
      const curr = oppMap.get(key) || { games: 0, wins: 0 };
      curr.games += 1;
      if (m.result === 'win') curr.wins += 1;
      oppMap.set(key, curr);
    });

    const h2h = Array.from(oppMap.entries())
      .map(([opponent, data]) => ({
        opponent,
        games: data.games,
        wins: data.wins,
        losses: data.games - data.wins,
        wr: Math.round((data.wins / data.games) * 100),
      }))
      .sort((a, b) => b.games - a.games);

    // Serie cronológica para gráficas (del más antiguo al más reciente)
    const chrono = [...scrims].reverse();
    let accWins = 0;
    const winrateTrend = chrono.map((m, i) => {
      if (m.result === 'win') accWins += 1;
      return {
        index: i + 1,
        opponent: m.opponent,
        result: m.result,
        goldDiff8m: m.goldDiff8m,
        wr: Math.round((accWins / (i + 1)) * 100),
      };
    });

    const maxAbsGold = Math.max(1000, ...chrono.map((m) => Math.abs(m.goldDiff8m)));

    return {
      total,
      wins,
      winrate,
      blueCount: blue.length,
      blueWr,
      redCount: red.length,
      redWr,
      fbRate,
      fdRate,
      fhRate,
      avgDur,
      avgGold8,
      kdRatio,
      allOurChamps,
      allEnemyChamps,
      h2h,
      winrateTrend,
      maxAbsGold,
    };
  }, [scrims]);

  const openNewScrimModal = () => {
    setEditingScrimId(null);
    setFDate(new Date().toISOString().slice(0, 10));
    setFOpponent('');
    setFSide('blue');
    setFResult('win');
    setFDuration('17');
    setFPatch('6.0');
    setFKills('15');
    setFDeaths('10');
    setFGoldDiff('1200');
    setFFirstBlood(true);
    setFFirstDragon(true);
    setFFirstHerald(false);
    setFBarons('1');
    setFMvp('');
    setFFocusGoal('');
    setFNotes('');
    setShowScrimModal(true);
  };

  const openEditScrimModal = (m: ScrimMatch) => {
    setEditingScrimId(m.id);
    setFDate(m.date);
    setFOpponent(m.opponent);
    setFSide(m.side);
    setFResult(m.result);
    setFDuration(String(m.durationMins));
    setFPatch(m.patch);
    setFKills(String(m.kills));
    setFDeaths(String(m.deaths));
    setFGoldDiff(String(m.goldDiff8m));
    setFFirstBlood(m.firstBlood);
    setFFirstDragon(m.firstDragon);
    setFFirstHerald(m.firstHerald);
    setFBarons(String(m.barons));
    setFOurComp([...m.ourComp]);
    setFEnemyComp([...m.enemyComp]);
    setFMvp(m.mvp);
    setFFocusGoal(m.focusGoal);
    setFNotes(m.notes);
    setShowScrimModal(true);
  };

  const openNewScoutModal = () => {
    setEditingScoutId(null);
    setSTeam('');
    setSTier('Sovereign / Tier 2');
    setSThreat('A');
    setSStyle('Early Aggro');
    setSTendency('Play for Bot');
    setSPicks(['LeeSin', 'Kaisa']);
    setSBans(['Lulu', 'Thresh']);
    setSWeakness('');
    setSNotes('');
    setShowScoutModal(true);
  };

  const openEditScoutModal = (p: ScoutingProfile) => {
    setEditingScoutId(p.id);
    setSTeam(p.teamName);
    setSTier(p.regionOrTier);
    setSThreat(p.threatLevel);
    setSStyle(p.playstyle);
    setSTendency(p.tendency);
    setSPicks([...p.priorityPicks]);
    setSBans([...p.priorityBans]);
    setSWeakness(p.weakness);
    setSNotes(p.notes);
    setShowScoutModal(true);
  };

  const seedScrims = async () => {
    setSaving(true);
    setError(null);
    try {
      const created = await Promise.all(
        INITIAL_SCRIMS_TEMPLATE.map((item) => api.scrims.create(item))
      );
      setScrims(created.map(normalizeScrim));
    } catch (err: any) {
      setError(err?.message || 'Error al cargar scrims de ejemplo.');
    } finally {
      setSaving(false);
    }
  };

  const seedScouting = async () => {
    setSaving(true);
    setError(null);
    try {
      const created = await Promise.all(
        INITIAL_SCOUTING_TEMPLATE.map((item) => api.scouting.create(item))
      );
      setProfiles(created.map(normalizeScouting));
    } catch (err: any) {
      setError(err?.message || 'Error al cargar perfiles de ejemplo.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveScrim = async (e: React.FormEvent) => {
    e.preventDefault();
    const opp = fOpponent.trim();
    if (!opp) return;

    setSaving(true);
    setError(null);

    const payload = {
      date: fDate || new Date().toISOString().slice(0, 10),
      opponent: opp,
      side: fSide,
      result: fResult,
      durationMins: Math.max(1, Number(fDuration) || 17),
      patch: fPatch.trim() || '6.0',
      kills: Math.max(0, Number(fKills) || 0),
      deaths: Math.max(0, Number(fDeaths) || 0),
      goldDiff8m: Number(fGoldDiff) || 0,
      firstBlood: fFirstBlood,
      firstDragon: fFirstDragon,
      firstHerald: fFirstHerald,
      barons: Math.max(0, Number(fBarons) || 0),
      ourComp: [...fOurComp],
      enemyComp: [...fEnemyComp],
      mvp: fMvp.trim() || 'Equipo',
      focusGoal: fFocusGoal.trim() || 'Ejecución general',
      notes: fNotes.trim() || 'Sin observaciones adicionales.',
    };

    try {
      if (editingScrimId) {
        const res = await fetch(`${FETCH_BASE_URL}/api/scrims/${editingScrimId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const updated = await res.json();
        if (!res.ok) throw new Error(updated.error || 'No se pudo actualizar el scrim.');
        setScrims((prev) =>
          prev.map((item) => (item.id === editingScrimId ? normalizeScrim(updated) : item))
        );
      } else {
        const created = await api.scrims.create(payload);
        setScrims((prev) => [normalizeScrim(created), ...prev]);
      }
      setShowScrimModal(false);
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar el scrim.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteScrim = async (id: string) => {
    const previous = scrims;
    setScrims((prev) => prev.filter((item) => item.id !== id));
    try {
      await api.scrims.delete(id);
    } catch (err: any) {
      setScrims(previous);
      setError(err?.message || 'No se pudo eliminar el scrim.');
    }
  };

  const copyScrimReport = async (m: ScrimMatch) => {
    const lines = [
      `${m.result === 'win' ? '✅ **VICTORIA**' : '❌ **DERROTA**'} vs **${m.opponent}** (${
        m.side === 'blue' ? 'Lado Azul' : 'Lado Rojo'
      } · ${m.durationMins}m · Parche ${m.patch})`,
      `• Marcador: \`${m.kills}-${m.deaths}\` | Oro @8m: \`${formatGold(m.goldDiff8m)}\` | MVP: **${m.mvp}**`,
      `• Objetivos: FB ${m.firstBlood ? '✅' : '❌'} · 1er Dragón ${
        m.firstDragon ? '✅' : '❌'
      } · Heraldo ${m.firstHerald ? '✅' : '❌'} · Barones: ${m.barons}`,
      `• Nuestra Comp: ${m.ourComp.map((c, i) => `${ROLES[i]} ${getChampName(c)}`).join(' · ')}`,
      `• Comp Rival: ${m.enemyComp.map((c, i) => `${ROLES[i]} ${getChampName(c)}`).join(' · ')}`,
      `• Objetivo: _${m.focusGoal}_`,
      `• Notas: ${m.notes}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  const handleSaveScout = async (e: React.FormEvent) => {
    e.preventDefault();
    const team = sTeam.trim();
    if (!team) return;

    setSaving(true);
    setError(null);

    const payload = {
      teamName: team,
      regionOrTier: sTier.trim() || 'Competitivo',
      threatLevel: sThreat,
      playstyle: sStyle,
      tendency: sTendency,
      priorityPicks: sPicks,
      priorityBans: sBans,
      weakness: sWeakness.trim() || 'Por analizar.',
      notes: sNotes.trim(),
    };

    try {
      if (editingScoutId) {
        const res = await fetch(`${FETCH_BASE_URL}/api/scouting/${editingScoutId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const updated = await res.json();
        if (!res.ok) throw new Error(updated.error || 'No se pudo actualizar la ficha.');
        setProfiles((prev) =>
          prev.map((p) => (p.id === editingScoutId ? normalizeScouting(updated) : p))
        );
      } else {
        const created = await api.scouting.create(payload);
        setProfiles((prev) => [normalizeScouting(created), ...prev]);
      }
      setShowScoutModal(false);
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar la ficha de scouting.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteScout = async (id: string) => {
    const previous = profiles;
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    try {
      await api.scouting.delete(id);
    } catch (err: any) {
      setProfiles(previous);
      setError(err?.message || 'No se pudo eliminar la ficha de scouting.');
    }
  };

  const exportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ scrims, scouting: profiles }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wr-scrims-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredScrims = scrims.filter((s) => {
    if (opponentFilter && !s.opponent.toLowerCase().includes(opponentFilter.toLowerCase())) {
      return false;
    }
    if (sideFilter !== 'all' && s.side !== sideFilter) return false;
    if (resultFilter !== 'all' && s.result !== resultFilter) return false;
    return true;
  });

  const filteredProfiles = profiles.filter(
    (p) =>
      p.teamName.toLowerCase().includes(scoutSearch.toLowerCase()) ||
      p.playstyle.toLowerCase().includes(scoutSearch.toLowerCase()) ||
      p.priorityPicks.some((id) =>
        getChampName(id).toLowerCase().includes(scoutSearch.toLowerCase())
      )
  );

  const activeChampPool =
    champListTab === 'ours' ? stats.allOurChamps : stats.allEnemyChamps;

  const filteredAnalyticsChamps = activeChampPool.filter((c) => {
    if (champSearch && !c.name.toLowerCase().includes(champSearch.toLowerCase())) {
      return false;
    }
    if (champRoleFilter !== 'ALL' && !c.roles.includes(champRoleFilter)) {
      return false;
    }
    return true;
  });

  // Puntos para la gráfica SVG de Winrate
  const chartW = 360;
  const chartH = 110;
  const wrPoints = stats.winrateTrend.map((pt, i, arr) => {
    const x = arr.length === 1 ? chartW / 2 : 16 + (i / (arr.length - 1)) * (chartW - 32);
    const y = chartH - 16 - (pt.wr / 100) * (chartH - 32);
    return { ...pt, x, y };
  });
  const wrPolyline = wrPoints.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div
      translate="no"
      className="notranslate flex flex-col gap-2.5 pb-6 sm:gap-3 lg:h-full lg:overflow-hidden lg:pb-0"
    >
      {/* Header + Pestañas */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-3 py-2.5 sm:px-4 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600/20 text-violet-400 ring-1 ring-violet-500/30">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-xs font-bold text-zinc-100 sm:text-sm">
                Scrims & Scouting Pro
              </h2>
              <p className="text-[11px] text-zinc-400">
                Supabase · Gráficas, matchups 5v5 y rivales
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 lg:hidden">
            <button
              onClick={exportJson}
              className="rounded-lg bg-zinc-800 p-2 text-zinc-300 hover:bg-zinc-700"
              title="Descargar JSON"
            >
              <Download className="h-3.5 w-3.5 text-violet-400" />
            </button>
            <button
              onClick={() =>
                activeTab === 'scouting' ? openNewScoutModal() : openNewScrimModal()
              }
              className="flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{activeTab === 'scouting' ? 'Rival' : 'Scrim'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="grid flex-1 grid-cols-3 rounded-xl border border-zinc-800 bg-zinc-950 p-0.5 lg:flex lg:flex-none">
            <button
              onClick={() => setActiveTab('scrims')}
              className={`flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                activeTab === 'scrims'
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Swords className="h-3.5 w-3.5" />
              <span>Scrims ({scrims.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                activeTab === 'analytics'
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Analítica</span>
            </button>

            <button
              onClick={() => setActiveTab('scouting')}
              className={`flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                activeTab === 'scouting'
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Scouting ({profiles.length})</span>
            </button>
          </div>

          <div className="hidden items-center gap-2 lg:flex">
            <button
              onClick={exportJson}
              className="flex items-center gap-1.5 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
              title="Descargar respaldo JSON"
            >
              <Download className="h-3.5 w-3.5 text-violet-400" />
            </button>

            {activeTab === 'scouting' ? (
              <button
                onClick={openNewScoutModal}
                className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nuevo Rival</span>
              </button>
            ) : (
              <button
                onClick={openNewScrimModal}
                className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Registrar Scrim</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Banner de error */}
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="rounded p-1 hover:bg-red-500/20">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPIs Compactos */}
      <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-5">
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 sm:px-3.5 sm:py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Winrate Total
          </p>
          <div className="mt-0.5 flex items-baseline justify-between">
            <span className="text-base font-bold text-zinc-100 sm:text-lg">{stats.winrate}%</span>
            <span className="text-[11px] text-zinc-500">
              {stats.wins}W - {stats.total - stats.wins}L
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-blue-500/20 bg-zinc-900/50 px-3 py-2 sm:px-3.5 sm:py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
            Azul / Rojo
          </p>
          <div className="mt-0.5 flex items-baseline justify-between">
            <span className="text-base font-bold text-blue-300 sm:text-lg">{stats.blueWr}%</span>
            <span className="text-sm font-bold text-red-300">{stats.redWr}%</span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 sm:px-3.5 sm:py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
            1er Dragón
          </p>
          <div className="mt-0.5 flex items-baseline justify-between">
            <span className="text-base font-bold text-zinc-100 sm:text-lg">{stats.fdRate}%</span>
            <span className="text-[11px] text-zinc-400">Her: {stats.fhRate}%</span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 sm:px-3.5 sm:py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Oro @8m
          </p>
          <div className="mt-0.5 flex items-baseline justify-between">
            <span
              className={`text-base font-bold sm:text-lg ${
                stats.avgGold8 >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {formatGold(stats.avgGold8)}
            </span>
            <span className="text-[11px] text-zinc-500">K/D: {stats.kdRatio}</span>
          </div>
        </div>

        <div className="col-span-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 sm:px-3.5 sm:py-2.5 lg:col-span-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Duración Media
          </p>
          <div className="mt-0.5 flex items-baseline justify-between">
            <span className="text-base font-bold text-zinc-100 sm:text-lg">{stats.avgDur}m</span>
            <span className="flex items-center gap-1 text-[11px] text-zinc-500">
              <Clock className="h-3 w-3" /> {stats.total} mapas
            </span>
          </div>
        </div>
      </div>

      {/* ESTADO DE CARGA */}
      {loading ? (
        <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          <p className="text-xs">Cargando scrims y scouting desde Supabase...</p>
        </div>
      ) : (
        <>
          {/* PESTAÑA 1: HISTORIAL DE SCRIMS DETALLADO */}
          {activeTab === 'scrims' && (
            <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-3 sm:p-4 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={opponentFilter}
                    onChange={(e) => setOpponentFilter(e.target.value)}
                    placeholder="Buscar rival..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
                  />
                  {opponentFilter && (
                    <button
                      onClick={() => setOpponentFilter('')}
                      className="absolute right-2 top-2 text-zinc-500 hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
                  <div className="flex shrink-0 gap-1">
                    {(['all', 'blue', 'red'] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setSideFilter(s)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          sideFilter === s
                            ? 'bg-violet-600 text-white'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {s === 'all' ? 'Todos' : s === 'blue' ? 'Azul' : 'Rojo'}
                      </button>
                    ))}
                  </div>

                  <div className="flex shrink-0 gap-1">
                    {(['all', 'win', 'loss'] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => setResultFilter(r)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          resultFilter === r
                            ? 'bg-zinc-100 text-zinc-950'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {r === 'all' ? 'W/L' : r === 'win' ? 'Victorias' : 'Derrotas'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
                {scrims.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                    <Swords className="h-8 w-8 text-zinc-600" />
                    <div>
                      <p className="text-sm font-bold text-zinc-200">
                        Sin scrims registrados en Supabase
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Registra tu primer mapa o carga scrims de ejemplo.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        disabled={saving}
                        onClick={seedScrims}
                        className="flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                        <span>{saving ? 'Cargando...' : 'Cargar ejemplos'}</span>
                      </button>
                      <button
                        onClick={openNewScrimModal}
                        className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Registrar Scrim</span>
                      </button>
                    </div>
                  </div>
                ) : filteredScrims.length === 0 ? (
                  <div className="flex h-36 items-center justify-center text-xs text-zinc-500">
                    No hay scrims que coincidan con los filtros.
                  </div>
                ) : (
                  filteredScrims.map((m) => {
                    const isOpen = expandedId === m.id;
                    const kd = m.deaths > 0 ? (m.kills / m.deaths).toFixed(2) : `${m.kills}.0`;
                    const kpm = (m.kills / Math.max(1, m.durationMins)).toFixed(2);

                    return (
                      <div
                        key={m.id}
                        className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/60 transition hover:border-zinc-700"
                      >
                        <div
                          onClick={() => setExpandedId(isOpen ? null : m.id)}
                          className="flex cursor-pointer flex-col gap-2.5 px-3.5 py-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:px-4"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-14 shrink-0 rounded-lg border py-1 text-center text-[11px] font-bold uppercase ${
                                m.result === 'win'
                                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                  : 'border-red-500/30 bg-red-500/15 text-red-300'
                              }`}
                            >
                              {m.result === 'win' ? 'WIN' : 'LOSS'}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-bold text-zinc-100">
                                  vs {m.opponent}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    m.side === 'blue'
                                      ? 'bg-blue-500/15 text-blue-300'
                                      : 'bg-red-500/15 text-red-300'
                                  }`}
                                >
                                  {m.side === 'blue' ? 'Azul' : 'Rojo'}
                                </span>
                                <span className="font-mono text-xs font-bold text-zinc-200">
                                  {m.kills}-{m.deaths}
                                </span>
                                <span className="font-mono text-[11px] text-zinc-500">
                                  {m.durationMins}m · {m.date}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                                {m.focusGoal}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end lg:gap-3">
                            <div className="flex items-center gap-1.5">
                              <div className="flex items-center gap-0.5 sm:gap-1">
                                {m.ourComp.map((cId, i) => (
                                  <img
                                    key={`o-${i}`}
                                    src={getChampionIconUrl(cId)}
                                    alt={cId}
                                    title={`${ROLES[i]}: ${getChampName(cId)}`}
                                    className="h-6 w-6 rounded-md border border-blue-500/40 object-cover sm:h-7 sm:w-7"
                                  />
                                ))}
                              </div>
                              <span className="text-[9px] font-bold text-zinc-600">VS</span>
                              <div className="flex items-center gap-0.5 sm:gap-1">
                                {m.enemyComp.map((cId, i) => (
                                  <img
                                    key={`e-${i}`}
                                    src={getChampionIconUrl(cId)}
                                    alt={cId}
                                    title={`${ROLES[i]}: ${getChampName(cId)}`}
                                    className="h-6 w-6 rounded-md border border-red-500/40 object-cover opacity-85 sm:h-7 sm:w-7"
                                  />
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                  m.goldDiff8m >= 0
                                    ? 'bg-emerald-500/10 text-emerald-300'
                                    : 'bg-red-500/10 text-red-300'
                                }`}
                              >
                                {formatGold(m.goldDiff8m)}
                              </span>
                              {isOpen ? (
                                <ChevronUp className="h-4 w-4 text-zinc-400" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-zinc-400" />
                              )}
                            </div>
                          </div>
                        </div>

                        {/* DETALLE COMPLETO DE LA PARTIDA */}
                        {isOpen && (
                          <div className="space-y-3 border-t border-zinc-800/80 bg-zinc-950/70 px-3.5 py-3.5 sm:px-4">
                            {/* Matchup 5v5 por línea */}
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
                              {ROLES.map((role, idx) => (
                                <div
                                  key={role}
                                  className="flex items-center justify-between gap-1.5 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-2 py-1.5"
                                >
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <img
                                      src={getChampionIconUrl(m.ourComp[idx])}
                                      alt={m.ourComp[idx]}
                                      className="h-6 w-6 shrink-0 rounded border border-blue-500/40 object-cover"
                                    />
                                    <span className="truncate text-[10px] font-semibold text-zinc-200">
                                      {getChampName(m.ourComp[idx])}
                                    </span>
                                  </div>
                                  <span className="shrink-0 rounded bg-zinc-950 px-1 py-0.5 font-mono text-[9px] font-bold text-zinc-500">
                                    {role}
                                  </span>
                                  <div className="flex min-w-0 items-center justify-end gap-1.5">
                                    <span className="truncate text-[10px] font-medium text-zinc-400">
                                      {getChampName(m.enemyComp[idx])}
                                    </span>
                                    <img
                                      src={getChampionIconUrl(m.enemyComp[idx])}
                                      alt={m.enemyComp[idx]}
                                      className="h-6 w-6 shrink-0 rounded border border-red-500/40 object-cover"
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* Métricas y Objetivos */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-zinc-300">
                                  K/D: <strong>{kd}</strong>
                                </span>
                                <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-zinc-300">
                                  {kpm} kills/m
                                </span>
                                <span
                                  className={`rounded-md border px-2 py-0.5 font-semibold ${
                                    m.firstBlood
                                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                      : 'border-zinc-800 bg-zinc-900 text-zinc-500'
                                  }`}
                                >
                                  FB: {m.firstBlood ? 'Sí' : 'No'}
                                </span>
                                <span
                                  className={`rounded-md border px-2 py-0.5 font-semibold ${
                                    m.firstDragon
                                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                      : 'border-zinc-800 bg-zinc-900 text-zinc-500'
                                  }`}
                                >
                                  1er Dragón: {m.firstDragon ? 'Sí' : 'No'}
                                </span>
                                <span
                                  className={`rounded-md border px-2 py-0.5 font-semibold ${
                                    m.firstHerald
                                      ? 'border-violet-500/30 bg-violet-500/10 text-violet-300'
                                      : 'border-zinc-800 bg-zinc-900 text-zinc-500'
                                  }`}
                                >
                                  Heraldo: {m.firstHerald ? 'Sí' : 'No'}
                                </span>
                                <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-semibold text-zinc-300">
                                  Barones: {m.barons}
                                </span>
                                <span className="flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 font-semibold text-violet-300">
                                  <Award className="h-3 w-3" /> {m.mvp}
                                </span>
                                <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-zinc-400">
                                  v{m.patch}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => copyScrimReport(m)}
                                  className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                                >
                                  {copiedId === m.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5 text-violet-400" />
                                  )}
                                  <span>{copiedId === m.id ? 'Copiado' : 'Discord'}</span>
                                </button>
                                <button
                                  onClick={() => openEditScrimModal(m)}
                                  className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                                >
                                  <Edit3 className="h-3.5 w-3.5 text-amber-400" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  onClick={() => handleDeleteScrim(m.id)}
                                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-900 hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Eliminar</span>
                                </button>
                              </div>
                            </div>

                            <div className="rounded-lg border border-zinc-800/70 bg-zinc-900/40 px-3 py-2 text-xs leading-relaxed text-zinc-300">
                              <span className="font-semibold text-zinc-400">Notas del Coach: </span>
                              {m.notes}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* PESTAÑA 2: ANALÍTICA PRO CON GRÁFICAS Y TODOS LOS CAMPEONES */}
          {activeTab === 'analytics' && (
            <div className="space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
              {/* Fila 1: Gráfica de Evolución WR + Gráfica de Oro @8m */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {/* Evolución Winrate */}
                <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-emerald-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                        Evolución de Winrate
                      </h3>
                    </div>
                    <div className="flex items-center gap-1">
                      {stats.winrateTrend.slice(-8).map((pt) => (
                        <span
                          key={pt.index}
                          title={`Mapa ${pt.index} vs ${pt.opponent}: ${pt.result.toUpperCase()}`}
                          className={`flex h-5 w-5 items-center justify-center rounded font-mono text-[10px] font-bold ${
                            pt.result === 'win'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-red-500/20 text-red-300'
                          }`}
                        >
                          {pt.result === 'win' ? 'W' : 'L'}
                        </span>
                      ))}
                    </div>
                  </div>

                  {wrPoints.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-500">
                      Registra scrims para ver la gráfica de tendencia.
                    </p>
                  ) : (
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      className="h-32 w-full overflow-visible"
                    >
                      {[0, 50, 100].map((pct) => {
                        const y = chartH - 16 - (pct / 100) * (chartH - 32);
                        return (
                          <g key={pct}>
                            <line
                              x1="12"
                              y1={y}
                              x2={chartW - 12}
                              y2={y}
                              stroke="rgba(255,255,255,0.07)"
                              strokeDasharray="3 3"
                            />
                            <text
                              x="0"
                              y={y + 3}
                              fill="#71717a"
                              fontSize="8"
                              fontFamily="monospace"
                            >
                              {pct}%
                            </text>
                          </g>
                        );
                      })}
                      {wrPoints.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="2.5"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          points={wrPolyline}
                        />
                      )}
                      {wrPoints.map((pt) => (
                        <g key={pt.index}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r="4"
                            fill={pt.result === 'win' ? '#10b981' : '#ef4444'}
                            stroke="#09090b"
                            strokeWidth="1.5"
                          />
                          <text
                            x={pt.x}
                            y={pt.y - 8}
                            textAnchor="middle"
                            fill="#d4d4d8"
                            fontSize="8"
                            fontFamily="monospace"
                          >
                            {pt.wr}%
                          </text>
                        </g>
                      ))}
                    </svg>
                  )}
                </div>

                {/* Diferencia de Oro @8m por partida */}
                <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-amber-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                        Ventaja de Oro @8m por Mapa
                      </h3>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-400">
                      Prom: {formatGold(stats.avgGold8)}
                    </span>
                  </div>

                  {stats.winrateTrend.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-500">
                      Sin datos de oro aún.
                    </p>
                  ) : (
                    <div className="flex h-32 items-end gap-2 pt-4">
                      {stats.winrateTrend.slice(-10).map((pt) => {
                        const heightPct = Math.max(
                          12,
                          Math.round((Math.abs(pt.goldDiff8m) / stats.maxAbsGold) * 100)
                        );
                        const isPos = pt.goldDiff8m >= 0;
                        return (
                          <div
                            key={pt.index}
                            className="flex flex-1 flex-col items-center gap-1"
                            title={`Mapa ${pt.index} vs ${pt.opponent}: ${formatGold(pt.goldDiff8m)}`}
                          >
                            <span
                              className={`font-mono text-[9px] font-bold ${
                                isPos ? 'text-emerald-300' : 'text-red-300'
                              }`}
                            >
                              {formatGold(pt.goldDiff8m)}
                            </span>
                            <div className="flex h-20 w-full items-end justify-center rounded-t-md bg-zinc-950/60 p-0.5">
                              <div
                                className={`w-full rounded-t transition-all ${
                                  isPos ? 'bg-emerald-500/80' : 'bg-red-500/80'
                                }`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[9px] text-zinc-500">
                              M{pt.index}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Fila 2: Anillos de Macro y Lados */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <MetricRing
                  label="Lado Azul"
                  value={stats.blueWr}
                  color="#3b82f6"
                  sub={`${stats.blueCount} mapas`}
                />
                <MetricRing
                  label="Lado Rojo"
                  value={stats.redWr}
                  color="#ef4444"
                  sub={`${stats.redCount} mapas`}
                />
                <MetricRing
                  label="1ra Sangre"
                  value={stats.fbRate}
                  color="#f43f5e"
                  sub="Early tempo"
                />
                <MetricRing
                  label="1er Dragón"
                  value={stats.fdRate}
                  color="#f59e0b"
                  sub="Control Bot"
                />
                <MetricRing
                  label="1er Heraldo"
                  value={stats.fhRate}
                  color="#8b5cf6"
                  sub="Control Top"
                />
              </div>

              {/* Fila 3: TODOS los Campeones + H2H Rivales */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.4fr_1fr]">
                {/* Todos los campeones (Nuestros vs Rivales) */}
                <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Flame className="h-4 w-4 text-violet-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                        Campeones ({filteredAnalyticsChamps.length})
                      </h3>
                    </div>

                    <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[10px] font-bold">
                      <button
                        onClick={() => setChampListTab('ours')}
                        className={`rounded-md px-2.5 py-1 transition ${
                          champListTab === 'ours'
                            ? 'bg-violet-600 text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Nuestros ({stats.allOurChamps.length})
                      </button>
                      <button
                        onClick={() => setChampListTab('enemy')}
                        className={`rounded-md px-2.5 py-1 transition ${
                          champListTab === 'enemy'
                            ? 'bg-red-600 text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Rivales ({stats.allEnemyChamps.length})
                      </button>
                    </div>
                  </div>

                  {/* Buscador + Filtro por Rol */}
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[140px]">
                      <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                      <input
                        value={champSearch}
                        onChange={(e) => setChampSearch(e.target.value)}
                        placeholder="Filtrar campeón..."
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-100 outline-none focus:border-violet-500"
                      />
                    </div>
                    <div className="flex gap-1">
                      {(['ALL', ...ROLES] as const).map((r) => (
                        <button
                          key={r}
                          onClick={() => setChampRoleFilter(r)}
                          className={`rounded-md px-2 py-1 text-[10px] font-bold transition ${
                            champRoleFilter === r
                              ? 'bg-violet-600 text-white'
                              : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {r === 'ALL' ? 'Todos' : r}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
                    {filteredAnalyticsChamps.length === 0 ? (
                      <p className="py-6 text-center text-xs text-zinc-500">
                        No hay campeones registrados con ese filtro.
                      </p>
                    ) : (
                      filteredAnalyticsChamps.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5">
                            <img
                              src={getChampionIconUrl(c.id)}
                              alt={c.name}
                              className="h-8 w-8 rounded-lg border border-zinc-700 object-cover"
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-semibold text-zinc-100">{c.name}</p>
                                {c.roles.map((r) => (
                                  <span
                                    key={r}
                                    className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[8px] font-bold text-zinc-400"
                                  >
                                    {r}
                                  </span>
                                ))}
                              </div>
                              <p className="text-[10px] text-zinc-500">
                                {c.games} {c.games === 1 ? 'mapa' : 'mapas'} ({c.wins}W-{c.losses}L)
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-zinc-800 sm:w-24">
                              <div
                                className={`h-full rounded-full ${
                                  c.wr >= 50 ? 'bg-emerald-500' : 'bg-red-500'
                                }`}
                                style={{ width: `${c.wr}%` }}
                              />
                            </div>
                            <span className="w-9 text-right font-mono text-xs font-bold text-zinc-200">
                              {c.wr}%
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* H2H por Rival */}
                <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                      Rendimiento por Rival (H2H)
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {stats.h2h.length === 0 ? (
                      <p className="py-6 text-center text-xs text-zinc-500">
                        Aún no hay rivales registrados.
                      </p>
                    ) : (
                      stats.h2h.map((row) => (
                        <div
                          key={row.opponent}
                          className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-bold text-zinc-100">{row.opponent}</p>
                              <p className="text-[10px] text-zinc-500">
                                {row.games} {row.games === 1 ? 'mapa jugado' : 'mapas jugados'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-emerald-400">
                                {row.wins}W
                              </span>
                              <span className="font-mono text-xs font-semibold text-red-400">
                                {row.losses}L
                              </span>
                              <span className="rounded-md bg-zinc-900 px-2 py-0.5 font-mono text-xs font-bold text-zinc-200">
                                {row.wr}%
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${row.wr}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PESTAÑA 3: SCOUTING DE RIVALES */}
          {activeTab === 'scouting' && (
            <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-3 sm:p-4 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  value={scoutSearch}
                  onChange={(e) => setScoutSearch(e.target.value)}
                  placeholder="Buscar equipo rival, estilo o campeón..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
                />
                {scoutSearch && (
                  <button
                    onClick={() => setScoutSearch('')}
                    className="absolute right-2 top-2 text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {profiles.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                  <ShieldAlert className="h-8 w-8 text-zinc-600" />
                  <div>
                    <p className="text-sm font-bold text-zinc-200">
                      Sin perfiles de scouting en Supabase
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Crea una ficha nueva o carga un equipo de ejemplo.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      disabled={saving}
                      onClick={seedScouting}
                      className="flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                      <span>{saving ? 'Cargando...' : 'Cargar ejemplo'}</span>
                    </button>
                    <button
                      onClick={openNewScoutModal}
                      className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Nuevo Rival</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid content-start grid-cols-1 gap-3 md:grid-cols-2 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:overflow-y-auto lg:pr-1">
                  {filteredProfiles.map((prof) => {
                    const h2hRecord = stats.h2h.find(
                      (h) => h.opponent.toLowerCase() === prof.teamName.toLowerCase()
                    );
                    return (
                      <div
                        key={prof.id}
                        className="group flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 transition hover:border-violet-500/40"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <Users className="h-4 w-4 text-violet-400" />
                                <h3 className="text-sm font-bold text-zinc-100">
                                  {prof.teamName}
                                </h3>
                                <span
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${THREAT_BADGE[prof.threatLevel]}`}
                                >
                                  Tier {prof.threatLevel}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-zinc-500">
                                {prof.regionOrTier}
                                {h2hRecord && (
                                  <span className="ml-2 font-mono text-violet-300">
                                    · H2H: {h2hRecord.wins}W-{h2hRecord.losses}L
                                  </span>
                                )}
                              </p>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => openEditScoutModal(prof)}
                                className="rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-300"
                                title="Editar ficha"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteScout(prof.id)}
                                className="rounded p-1 text-zinc-500 transition hover:text-red-400 lg:opacity-0 lg:group-hover:opacity-100"
                                title="Eliminar ficha"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${PLAYSTYLE_BADGE[prof.playstyle]}`}
                            >
                              {prof.playstyle}
                            </span>
                            <span className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                              <Target className="h-3 w-3 text-violet-400" />
                              {prof.tendency}
                            </span>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-[10px] font-bold uppercase text-emerald-400">
                                Picks Prioritarios
                              </span>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {prof.priorityPicks.map((id) => (
                                  <img
                                    key={id}
                                    src={getChampionIconUrl(id)}
                                    alt={id}
                                    title={getChampName(id)}
                                    className="h-7 w-7 rounded-md border border-emerald-500/40 object-cover"
                                  />
                                ))}
                              </div>
                            </div>

                            <div>
                              <span className="text-[10px] font-bold uppercase text-red-400">
                                Bans Clave
                              </span>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {prof.priorityBans.map((id) => (
                                  <img
                                    key={id}
                                    src={getChampionIconUrl(id)}
                                    alt={id}
                                    title={getChampName(id)}
                                    className="h-7 w-7 rounded-md border border-red-500/40 object-cover grayscale"
                                  />
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 text-xs">
                            <span className="text-[10px] font-bold uppercase text-amber-400">
                              Cómo castigarlos
                            </span>
                            <p className="mt-0.5 text-zinc-300">{prof.weakness}</p>
                          </div>
                        </div>

                        {prof.notes && (
                          <p className="mt-3 border-t border-zinc-800/80 pt-2 text-[11px] italic text-zinc-400">
                            "{prof.notes}"
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* MODAL REGISTRAR / EDITAR SCRIM */}
      {showScrimModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleSaveScrim}
            className="max-h-[88dvh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-4 shadow-2xl sm:p-5"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
              <h3 className="text-sm font-bold text-zinc-100">
                {editingScrimId ? 'Editar Mapa de Scrim' : 'Registrar Mapa de Scrim'}
              </h3>
              <button
                type="button"
                onClick={() => setShowScrimModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="col-span-2">
                <label className="mb-1 block text-[11px] text-zinc-400">Rival</label>
                <input
                  required
                  value={fOpponent}
                  onChange={(e) => setFOpponent(e.target.value)}
                  placeholder="Ej: Apex Academy"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Lado</label>
                <select
                  value={fSide}
                  onChange={(e) => setFSide(e.target.value as SideType)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
                >
                  <option value="blue">Azul</option>
                  <option value="red">Rojo</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Resultado</label>
                <select
                  value={fResult}
                  onChange={(e) => setFResult(e.target.value as ResultType)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
                >
                  <option value="win">Victoria</option>
                  <option value="loss">Derrota</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Kills</label>
                <input
                  type="number"
                  min={0}
                  value={fKills}
                  onChange={(e) => setFKills(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Muertes</label>
                <input
                  type="number"
                  min={0}
                  value={fDeaths}
                  onChange={(e) => setFDeaths(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Oro @8m</label>
                <input
                  type="number"
                  step={100}
                  value={fGoldDiff}
                  onChange={(e) => setFGoldDiff(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Duración (m)</label>
                <input
                  type="number"
                  min={1}
                  value={fDuration}
                  onChange={(e) => setFDuration(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Barones</label>
                <input
                  type="number"
                  min={0}
                  value={fBarons}
                  onChange={(e) => setFBarons(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs text-zinc-300">
              <div className="flex flex-wrap gap-3">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={fFirstBlood}
                    onChange={(e) => setFFirstBlood(e.target.checked)}
                    className="accent-violet-500"
                  />
                  Primera Sangre
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={fFirstDragon}
                    onChange={(e) => setFFirstDragon(e.target.checked)}
                    className="accent-violet-500"
                  />
                  Primer Dragón
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={fFirstHerald}
                    onChange={(e) => setFFirstHerald(e.target.checked)}
                    className="accent-violet-500"
                  />
                  Primer Heraldo
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-zinc-400">Parche:</span>
                <input
                  value={fPatch}
                  onChange={(e) => setFPatch(e.target.value)}
                  className="w-16 rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-100 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 rounded-xl border border-blue-500/20 bg-zinc-950/60 p-3">
                <p className="text-[10px] font-bold uppercase text-blue-400">
                  Nuestra Composición
                </p>
                {ROLES.map((role, idx) => (
                  <div key={`our-${role}`} className="flex items-center gap-2">
                    <span className="w-8 text-[10px] font-bold text-zinc-500">{role}</span>
                    <select
                      value={fOurComp[idx]}
                      onChange={(e) => {
                        const copy = [...fOurComp] as [string, string, string, string, string];
                        copy[idx] = e.target.value;
                        setFOurComp(copy);
                      }}
                      className="flex-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-100 outline-none"
                    >
                      {WR_CHAMPIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 rounded-xl border border-red-500/20 bg-zinc-950/60 p-3">
                <p className="text-[10px] font-bold uppercase text-red-400">
                  Composición Rival
                </p>
                {ROLES.map((role, idx) => (
                  <div key={`en-${role}`} className="flex items-center gap-2">
                    <span className="w-8 text-[10px] font-bold text-zinc-500">{role}</span>
                    <select
                      value={fEnemyComp[idx]}
                      onChange={(e) => {
                        const copy = [...fEnemyComp] as [string, string, string, string, string];
                        copy[idx] = e.target.value;
                        setFEnemyComp(copy);
                      }}
                      className="flex-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-100 outline-none"
                    >
                      {WR_CHAMPIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Objetivo del Bloque
                </label>
                <input
                  value={fFocusGoal}
                  onChange={(e) => setFFocusGoal(e.target.value)}
                  placeholder="Ej: Presión de 1er Heraldo"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">MVP del Mapa</label>
                <input
                  value={fMvp}
                  onChange={(e) => setFMvp(e.target.value)}
                  placeholder="Ej: JG (Lee Sin)"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Notas del Coach</label>
              <textarea
                rows={2}
                value={fNotes}
                onChange={(e) => setFNotes(e.target.value)}
                placeholder="Errores de macro, decisiones en Barón, etc."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowScrimModal(false)}
                className="rounded-lg bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {saving
                  ? 'Guardando...'
                  : editingScrimId
                  ? 'Actualizar Scrim'
                  : 'Guardar Scrim'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL NUEVO / EDITAR PERFIL DE SCOUTING */}
      {showScoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleSaveScout}
            className="max-h-[88dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-4 shadow-2xl sm:p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">
                {editingScoutId ? 'Editar Ficha de Scouting' : 'Nueva Ficha de Scouting'}
              </h3>
              <button
                type="button"
                onClick={() => setShowScoutModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-[11px] text-zinc-400">Equipo Rival</label>
                <input
                  required
                  value={sTeam}
                  onChange={(e) => setSTeam(e.target.value)}
                  placeholder="Ej: Infinity WR"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Amenaza</label>
                <select
                  value={sThreat}
                  onChange={(e) => setSThreat(e.target.value as 'S' | 'A' | 'B')}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100 outline-none"
                >
                  <option value="S">Tier S</option>
                  <option value="A">Tier A</option>
                  <option value="B">Tier B</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Estilo</label>
                <select
                  value={sStyle}
                  onChange={(e) => setSStyle(e.target.value as PlaystyleType)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100 outline-none"
                >
                  <option value="Early Aggro">Early Aggro</option>
                  <option value="Objective / Macro">Objective / Macro</option>
                  <option value="Teamfight / Scaling">Teamfight / Scaling</option>
                  <option value="Splitpush / Pick">Splitpush / Pick</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Tendencia</label>
                <select
                  value={sTendency}
                  onChange={(e) => setSTendency(e.target.value as MapTendency)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100 outline-none"
                >
                  <option value="Play for Bot">Play for Bot</option>
                  <option value="Play for Top">Play for Top</option>
                  <option value="Mid-JG Skirmish">Mid-JG Skirmish</option>
                  <option value="Invade Lv1-2">Invade Lv1-2</option>
                </select>
              </div>
            </div>

            {/* Selector de Picks Prioritarios y Bans Clave */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-500/20 bg-zinc-950/70 p-2.5">
                <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-400">
                  <Crosshair className="h-3 w-3" /> Picks Prioritarios
                </p>
                <div className="mb-2 flex gap-1">
                  <select
                    value={sPickToAdd}
                    onChange={(e) => setSPickToAdd(e.target.value)}
                    className="flex-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 outline-none"
                  >
                    {WR_CHAMPIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!sPicks.includes(sPickToAdd)) setSPicks([...sPicks, sPickToAdd]);
                    }}
                    className="rounded bg-emerald-600 px-2 py-1 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    +
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {sPicks.map((id) => (
                    <button
                      type="button"
                      key={id}
                      onClick={() => setSPicks(sPicks.filter((x) => x !== id))}
                      title={`Quitar ${getChampName(id)}`}
                      className="group relative h-7 w-7 overflow-hidden rounded border border-emerald-500/40"
                    >
                      <img src={getChampionIconUrl(id)} alt={id} className="h-full w-full object-cover" />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/70 opacity-0 group-hover:opacity-100">
                        <X className="h-3 w-3 text-red-400" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-red-500/20 bg-zinc-950/70 p-2.5">
                <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase text-red-400">
                  <ShieldAlert className="h-3 w-3" /> Bans Clave
                </p>
                <div className="mb-2 flex gap-1">
                  <select
                    value={sBanToAdd}
                    onChange={(e) => setSBanToAdd(e.target.value)}
                    className="flex-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 outline-none"
                  >
                    {WR_CHAMPIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!sBans.includes(sBanToAdd)) setSBans([...sBans, sBanToAdd]);
                    }}
                    className="rounded bg-red-600 px-2 py-1 text-xs font-bold text-white hover:bg-red-500"
                  >
                    +
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {sBans.map((id) => (
                    <button
                      type="button"
                      key={id}
                      onClick={() => setSBans(sBans.filter((x) => x !== id))}
                      title={`Quitar ${getChampName(id)}`}
                      className="group relative h-7 w-7 overflow-hidden rounded border border-red-500/40"
                    >
                      <img
                        src={getChampionIconUrl(id)}
                        alt={id}
                        className="h-full w-full object-cover grayscale"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/70 opacity-0 group-hover:opacity-100">
                        <X className="h-3 w-3 text-red-400" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Región / Tier</label>
              <input
                value={sTier}
                onChange={(e) => setSTier(e.target.value)}
                placeholder="Ej: Sovereign / Tier 2"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Debilidad / Cómo castigarlos
              </label>
              <input
                value={sWeakness}
                onChange={(e) => setSWeakness(e.target.value)}
                placeholder="Ej: Sobre-extienden sin visión antes de objetivos"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Notas tácticas</label>
              <textarea
                rows={2}
                value={sNotes}
                onChange={(e) => setSNotes(e.target.value)}
                placeholder="Pathing habitual, wards favoritos..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowScoutModal(false)}
                className="rounded-lg bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {saving
                  ? 'Guardando...'
                  : editingScoutId
                  ? 'Actualizar Rival'
                  : 'Guardar Rival'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}