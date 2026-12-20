// CLOUD FARMER entrypoint: hands the static game in game/ plus its four
// screenshots to the grader, writing dossier.json with the kit's vendored
// buildDossier so the judge's summary matches byte for byte.
// Run locally:  node serve.ts        (play at http://localhost:8080)
// Grader form:  MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Caps mirror the sealed scorer: dossier text 160 KiB, at most 4
// screenshots of 256 KiB, game/ at most 993 entries and 48 MiB.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  process.exitCode = 1;
}

// Design notes for whoever flies next:
// - The twist is weather you carry: cloud-water is a second fuel. Scooping
//   is safe at a cloud's edge and rich at a boss thunderhead's lightning
//   core, so every sortie is a route-planning decision, not a ring chase.
// - Rain strength falls with altitude and speed, so the fast high pass that
//   feels efficient is the one that wastes the tank; low and slow greens
//   a field in one pass but burns time and invites hail.
// - Fuel, water and hull are three separate clocks. A perfect sortie ends
//   with all three low and the touchdown graded on sink, speed, alignment
//   and centreline — landing is the final exam, not a cutscene.
// - Source is split by job for the dossier outline: config (data),
//   missions, physics (pure, tested), world, render, hud, input, audio,
//   main (state and objectives). test.mjs flies the real physics with a
//   heading-hold autopilot: scoop, rain fields green, land on the strip.
