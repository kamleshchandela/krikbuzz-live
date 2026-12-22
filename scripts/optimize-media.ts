import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import sharp from 'sharp';

const execFileAsync = promisify(execFile);

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = path.join(ROOT_DIR, 'scripts/.cache');
const OUT_DIR = path.join(ROOT_DIR, 'apps/web/public/media');

async function optimizeImage(
  inputPath: string,
  baseName: string,
  widths: number[],
  quality = { webp: 75, avif: 52, jpg: 76 },
): Promise<void> {
  for (const width of widths) {
    const suffix = widths.length > 1 ? `-${width}` : '';
    const pipe = sharp(inputPath).resize({ width, withoutEnlargement: true });

    await pipe
      .clone()
      .webp({ quality: quality.webp })
      .toFile(path.join(OUT_DIR, `${baseName}${suffix}.webp`));
    await pipe
      .clone()
      .avif({ quality: quality.avif })
      .toFile(path.join(OUT_DIR, `${baseName}${suffix}.avif`));
    await pipe
      .clone()
      .jpeg({ quality: quality.jpg, mozjpeg: true })
      .toFile(path.join(OUT_DIR, `${baseName}${suffix}.jpg`));
  }
}

async function main(): Promise<void> {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static binary path not found');
  }
  await fs.mkdir(OUT_DIR, { recursive: true });

  // Remove legacy unoptimized or off-spec assets if present
  for (const oldFile of [
    'batter-action.webp',
    'cricketer-portrait.webp',
    'cricket-ball.webp',
    'stadium-night.webp',
  ]) {
    await fs.rm(path.join(OUT_DIR, oldFile), { force: true });
  }

  // 1. Stadium loop video: 720p, <= 1.5 MB, 7s muted MP4 + WebM
  const rawVideo = path.join(RAW_DIR, 'hero-stadium-raw.mp4');
  const outMp4 = path.join(OUT_DIR, 'hero-stadium.mp4');
  const outWebm = path.join(OUT_DIR, 'hero-stadium.webm');

  await execFileAsync(ffmpegPath, [
    '-y',
    '-i',
    rawVideo,
    '-an',
    '-t',
    '7',
    '-vf',
    'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2',
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '30',
    '-maxrate',
    '1400k',
    '-bufsize',
    '2800k',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    outMp4,
  ]);

  await execFileAsync(ffmpegPath, [
    '-y',
    '-i',
    rawVideo,
    '-an',
    '-t',
    '7',
    '-vf',
    'scale=1280:720:force_original_aspect_ratio=decrease',
    '-c:v',
    'libvpx-vp9',
    '-crf',
    '36',
    '-b:v',
    '900k',
    '-deadline',
    'good',
    '-cpu-used',
    '4',
    outWebm,
  ]);

  // Extract poster frame and optimize to <= 80 KB (AVIF + WebP + JPEG)
  const rawPoster = path.join(RAW_DIR, 'hero-poster-raw.png');
  await execFileAsync(ffmpegPath, [
    '-y',
    '-ss',
    '00:00:01',
    '-i',
    outMp4,
    '-frames:v',
    '1',
    rawPoster,
  ]);
  await optimizeImage(rawPoster, 'hero-stadium-poster', [960], { webp: 68, avif: 48, jpg: 70 });

  // 2. Optimize photography (AVIF, WebP, JPEG + responsive sizes)
  await optimizeImage(path.join(RAW_DIR, 'stadium-floodlights.jpg'), 'stadium-floodlights', [
    800,
    1200,
  ]);
  await optimizeImage(path.join(RAW_DIR, 'cricket-ball-grass.jpg'), 'cricket-ball-grass', [560], {
    webp: 62,
    avif: 45,
    jpg: 66,
  });
  await optimizeImage(path.join(RAW_DIR, 'cricket-ball-hand.jpg'), 'cricket-ball-hand', [800]);
  await optimizeImage(path.join(RAW_DIR, 'cricket-ground.jpg'), 'cricket-ground', [800]);

  // 3. Social preview image 1200x630 (<= 200 KB) from clean unbranded stadium frame
  await sharp(rawPoster)
    .resize(1200, 630, { fit: 'cover', position: 'center' })
    .jpeg({ quality: 80, mozjpeg: true })
    .toFile(path.join(OUT_DIR, 'og-preview.jpg'));

  const files = (await fs.readdir(OUT_DIR)).sort();
  for (const file of files) {
    const st = await fs.stat(path.join(OUT_DIR, file));
    console.log(`${file}: ${Math.round(st.size / 1024)} KB`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
