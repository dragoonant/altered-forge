#!/usr/bin/env node
/**
 * ElevenLabs Native REST Audio Generator & BS.1770 Loudness Leveller for Altered Forge (M6)
 * Uses native fetch() to avoid Windows SDK barrel open errors (gundam-forge lesson).
 * Marks output "not verified by ear" until owner listens on sounds.html (Rule 9).
 */
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

dns.setDefaultResultOrder('ipv4first');

const envPath = path.resolve('.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const API_KEY = process.env.ELEVENLABS_API_KEY;
if (!API_KEY) {
  console.error('Missing ELEVENLABS_API_KEY in .env');
  process.exit(1);
}

const RAW_DIR = path.resolve('audio/raw-elevenlabs');
const OUT_SFX = path.resolve('public/audio/sfx');
const OUT_MUSIC = path.resolve('public/audio/music');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(OUT_SFX, { recursive: true });
fs.mkdirSync(OUT_MUSIC, { recursive: true });

const SFX_SPEC = [
  { id: 'play_card', takes: 3, seconds: 1.0, prompt: 'Crisp sleeved tabletop card snapping onto a warm wooden and leather explorer map table, tactile card slap foley, close microphone, full volume' },
  { id: 'draw', takes: 3, seconds: 0.8, prompt: 'Quick crisp friction slide of a single sleeved playing card gliding off a parchment deck, clean tabletop foley, full volume' },
  { id: 'mana', takes: 2, seconds: 1.1, prompt: 'Luminous crystalline mana orb chiming gently as it activates on a brass astrolabe, warm magical glass resonance, full volume' },
  { id: 'boost', takes: 3, seconds: 1.1, prompt: 'Warm uplifting magical chime and bright brass sparkle burst for a character power-up buff, clean fantasy game SFX, full volume' },
  { id: 'status', takes: 2, seconds: 1.1, prompt: 'Ethereal shimmering wind-chime and soft arcane lock pulse for applying a fantasy card status effect, full volume' },
  { id: 'token', takes: 2, seconds: 1.2, prompt: 'Light spirited clockwork-and-chime summon pop as a companion creature appears on a fantasy map board, full volume' },
  { id: 'sabotage', takes: 2, seconds: 1.2, prompt: 'Sharp dramatic parchment tear and metallic snap disruption impact for discarding an opponent reserve card, full volume' },
  { id: 'resupply', takes: 2, seconds: 1.0, prompt: 'Brisk leather satchel clasp and swift card deal swoop placing a supply card into a staging tray, full volume' },
  { id: 'dice', takes: 2, seconds: 1.2, prompt: 'Single wooden-and-brass polyhedral die tumbling briskly across a leather game mat and settling cleanly, close microphone, full volume' },
  { id: 'advance', takes: 2, seconds: 1.6, prompt: 'Triumphant brass expedition horn flourish with wooden compass marker sliding boldly forward on a map table, full volume' },
  { id: 'tumult', takes: 2, seconds: 1.8, prompt: 'Mystical shimmering aurora wind sweep and resonant crystalline chord uncovering a hidden magical region, full volume' },
  { id: 'hero', takes: 2, seconds: 1.3, prompt: 'Heroic golden brass medallion chime with crisp arcane flourish activating a leader ability, full volume' },
  { id: 'support', takes: 2, seconds: 1.0, prompt: 'Quick bright harp pluck and parchment flip activating a reserve support quick action, full volume' },
  { id: 'pass', takes: 2, seconds: 0.8, prompt: 'Gentle mechanical brass sundial click settling softly to pass a turn, clean tabletop UI sound, full volume' },
];

const MUSIC_SPEC = [
  { id: 'title', durationSec: 34, prompt: 'Warm sweeping European fantasy adventure orchestral overture, sunlit acoustic harp, lush strings, Celtic-inspired flute and warm French horn melody, wonder of exploration across uncharted realms, seamless looping instrumental, no vocals' },
  { id: 'battle', durationSec: 36, prompt: 'Spirited upbeat fantasy tabletop expedition soundtrack, bouncy pizzicato strings, lively acoustic guitar, adventurous woodwinds, crisp frame drum groove, bright European storybook energy, seamless looping instrumental, no vocals' },
  { id: 'tense', durationSec: 36, prompt: 'Dramatic high-stakes fantasy race-to-convergence orchestral music, urgent rhythmic strings ostinato, soaring brass chords, shimmering celesta aurora tension, thrilling final turns, seamless looping instrumental, no vocals' },
  { id: 'victory', durationSec: 15, prompt: 'Joyful triumphant European fantasy orchestral victory fanfare, soaring brass, sparkling harp arpeggio, warm celebratory full orchestra finale chord, instrumental, no vocals' },
  { id: 'defeat', durationSec: 15, prompt: 'Gentle reflective fantasy sunset farewell cue, warm solo cello and soft acoustic harp resolving peacefully, instrumental, no vocals' },
];

function measureAudio(filePath) {
  const res = spawnSync('ffmpeg', ['-hide_banner', '-i', filePath, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const text = `${res.stdout || ''}\n${res.stderr || ''}`;
  const iMatch = [...text.matchAll(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g)].at(-1);
  const pMatch = [...text.matchAll(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/g)].at(-1);
  return {
    lufs: iMatch ? Number(iMatch[1]) : -70,
    peakDb: pMatch ? Number(pMatch[1]) : -70,
  };
}

function levelAudio(inFile, outMp3, kind) {
  const raw = measureAudio(inFile);
  if (raw.lufs < -42 || raw.peakDb < -25) return { ...raw, tooQuiet: true, outLufs: raw.lufs };
  const filter =
    kind === 'sfx'
      ? 'aresample=48000,pan=mono|c0=0.5*c0+0.5*c1,silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-18:TP=-1.5:LRA=9,alimiter=limit=0.95:level=false'
      : 'aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=9,alimiter=limit=0.95:level=false';
  const tmpOut = `${outMp3}.tmp.mp3`;
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', inFile, '-af', filter, '-c:a', 'libmp3lame', '-b:a', kind === 'sfx' ? '96k' : '128k', tmpOut], { stdio: 'inherit' });
  fs.renameSync(tmpOut, outMp3);
  return { ...raw, outLufs: measureAudio(outMp3).lufs, tooQuiet: false };
}

async function fetchSfx(text, duration_seconds, prompt_influence) {
  const res = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
    method: 'POST',
    headers: { 'xi-api-key': API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, duration_seconds, prompt_influence }),
  });
  if (!res.ok) throw new Error(`SFX HTTP ${res.status}: ${await res.text()}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fetchMusic(prompt, durationSec) {
  const res = await fetch('https://api.elevenlabs.io/v1/music', {
    method: 'POST',
    headers: { 'xi-api-key': API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      music_length_ms: durationSec * 1000,
      force_instrumental: true,
    }),
  });
  if (!res.ok) throw new Error(`Music HTTP ${res.status}: ${await res.text()}`);
  return Buffer.from(await res.arrayBuffer());
}

function sha8(p) {
  return crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}

function wireManifest() {
  const sfx = {};
  for (const s of SFX_SPEC) {
    const arr = [];
    for (let t = 1; t <= s.takes; t++) {
      const p = path.join(OUT_SFX, `${s.id}-${t}.mp3`);
      if (fs.existsSync(p) && fs.statSync(p).size > 512) {
        arr.push(`./audio/sfx/${s.id}-${t}.mp3?v=${sha8(p)}`);
      }
    }
    sfx[s.id] = arr;
  }
  const music = {};
  for (const m of MUSIC_SPEC) {
    const p = path.join(OUT_MUSIC, `${m.id}.mp3`);
    if (fs.existsSync(p) && fs.statSync(p).size > 2048) {
      music[m.id] = `./audio/music/${m.id}.mp3?v=${sha8(p)}`;
    }
  }
  const audioTsPath = path.resolve('src/audio/audio.ts');
  const src = fs.readFileSync(audioTsPath, 'utf8');
  const replaced = src.replace(
    /export const AUDIO_MANIFEST: AudioManifest = \{[\s\S]*?\n\};/,
    `export const AUDIO_MANIFEST: AudioManifest = ${JSON.stringify({ sfx, music }, null, 2)};`
  );
  fs.writeFileSync(audioTsPath, replaced, 'utf8');
  console.log(`Wired ${Object.values(sfx).reduce((a, b) => a + b.length, 0)} SFX takes + ${Object.keys(music).length} music tracks into src/audio/audio.ts (not verified by ear).`);
}

async function main() {
  for (const s of SFX_SPEC) {
    for (let t = 1; t <= s.takes; t++) {
      const outPath = path.join(OUT_SFX, `${s.id}-${t}.mp3`);
      const rawPath = path.join(RAW_DIR, `${s.id}-${t}.mp3`);
      if (fs.existsSync(outPath) && fs.statSync(outPath).size > 512) continue;
      let buf = await fetchSfx(s.prompt, s.seconds, 0.45 + (t - 1) * 0.08);
      fs.writeFileSync(rawPath, buf);
      let m = levelAudio(rawPath, outPath, 'sfx');
      if (m.tooQuiet) {
        buf = await fetchSfx(`${s.prompt}, loud punchy transient, close microphone`, s.seconds, 0.55);
        fs.writeFileSync(rawPath, buf);
        m = levelAudio(rawPath, outPath, 'sfx');
      }
      console.log(`[SFX] ${s.id}-${t} -> ${m.outLufs.toFixed(1)} LUFS`);
    }
  }

  for (const ms of MUSIC_SPEC) {
    const outPath = path.join(OUT_MUSIC, `${ms.id}.mp3`);
    const rawPath = path.join(RAW_DIR, `${ms.id}.mp3`);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 2048) continue;
    const buf = await fetchMusic(ms.prompt, ms.durationSec);
    fs.writeFileSync(rawPath, buf);
    const m = levelAudio(rawPath, outPath, 'music');
    console.log(`[MUSIC] ${ms.id} -> ${m.outLufs.toFixed(1)} LUFS`);
  }

  wireManifest();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
