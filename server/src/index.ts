import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { Server } from 'socket.io';
import { PrismaClient } from '@prisma/client';

dotenv.config();

const app = express();
const server = http.createServer(app);
const prisma = new PrismaClient();

const ADMIN_EMAIL = 'ellocodeguanabano2@gmail.com';
const ADMIN_CODE = String(process.env.ADMIN_CODE || '90909').trim();
const AUTH_CODE_KEY = '__AUTH_CODE__';
const AUTH_SESSION_KEY = '__AUTH_SESSION__';
const SCHEDULE_STORAGE_KEY = '__TEAM_SCHEDULE__';
const BRANDING_STORAGE_KEY = '__CLUB_BRANDING__';
const CHANNELS_STORAGE_KEY = '__HUB_CHANNELS__';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const FIFTEEN_MINS_MS = 15 * 60 * 1000;

const DEFAULT_BRANDING = {
  clubName: 'WR ESPORTS',
  clubSubtitle: 'COACHING OS',
  logoUrl: '',
};

const ALLOWED_ORIGINS = [
  process.env.CLIENT_URL,
  'https://wr-coaching-system.vercel.app',
  'http://localhost:5173',
].filter(Boolean) as string[];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, true);
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));

const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

interface ChannelVideo {
  videoId: string;
  title: string;
  published: string;
  channelName: string;
  thumbnail: string;
  url: string;
  platform?: 'youtube' | 'twitch' | 'kick';
  isLive?: boolean;
}

interface HubChannel {
  id: string;
  platform: 'youtube' | 'twitch' | 'kick';
  name: string;
  handle: string;
  url: string;
}

interface MetaTierEntry {
  tier: 'S+' | 'S' | 'A' | 'B';
  winRate?: number;
  pickRate?: number;
  banRate?: number;
}

interface OnlineUser {
  name: string;
  isAdmin: boolean;
  module: string;
}

const DEFAULT_CHANNEL_SEED_URL = 'https://www.youtube.com/watch?v=5esub1RTxqw';

const FALLBACK_ASIAN_VODS: ChannelVideo[] = [
  {
    videoId: '5esub1RTxqw',
    title: 'KOREA vs. CHINA • History Maker! | Highlights - Grand Finals | Wild Rounds: SMASH 2026',
    published: '2026-11-23',
    channelName: 'Wild Rift Outplay - WRE VODs & Highlights',
    thumbnail: 'https://i.ytimg.com/vi/5esub1RTxqw/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=5esub1RTxqw',
  },
  {
    videoId: 'ri_Lu7uAtI0',
    title: 'KOREA vs. CHINA • Game 1 (Bo3) | Grand Finals | Wild Rounds: SMASH 2026',
    published: '2026-11-22',
    channelName: 'Wild Rift Outplay - WRE VODs & Highlights',
    thumbnail: 'https://i.ytimg.com/vi/ri_Lu7uAtI0/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=ri_Lu7uAtI0',
  },
  {
    videoId: '4a_F2FlRpXs',
    title: 'KOREA vs. CHINA (Bo1) | Group A | Wild Rounds: SMASH 2026',
    published: '2026-11-21',
    channelName: 'Wild Rift Outplay - WRE VODs & Highlights',
    thumbnail: 'https://i.ytimg.com/vi/4a_F2FlRpXs/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=4a_F2FlRpXs',
  },
  {
    videoId: 'vmtoTE-NHwo',
    title: 'FP vs. TT • Dream Finals, Unreal Comeback! | Highlights - Grand Finals | WSL Fall 2026',
    published: '2026-11-20',
    channelName: 'Wild Rift Outplay - WRE VODs & Highlights',
    thumbnail: 'https://i.ytimg.com/vi/vmtoTE-NHwo/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=vmtoTE-NHwo',
  },
  {
    videoId: '2_bPKmMktBM',
    title: 'FP vs. TT • Game 1 (Bo5) | Grand Finals | WSL Fall 2026',
    published: '2026-11-19',
    channelName: 'Wild Rift Outplay - WRE VODs & Highlights',
    thumbnail: 'https://i.ytimg.com/vi/2_bPKmMktBM/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=2_bPKmMktBM',
  },
  {
    videoId: 'aQnF2QkFF7o',
    title: 'TT vs. FP • The King Reclaims the Throne! | Highlights - Grand Finals | WSL Summer 2026',
    published: '2026-08-23',
    channelName: 'Wild Rift Outplay - WRE VODs & Highlights',
    thumbnail: 'https://i.ytimg.com/vi/aQnF2QkFF7o/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=aQnF2QkFF7o',
  },
];

