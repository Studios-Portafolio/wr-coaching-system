import { useEffect, useRef, useState } from 'react';
import { Stage, Layer, Line, Arrow } from 'react-konva';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Pencil,
  ArrowUpRight,
  Trash2,
  Plus,
  Clock,
  X,
  Search,
  RefreshCw,
  LayoutGrid,
  Tv,
  Calendar,
  Maximize2,
  Minimize2,
  Copy,
  Check,
  Upload,
  Link as LinkIcon,
  Keyboard,
  Loader2,
  Radio,
  ExternalLink,
  MessageSquare,
  Bookmark,
} from 'lucide-react';
import { socket } from '../lib/socket';
import { api } from '../services/api';
import ChannelHub from '../components/ChannelHub';

type NoteTag = 'Macro' | 'Teamfight' | 'Error' | 'Buena';

type PlatformType =
  | 'youtube'
  | 'twitch-live'
  | 'twitch-vod'
  | 'twitch-clip'
  | 'kick-live'
  | 'kick-vod'
  | 'tiktok-video'
  | 'tiktok-live'
  | 'local';

interface VodNote {
  id: string;
  videoId?: string;
  time: number;
  tag: NoteTag;
  text: string;
}

interface DrawLine {
  points: number[];
  color: string;
}

interface TacticalArrow {
  id: string;
  points: [number, number, number, number];
  color: string;
}

interface ChannelVideo {
  videoId: string;
  dbId?: string;
  platform: PlatformType;
  embedId?: string;
  title: string;
  published: string;
  channelName: string;
  thumbnail: string;
  url: string;
  isLive?: boolean;
  isSaved?: boolean;
  isLocal?: boolean;
  localUrl?: string;
}

const ROOM_ID = 'room:vod:main';
const CATALOG_STORAGE_KEY = '__STREAM_CATALOG__';
const FETCH_BASE_URL = import.meta.env.PROD ? '' : 'http://localhost:4000';

