import { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Tv,
  Play,
  Loader2,
  RefreshCw,
  ExternalLink,
  Radio,
  X,
} from 'lucide-react';

type Platform = 'youtube' | 'twitch' | 'kick';

interface HubChannel {
  id: string;
  platform: Platform;
  name: string;
  handle: string;
  url: string;
}

interface ChannelVideo {
  videoId: string;
  title: string;
  published: string;
  channelName: string;
  thumbnail: string;
  url: string;
  platform?: Platform;
  isLive?: boolean;
}

interface ChannelHubProps {
  onSelectVideo?: (url: string, title: string) => void;
}

const FETCH_BASE_URL = import.meta.env.PROD ? '' : 'http://localhost:4000';

const PLATFORM_BADGE: Record<Platform, string> = {
  youtube: 'border-red-500/40 bg-red-500/15 text-red-300',
  twitch: 'border-purple-500/40 bg-purple-500/15 text-purple-300',
  kick: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
};

const getEmbedUrl = (video: ChannelVideo): string | null => {
  const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  if (video.platform === 'youtube' || video.url.includes('youtube.com')) {
    return `https://www.youtube.com/embed/${video.videoId}?autoplay=1`;
  }
  if (video.platform === 'twitch' || video.url.includes('twitch.tv')) {
    if (video.isLive) {
      return `https://player.twitch.tv/?channel=${encodeURIComponent(
        video.channelName.toLowerCase()
      )}&parent=${host}&autoplay=true`;
    }
    return `https://player.twitch.tv/?video=${encodeURIComponent(
      video.videoId
    )}&parent=${host}&autoplay=true`;
  }
  if (video.platform === 'kick' || video.url.includes('kick.com')) {
    if (video.isLive) {
      return `https://player.kick.com/${encodeURIComponent(video.channelName.toLowerCase())}`;
    }
    return `https://player.kick.com/video/${encodeURIComponent(video.videoId)}`;
  }
  return null;
};