const FALLBACK_ASIAN_META: Record<string, MetaTierEntry> = {
  Ambessa: { tier: 'S+', winRate: 53.4, banRate: 41.2 },
  Aatrox: { tier: 'S+', winRate: 52.8, banRate: 28.5 },
  Camille: { tier: 'S+', winRate: 52.5, banRate: 24.1 },
  LeeSin: { tier: 'S+', winRate: 51.9, banRate: 35.4 },
  Viego: { tier: 'S+', winRate: 52.6, banRate: 31.8 },
  Kindred: { tier: 'S+', winRate: 53.1, banRate: 29.0 },
  Orianna: { tier: 'S+', winRate: 52.4, banRate: 22.3 },
  Syndra: { tier: 'S+', winRate: 52.7, banRate: 26.7 },
  Kaisa: { tier: 'S+', winRate: 53.0, banRate: 34.2 },
  Ezreal: { tier: 'S+', winRate: 51.8, banRate: 19.5 },
  Lulu: { tier: 'S+', winRate: 53.6, banRate: 42.0 },
  Yuumi: { tier: 'S+', winRate: 52.9, banRate: 48.5 },
  Poppy: { tier: 'S+', winRate: 53.2, banRate: 21.4 },
  Gwen: { tier: 'S', winRate: 51.6, banRate: 14.2 },
  Ornn: { tier: 'S', winRate: 51.9, banRate: 12.1 },
  Renekton: { tier: 'S', winRate: 51.2, banRate: 10.5 },
  Jax: { tier: 'S', winRate: 51.5, banRate: 13.0 },
  Volibear: { tier: 'S', winRate: 51.8, banRate: 15.2 },
  KSante: { tier: 'S', winRate: 50.9, banRate: 16.4 },
  JarvanIV: { tier: 'S', winRate: 51.7, banRate: 11.8 },
  Vi: { tier: 'S', winRate: 51.4, banRate: 14.6 },
  Lillia: { tier: 'S', winRate: 52.1, banRate: 17.5 },
  Wukong: { tier: 'S', winRate: 51.3, banRate: 9.8 },
  XinZhao: { tier: 'S', winRate: 51.5, banRate: 8.4 },
  Maokai: { tier: 'S', winRate: 52.0, banRate: 18.2 },
  Ahri: { tier: 'S', winRate: 51.6, banRate: 12.7 },
  Akali: { tier: 'S', winRate: 51.1, banRate: 19.3 },
  Akshan: { tier: 'S', winRate: 52.2, banRate: 15.0 },
  Corki: { tier: 'S', winRate: 51.4, banRate: 10.2 },
  Viktor: { tier: 'S', winRate: 51.7, banRate: 11.4 },
  Ziggs: { tier: 'S', winRate: 51.5, banRate: 9.2 },
  Xayah: { tier: 'S', winRate: 51.6, banRate: 11.5 },
  Varus: { tier: 'S', winRate: 51.3, banRate: 13.4 },
  Vayne: { tier: 'S', winRate: 51.8, banRate: 14.8 },
  Lucian: { tier: 'S', winRate: 51.2, banRate: 12.0 },
  Jinx: { tier: 'S', winRate: 51.9, banRate: 10.6 },
  Thresh: { tier: 'S', winRate: 51.5, banRate: 16.2 },
  Nautilus: { tier: 'S', winRate: 51.7, banRate: 14.1 },
  Rakan: { tier: 'S', winRate: 51.4, banRate: 11.9 },
  Karma: { tier: 'S', winRate: 51.6, banRate: 13.5 },
  Zyra: { tier: 'S', winRate: 51.9, banRate: 15.1 },
  Darius: { tier: 'A', winRate: 50.6, banRate: 7.5 },
  Mordekaiser: { tier: 'A', winRate: 50.8, banRate: 9.1 },
  Olaf: { tier: 'A', winRate: 50.7, banRate: 6.4 },
  Gragas: { tier: 'A', winRate: 50.5, banRate: 5.8 },
  Sett: { tier: 'A', winRate: 50.4, banRate: 5.2 },
  Galio: { tier: 'A', winRate: 50.9, banRate: 6.0 },
  Alistar: { tier: 'A', winRate: 50.6, banRate: 4.9 },
  Braum: { tier: 'A', winRate: 50.7, banRate: 4.5 },
  Sivir: { tier: 'A', winRate: 50.8, banRate: 5.1 },
  Caitlyn: { tier: 'A', winRate: 50.5, banRate: 8.2 },
};

let cachedChannelId: string | null = null;
let cachedVideos: ChannelVideo[] = [];
let lastFetchTime = 0;

let cachedMeta: Record<string, MetaTierEntry> | null = null;
let cachedMetaSource = 'WSL / SMASH Pro Meta';
let lastMetaFetch = 0;

let cachedTwitchToken: { token: string; expiresAt: number } | null = null;

const decodeXml = (text: string) =>
  text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

async function resolveChannelId(sourceUrl: string): Promise<string | null> {
  if (cachedChannelId && sourceUrl === DEFAULT_CHANNEL_SEED_URL) {
    return cachedChannelId;
  }
  const directMatch = sourceUrl.match(/(UC[a-zA-Z0-9_-]{22})/);
  if (directMatch) return directMatch[1];

  const normalizedUrl = sourceUrl.startsWith('http')
    ? sourceUrl
    : `https://www.youtube.com/${sourceUrl.startsWith('@') ? sourceUrl : `@${sourceUrl}`}`;

  const res = await fetch(normalizedUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    },
  });
  const html = await res.text();
  const match = html.match(/"(?:channelId|externalId)":"(UC[a-zA-Z0-9_-]{22})"/);
  if (match?.[1]) {
    if (sourceUrl === DEFAULT_CHANNEL_SEED_URL) {
      cachedChannelId = match[1];
    }
    return match[1];
  }
  return null;
}

function parseYouTubeRss(xml: string): ChannelVideo[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const channelTitleMatch = xml.match(/<author>\s*<name>([\s\S]*?)<\/name>/);
  const defaultChannel = channelTitleMatch
    ? decodeXml(channelTitleMatch[1].trim())
    : 'YouTube Channel';

  return entries
    .map<ChannelVideo | null>((entry) => {
      const idMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
      const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
      const pubMatch = entry.match(/<published>([^<]+)<\/published>/);
      const videoId = idMatch?.[1]?.trim();
      if (!videoId) return null;

      return {
        videoId,
        title: titleMatch ? decodeXml(titleMatch[1].trim()) : 'VOD Competitivo',
        published: pubMatch ? pubMatch[1].slice(0, 10) : '',
        channelName: defaultChannel,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        platform: 'youtube',
      };
    })
    .filter((v): v is ChannelVideo => v !== null);
}

async function getTwitchAppToken(): Promise<string | null> {
  const clientId = process.env.TWITCH_CLIENT_ID;
  const clientSecret = process.env.TWITCH_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  if (cachedTwitchToken && Date.now() < cachedTwitchToken.expiresAt - 60000) {
    return cachedTwitchToken.token;
  }

  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    }),
  });
  if (!res.ok) return null;

  const data: any = await res.json();
  if (!data?.access_token) return null;

  cachedTwitchToken = {
    token: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
  return cachedTwitchToken.token;
}