const TAG_STYLES: Record<NoteTag, string> = {
  Macro: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  Teamfight: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  Error: 'bg-red-500/15 text-red-300 border-red-500/30',
  Buena: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

const VALID_TAGS: NoteTag[] = ['Macro', 'Teamfight', 'Error', 'Buena'];

const FILTER_CHIPS = [
  { label: 'Todos', query: '' },
  { label: 'Grand Finals', query: 'Grand Finals' },
  { label: 'Semifinals', query: 'Semifinals' },
  { label: 'Grupos', query: 'Group' },
  { label: 'Highlights', query: 'Highlights' },
  { label: 'Korea', query: 'KOREA' },
  { label: 'China', query: 'CHINA' },
];

const PLATFORM_META: Record<
  PlatformType,
  { label: string; badgeClass: string; avatarText: string }
> = {
  youtube: {
    label: 'YOUTUBE',
    badgeClass: 'bg-red-600/90 text-white',
    avatarText: 'YT',
  },
  'twitch-live': {
    label: 'TWITCH LIVE',
    badgeClass: 'bg-purple-600/95 text-white',
    avatarText: 'TW',
  },
  'twitch-vod': {
    label: 'TWITCH VOD',
    badgeClass: 'bg-purple-500/90 text-white',
    avatarText: 'TW',
  },
  'twitch-clip': {
    label: 'TWITCH CLIP',
    badgeClass: 'bg-fuchsia-600/90 text-white',
    avatarText: 'CL',
  },
  'kick-live': {
    label: 'KICK LIVE',
    badgeClass: 'bg-emerald-500 text-zinc-950',
    avatarText: 'KK',
  },
  'kick-vod': {
    label: 'KICK VOD',
    badgeClass: 'bg-emerald-600/90 text-white',
    avatarText: 'KK',
  },
  'tiktok-video': {
    label: 'TIKTOK',
    badgeClass: 'bg-pink-600/90 text-white',
    avatarText: 'TT',
  },
  'tiktok-live': {
    label: 'TIKTOK LIVE',
    badgeClass: 'bg-rose-600/95 text-white',
    avatarText: 'TT',
  },
  local: {
    label: 'LOCAL',
    badgeClass: 'bg-zinc-700 text-zinc-100',
    avatarText: 'MP4',
  },
};

const formatTime = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const normalizeNote = (raw: any): VodNote => ({
  id: String(raw.id),
  videoId: raw.videoId ? String(raw.videoId) : undefined,
  time: Number(raw.time) || 0,
  tag: (VALID_TAGS.includes(raw.tag) ? raw.tag : 'Macro') as NoteTag,
  text: raw.text || '',
});

const extractYouTubeId = (url: string): string | null => {
  const trimmed = url.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
};

const parseMediaUrl = (rawUrl: string, customTitle?: string): ChannelVideo | null => {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const today = new Date().toISOString().slice(0, 10);
  const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  const ytId = extractYouTubeId(trimmed);
  if (ytId) {
    const isYtLive = /youtube\.com\/live\//i.test(trimmed);
    return {
      videoId: `yt-${ytId}`,
      platform: 'youtube',
      embedId: ytId,
      title: customTitle?.trim() || (isYtLive ? `YouTube Live (${ytId})` : `YouTube VOD (${ytId})`),
      published: today,
      channelName: isYtLive ? 'YouTube En Vivo' : 'YouTube VOD / Scrim',
      thumbnail: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${ytId}`,
      isLive: isYtLive,
      isSaved: true,
    };
  }

  const twitchClipMatch =
    normalizedUrl.match(/clips\.twitch\.tv\/([a-zA-Z0-9_-]+)/i) ||
    normalizedUrl.match(/twitch\.tv\/[^/]+\/clip\/([a-zA-Z0-9_-]+)/i);
  if (twitchClipMatch?.[1]) {
    const clipSlug = twitchClipMatch[1];
    return {
      videoId: `tw-clip-${clipSlug}`,
      platform: 'twitch-clip',
      embedId: clipSlug,
      title: customTitle?.trim() || `Twitch Clip — ${clipSlug}`,
      published: today,
      channelName: 'Twitch Clip',
      thumbnail: '',
      url: normalizedUrl,
      isLive: false,
      isSaved: true,
    };
  }

  const twitchVodMatch = normalizedUrl.match(/twitch\.tv\/videos\/(\d+)/i);
  if (twitchVodMatch?.[1]) {
    const vodId = twitchVodMatch[1];
    return {
      videoId: `tw-vod-${vodId}`,
      platform: 'twitch-vod',
      embedId: vodId,
      title: customTitle?.trim() || `Twitch VOD #${vodId}`,
      published: today,
      channelName: 'Twitch VOD',
      thumbnail: '',
      url: `https://www.twitch.tv/videos/${vodId}`,
      isLive: false,
      isSaved: true,
    };
  }

  const twitchLiveMatch = normalizedUrl.match(
    /(?:www\.|m\.)?twitch\.tv\/([a-zA-Z0-9_]{3,25})(?:\/|\?|$)/i
  );
  if (
    twitchLiveMatch?.[1] &&
    !['videos', 'directory', 'downloads', 'jobs', 'turbo', 'p'].includes(
      twitchLiveMatch[1].toLowerCase()
    )
  ) {
    const channel = twitchLiveMatch[1].toLowerCase();
    return {
      videoId: `tw-live-${channel}`,
      platform: 'twitch-live',
      embedId: channel,
      title: customTitle?.trim() || `Twitch Live — ${channel}`,
      published: today,
      channelName: `twitch.tv/${channel}`,
      thumbnail: '',
      url: `https://www.twitch.tv/${channel}`,
      isLive: true,
      isSaved: true,
    };
  }

  const kickVodMatch = normalizedUrl.match(/kick\.com\/([^/]+)\/videos\/([a-zA-Z0-9_-]+)/i);
  if (kickVodMatch?.[2]) {
    const channel = kickVodMatch[1].toLowerCase();
    const vodId = kickVodMatch[2];
    return {
      videoId: `kk-vod-${vodId}`,
      platform: 'kick-vod',
      embedId: vodId,
      title: customTitle?.trim() || `Kick VOD — ${channel}`,
      published: today,
      channelName: `kick.com/${channel}`,
      thumbnail: '',
      url: normalizedUrl,
      isLive: false,
      isSaved: true,
    };
  }

  const kickLiveMatch = normalizedUrl.match(/(?:www\.)?kick\.com\/([a-zA-Z0-9_-]{2,30})(?:\/|\?|$)/i);
  if (
    kickLiveMatch?.[1] &&
    !['categories', 'browse', 'video', 'videos', 'following'].includes(
      kickLiveMatch[1].toLowerCase()
    )
  ) {
    const channel = kickLiveMatch[1].toLowerCase();
    return {
      videoId: `kk-live-${channel}`,
      platform: 'kick-live',
      embedId: channel,
      title: customTitle?.trim() || `Kick Live — ${channel}`,
      published: today,
      channelName: `kick.com/${channel}`,
      thumbnail: '',
      url: `https://kick.com/${channel}`,
      isLive: true,
      isSaved: true,
    };
  }

  const tiktokVideoMatch = normalizedUrl.match(/tiktok\.com\/@([^/]+)\/video\/(\d+)/i);
  if (tiktokVideoMatch?.[2]) {
    const user = tiktokVideoMatch[1];
    const videoId = tiktokVideoMatch[2];
    return {
      videoId: `tt-vid-${videoId}`,
      platform: 'tiktok-video',
      embedId: videoId,
      title: customTitle?.trim() || `TikTok de @${user}`,
      published: today,
      channelName: `@${user}`,
      thumbnail: '',
      url: normalizedUrl,
      isLive: false,
      isSaved: true,
    };
  }

  const tiktokLiveMatch = normalizedUrl.match(/tiktok\.com\/@([^/?#]+)(?:\/live)?/i);
  if (tiktokLiveMatch?.[1]) {
    const user = tiktokLiveMatch[1];
    return {
      videoId: `tt-live-${user.toLowerCase()}`,
      platform: 'tiktok-live',
      embedId: user,
      title: customTitle?.trim() || `TikTok Live — @${user}`,
      published: today,
      channelName: `@${user} · TikTok Live`,
      thumbnail: '',
      url: `https://www.tiktok.com/@${user}/live`,
      isLive: true,
      isSaved: true,
    };
  }

  return null;
};

const getVideoBadge = (title: string): { text: string; style: string } | null => {
  const upper = title.toUpperCase();
  if (upper.includes('GRAND FINALS')) {
    return { text: 'GRAND FINALS', style: 'bg-violet-600/90 text-white' };
  }
  if (upper.includes('SEMIFINALS')) {
    return { text: 'SEMIFINALS', style: 'bg-blue-600/90 text-white' };
  }
  if (upper.includes('HIGHLIGHTS')) {
    return { text: 'HIGHLIGHTS', style: 'bg-amber-500/90 text-zinc-950' };
  }
  if (upper.includes('GROUP')) {
    return { text: 'FASE DE GRUPOS', style: 'bg-zinc-800/90 text-zinc-200' };
  }
  return null;
};

export default function VodRoom() {
  const [asianVideos, setAsianVideos] = useState<ChannelVideo[]>([]);
  const [savedStreams, setSavedStreams] = useState<ChannelVideo[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [feedSearch, setFeedSearch] = useState('');
  const [catalogTab, setCatalogTab] = useState<'all' | 'saved' | 'asian' | 'channels'>('all');
  const [showCatalog, setShowCatalog] = useState(true);
  const [showAddFormMobile, setShowAddFormMobile] = useState(false);

  const [customUrl, setCustomUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [savingStream, setSavingStream] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeVideo, setActiveVideo] = useState<ChannelVideo | null>(null);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [rightTab, setRightTab] = useState<'notes' | 'chat'>('notes');

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [drawMode, setDrawMode] = useState<'off' | 'draw' | 'arrow'>('off');
  const [drawColor, setDrawColor] = useState('#facc15');
  const [lines, setLines] = useState<DrawLine[]>([]);
  const [arrows, setArrows] = useState<TacticalArrow[]>([]);
  const isDrawing = useRef(false);

  const [notes, setNotes] = useState<VodNote[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteTag, setNoteTag] = useState<NoteTag>('Macro');
  const [copiedNotes, setCopiedNotes] = useState(false);

  const ytMountRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const [overlaySize, setOverlaySize] = useState({ width: 800, height: 450 });

  const parentHost =
    typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  const fetchSavedStreams = async () => {
    setLoadingSaved(true);
    try {
      const allRecords = await api.vods.getAll();
      const parsed: ChannelVideo[] = [];
      for (const row of Array.isArray(allRecords) ? allRecords : []) {
        if (row.videoId === CATALOG_STORAGE_KEY && row.text) {
          try {
            const data = JSON.parse(row.text);
            parsed.push({
              ...data,
              dbId: String(row.id),
              isSaved: true,
            });
          } catch {}
        }
      }
      setSavedStreams(parsed.reverse());
    } catch (err) {
      console.error('Error cargando streams guardados:', err);
    } finally {
      setLoadingSaved(false);
    }
  };

  const fetchAsianFeed = async (forceRefresh = false) => {
    setLoadingFeed(true);
    try {
      const res = await fetch(
        `${FETCH_BASE_URL}/api/vod/asian-feed${forceRefresh ? '?refresh=true' : ''}`
      );
      if (!res.ok) throw new Error('No se pudo cargar el feed asiático');
      const data = await res.json();
      if (Array.isArray(data.videos)) {
        const mapped: ChannelVideo[] = data.videos.map((v: any) => ({
          ...v,
          platform: 'youtube',
          embedId: v.videoId,
          isSaved: false,
        }));
        setAsianVideos(mapped);
      }
    } catch (err) {
      console.error('Error cargando catálogo asiático:', err);
    } finally {
      setLoadingFeed(false);
    }
  };

  useEffect(() => {
    fetchSavedStreams();
    fetchAsianFeed();
  }, []);

  useEffect(() => {
    if (!activeVideo) {
      setNotes([]);
      return;
    }

    if (activeVideo.platform !== 'twitch-live') {
      setRightTab('notes');
    }

    let active = true;
    const loadNotes = async () => {
      setLoadingNotes(true);
      setNotesError(null);
      try {
        const allNotes = await api.vods.getAll();
        if (!active) return;
        const filtered = (Array.isArray(allNotes) ? allNotes : [])
          .map(normalizeNote)
          .filter(
            (n) =>
              n.videoId === activeVideo.videoId &&
              n.videoId !== CATALOG_STORAGE_KEY
          )
          .sort((a, b) => a.time - b.time);
        setNotes(filtered);
      } catch (err: any) {
        if (!active) return;
        setNotesError(err?.message || 'No se pudieron cargar los marcadores.');
      } finally {
        if (active) setLoadingNotes(false);
      }
    };

    loadNotes();
    return () => {
      active = false;
    };
  }, [activeVideo?.videoId]);

  useEffect(() => {
    const el = stageWrapperRef.current;
    if (!el) return;
    const update = () => {
      setOverlaySize({ width: el.clientWidth, height: el.clientHeight });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeVideo, showCatalog, cinemaMode]);

  useEffect(() => {
    if (
      !activeVideo ||
      activeVideo.platform !== 'youtube' ||
      showCatalog ||
      !ytMountRef.current
    ) {
      return;
    }

    const mountNode = ytMountRef.current;
    const ytId = activeVideo.embedId || activeVideo.videoId.replace(/^yt-/, '');

    const initPlayer = () => {
      if (ytPlayerRef.current?.destroy) {
        try {
          ytPlayerRef.current.destroy();
        } catch {}
        ytPlayerRef.current = null;
      }

      mountNode.innerHTML = '';
      const playerDiv = document.createElement('div');
      playerDiv.style.width = '100%';
      playerDiv.style.height = '100%';
      mountNode.appendChild(playerDiv);

      ytPlayerRef.current = new (window as any).YT.Player(playerDiv, {
        videoId: ytId,
        width: '100%',
        height: '100%',
        playerVars: {
          rel: 0,
          modestbranding: 1,
          controls: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e: any) => {
            setDuration(e.target.getDuration() || 0);
          },
          onStateChange: (e: any) => {
            const YTState = (window as any).YT?.PlayerState;
            if (!YTState) return;
            if (e.data === YTState.PLAYING) setIsPlaying(true);
            if (e.data === YTState.PAUSED || e.data === YTState.ENDED) {
              setIsPlaying(false);
            }
          },
        },
      });
    };

    if ((window as any).YT && (window as any).YT.Player) {
      initPlayer();
    } else {
      const existing = document.getElementById('yt-iframe-api');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
      (window as any).onYouTubeIframeAPIReady = initPlayer;
    }

    return () => {
      if (ytPlayerRef.current?.destroy) {
        try {
          ytPlayerRef.current.destroy();
        } catch {}
        ytPlayerRef.current = null;
      }
      if (mountNode) mountNode.innerHTML = '';
    };
  }, [activeVideo?.videoId, activeVideo?.platform, showCatalog]);

  useEffect(() => {
    if (!activeVideo || showCatalog) return;

    const timer = setInterval(() => {
      if (activeVideo.platform === 'youtube' && ytPlayerRef.current?.getCurrentTime) {
        const t = ytPlayerRef.current.getCurrentTime();
        if (typeof t === 'number' && !Number.isNaN(t)) setCurrentTime(t);
        const d = ytPlayerRef.current.getDuration?.();
        if (typeof d === 'number' && d > 0) setDuration(d);
      } else if (activeVideo.platform === 'local' && localVideoRef.current) {
        setCurrentTime(localVideoRef.current.currentTime || 0);
        setDuration(localVideoRef.current.duration || 0);
      } else if (
        activeVideo.platform.startsWith('twitch') ||
        activeVideo.platform.startsWith('kick') ||
        activeVideo.platform.startsWith('tiktok')
      ) {
        setCurrentTime((prev) => prev + 0.35);
      }
    }, 350);

    return () => clearInterval(timer);
  }, [activeVideo, showCatalog]);

  useEffect(() => {
    socket.emit('room:join', ROOM_ID);

    socket.on('vod:sync', (payload: any) => {
      if (payload.type === 'select_video' && payload.video) {
        setActiveVideo(payload.video);
        setShowCatalog(false);
        setLines([]);
        setArrows([]);
        setCurrentTime(0);
      } else if (payload.type === 'play') {
        seekLocal(payload.time);
        playLocal();
      } else if (payload.type === 'pause') {
        seekLocal(payload.time);
        pauseLocal();
      } else if (payload.type === 'seek') {
        seekLocal(payload.time);
      } else if (payload.type === 'rate') {
        applyRateLocal(payload.rate);
      } else if (payload.type === 'notes') {
        setNotes(Array.isArray(payload.notes) ? payload.notes.map(normalizeNote) : []);
      } else if (payload.type === 'draw') {
        setLines(payload.lines);
        setArrows(payload.arrows);
      } else if (payload.type === 'catalog_refresh') {
        fetchSavedStreams();
      }
    });

    return () => {
      socket.off('vod:sync');
    };
  }, []);

  const emitVod = (payload: any) => {
    socket.emit('vod:update', { roomId: ROOM_ID, payload });
  };

  const playLocal = () => {
    if (ytPlayerRef.current?.playVideo) ytPlayerRef.current.playVideo();
    if (localVideoRef.current) localVideoRef.current.play();
    setIsPlaying(true);
  };

  const pauseLocal = () => {
    if (ytPlayerRef.current?.pauseVideo) ytPlayerRef.current.pauseVideo();
    if (localVideoRef.current) localVideoRef.current.pause();
    setIsPlaying(false);
  };

  const seekLocal = (time: number) => {
    const safe = Math.max(0, time);
    if (ytPlayerRef.current?.seekTo) ytPlayerRef.current.seekTo(safe, true);
    if (localVideoRef.current) localVideoRef.current.currentTime = safe;
    setCurrentTime(safe);
  };

  const applyRateLocal = (rate: number) => {
    setPlaybackRate(rate);
    if (ytPlayerRef.current?.setPlaybackRate) {
      ytPlayerRef.current.setPlaybackRate(rate);
    }
    if (localVideoRef.current) {
      localVideoRef.current.playbackRate = rate;
    }
  };

  const handleSelectVideo = (video: ChannelVideo) => {
    setActiveVideo(video);
    setShowCatalog(false);
    setLines([]);
    setArrows([]);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    if (!video.isLocal) {
      emitVod({ type: 'select_video', video });
    }
  };

  const handleSelectFromHub = (url: string, title: string) => {
    const parsed = parseMediaUrl(url, title);
    if (parsed) {
      handleSelectVideo({ ...parsed, isSaved: false });
    }
  };

  const handleAddMediaUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);

    const parsed = parseMediaUrl(customUrl, customTitle);
    if (!parsed) {
      setUrlError(
        'Enlace no reconocido. Usa un link de YouTube, Twitch (canal, VOD o clip), Kick (canal o VOD) o TikTok.'
      );
      return;
    }

    setSavingStream(true);
    try {
      const existing = savedStreams.find((s) => s.videoId === parsed.videoId);
      if (existing) {
        setCustomUrl('');
        setCustomTitle('');
        setShowAddFormMobile(false);
        handleSelectVideo(existing);
        return;
      }

      const created = await api.vods.create({
        videoId: CATALOG_STORAGE_KEY,
        time: 0,
        tag: parsed.platform,
        text: JSON.stringify(parsed),
      });

      const savedItem: ChannelVideo = {
        ...parsed,
        dbId: String(created.id),
        isSaved: true,
      };

      setSavedStreams((prev) => [savedItem, ...prev]);
      emitVod({ type: 'catalog_refresh' });
      setCustomUrl('');
      setCustomTitle('');
      setShowAddFormMobile(false);
      handleSelectVideo(savedItem);
    } catch (err: any) {
      setUrlError(err?.message || 'No se pudo guardar el stream en Supabase.');
    } finally {
      setSavingStream(false);
    }
  };

  const handleDeleteSavedStream = async (
    e: React.MouseEvent,
    video: ChannelVideo
  ) => {
    e.stopPropagation();
    if (!video.dbId) return;

    const previous = savedStreams;
    setSavedStreams((prev) => prev.filter((item) => item.dbId !== video.dbId));
    if (activeVideo?.dbId === video.dbId) {
      setActiveVideo(null);
    }

    try {
      await api.vods.delete(video.dbId);
      emitVod({ type: 'catalog_refresh' });
    } catch (err) {
      console.error('Error eliminando stream:', err);
      setSavedStreams(previous);
    }
  };

  const handleLoadLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const localVid: ChannelVideo = {
      videoId: `local-${file.name}`,
      platform: 'local',
      title: file.name,
      published: new Date().toISOString().slice(0, 10),
      channelName: 'Grabación Local (.mp4)',
      thumbnail: '',
      url: '',
      isLocal: true,
      localUrl: objectUrl,
    };
    setShowAddFormMobile(false);
    handleSelectVideo(localVid);
  };

  const togglePlaySync = () => {
    if (isPlaying) {
      pauseLocal();
      emitVod({ type: 'pause', time: currentTime });
    } else {
      playLocal();
      emitVod({ type: 'play', time: currentTime });
    }
  };

  const jumpSeconds = (delta: number) => {
    const nextTime = Math.max(0, currentTime + delta);
    seekLocal(nextTime);
    emitVod({ type: 'seek', time: nextTime });
  };

  const handleRateChange = (rate: number) => {
    applyRateLocal(rate);
    emitVod({ type: 'rate', rate });
  };

  useEffect(() => {
    if (showCatalog || !activeVideo) return;
    const hasNativeControls =
      activeVideo.platform === 'youtube' || activeVideo.platform === 'local';

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setCinemaMode((prev) => !prev);
        return;
      }

      if (!hasNativeControls) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlaySync();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        jumpSeconds(-5);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        jumpSeconds(5);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showCatalog, activeVideo, isPlaying, currentTime]);

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteText.trim();
    if (!trimmed || !activeVideo) return;

    setSavingNote(true);
    setNotesError(null);

    const payload = {
      videoId: activeVideo.videoId,
      time: Math.floor(currentTime),
      tag: noteTag,
      text: trimmed,
    };

    try {
      const created = await api.vods.create(payload);
      const savedNote = normalizeNote(created);
      const nextNotes = [...notes, savedNote].sort((a, b) => a.time - b.time);
      setNotes(nextNotes);
      setNoteText('');
      emitVod({ type: 'notes', notes: nextNotes });
    } catch (err: any) {
      setNotesError(err?.message || 'No se pudo guardar el marcador.');
    } finally {
      setSavingNote(false);
    }
  };

  const deleteNote = async (id: string) => {
    const previous = notes;
    const nextNotes = notes.filter((n) => n.id !== id);
    setNotes(nextNotes);
    emitVod({ type: 'notes', notes: nextNotes });

    try {
      await api.vods.delete(id);
    } catch (err: any) {
      setNotes(previous);
      emitVod({ type: 'notes', notes: previous });
      setNotesError(err?.message || 'No se pudo eliminar el marcador.');
    }
  };

  const jumpToNote = (time: number) => {
    if (activeVideo?.platform === 'youtube' || activeVideo?.platform === 'local') {
      seekLocal(time);
      emitVod({ type: 'seek', time });
    }
  };

  const copyNotesToDiscord = async () => {
    if (!activeVideo || notes.length === 0) return;
    const header = `🎬 **VOD / STREAM REVIEW — ${activeVideo.title}**`;
    const body = notes.map(
      (n) => `• \`${formatTime(n.time)}\` **[${n.tag}]** ${n.text}`
    );
    const footer = activeVideo.url ? `\n🔗 ${activeVideo.url}` : '';
    try {
      await navigator.clipboard.writeText([header, '', ...body, footer].join('\n'));
      setCopiedNotes(true);
      setTimeout(() => setCopiedNotes(false), 2000);
    } catch {}
  };

  const handleMouseDown = (e: any) => {
    if (drawMode === 'off') return;
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;
    isDrawing.current = true;

    if (drawMode === 'draw') {
      setLines((prev) => [...prev, { points: [pos.x, pos.y], color: drawColor }]);
    } else if (drawMode === 'arrow') {
      setArrows((prev) => [
        ...prev,
        { id: `arr-${Date.now()}`, points: [pos.x, pos.y, pos.x, pos.y], color: drawColor },
      ]);
    }
  };

  const handleMouseMove = (e: any) => {
    if (!isDrawing.current || drawMode === 'off') return;
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;

    if (drawMode === 'draw') {
      setLines((prev) => {
        const copy = [...prev];
        const last = { ...copy[copy.length - 1] };
        last.points = last.points.concat([pos.x, pos.y]);
        copy[copy.length - 1] = last;
        return copy;
      });
    } else if (drawMode === 'arrow') {
      setArrows((prev) => {
        const copy = [...prev];
        const last = { ...copy[copy.length - 1] };
        last.points = [last.points[0], last.points[1], pos.x, pos.y];
        copy[copy.length - 1] = last;
        return copy;
      });
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    emitVod({ type: 'draw', lines, arrows });
  };

  const clearDrawings = () => {
    setLines([]);
    setArrows([]);
    emitVod({ type: 'draw', lines: [], arrows: [] });
  };

  const combinedVideos =
    catalogTab === 'saved'
      ? savedStreams
      : catalogTab === 'asian'
      ? asianVideos
      : [...savedStreams, ...asianVideos];

  const filteredVideos = combinedVideos.filter(
    (v) =>
      v.title.toLowerCase().includes(feedSearch.toLowerCase()) ||
      v.channelName.toLowerCase().includes(feedSearch.toLowerCase()) ||
      v.platform.toLowerCase().includes(feedSearch.toLowerCase())
  );

  const isNativeControllable =
    activeVideo?.platform === 'youtube' || activeVideo?.platform === 'local';

  return (
    <div
      translate="no"
      className="notranslate flex flex-col gap-2.5 pb-6 sm:gap-3 lg:h-full lg:overflow-hidden lg:pb-0"
    >
      {/* Barra Superior */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600/20 text-violet-400 ring-1 ring-violet-500/30">
            <Tv className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-xs font-bold text-zinc-100 sm:text-sm">
              Sala VOD & Streams Pro
            </h2>
            <p className="truncate text-[11px] text-zinc-400">
              {activeVideo && !showCatalog
                ? activeVideo.title
                : `${savedStreams.length} guardados · ${asianVideos.length} partidas Asia`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {showCatalog && catalogTab !== 'channels' && (
            <button
              onClick={() => setShowAddFormMobile((v) => !v)}
              className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition lg:hidden ${
                showAddFormMobile
                  ? 'bg-zinc-800 text-zinc-200'
                  : 'bg-violet-600 text-white'
              }`}
            >
              {showAddFormMobile ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showAddFormMobile ? 'Cerrar' : 'Agregar'}</span>
            </button>
          )}

          {!showCatalog && activeVideo && (
            <button
              onClick={() => setCinemaMode(!cinemaMode)}
              className={`hidden items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition lg:flex ${
                cinemaMode
                  ? 'bg-violet-600 text-white'
                  : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
              }`}
              title="Alternar Modo Cine (Tecla C)"
            >
              {cinemaMode ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span>{cinemaMode ? 'Salir Cine' : 'Modo Cine'}</span>
            </button>
          )}

          {activeVideo && (
            <button
              onClick={() => setShowCatalog(!showCatalog)}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                showCatalog
                  ? 'bg-violet-600 text-white hover:bg-violet-500'
                  : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{showCatalog ? 'Reproductor' : 'Catálogo'}</span>
            </button>
          )}

          <button
            onClick={() => {
              fetchSavedStreams();
              fetchAsianFeed(true);
            }}
            disabled={loadingFeed || loadingSaved}
            className="flex items-center gap-1.5 rounded-xl bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-700 disabled:opacity-50 sm:px-3"
            title="Actualizar catálogo y streams guardados"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-violet-400 ${
                loadingFeed || loadingSaved ? 'animate-spin' : ''
              }`}
            />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* VISTA 1: CATÁLOGO DE STREAMS, VODS Y HUB DE CANALES */}
      {showCatalog ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-3 sm:p-4 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
          {/* Formulario rápido (oculto cuando estamos en la pestaña Canales porque el Hub trae el suyo) */}
          {catalogTab !== 'channels' && (
            <div
              className={`${
                showAddFormMobile ? 'block' : 'hidden'
              } space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3 lg:block`}
            >
              <form
                onSubmit={handleAddMediaUrl}
                className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
              >
                <div className="relative min-w-0 flex-[2] sm:min-w-[240px]">
                  <LinkIcon className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={customUrl}
                    onChange={(e) => {
                      setCustomUrl(e.target.value);
                      if (urlError) setUrlError(null);
                    }}
                    placeholder="Pega enlace de YouTube, Twitch, Kick o TikTok..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-8 pr-3 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500 sm:py-1.5"
                  />
                </div>

                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Título opcional (ej: Scrim vs T1)"
                  className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500 sm:min-w-[160px] sm:py-1.5"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingStream || !customUrl.trim()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-40 sm:flex-none sm:py-1.5"
                  >
                    {savingStream ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    <span>Guardar y Ver</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*"
                    onChange={handleLoadLocalFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 sm:py-1.5"
                  >
                    <Upload className="h-3.5 w-3.5 text-violet-400" />
                    <span>Local</span>
                  </button>
                </div>
              </form>

              {urlError && (
                <div className="flex items-center justify-between rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-[11px] text-red-300">
                  <span>{urlError}</span>
                  <button onClick={() => setUrlError(null)} className="hover:text-white">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Pestañas + Buscador + Chips */}
          <div className="flex flex-col gap-2 border-b border-zinc-800/80 pb-3 lg:flex-row lg:flex-wrap lg:items-center">
            <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/80 p-1">
              <button
                onClick={() => setCatalogTab('all')}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  catalogTab === 'all'
                    ? 'bg-violet-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Todos ({savedStreams.length + asianVideos.length})
              </button>
              <button
                onClick={() => setCatalogTab('saved')}
                className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  catalogTab === 'saved'
                    ? 'bg-violet-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Bookmark className="h-3 w-3" />
                Guardados ({savedStreams.length})
              </button>
              <button
                onClick={() => setCatalogTab('asian')}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  catalogTab === 'asian'
                    ? 'bg-violet-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Pro Asia ({asianVideos.length})
              </button>
              <button
                onClick={() => setCatalogTab('channels')}
                className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  catalogTab === 'channels'
                    ? 'bg-violet-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Tv className="h-3 w-3" />
                Canales (Hub)
              </button>
            </div>

            {catalogTab !== 'channels' && (
              <>
                <div className="relative min-w-[180px] flex-1">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={feedSearch}
                    onChange={(e) => setFeedSearch(e.target.value)}
                    placeholder="Buscar stream, canal o partida..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 py-2 pl-9 pr-8 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
                  />
                  {feedSearch && (
                    <button
                      onClick={() => setFeedSearch('')}
                      className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {catalogTab !== 'saved' && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
                    {FILTER_CHIPS.map((chip) => {
                      const isActive =
                        feedSearch.toLowerCase() === chip.query.toLowerCase();
                      return (
                        <button
                          key={chip.label}
                          onClick={() => setFeedSearch(chip.query)}
                          className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                            isActive
                              ? 'bg-zinc-100 font-semibold text-zinc-950'
                              : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                          }`}
                        >
                          <span>{chip.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Contenido del Catálogo o Hub de Canales */}
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
            {catalogTab === 'channels' ? (
              <ChannelHub onSelectVideo={handleSelectFromHub} />
            ) : loadingFeed && loadingSaved ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="animate-pulse space-y-2.5">
                    <div className="aspect-video w-full rounded-xl bg-zinc-900" />
                    <div className="h-4 w-5/6 rounded bg-zinc-900" />
                    <div className="h-3 w-1/2 rounded bg-zinc-900" />
                  </div>
                ))}
              </div>
            ) : filteredVideos.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-xs text-zinc-500">
                <Radio className="h-6 w-6 text-zinc-600" />
                <p>
                  {feedSearch
                    ? `No se encontraron resultados para "${feedSearch}".`
                    : 'Aún no hay streams guardados. Toca "+ Agregar" para pegar un link.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 content-start gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredVideos.map((vid) => {
                  const isCurrent = activeVideo?.videoId === vid.videoId;
                  const meta = PLATFORM_META[vid.platform] || PLATFORM_META.youtube;
                  const badge =
                    vid.platform === 'youtube' && !vid.isSaved
                      ? getVideoBadge(vid.title)
                      : null;

                  const bgGradient =
                    vid.platform.startsWith('twitch')
                      ? 'from-purple-950 via-zinc-900 to-indigo-950'
                      : vid.platform.startsWith('kick')
                      ? 'from-emerald-950 via-zinc-900 to-teal-950'
                      : vid.platform.startsWith('tiktok')
                      ? 'from-rose-950 via-zinc-900 to-cyan-950'
                      : 'from-zinc-900 to-zinc-950';

                  return (
                    <div
                      key={vid.dbId || vid.videoId}
                      onClick={() => handleSelectVideo(vid)}
                      className="group flex cursor-pointer flex-col text-left transition"
                    >
                      <div
                        style={{ aspectRatio: '16 / 9' }}
                        className={`relative w-full shrink-0 overflow-hidden rounded-xl bg-gradient-to-br ${bgGradient} ring-1 transition ${
                          isCurrent
                            ? 'ring-2 ring-violet-500'
                            : 'ring-zinc-800 group-hover:ring-violet-500/60'
                        }`}
                      >
                        {vid.thumbnail ? (
                          <img
                            src={vid.thumbnail}
                            alt={vid.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center">
                            <span
                              className={`rounded-lg px-2.5 py-1 text-xs font-extrabold tracking-wider ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <span className="max-w-full truncate text-xs font-medium text-zinc-300">
                              {vid.channelName}
                            </span>
                          </div>
                        )}

                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent" />

                        <div className="absolute left-2 top-2 flex items-center gap-1.5">
                          {vid.isLive && (
                            <span className="flex items-center gap-1 rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                              EN VIVO
                            </span>
                          )}
                          {badge ? (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide shadow ${badge.style}`}
                            >
                              {badge.text}
                            </span>
                          ) : (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide shadow ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          )}
                        </div>

                        {vid.isSaved && vid.dbId && (
                          <button
                            onClick={(e) => handleDeleteSavedStream(e, vid)}
                            title="Eliminar del catálogo guardado"
                            className="absolute right-2 top-2 z-10 rounded-lg bg-black/75 p-1.5 text-zinc-300 transition hover:bg-red-600 hover:text-white lg:opacity-0 lg:group-hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {vid.published && (
                          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200 backdrop-blur-sm">
                            <Calendar className="h-2.5 w-2.5 text-zinc-400" />
                            {vid.published}
                          </span>
                        )}

                        <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition duration-200 group-hover:opacity-100">
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-600/95 text-white shadow-xl transition group-hover:scale-110">
                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-start gap-2.5 px-0.5">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[10px] font-bold text-violet-400 ring-1 ring-zinc-800">
                          {vid.isSaved ? meta.avatarText : 'WRE'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-zinc-100 transition group-hover:text-violet-300">
                            {vid.title}
                          </h3>
                          <p className="mt-1 truncate text-[11px] text-zinc-400">
                            {vid.channelName}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* VISTA 2: REPRODUCTOR MULTIPLATAFORMA + TELESTRATOR + MARCADORES */
        <div
          className={`grid gap-3 lg:min-h-0 lg:flex-1 lg:overflow-hidden ${
            cinemaMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-[1fr_320px]'
          }`}
        >
          <div className="flex flex-col gap-2.5 lg:min-h-0">
            <div
              ref={stageWrapperRef}
              className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-black lg:aspect-auto lg:min-h-0 lg:flex-1"
            >
              <div
                ref={ytMountRef}
                className={`h-full w-full ${
                  activeVideo?.platform === 'youtube' ? 'block' : 'hidden'
                }`}
              />

              {activeVideo?.platform === 'local' && activeVideo.localUrl && (
                <video
                  ref={localVideoRef}
                  src={activeVideo.localUrl}
                  controls
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  className="h-full w-full object-contain"
                />
              )}

              {activeVideo?.platform === 'twitch-live' && activeVideo.embedId && (
                <iframe
                  src={`https://player.twitch.tv/?channel=${activeVideo.embedId}&parent=${parentHost}&muted=false`}
                  allowFullScreen
                  className="h-full w-full border-0"
                  title={activeVideo.title}
                />
              )}

              {activeVideo?.platform === 'twitch-vod' && activeVideo.embedId && (
                <iframe
                  src={`https://player.twitch.tv/?video=${activeVideo.embedId}&parent=${parentHost}&muted=false`}
                  allowFullScreen
                  className="h-full w-full border-0"
                  title={activeVideo.title}
                />
              )}

              {activeVideo?.platform === 'twitch-clip' && activeVideo.embedId && (
                <iframe
                  src={`https://clips.twitch.tv/embed?clip=${activeVideo.embedId}&parent=${parentHost}`}
                  allowFullScreen
                  className="h-full w-full border-0"
                  title={activeVideo.title}
                />
              )}

              {activeVideo?.platform === 'kick-live' && activeVideo.embedId && (
                <iframe
                  src={`https://player.kick.com/${activeVideo.embedId}`}
                  allowFullScreen
                  allow="autoplay; fullscreen"
                  className="h-full w-full border-0"
                  title={activeVideo.title}
                />
              )}

              {activeVideo?.platform === 'kick-vod' && activeVideo.embedId && (
                <iframe
                  src={`https://player.kick.com/video/${activeVideo.embedId}`}
                  allowFullScreen
                  allow="autoplay; fullscreen"
                  className="h-full w-full border-0"
                  title={activeVideo.title}
                />
              )}

              {activeVideo?.platform === 'tiktok-video' && activeVideo.embedId && (
                <iframe
                  src={`https://www.tiktok.com/embed/v2/${activeVideo.embedId}`}
                  allowFullScreen
                  className="h-full w-full max-w-[420px] border-0 bg-black"
                  title={activeVideo.title}
                />
              )}

              {activeVideo?.platform === 'tiktok-live' && (
                <div className="flex max-w-md flex-col items-center gap-4 px-6 py-8 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-600/20 text-rose-400 ring-1 ring-rose-500/40">
                    <Radio className="h-7 w-7 animate-pulse" />
                  </div>
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                      TIKTOK LIVE GUARDADO
                    </span>
                    <h3 className="pt-1 text-sm font-bold text-zinc-100 sm:text-base">
                      {activeVideo.title}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Ábrelo en una ventana dedicada mientras tomas marcadores y notas aquí.
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      window.open(
                        activeVideo.url,
                        '_blank',
                        'noopener,noreferrer,width=1000,height=720'
                      )
                    }
                    className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-rose-500"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Abrir Directo de TikTok</span>
                  </button>
                </div>
              )}

              {activeVideo && (
                <div
                  className={`absolute inset-0 z-20 ${
                    drawMode === 'off'
                      ? 'pointer-events-none'
                      : 'touch-none cursor-crosshair'
                  }`}
                >
                  <Stage
                    width={overlaySize.width}
                    height={overlaySize.height}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onTouchStart={handleMouseDown}
                    onTouchMove={handleMouseMove}
                    onTouchEnd={handleMouseUp}
                  >
                    <Layer>
                      {lines.map((line, i) => (
                        <Line
                          key={i}
                          points={line.points}
                          stroke={line.color}
                          strokeWidth={3.5}
                          tension={0.4}
                          lineCap="round"
                          lineJoin="round"
                        />
                      ))}
                      {arrows.map((arrow) => (
                        <Arrow
                          key={arrow.id}
                          points={arrow.points}
                          stroke={arrow.color}
                          fill={arrow.color}
                          strokeWidth={3.5}
                          pointerLength={12}
                          pointerWidth={12}
                          lineCap="round"
                        />
                      ))}
                    </Layer>
                  </Stage>
                </div>
              )}
            </div>

            {/* Controles Sincronizados + Telestrator */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {isNativeControllable ? (
                  <>
                    <button
                      onClick={() => jumpSeconds(-5)}
                      className="rounded-lg bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700"
                      title="Retroceder 5s"
                    >
                      <SkipBack className="h-3.5 w-3.5" />
                    </button>

                    <button
                      onClick={togglePlaySync}
                      className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      {isPlaying ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      <span className="hidden sm:inline">
                        {isPlaying ? 'Pausar' : 'Reproducir'}
                      </span>
                    </button>

                    <button
                      onClick={() => jumpSeconds(5)}
                      className="rounded-lg bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700"
                      title="Adelantar 5s"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>

                    <span className="ml-1 font-mono text-[11px] text-zinc-300 sm:ml-2 sm:text-xs">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </span>

                    <div className="ml-1 flex gap-1 sm:ml-2">
                      {[0.5, 1, 1.5].map((r) => (
                        <button
                          key={r}
                          onClick={() => handleRateChange(r)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                            playbackRate === r
                              ? 'bg-violet-600/30 text-violet-300 ring-1 ring-violet-500/40'
                              : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>

                    <span className="ml-3 hidden items-center gap-1 text-[10px] text-zinc-500 xl:flex">
                      <Keyboard className="h-3 w-3" />
                      Espacio: Play · ←/→: 5s · C: Cine
                    </span>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {activeVideo && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          PLATFORM_META[activeVideo.platform].badgeClass
                        }`}
                      >
                        {PLATFORM_META[activeVideo.platform].label}
                      </span>
                    )}
                    <span className="font-mono text-xs text-zinc-300">
                      {formatTime(currentTime)}
                    </span>
                    {activeVideo?.url && (
                      <a
                        href={activeVideo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                      >
                        <ExternalLink className="h-3 w-3 text-violet-400" />
                        <span>Abrir</span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setDrawMode(drawMode === 'arrow' ? 'off' : 'arrow')}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:px-2.5 ${
                    drawMode === 'arrow'
                      ? 'bg-violet-600 text-white'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Flecha</span>
                </button>

                <button
                  onClick={() => setDrawMode(drawMode === 'draw' ? 'off' : 'draw')}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:px-2.5 ${
                    drawMode === 'draw'
                      ? 'bg-violet-600 text-white'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Lápiz</span>
                </button>

                {['#facc15', '#f87171', '#38bdf8', '#a78bfa'].map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setDrawColor(c);
                      if (drawMode === 'off') setDrawMode('draw');
                    }}
                    className={`h-4 w-4 rounded-full border-2 transition ${
                      drawColor === c ? 'scale-110 border-white' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}

                <button
                  onClick={clearDrawings}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                  title="Borrar dibujos del video"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Columna Derecha: Marcadores y Chat */}
          {!cinemaMode && (
            <div className="flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3.5 lg:min-h-0">
              {activeVideo?.platform === 'twitch-live' && (
                <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
                  <button
                    onClick={() => setRightTab('notes')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                      rightTab === 'notes'
                        ? 'bg-violet-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>Marcadores ({notes.length})</span>
                  </button>
                  <button
                    onClick={() => setRightTab('chat')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                      rightTab === 'chat'
                        ? 'bg-purple-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Chat Twitch</span>
                  </button>
                </div>
              )}

              {rightTab === 'chat' &&
              activeVideo?.platform === 'twitch-live' &&
              activeVideo.embedId ? (
                <iframe
                  src={`https://www.twitch.tv/embed/${activeVideo.embedId}/chat?parent=${parentHost}&darkpopout`}
                  className="min-h-[360px] flex-1 rounded-xl border border-zinc-800 bg-zinc-950 lg:min-h-0"
                  title="Chat de Twitch"
                />
              ) : (
                <>
                  <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2">
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-violet-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                        Marcadores ({notes.length})
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-violet-400">
                        {formatTime(currentTime)}
                      </span>
                      <button
                        onClick={copyNotesToDiscord}
                        disabled={notes.length === 0}
                        className="flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
                      >
                        {copiedNotes ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3 text-violet-400" />
                        )}
                        <span>{copiedNotes ? 'Copiado' : 'Discord'}</span>
                      </button>
                    </div>
                  </div>

                  {notesError && (
                    <div className="mb-2 flex items-center justify-between rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
                      <span className="truncate">{notesError}</span>
                      <button
                        onClick={() => setNotesError(null)}
                        className="ml-1 shrink-0 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}

                  <form onSubmit={addNote} className="mb-3 space-y-2">
                    <div className="grid grid-cols-4 gap-1">
                      {(['Macro', 'Teamfight', 'Error', 'Buena'] as NoteTag[]).map(
                        (tag) => (
                          <button
                            type="button"
                            key={tag}
                            onClick={() => setNoteTag(tag)}
                            className={`rounded-md border py-1 text-[10px] font-semibold transition ${
                              noteTag === tag
                                ? TAG_STYLES[tag]
                                : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:text-zinc-300'
                            }`}
                          >
                            {tag}
                          </button>
                        )
                      )}
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="Ej: Setup de Dragón / Rotación..."
                        className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
                      />
                      <button
                        type="submit"
                        disabled={savingNote || !noteText.trim()}
                        className="flex items-center justify-center rounded-lg bg-violet-600 px-2.5 text-white hover:bg-violet-500 disabled:opacity-50"
                      >
                        {savingNote ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2 lg:flex-1 lg:overflow-y-auto lg:pr-1">
                    {loadingNotes ? (
                      <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-500">
                        <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                        <span>Cargando marcadores...</span>
                      </div>
                    ) : notes.length === 0 ? (
                      <p className="py-6 text-center text-xs text-zinc-500">
                        Marca jugadas clave del stream o VOD para guardarlas en Supabase.
                      </p>
                    ) : (
                      notes.map((note) => (
                        <div
                          key={note.id}
                          onClick={() => jumpToNote(note.time)}
                          className="group cursor-pointer rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-2.5 transition hover:border-violet-500/40 hover:bg-zinc-900"
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-violet-600/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-300">
                                {formatTime(note.time)}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${TAG_STYLES[note.tag]}`}
                              >
                                {note.tag}
                              </span>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteNote(note.id);
                              }}
                              className="text-zinc-500 transition hover:text-red-400 lg:opacity-0 lg:group-hover:opacity-100"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-zinc-200">{note.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}