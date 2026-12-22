import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = path.join(ROOT_DIR, 'scripts/.cache');

interface MediaSource {
  filename: string;
  url: string;
  pexelsPhotoId?: string;
}

const SOURCES: MediaSource[] = [
  {
    filename: 'hero-stadium-raw.mp4',
    url: 'https://assets.mixkit.co/videos/28606/28606-720.mp4',
  },
  {
    filename: 'stadium-floodlights.jpg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/3/31/Sher-e-Bangla_National_Cricket_Stadium_floodlights_%289%29.jpg',
  },
  {
    filename: 'cricket-ball-grass.jpg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/a/a5/Cricket_ball_at_North_Middlesex_Cricket_Club%2C_Crouch_End%2C_London.jpg',
  },
  {
    filename: 'cricket-ball-hand.jpg',
    url: 'https://images.pexels.com/photos/30401064/pexels-photo-30401064.jpeg?auto=compress&cs=tinysrgb&w=1200',
    pexelsPhotoId: '30401064',
  },
  {
    filename: 'cricket-ground.jpg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/0/00/Floodlighted_RPS_International_Cricket_Stadium.jpg',
  },
];

async function resolveDownloadUrl(source: MediaSource): Promise<string> {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (apiKey && source.pexelsPhotoId) {
    const res = await fetch(`https://api.pexels.com/v1/photos/${source.pexelsPhotoId}`, {
      headers: { Authorization: apiKey },
    });
    if (res.ok) {
      const data = (await res.json()) as { src?: { large2x?: string; large?: string } };
      if (data.src?.large2x) return data.src.large2x;
      if (data.src?.large) return data.src.large;
    }
  }
  return source.url;
}

async function main(): Promise<void> {
  await fs.mkdir(RAW_DIR, { recursive: true });

  for (const source of SOURCES) {
    const dest = path.join(RAW_DIR, source.filename);
    const downloadUrl = await resolveDownloadUrl(source);
    const res = await fetch(downloadUrl, {
      headers: { 'User-Agent': 'KrikbuzzLiveMediaFetcher/1.0' },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${downloadUrl}: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(dest, buf);
    console.log(`Fetched ${source.filename} (${Math.round(buf.length / 1024)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