function parseChannelInput(rawInput: string, explicitName?: string): Omit<HubChannel, 'id'> | null {
  const input = rawInput.trim();
  if (!input) return null;

  const lower = input.toLowerCase();

  if (lower.includes('twitch.tv/')) {
    const match = input.match(/twitch\.tv\/([a-zA-Z0-9_]+)/i);
    if (!match?.[1]) return null;
    const handle = match[1].toLowerCase();
    return {
      platform: 'twitch',
      name: explicitName?.trim() || handle,
      handle,
      url: `https://www.twitch.tv/${handle}`,
    };
  }

  if (lower.includes('kick.com/')) {
    const match = input.match(/kick\.com\/([a-zA-Z0-9_-]+)/i);
    if (!match?.[1]) return null;
    const handle = match[1].toLowerCase();
    return {
      platform: 'kick',
      name: explicitName?.trim() || handle,
      handle,
      url: `https://kick.com/${handle}`,
    };
  }

  if (lower.includes('youtube.com/') || lower.includes('youtu.be/') || input.startsWith('@')) {
    const handleMatch = input.match(/(@[a-zA-Z0-9._-]+)/);
    const idMatch = input.match(/(UC[a-zA-Z0-9_-]{22})/);
    const handle = handleMatch?.[1] || idMatch?.[1] || input;
    const url = input.startsWith('http')
      ? input
      : `https://www.youtube.com/${handle.startsWith('@') ? handle : `channel/${handle}`}`;
    return {
      platform: 'youtube',
      name: explicitName?.trim() || handle.replace(/^@/, ''),
      handle,
      url,
    };
  }

  return null;
}

const normalizeChampKey = (raw: string) =>
  raw.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

async function verifyAdminRequest(req: express.Request): Promise<{
  ok: boolean;
  token?: string;
}> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return { ok: false };

  const session = await prisma.vodNote.findFirst({
    where: { videoId: AUTH_SESSION_KEY, tag: token },
  });
  if (!session) return { ok: false };

  try {
    const parsed = JSON.parse(session.text);
    if (parsed.role === 'admin' && Date.now() <= Number(parsed.expiresAt || 0)) {
      return { ok: true, token };
    }
  } catch {}

  return { ok: false };
}

