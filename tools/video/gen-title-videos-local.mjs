#!/usr/bin/env node
/**
 * Local Video Studio (HunyuanVideo 1.5) Title-Screen Expedition Video Generator for Altered Forge.
 * Encodes muted fast-start 720p 24fps H.264 MP4s into public/video/expedition-1..3.mp4
 * and wires src/client/titleVideos.ts with content-hashed URLs.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const VIDEO_URL = process.env.VIDEO_URL || 'http://127.0.0.1:7870';
const RAW_DIR = path.resolve('video/raw-local');
const OUT_DIR = path.resolve('public/video');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const force = process.argv.includes('--force');

const VIDEO_SPECS = [
  {
    id: 'expedition-1',
    label: 'Tumult Horizon Expedition',
    seed: 8101042,
    prompt:
      'Lush painterly modern European storybook fantasy animation, crisp ink linework and rich gouache lighting. Wide sweeping aerial shot across a sunlit red-rock canyon waterfall and emerald valley split across the middle by a luminous rippling iridescent teal-and-violet aurora mist ribbon. A gleaming brass clockwork airship skiff and winged explorers glide steadily forward through golden clouds and drifting prism sparks. Smooth cinematic camera pan, vibrant sunlight, completely wordless and untitled.',
  },
  {
    id: 'expedition-2',
    label: 'Moonlit Whispering Canopy',
    seed: 8202088,
    prompt:
      'Lush painterly modern European storybook fantasy animation, expressive ink linework and luminous watercolor shading. Tranquil moonlit ancient emerald forest riverbend veiled in soft silver mist as a majestic glowing white antlered spirit stag steps calmly across shallow reflective water. Dozens of shimmering turquoise celestial moths and warm golden fireflies spiral gently upward through cathedral shafts of moonlight. Slow graceful tracking shot, completely wordless and untitled.',
  },
  {
    id: 'expedition-3',
    label: 'Bastions Beyond the Gates',
    seed: 8303115,
    prompt:
      'Lush painterly modern European storybook fantasy animation, rich graphic novel shading and dramatic golden-hour lighting. Sweeping high-altitude panorama above snow-capped alpine peaks where a colossal white-and-cobalt armored sky-frigate cruises steadily across crimson sunrise clouds while tiny escort gliders bank gracefully toward a distant floating ring-city hung with warm glowing festival lanterns. Smooth aerial dolly shot, completely wordless and untitled.',
  },
];

function transcodeWebMp4(inFile, outFile) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      inFile,
      '-an',
      '-vf',
      'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '24',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outFile,
    ],
    { stdio: 'inherit' }
  );
  return fs.statSync(outFile).size;
}

function updateManifest() {
  const entries = [];
  for (const spec of VIDEO_SPECS) {
    const outPath = path.join(OUT_DIR, `${spec.id}.mp4`);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 16384) {
      const hash = crypto.createHash('sha1').update(fs.readFileSync(outPath)).digest('hex').slice(0, 8);
      entries.push({
        id: spec.id,
        label: spec.label,
        src: `./video/${spec.id}.mp4?v=${hash}`,
      });
    }
  }
  const manifestPath = path.resolve('src/client/titleVideos.ts');
  const content = `// Altered Forge — Title Screen Expedition Video Loops (auto-wired with content hashes)
export interface TitleVideoSpec {
  id: string;
  label: string;
  src: string;
}

export const TITLE_VIDEOS: TitleVideoSpec[] = ${JSON.stringify(entries, null, 2)};
`;
  fs.writeFileSync(manifestPath, content, 'utf8');
  console.log(`Updated src/client/titleVideos.ts (${entries.length} expedition videos wired).`);
}

async function pickBestModel() {
  const r = await fetch(`${VIDEO_URL}/api/status`);
  if (!r.ok) throw new Error(`Video Studio status HTTP ${r.status}`);
  const st = await r.json();
  const models = st.models || {};
  if (models.hunyuan?.installed?.t2v) {
    return { model: 'hunyuan', preset: 'draft', seconds: 5, upscale: false };
  }
  if (models.wan14b?.installed?.t2v) {
    return { model: 'wan14b', preset: 'draft', seconds: 5, upscale: false };
  }
  if (models.wan5b?.installed?.t2v) {
    return { model: 'wan5b', preset: 'draft', seconds: 5, upscale: false };
  }
  throw new Error(`No T2V video weights installed in Video Studio: ${JSON.stringify(models)}`);
}

async function generateOne(spec, cfg) {
  const rawOut = path.join(RAW_DIR, `${spec.id}.mp4`);
  const webOut = path.join(OUT_DIR, `${spec.id}.mp4`);
  if (!force && fs.existsSync(rawOut) && fs.statSync(rawOut).size > 50_000) {
    const sz = transcodeWebMp4(rawOut, webOut);
    console.log(`[cached] ${spec.id}.mp4 (${(sz / 1024 / 1024).toFixed(2)} MB)`);
    return;
  }

  console.log(`[start] ${spec.id} (${spec.label}) via ${cfg.model}/${cfg.preset} ${cfg.seconds}s...`);
  const t0 = Date.now();
  const res = await fetch(`${VIDEO_URL}/api/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cfg.model,
      mode: 't2v',
      preset: cfg.preset,
      aspect: '16:9',
      seconds: cfg.seconds,
      upscale: cfg.upscale,
      seed: spec.seed,
      prompt: spec.prompt,
    }),
  });
  if (!res.ok) throw new Error(`POST /api/jobs HTTP ${res.status}: ${await res.text()}`);
  const job = await res.json();

  const deadline = Date.now() + 900_000;
  let lastPhase = '';
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3000));
    const stRes = await fetch(`${VIDEO_URL}/api/jobs/${job.id}`);
    const st = await stRes.json();
    if (st.phase && st.phase !== lastPhase) {
      lastPhase = st.phase;
      console.log(`  [${spec.id}] ${st.phase} (${Math.round((st.progress || 0) * 100)}%)`);
    }
    if (st.status === 'done' && st.video) {
      const vr = await fetch(`${VIDEO_URL}/files/${job.id}/${st.video}`);
      if (!vr.ok) throw new Error(`Fetch video failed HTTP ${vr.status}`);
      fs.writeFileSync(rawOut, Buffer.from(await vr.arrayBuffer()));
      const sz = transcodeWebMp4(rawOut, webOut);
      console.log(`[done] ${spec.id}.mp4 in ${((Date.now() - t0) / 1000).toFixed(1)}s (${(sz / 1024 / 1024).toFixed(2)} MB)`);
      return;
    }
    if (st.status === 'failed' || st.status === 'cancelled') {
      throw new Error(`Video job ${job.id} ${st.status}: ${st.error || JSON.stringify(st.log?.slice(-5))}`);
    }
  }
  throw new Error(`Video job ${job.id} timed out`);
}

async function main() {
  const cfg = await pickBestModel();
  console.log(`Video Studio ready: using ${JSON.stringify(cfg)}`);
  for (const spec of VIDEO_SPECS) {
    await generateOne(spec, cfg);
  }
  updateManifest();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