export default function ChannelHub({ onSelectVideo }: ChannelHubProps) {
  const [channels, setChannels] = useState<HubChannel[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<HubChannel | null>(null);
  const [videos, setVideos] = useState<ChannelVideo[]>([]);
  const [activeVideo, setActiveVideo] = useState<ChannelVideo | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [newUrl, setNewUrl] = useState('');
  const [newName, setNewName] = useState('');
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingContent, setLoadingContent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadChannels = async () => {
    setLoadingChannels(true);
    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/channels`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setChannels(list);
      if (list.length > 0 && !selectedChannel) {
        selectChannel(list[0]);
      }
    } catch {
      setError('No se pudieron cargar los canales.');
    } finally {
      setLoadingChannels(false);
    }
  };

  const selectChannel = async (ch: HubChannel) => {
    setSelectedChannel(ch);
    setLoadingContent(true);
    setNote(null);
    setError(null);
    setActiveVideo(null);

    try {
      const params = new URLSearchParams({
        platform: ch.platform,
        handle: ch.handle,
        url: ch.url,
      });
      const res = await fetch(`${FETCH_BASE_URL}/api/channel-content?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error cargando contenido');
      setVideos(Array.isArray(data.videos) ? data.videos : []);
      if (data.note) setNote(data.note);
    } catch (err: any) {
      setError(err?.message || 'Error consultando el canal.');
      setVideos([]);
    } finally {
      setLoadingContent(false);
    }
  };

  useEffect(() => {
    loadChannels();
  }, []);

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`${FETCH_BASE_URL}/api/channels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: newUrl.trim(), name: newName.trim() }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || 'No se pudo agregar el canal.');

      setChannels((prev) => [created, ...prev]);
      setNewUrl('');
      setNewName('');
      selectChannel(created);
    } catch (err: any) {
      setError(err?.message || 'Error agregando canal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteChannel = async (id: string) => {
    const prev = channels;
    const next = channels.filter((c) => c.id !== id);
    setChannels(next);
    if (selectedChannel?.id === id) {
      setSelectedChannel(next[0] || null);
      if (next[0]) selectChannel(next[0]);
      else setVideos([]);
    }

    try {
      await fetch(`${FETCH_BASE_URL}/api/channels/${id}`, { method: 'DELETE' });
    } catch {
      setChannels(prev);
    }
  };

  const handleOpenVideo = (v: ChannelVideo) => {
    if (onSelectVideo) {
      onSelectVideo(v.url, v.title);
    } else {
      setActiveVideo(v);
    }
  };

  const embedUrl = activeVideo ? getEmbedUrl(activeVideo) : null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 sm:p-4">
      {/* Header + Formulario Agregar Canal */}
      <div className="flex flex-col gap-2.5 border-b border-zinc-800 pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-600/20 text-violet-400 ring-1 ring-violet-500/30">
            <Tv className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-zinc-100 sm:text-sm">
              Hub de Canales (YouTube · Twitch · Kick)
            </h3>
            <p className="text-[11px] text-zinc-400">
              Agrega cualquier canal público de torneos, equipos o streamers
            </p>
          </div>
        </div>

        <form onSubmit={handleAddChannel} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="https://twitch.tv/... | youtube.com/@... | kick.com/..."
            required
            className="min-w-[210px] flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
          />
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Alias (opcional)"
            className="w-32 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            disabled={saving || !newUrl.trim()}
            className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-40"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            <span>Agregar</span>
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Lista de Canales Guardados */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {loadingChannels ? (
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
            <span>Cargando canales...</span>
          </div>
        ) : channels.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Aún no hay canales guardados. Pega un enlace de YouTube, Twitch o Kick arriba.
          </p>
        ) : (
          channels.map((ch) => {
            const active = selectedChannel?.id === ch.id;
            return (
              <div
                key={ch.id}
                className={`group flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 transition ${
                  active
                    ? 'border-violet-500 bg-violet-600/20 text-white'
                    : 'border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <button
                  onClick={() => selectChannel(ch)}
                  className="flex items-center gap-1.5 text-xs font-semibold"
                >
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${PLATFORM_BADGE[ch.platform]}`}
                  >
                    {ch.platform}
                  </span>
                  <span>{ch.name}</span>
                </button>
                <button
                  onClick={() => handleDeleteChannel(ch.id)}
                  className="text-zinc-500 transition hover:text-red-400"
                  title="Quitar canal"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Reproductor integrado (si no se pasó onSelectVideo) */}
      {activeVideo && embedUrl && (
        <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black">
          <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950 px-3 py-2">
            <p className="truncate text-xs font-bold text-zinc-100">{activeVideo.title}</p>
            <div className="flex items-center gap-2">
              <a
                href={activeVideo.url}
                target="_blank"
                rel="noreferrer"
                className="text-zinc-400 hover:text-white"
                title="Abrir en plataforma original"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                onClick={() => setActiveVideo(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="aspect-video w-full">
            <iframe
              src={embedUrl}
              className="h-full w-full"
              allowFullScreen
              allow="autoplay; fullscreen"
            />
          </div>
        </div>
      )}

      {/* Contenido del Canal Seleccionado */}
      {selectedChannel && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-zinc-200">
              Contenido de <span className="text-violet-400">{selectedChannel.name}</span>
            </p>
            <button
              onClick={() => selectChannel(selectedChannel)}
              disabled={loadingContent}
              className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-zinc-700"
            >
              <RefreshCw className={`h-3 w-3 ${loadingContent ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>

          {note && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              {note}
            </p>
          )}

          {loadingContent ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
              <span>Cargando videos y directos...</span>
            </div>
          ) : videos.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              No se encontraron videos públicos en este canal.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((v) => (
                <button
                  key={v.videoId}
                  onClick={() => handleOpenVideo(v)}
                  className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/80 text-left transition hover:border-violet-500/50"
                >
                  <div className="relative aspect-video w-full bg-zinc-900">
                    {v.thumbnail ? (
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-zinc-600">
                        <Tv className="h-8 w-8" />
                      </div>
                    )}
                    {v.isLive && (
                      <span className="absolute left-2 top-2 flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                        <Radio className="h-2.5 w-2.5 animate-pulse" />
                        EN VIVO
                      </span>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                      <Play className="h-8 w-8 fill-white text-white" />
                    </div>
                  </div>
                  <div className="p-2.5">
                    <p className="line-clamp-2 text-xs font-semibold text-zinc-100">{v.title}</p>
                    <p className="mt-1 text-[10px] text-zinc-500">{v.published}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}