// ==========================================
// HUB DE CANALES (YOUTUBE, TWITCH, KICK)
// ==========================================
app.get('/api/channels', async (_req, res) => {
  try {
    const rows = await prisma.vodNote.findMany({
      where: { videoId: CHANNELS_STORAGE_KEY },
      orderBy: { createdAt: 'desc' },
    });
    const channels = rows
      .map((row) => {
        try {
          const parsed = JSON.parse(row.text);
          return { ...parsed, id: String(row.id) };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    res.json(channels);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/channels', async (req, res) => {
  try {
    const rawUrl = String(req.body?.url || '').trim();
    const customName = String(req.body?.name || '').trim();
    const parsed = parseChannelInput(rawUrl, customName);

    if (!parsed) {
      return res.status(400).json({
        error: 'Enlace no reconocido. Usa un enlace de YouTube, Twitch o Kick.',
      });
    }

    const created = await prisma.vodNote.create({
      data: {
        videoId: CHANNELS_STORAGE_KEY,
        time: 0,
        tag: parsed.platform,
        text: JSON.stringify(parsed),
      },
    });

    res.status(201).json({ ...parsed, id: String(created.id) });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/channels/:id', async (req, res) => {
  try {
    await prisma.vodNote.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/channel-content', async (req, res) => {
  const platform = String(req.query.platform || '').toLowerCase();
  const handle = String(req.query.handle || '').trim();
  const url = String(req.query.url || '').trim();

  if (!platform || (!handle && !url)) {
    return res.status(400).json({ error: 'Faltan parámetros del canal.' });
  }

  try {
    if (platform === 'youtube') {
      const channelId = await resolveChannelId(url || handle);
      if (!channelId) {
        return res.json({
          platform: 'youtube',
          isLive: false,
          videos: [],
          note: 'No se pudo resolver el ID de este canal de YouTube.',
        });
      }

      const rssRes = await fetch(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`
      );
      if (!rssRes.ok) throw new Error(`YouTube RSS ${rssRes.status}`);

      const xml = await rssRes.text();
      const videos = parseYouTubeRss(xml);
      return res.json({
        platform: 'youtube',
        isLive: false,
        videos,
      });
    }

    if (platform === 'twitch') {
      const login = handle.toLowerCase();
      const liveItem: ChannelVideo = {
        videoId: `twitch-live-${login}`,
        title: `Directo en vivo — ${login}`,
        published: 'EN VIVO',
        channelName: login,
        thumbnail: `https://static-cdn.jtvnw.net/previews-ttv/live_user_${login}-640x360.jpg`,
        url: `https://www.twitch.tv/${login}`,
        platform: 'twitch',
        isLive: true,
      };

      const token = await getTwitchAppToken();
      const clientId = process.env.TWITCH_CLIENT_ID;

      if (!token || !clientId) {
        return res.json({
          platform: 'twitch',
          isLive: true,
          videos: [liveItem],
          note: 'Stream en vivo listo. Para listar también los VODs pasados automáticamente, agrega TWITCH_CLIENT_ID y TWITCH_CLIENT_SECRET en Render.',
        });
      }

      const headers = {
        'Client-ID': clientId,
        Authorization: `Bearer ${token}`,
      };

      const userRes = await fetch(
        `https://api.twitch.tv/helix/users?login=${encodeURIComponent(login)}`,
        { headers }
      );
      const userJson: any = await userRes.json();
      const user = userJson?.data?.[0];

      if (!user?.id) {
        return res.json({
          platform: 'twitch',
          isLive: false,
          videos: [liveItem],
        });
      }

      const [streamRes, videosRes] = await Promise.all([
        fetch(`https://api.twitch.tv/helix/streams?user_id=${user.id}`, { headers }),
        fetch(`https://api.twitch.tv/helix/videos?user_id=${user.id}&first=12&type=archive`, {
          headers,
        }),
      ]);

      const streamJson: any = await streamRes.json();
      const videosJson: any = await videosRes.json();
      const liveStream = streamJson?.data?.[0];

      const items: ChannelVideo[] = [];
      if (liveStream) {
        items.push({
          videoId: `twitch-live-${login}`,
          title: liveStream.title || `En vivo — ${user.display_name}`,
          published: 'EN VIVO',
          channelName: user.display_name || login,
          thumbnail: String(liveStream.thumbnail_url || '')
            .replace('{width}', '640')
            .replace('{height}', '360'),
          url: `https://www.twitch.tv/${login}`,
          platform: 'twitch',
          isLive: true,
        });
      } else {
        items.push(liveItem);
      }

      (videosJson?.data || []).forEach((v: any) => {
        items.push({
          videoId: String(v.id),
          title: v.title || 'VOD de Twitch',
          published: String(v.created_at || '').slice(0, 10),
          channelName: user.display_name || login,
          thumbnail: String(v.thumbnail_url || '')
            .replace('%{width}', '640')
            .replace('%{height}', '360'),
          url: v.url || `https://www.twitch.tv/videos/${v.id}`,
          platform: 'twitch',
          isLive: false,
        });
      });

      return res.json({
        platform: 'twitch',
        isLive: Boolean(liveStream),
        videos: items,
      });
    }

    if (platform === 'kick') {
      const slug = handle.toLowerCase();
      const liveFallback: ChannelVideo = {
        videoId: `kick-live-${slug}`,
        title: `Directo en vivo — ${slug}`,
        published: 'EN VIVO',
        channelName: slug,
        thumbnail: '',
        url: `https://kick.com/${slug}`,
        platform: 'kick',
        isLive: true,
      };

      try {
        const kickRes = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            Accept: 'application/json',
          },
        });

        if (!kickRes.ok) throw new Error(`Kick status ${kickRes.status}`);
        const data: any = await kickRes.json();

        const items: ChannelVideo[] = [];
        const isLive = Boolean(data?.livestream?.is_live);

        items.push({
          videoId: `kick-live-${slug}`,
          title: data?.livestream?.session_title || `Directo en vivo — ${slug}`,
          published: isLive ? 'EN VIVO' : 'CANAL',
          channelName: data?.user?.username || slug,
          thumbnail: data?.livestream?.thumbnail?.url || data?.user?.profile_pic || '',
          url: `https://kick.com/${slug}`,
          platform: 'kick',
          isLive: true,
        });

        const prevVideos = Array.isArray(data?.previous_livestreams)
          ? data.previous_livestreams
          : [];

        prevVideos.slice(0, 10).forEach((v: any) => {
          const uuid = v?.video?.uuid || v?.id;
          if (!uuid) return;
          items.push({
            videoId: String(uuid),
            title: v?.session_title || 'VOD de Kick',
            published: String(v?.created_at || '').slice(0, 10),
            channelName: data?.user?.username || slug,
            thumbnail: v?.thumbnail?.src || v?.thumbnail?.url || '',
            url: `https://kick.com/${slug}/videos/${uuid}`,
            platform: 'kick',
            isLive: false,
          });
        });

        return res.json({
          platform: 'kick',
          isLive,
          videos: items,
        });
      } catch {
        return res.json({
          platform: 'kick',
          isLive: false,
          videos: [liveFallback],
          note: 'Kick limitó la lista de VODs desde el servidor, pero puedes ver el directo en vivo aquí mismo.',
        });
      }
    }

    res.status(400).json({ error: 'Plataforma no soportada.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// BRANDING DEL CLUB (NOMBRE, SUBTÍTULO Y LOGO)
// ==========================================
app.get('/api/branding', async (_req, res) => {
  try {
    const row = await prisma.vodNote.findFirst({
      where: { videoId: BRANDING_STORAGE_KEY },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) {
      return res.json(DEFAULT_BRANDING);
    }
    try {
      const parsed = JSON.parse(row.text);
      return res.json({
        clubName: String(parsed.clubName || DEFAULT_BRANDING.clubName),
        clubSubtitle: String(parsed.clubSubtitle || DEFAULT_BRANDING.clubSubtitle),
        logoUrl: String(parsed.logoUrl || ''),
      });
    } catch {
      return res.json(DEFAULT_BRANDING);
    }
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/branding', async (req, res) => {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      return res.status(403).json({ error: 'Acceso solo para Administrador.' });
    }

    const payload = {
      clubName: String(req.body?.clubName || '').trim() || DEFAULT_BRANDING.clubName,
      clubSubtitle: String(req.body?.clubSubtitle || '').trim() || DEFAULT_BRANDING.clubSubtitle,
      logoUrl: String(req.body?.logoUrl || '').trim(),
    };

    const existing = await prisma.vodNote.findFirst({
      where: { videoId: BRANDING_STORAGE_KEY },
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      await prisma.vodNote.update({
        where: { id: existing.id },
        data: { text: JSON.stringify(payload) },
      });
    } else {
      await prisma.vodNote.create({
        data: {
          videoId: BRANDING_STORAGE_KEY,
          time: 0,
          tag: 'branding',
          text: JSON.stringify(payload),
        },
      });
    }

    io.emit('branding:updated', payload);
    res.json({ ok: true, branding: payload });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// AUTENTICACIÓN PRIVADA (ADMIN + 30 DÍAS)
// ==========================================
app.post('/api/auth/request-code', async (req, res) => {
  try {
    const requesterName = String(req.body?.name || '').trim();
    if (!requesterName) {
      return res.status(400).json({ error: 'Ingresa tu nombre o IGN para solicitar acceso.' });
    }

    const webhookUrl = process.env.EMAIL_WEBHOOK_URL;
    if (!webhookUrl) {
      return res.status(500).json({
        error: 'Falta configurar EMAIL_WEBHOOK_URL en las variables de entorno de Render.',
      });
    }

    const code = String(crypto.randomInt(10000, 100000));
    const expiresAt = Date.now() + FIFTEEN_MINS_MS;

    await prisma.vodNote.create({
      data: {
        videoId: AUTH_CODE_KEY,
        time: expiresAt,
        tag: code,
        text: JSON.stringify({ name: requesterName, expiresAt }),
      },
    });

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; background: #09090b; color: #f4f4f5; padding: 24px; border-radius: 12px; max-width: 480px;">
        <h2 style="margin: 0 0 12px; color: #a78bfa;">Solicitud de Acceso Privado</h2>
        <p style="margin: 0 0 16px; color: #d4d4d8;">
          <strong>${requesterName}</strong> está intentando ingresar a <strong>WR Esports Coaching OS</strong>.
        </p>
        <div style="background: #18181b; border: 1px solid #3f3f46; padding: 16px; text-align: center; border-radius: 10px; margin-bottom: 16px;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #facc15;">${code}</span>
        </div>
        <p style="margin: 0; font-size: 12px; color: #a1a1aa;">
- Si apruebas su acceso, envíale este código de 5 dígitos.<br/>
- El código expira en 15 minutos y le dará acceso por 30 días.<br/>
- Si no reconoces a esta persona, simplemente ignora este correo.
        </p>
      </div>
    `;

    const mailRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: ADMIN_EMAIL,
        subject: `🔐 Código de acceso WR Coaching: ${code} (${requesterName})`,
        html: htmlBody,
      }),
    });

    if (!mailRes.ok) {
      throw new Error(`Webhook respondió con estado ${mailRes.status}`);
    }

    res.json({ ok: true, message: 'Código enviado al administrador.' });
  } catch (err) {
    console.error('[Auth] Error enviando correo via webhook:', err);
    res.status(500).json({ error: 'No se pudo enviar el correo de verificación.' });
  }
});

app.post('/api/auth/verify-code', async (req, res) => {
  try {
    const code = String(req.body?.code || '').trim();
    if (!/^\d{5}$/.test(code)) {
      return res.status(400).json({ error: 'El código debe tener exactamente 5 números.' });
    }

    if (code === ADMIN_CODE) {
      const token = crypto.randomBytes(32).toString('hex');
      const sessionExpiresAt = Date.now() + THIRTY_DAYS_MS;

      await prisma.vodNote.create({
        data: {
          videoId: AUTH_SESSION_KEY,
          time: sessionExpiresAt,
          tag: token,
          text: JSON.stringify({
            name: 'Admin (Coach)',
            role: 'admin',
            createdAt: Date.now(),
            expiresAt: sessionExpiresAt,
          }),
        },
      });

      return res.json({
        ok: true,
        token,
        name: 'Admin (Coach)',
        isAdmin: true,
        expiresAt: sessionExpiresAt,
      });
    }

    const record = await prisma.vodNote.findFirst({
      where: { videoId: AUTH_CODE_KEY, tag: code },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) {
      return res.status(401).json({ error: 'Código incorrecto o ya utilizado.' });
    }

    let parsed: { name: string; expiresAt: number } = { name: 'Usuario', expiresAt: 0 };
    try {
      parsed = JSON.parse(record.text);
    } catch {}

    await prisma.vodNote.delete({ where: { id: record.id } });

    if (Date.now() > parsed.expiresAt) {
      return res.status(401).json({ error: 'El código expiró. Solicita uno nuevo.' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const sessionExpiresAt = Date.now() + THIRTY_DAYS_MS;

    await prisma.vodNote.create({
      data: {
        videoId: AUTH_SESSION_KEY,
        time: sessionExpiresAt,
        tag: token,
        text: JSON.stringify({
          name: parsed.name,
          role: 'user',
          createdAt: Date.now(),
          expiresAt: sessionExpiresAt,
        }),
      },
    });

    res.json({
      ok: true,
      token,
      name: parsed.name,
      isAdmin: false,
      expiresAt: sessionExpiresAt,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/auth/verify-session', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return res.status(401).json({ valid: false });
    }

    const session = await prisma.vodNote.findFirst({
      where: { videoId: AUTH_SESSION_KEY, tag: token },
    });

    if (!session) {
      return res.status(401).json({ valid: false });
    }

    let parsed: { name: string; role?: string; expiresAt: number } = {
      name: 'Usuario',
      role: 'user',
      expiresAt: 0,
    };
    try {
      parsed = JSON.parse(session.text);
    } catch {}

    if (Date.now() > parsed.expiresAt) {
      await prisma.vodNote.delete({ where: { id: session.id } }).catch(() => {});
      return res.status(401).json({ valid: false, error: 'Tu acceso mensual ha expirado.' });
    }

    res.json({
      valid: true,
      name: parsed.name,
      isAdmin: parsed.role === 'admin',
      expiresAt: parsed.expiresAt,
    });
  } catch (err) {
    res.status(500).json({ valid: false, error: (err as Error).message });
  }
});

app.get('/api/auth/sessions', async (req, res) => {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      return res.status(403).json({ error: 'Acceso solo para Administrador.' });
    }

    const rows = await prisma.vodNote.findMany({
      where: { videoId: AUTH_SESSION_KEY },
      orderBy: { createdAt: 'desc' },
    });

    const now = Date.now();
    const activeSessions = [];

    for (const row of rows) {
      let parsed: { name?: string; role?: string; expiresAt?: number; createdAt?: number } = {};
      try {
        parsed = JSON.parse(row.text);
      } catch {}

      const expiresAt = Number(parsed.expiresAt || row.time || 0);
      if (now > expiresAt) {
        await prisma.vodNote.delete({ where: { id: row.id } }).catch(() => {});
        continue;
      }

      activeSessions.push({
        id: row.id,
        name: parsed.name || 'Usuario',
        isAdmin: parsed.role === 'admin',
        createdAt: parsed.createdAt || new Date(row.createdAt).getTime(),
        expiresAt,
        isCurrent: row.tag === auth.token,
      });
    }

    res.json(activeSessions);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/auth/generate-code', async (req, res) => {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      return res.status(403).json({ error: 'Acceso solo para Administrador.' });
    }

    const requesterName = String(req.body?.name || '').trim();
    if (!requesterName) {
      return res.status(400).json({ error: 'Escribe el nombre o IGN del miembro.' });
    }

    const code = String(crypto.randomInt(10000, 100000));
    const expiresAt = Date.now() + FIFTEEN_MINS_MS;

    await prisma.vodNote.create({
      data: {
        videoId: AUTH_CODE_KEY,
        time: expiresAt,
        tag: code,
        text: JSON.stringify({ name: requesterName, expiresAt }),
      },
    });

    res.status(201).json({ ok: true, code, name: requesterName, expiresAt });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/auth/sessions/:id/extend', async (req, res) => {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      return res.status(403).json({ error: 'Acceso solo para Administrador.' });
    }

    const days = Math.max(1, Math.min(365, Number(req.body?.days) || 30));
    const session = await prisma.vodNote.findUnique({ where: { id: req.params.id } });
    if (!session || session.videoId !== AUTH_SESSION_KEY) {
      return res.status(404).json({ error: 'Sesión no encontrada.' });
    }

    let parsed: { name?: string; role?: string; expiresAt?: number; createdAt?: number } = {};
    try {
      parsed = JSON.parse(session.text);
    } catch {}

    const baseTime = Math.max(Date.now(), Number(parsed.expiresAt || session.time || 0));
    const nextExpiresAt = baseTime + days * 24 * 60 * 60 * 1000;

    await prisma.vodNote.update({
      where: { id: session.id },
      data: {
        time: nextExpiresAt,
        text: JSON.stringify({
          ...parsed,
          expiresAt: nextExpiresAt,
        }),
      },
    });

    res.json({ ok: true, id: session.id, expiresAt: nextExpiresAt });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/auth/sessions/:id', async (req, res) => {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      return res.status(403).json({ error: 'Acceso solo para Administrador.' });
    }

    await prisma.vodNote.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// AGENDA SEMANAL DEL MANAGER (SUPABASE)
// ==========================================
app.get('/api/schedule', async (_req, res) => {
  try {
    const rows = await prisma.vodNote.findMany({
      where: { videoId: SCHEDULE_STORAGE_KEY },
      orderBy: { createdAt: 'asc' },
    });
    const events = rows
      .map((row) => {
        try {
          const parsed = JSON.parse(row.text);
          return { ...parsed, id: String(row.id) };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/schedule', async (req, res) => {
  try {
    const { day, time, type, title, opponent, notes } = req.body;
    const payload = {
      day: String(day || 'Lunes'),
      time: String(time || '20:00'),
      type: String(type || 'Scrim'),
      title: String(title || 'Bloque de Entrenamiento'),
      opponent: String(opponent || ''),
      notes: String(notes || ''),
    };
    const created = await prisma.vodNote.create({
      data: {
        videoId: SCHEDULE_STORAGE_KEY,
        time: 0,
        tag: payload.day,
        text: JSON.stringify(payload),
      },
    });
    res.status(201).json({ ...payload, id: String(created.id) });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/schedule/:id', async (req, res) => {
  try {
    await prisma.vodNote.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// HEALTH & FEED COMPETITIVO
// ==========================================
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'connected', service: 'wr-esports-hub-api' });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'disconnected', message: (err as Error).message });
  }
});

app.get('/api/vod/asian-feed', async (req, res) => {
  const refresh = req.query.refresh === 'true';
  const now = Date.now();

  if (!refresh && cachedVideos.length > 0 && now - lastFetchTime < 10 * 60 * 1000) {
    return res.json({
      channelName: cachedVideos[0].channelName,
      source: 'live-cache',
      videos: cachedVideos,
    });
  }

  try {
    const channelId = await resolveChannelId(DEFAULT_CHANNEL_SEED_URL);
    if (!channelId) throw new Error('No se pudo resolver el channelId');

    const rssRes = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`
    );
    if (!rssRes.ok) throw new Error(`RSS status ${rssRes.status}`);

    const xml = await rssRes.text();
    const parsed = parseYouTubeRss(xml);

    if (parsed.length > 0) {
      cachedVideos = parsed;
      lastFetchTime = now;
      return res.json({
        channelName: parsed[0].channelName,
        source: 'youtube-rss',
        videos: parsed,
      });
    }
  } catch (err) {
    console.warn('[VOD Feed] Usando respaldo local:', (err as Error).message);
  }

  return res.json({
    channelName: 'Wild Rift Outplay - WRE VODs & Highlights',
    source: 'fallback',
    videos: FALLBACK_ASIAN_VODS,
  });
});

app.get('/api/meta/asian-tiers', async (req, res) => {
  const refresh = req.query.refresh === 'true';
  const now = Date.now();

  if (!refresh && cachedMeta && now - lastMetaFetch < 30 * 60 * 1000) {
    return res.json({
      source: cachedMetaSource,
      updatedAt: new Date(lastMetaFetch).toISOString().slice(0, 10),
      tiers: cachedMeta,
    });
  }

  try {
    const [heroListRes, rankRes] = await Promise.all([
      fetch('https://game.gtimg.cn/images/lgamem/act/lrlib/js/heroList/hero_list.js'),
      fetch('https://mlol.qt.qq.com/go/lgame_battle_info/hero_rank_list_v2'),
    ]);

    if (!heroListRes.ok || !rankRes.ok) {
      throw new Error('API oficial CN no disponible');
    }

    const heroListJson: any = await heroListRes.json();
    const rankJson: any = await rankRes.json();

    const idToEng = new Map<string, string>();
    const heroMap = heroListJson?.heroList || {};
    Object.keys(heroMap).forEach((hid) => {
      const h = heroMap[hid];
      if (h?.alias) {
        idToEng.set(String(hid), normalizeChampKey(String(h.alias)));
      }
    });

    const tierBucket = rankJson?.data?.['4'] || rankJson?.data?.['3'] || rankJson?.data?.['2'];
    const liveTiers: Record<string, MetaTierEntry> = {};

    if (tierBucket && typeof tierBucket === 'object') {
      Object.values(tierBucket).forEach((laneList: any) => {
        if (!Array.isArray(laneList)) return;
        laneList.forEach((row: any) => {
          const engKey = idToEng.get(String(row.hero_id));
          if (!engKey) return;

          const wr = Number((Number(row.win_rate_percent || 0) * 100).toFixed(1));
          const pr = Number((Number(row.appear_rate_percent || 0) * 100).toFixed(1));
          const br = Number((Number(row.forbid_rate_percent || 0) * 100).toFixed(1));

          const score = wr + pr * 0.25 + br * 0.35;
          let tier: 'S+' | 'S' | 'A' | 'B' = 'B';
          if (score >= 62 || br >= 25) tier = 'S+';
          else if (score >= 56.5) tier = 'S';
          else if (score >= 52.5) tier = 'A';

          const prev = liveTiers[engKey];
          const rankOrder = { 'S+': 4, S: 3, A: 2, B: 1 };
          if (!prev || rankOrder[tier] > rankOrder[prev.tier]) {
            liveTiers[engKey] = { tier, winRate: wr, pickRate: pr, banRate: br };
          }
        });
      });
    }

    if (Object.keys(liveTiers).length > 30) {
      cachedMeta = liveTiers;
      cachedMetaSource = 'Wild Rift CN Oficial (Sovereign+)';
      lastMetaFetch = now;
      return res.json({
        source: cachedMetaSource,
        updatedAt: new Date(now).toISOString().slice(0, 10),
        tiers: liveTiers,
      });
    }
  } catch (err) {
    console.warn('[Asian Meta] Usando respaldo Pro Meta:', (err as Error).message);
  }

  const normalizedFallback: Record<string, MetaTierEntry> = {};
  Object.entries(FALLBACK_ASIAN_META).forEach(([k, v]) => {
    normalizedFallback[normalizeChampKey(k)] = v;
  });

  cachedMeta = normalizedFallback;
  cachedMetaSource = 'Meta Competitivo Asia (WSL / SMASH)';
  lastMetaFetch = now;

  return res.json({
    source: cachedMetaSource,
    updatedAt: new Date(now).toISOString().slice(0, 10),
    tiers: normalizedFallback,
  });
});

// ==========================================
// RUTAS CRUD SUPABASE (PLAYBOOK / PIZARRA)
// ==========================================
app.get('/api/plays', async (_req, res) => {
  try {
    const plays = await prisma.savedPlay.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(plays);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/plays', async (req, res) => {
  try {
    const { name, category, updatedAt, keyframes } = req.body;
    const play = await prisma.savedPlay.create({
      data: {
        name,
        category,
        updatedAt: updatedAt || new Date().toISOString().slice(0, 10),
        keyframes: keyframes ?? [],
      },
    });
    res.status(201).json(play);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/plays/:id', async (req, res) => {
  try {
    const { name, category, updatedAt, keyframes } = req.body;
    const play = await prisma.savedPlay.update({
      where: { id: req.params.id },
      data: {
        name,
        category,
        updatedAt: updatedAt || new Date().toISOString().slice(0, 10),
        keyframes: keyframes ?? [],
      },
    });
    res.json(play);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/plays/:id', async (req, res) => {
  try {
    await prisma.savedPlay.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// RUTAS CRUD SUPABASE (SCRIMS)
// ==========================================
app.get('/api/scrims', async (_req, res) => {
  try {
    const scrims = await prisma.scrimMatch.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(scrims);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/scrims', async (req, res) => {
  try {
    const data = req.body;
    const scrim = await prisma.scrimMatch.create({
      data: {
        date: data.date,
        opponent: data.opponent,
        side: data.side,
        result: data.result,
        durationMins: Number(data.durationMins) || 18,
        patch: data.patch || '6.0',
        kills: Number(data.kills) || 0,
        deaths: Number(data.deaths) || 0,
        goldDiff8m: Number(data.goldDiff8m) || 0,
        firstBlood: Boolean(data.firstBlood),
        firstDragon: Boolean(data.firstDragon),
        firstHerald: Boolean(data.firstHerald),
        barons: Number(data.barons) || 0,
        ourComp: data.ourComp ?? [],
        enemyComp: data.enemyComp ?? [],
        mvp: data.mvp || '',
        focusGoal: data.focusGoal || '',
        notes: data.notes || '',
      },
    });
    res.status(201).json(scrim);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/scrims/:id', async (req, res) => {
  try {
    const data = req.body;
    const scrim = await prisma.scrimMatch.update({
      where: { id: req.params.id },
      data: {
        date: data.date,
        opponent: data.opponent,
        side: data.side,
        result: data.result,
        durationMins: Number(data.durationMins) || 18,
        patch: data.patch || '6.0',
        kills: Number(data.kills) || 0,
        deaths: Number(data.deaths) || 0,
        goldDiff8m: Number(data.goldDiff8m) || 0,
        firstBlood: Boolean(data.firstBlood),
        firstDragon: Boolean(data.firstDragon),
        firstHerald: Boolean(data.firstHerald),
        barons: Number(data.barons) || 0,
        ourComp: data.ourComp ?? [],
        enemyComp: data.enemyComp ?? [],
        mvp: data.mvp || '',
        focusGoal: data.focusGoal || '',
        notes: data.notes || '',
      },
    });
    res.json(scrim);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/scrims/:id', async (req, res) => {
  try {
    await prisma.scrimMatch.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// RUTAS CRUD SUPABASE (SCOUTING RIVALES)
// ==========================================
app.get('/api/scouting', async (_req, res) => {
  try {
    const profiles = await prisma.scoutingProfile.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(profiles);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/scouting', async (req, res) => {
  try {
    const data = req.body;
    const profile = await prisma.scoutingProfile.create({
      data: {
        teamName: data.teamName,
        regionOrTier: data.regionOrTier || 'Competitivo',
        threatLevel: data.threatLevel || 'Media',
        playstyle: data.playstyle || 'Teamfight',
        tendency: data.tendency || '',
        priorityPicks: data.priorityPicks ?? [],
        priorityBans: data.priorityBans ?? [],
        weakness: data.weakness || '',
        notes: data.notes || '',
      },
    });
    res.status(201).json(profile);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/scouting/:id', async (req, res) => {
  try {
    const data = req.body;
    const profile = await prisma.scoutingProfile.update({
      where: { id: req.params.id },
      data: {
        teamName: data.teamName,
        regionOrTier: data.regionOrTier || 'Competitivo',
        threatLevel: data.threatLevel || 'Media',
        playstyle: data.playstyle || 'Teamfight',
        tendency: data.tendency || '',
        priorityPicks: data.priorityPicks ?? [],
        priorityBans: data.priorityBans ?? [],
        weakness: data.weakness || '',
        notes: data.notes || '',
      },
    });
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/scouting/:id', async (req, res) => {
  try {
    await prisma.scoutingProfile.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// RUTAS CRUD SUPABASE (PLANTILLA & POOL)
// ==========================================
app.get('/api/roster', async (_req, res) => {
  try {
    const players = await prisma.rosterPlayer.findMany({ orderBy: { createdAt: 'asc' } });
    res.json(players);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/roster', async (req, res) => {
  try {
    const data = req.body;
    const player = await prisma.rosterPlayer.create({
      data: {
        ign: data.ign,
        role: data.role,
        status: data.status || 'Titular',
        rank: data.rank || 'Sovereign',
        notes: data.notes || '',
        pool: data.pool ?? [],
      },
    });
    res.status(201).json(player);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/roster/:id', async (req, res) => {
  try {
    const data = req.body;
    const player = await prisma.rosterPlayer.update({
      where: { id: req.params.id },
      data: {
        ign: data.ign,
        role: data.role,
        status: data.status,
        rank: data.rank,
        notes: data.notes,
        pool: data.pool,
      },
    });
    res.json(player);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/roster/:id', async (req, res) => {
  try {
    await prisma.rosterPlayer.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// RUTAS CRUD SUPABASE (VODS, STREAMS GUARDADOS Y MARCADORES)
// ==========================================
app.get('/api/vods', async (_req, res) => {
  try {
    const items = await prisma.vodNote.findMany({
      where: {
        NOT: {
          videoId: {
            in: [
              AUTH_CODE_KEY,
              AUTH_SESSION_KEY,
              SCHEDULE_STORAGE_KEY,
              BRANDING_STORAGE_KEY,
              CHANNELS_STORAGE_KEY,
            ],
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/vods', async (req, res) => {
  try {
    const { videoId, time, tag, text } = req.body;
    const created = await prisma.vodNote.create({
      data: {
        videoId: String(videoId || 'general'),
        time: Number(time) || 0,
        tag: tag || 'Macro',
        text: String(text || ''),
      },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/vods/:id', async (req, res) => {
  try {
    const { videoId, time, tag, text } = req.body;
    const updated = await prisma.vodNote.update({
      where: { id: req.params.id },
      data: {
        ...(videoId !== undefined ? { videoId: String(videoId) } : {}),
        ...(time !== undefined ? { time: Number(time) || 0 } : {}),
        ...(tag !== undefined ? { tag: String(tag) } : {}),
        ...(text !== undefined ? { text: String(text) } : {}),
      },
    });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/vods/:id', async (req, res) => {
  try {
    await prisma.vodNote.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/vod-notes/:videoId', async (req, res) => {
  try {
    const notes = await prisma.vodNote.findMany({
      where: { videoId: req.params.videoId },
      orderBy: { time: 'asc' },
    });
    res.json(notes);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/vod-notes', async (req, res) => {
  try {
    const { videoId, time, tag, text } = req.body;
    const note = await prisma.vodNote.create({
      data: {
        videoId,
        time: Number(time) || 0,
        tag: tag || 'Macro',
        text,
      },
    });
    res.status(201).json(note);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/vod-notes/:id', async (req, res) => {
  try {
    await prisma.vodNote.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// SOCKET.IO (TIEMPO REAL + PRESENCIA REALISTA)
// ==========================================
const connectedUsers = new Map<string, OnlineUser>();

const getUniqueOnlineUsers = (): OnlineUser[] => {
  const byName = new Map<string, OnlineUser>();
  for (const user of connectedUsers.values()) {
    const key = user.name.trim().toLowerCase();
    byName.set(key, user);
  }
  return Array.from(byName.values());
};

const broadcastPresence = () => {
  const users = getUniqueOnlineUsers();
  const count = users.length;
  io.emit('presence:count', count);
  io.emit('presence:list', { count, users });
};

io.on('connection', (socket) => {
  console.log(`[Socket] Usuario conectado: ${socket.id}`);

  socket.on('presence:identify', (payload: Partial<OnlineUser>) => {
    const name = String(payload?.name || 'Miembro').trim() || 'Miembro';
    const isAdmin = Boolean(payload?.isAdmin);
    const module = String(payload?.module || 'Pizarra Táctica').trim();
    connectedUsers.set(socket.id, { name, isAdmin, module });
    broadcastPresence();
  });

  socket.on('presence:ping', () => {
    const users = getUniqueOnlineUsers();
    socket.emit('presence:count', users.length);
    socket.emit('presence:list', { count: users.length, users });
  });

  socket.on('room:join', (roomId: string) => {
    socket.join(roomId);
    console.log(`[Socket] ${socket.id} entró a la sala ${roomId}`);
  });

  socket.on('board:update', ({ roomId, state }) => {
    socket.to(roomId).emit('board:sync', state);
  });

  socket.on('draft:update', ({ roomId, state }) => {
    socket.to(roomId).emit('draft:sync', state);
  });

  socket.on('vod:update', ({ roomId, payload }) => {
    socket.to(roomId).emit('vod:sync', payload);
  });

  socket.on('disconnect', () => {
    console.log(`[Socket] Usuario desconectado: ${socket.id}`);
    connectedUsers.delete(socket.id);
    broadcastPresence();
  });
});

const PORT = process.env.PORT || 4000;

server.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});