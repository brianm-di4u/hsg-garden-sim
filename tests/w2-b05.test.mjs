// Wave 2 Batch W2-B05 regression tests: W3-S5-05 (lean G05-P02 asset/manifest hygiene tooling,
// synced SAMPLES.md, theme-color, two-tab storage conflict notice, and audioList/audioRender hooks).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden } from './helpers.mjs';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const tests = [
  {
    name: 'W3-S5-05: pack-art budget/duplicate/aspect rules, check-assets, package.json check/fonts, and synced SAMPLES.md',
    node: true,
    async run(t) {
      const packScript = path.join(GAME_DIR, 'tools', 'pack-art.mjs');
      const checkAssetsScript = path.join(GAME_DIR, 'tools', 'check-assets.mjs');

      // 1) package.json scripts wire check (check-facts + check-assets + check-file-url) and fonts.
      const pkg = JSON.parse(fs.readFileSync(path.join(GAME_DIR, 'package.json'), 'utf8'));
      t.expect(pkg.scripts?.fonts?.includes('build-fonts.mjs'), `package.json wires npm run fonts (${pkg.scripts?.fonts})`);
      t.expect(
        pkg.scripts?.check?.includes('check-facts.mjs')
        && pkg.scripts?.check?.includes('check-assets.mjs')
        && pkg.scripts?.check?.includes('check-file-url.mjs'),
        `package.json wires npm run check (${pkg.scripts?.check})`,
      );

      // 2) SAMPLES.md synced with assets/manifest.json and retains exact CD-WF0-03 wording.
      const samples = fs.readFileSync(path.join(GAME_DIR, 'SAMPLES.md'), 'utf8');
      t.expect(!/225 WebP files/.test(samples), 'SAMPLES.md no longer claims stale 225 WebP files');
      t.expect(/OpenAI Codex CLI/.test(samples) && !/finished by hand/i.test(samples), 'SAMPLES.md preserves CD-WF0-03 provenance wording');

      // 3) check-assets.mjs passes on repo.
      const caRepo = spawnSync(process.execPath, [checkAssetsScript], { encoding: 'utf8' });
      t.equal(caRepo.status, 0, `check-assets.mjs passes on repo (${(caRepo.stdout || caRepo.stderr).trim()})`);
      t.expect(/PASS\s+check-assets/.test(caRepo.stdout), `check-assets prints PASS (${caRepo.stdout.trim()})`);

      // 4) pack-art --verify-only and --strict both pass on the repo: the duplicate bld-grooms.webp (src bld-brides.png) is gone
      //    (CD-WF3-05; grooms is a runtime alias of bld-brides), and the W2-B08 bld-barn passes the width & aspect rules.
      //    The duplicate-src rule itself stays covered by the isolated fixture in 5) below.
      const vRepo = spawnSync(process.execPath, [packScript, '--verify-only'], { encoding: 'utf8' });
      t.equal(vRepo.status, 0, `pack-art --verify-only exits 0 (${(vRepo.stdout || vRepo.stderr).trim()})`);
      const vStrict = spawnSync(process.execPath, [packScript, '--verify-only', '--strict'], { encoding: 'utf8' });
      t.equal(vStrict.status, 0, `pack-art --verify-only --strict exits 0 on the repo (${(vStrict.stdout || vStrict.stderr).trim()})`);
      t.expect(!/duplicate src PNG/.test(vStrict.stderr), 'strict audit finds no duplicate src PNG (bld-grooms.webp removed)');
      t.expect(!/bld-barn width/.test(vStrict.stderr) && !/bld-barn aspect/.test(vStrict.stderr), 'W2-B08 replacement bld-barn passes strict width & aspect rules');

      // 5) Isolated temp checkouts verify each pack-art.mjs and check-assets.mjs rule independently.
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'w2-b05-hygiene-'));
      try {
        fs.mkdirSync(path.join(tmp, 'art-src'), { recursive: true });
        fs.mkdirSync(path.join(tmp, 'assets'), { recursive: true });
        fs.mkdirSync(path.join(tmp, 'src', 'js', 'sim'), { recursive: true });
        fs.mkdirSync(path.join(tmp, 'src', 'js', 'render'), { recursive: true });

        const smallBuf = fs.readFileSync(path.join(GAME_DIR, 'assets', 'rock.webp'));
        fs.writeFileSync(path.join(tmp, 'assets', 'bld-barn.webp'), smallBuf);
        fs.writeFileSync(path.join(tmp, 'assets', 'bld-brides.webp'), smallBuf);
        fs.writeFileSync(path.join(tmp, 'assets', 'chars-trousers.webp'), smallBuf);
        fs.writeFileSync(path.join(tmp, 'src', 'js', 'sim', 'world.js'), `
          const BUILDINGS = [
            ['barn', 'barn', 'MAINTENANCE', 104, 62, 6, 4, 'board'],
            ['brides', 'brides', '', 98, 37, 4, 3, null],
          ];
        `);
        fs.writeFileSync(path.join(tmp, 'src', 'js', 'render', 'painted.js'), `
          export function buildingArt(b) { return { name: 'bld-' + b.id }; }
          const TREE = { oak: { w: 2.3 } };
          const ANIMAL_W = { peacock: 1.6 };
          export const people = () => img('chars-trousers');
        `);
        const writeSamples = (paintedN, charN) => fs.writeFileSync(path.join(tmp, 'SAMPLES.md'), [
          '## Art provenance',
          '| Art | Count | Made with | Record |',
          '|---|---|---|---|',
          `| Painted images in \`assets/\` | ${paintedN} WebP files | test | test |`,
          `| Characters | ${charN} WebP files | test | test |`,
          `| Packing | ${paintedN + charN} WebP files total | test | test |`,
        ].join('\n'));
        writeSamples(2, 1);

        const baseArt = () => ({
          quality: 0.84,
          items: [
            { name: 'bld-barn', src: 'bld-barn.png', w: 640 },
            { name: 'bld-brides', src: 'bld-brides.png', w: 448 },
            { name: 'chars-trousers', src: 'chars-trousers.png', w: 2688, h: 960 },
          ],
        });
        const baseMan = () => ({
          'bld-barn': { file: 'bld-barn.webp', w: 640, h: 480, bytes: smallBuf.length },
          'bld-brides': { file: 'bld-brides.webp', w: 448, h: 449, bytes: smallBuf.length },
          'chars-trousers': { file: 'chars-trousers.webp', w: 2688, h: 960, bytes: smallBuf.length },
        });
        const writePair = (art, man) => {
          fs.writeFileSync(path.join(tmp, 'art-src', 'art.json'), JSON.stringify(art));
          fs.writeFileSync(path.join(tmp, 'assets', 'manifest.json'), JSON.stringify(man));
        };

        // 5a) Compliant fixture passes both pack-art --verify-only --strict and check-assets.
        writePair(baseArt(), baseMan());
        let r = spawnSync(process.execPath, [packScript, '--verify-only', '--strict', '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(r.status, 0, `compliant fixture passes pack-art --strict (${(r.stdout || r.stderr).trim()})`);
        r = spawnSync(process.execPath, [checkAssetsScript, '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(r.status, 0, `compliant fixture passes check-assets (${(r.stdout || r.stderr).trim()})`);

        // 5b) Duplicate src PNG rejected.
        const dupArt = baseArt();
        dupArt.items[1].src = 'bld-barn.png';
        writePair(dupArt, baseMan());
        r = spawnSync(process.execPath, [packScript, '--verify-only', '--strict', '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(r.status, 1, 'pack-art rejects duplicate src PNG');
        t.expect(/duplicate src PNG/.test(r.stderr), `duplicate error message (${r.stderr.trim()})`);

        // 5c) Building width > wTiles * 112 px rejected.
        const wideArt = baseArt();
        wideArt.items[0].w = 1280;
        const wideMan = baseMan();
        wideMan['bld-barn'].w = 1280;
        wideMan['bld-barn'].h = 960;
        writePair(wideArt, wideMan);
        r = spawnSync(process.execPath, [packScript, '--verify-only', '--strict', '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(r.status, 1, 'pack-art rejects building width > wTiles * 112 px');
        t.expect(/exceeds 672px/.test(r.stderr), `width cap message (${r.stderr.trim()})`);

        // 5d) bld-barn aspect < 0.67 rejected.
        const flatMan = baseMan();
        flatMan['bld-barn'].h = 320; // 320/640 = 0.50 < 0.67
        writePair(baseArt(), flatMan);
        r = spawnSync(process.execPath, [packScript, '--verify-only', '--strict', '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(r.status, 1, 'pack-art rejects bld-barn aspect < 0.67');
        t.expect(/bld-barn aspect 0\.500/.test(r.stderr), `aspect error message (${r.stderr.trim()})`);

        // 5e) Total assets/ > 3.1 MB rejected even without --strict.
        const bigBuf = Buffer.alloc(Math.ceil(3.2 * 1024 * 1024), 1);
        fs.writeFileSync(path.join(tmp, 'assets', 'bld-barn.webp'), bigBuf);
        const bigMan = baseMan();
        bigMan['bld-barn'].bytes = bigBuf.length;
        writePair(baseArt(), bigMan);
        r = spawnSync(process.execPath, [packScript, '--verify-only', '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(r.status, 1, 'pack-art rejects total assets/ > 3.1 MB');
        t.expect(/exceeds 3\.10 MB cap/.test(r.stderr), `size cap error message (${r.stderr.trim()})`);
        fs.writeFileSync(path.join(tmp, 'assets', 'bld-barn.webp'), smallBuf);

        // 5f) check-assets rejects unreferenced manifest key.
        fs.writeFileSync(path.join(tmp, 'assets', 'dead-unused.webp'), smallBuf);
        const deadMan = baseMan();
        deadMan['dead-unused'] = { file: 'dead-unused.webp', w: 64, h: 64, bytes: smallBuf.length };
        writeSamples(3, 1);
        writePair(baseArt(), deadMan);
        r = spawnSync(process.execPath, [checkAssetsScript, '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(r.status, 1, 'check-assets rejects unreferenced manifest key');
        t.expect(/unreferenced manifest key.*"dead-unused"/.test(r.stderr), `unreferenced message (${r.stderr.trim()})`);
        fs.unlinkSync(path.join(tmp, 'assets', 'dead-unused.webp'));

        // 5g) check-assets rejects SAMPLES.md count mismatch.
        writePair(baseArt(), baseMan());
        writeSamples(225, 1);
        r = spawnSync(process.execPath, [checkAssetsScript, '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(r.status, 1, 'check-assets rejects mismatched SAMPLES.md count');
        t.expect(/does not match assets\/manifest\.json/.test(r.stderr), `count mismatch message (${r.stderr.trim()})`);
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },
  {
    name: 'W3-S5-05: theme-color meta, two-tab storage conflict prompt (no locking; a toast before W4-B17), and CD-WF4-08 audioList/audioRender hooks',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Owner Decision 2: <meta name="theme-color" content="#1f3326">.
      const themeColor = await t.page.evaluate(() => {
        const m = document.querySelector('meta[name="theme-color"]');
        return m ? m.getAttribute('content') : null;
      });
      t.equal(themeColor, '#1f3326', 'src/index.html ships <meta name="theme-color" content="#1f3326">');

      // 2) Owner Decision 14 (no locking): two-tab window 'storage' conflict notice; since W4-B17 it is the Reload / Overwrite prompt.
      await garden(t, { seed: 9, day: 0, at: 'gate', time: 620 });
      await t.game('act', 'save');
      const beforeToasts = (await t.state()).toasts.length;

      // Unrelated key and stale timestamp must NOT trigger conflict toast.
      await t.page.evaluate(() => {
        window.dispatchEvent(new StorageEvent('storage', { key: 'garvan-settings', newValue: '{}' }));
        window.dispatchEvent(new StorageEvent('storage', { key: 'garvan-save', newValue: JSON.stringify({ v: 2, savedAt: 1, state: {} }) }));
      });
      await t.waitFrames(2);
      t.equal((await t.state()).toasts.length, beforeToasts, 'unrelated key and older savedAt do not emit conflict toast');
      t.equal((await t.state()).modal, null, 'unrelated key and older savedAt do not open the conflict prompt');

      // Newer save from another tab: since W4-B17 (W6-S6-06, farm-sim's pattern) the player is asked at once with the
      // "Saved in another tab" prompt (Reload / Overwrite) where this used to be a one-line toast; it does NOT lock saving.
      await t.page.evaluate(() => {
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'garvan-save',
          newValue: JSON.stringify({ v: 2, savedAt: Date.now() + 60000, state: {} }),
        }));
      });
      await t.waitFrames(2);
      const afterConflict = await t.state();
      t.equal(afterConflict.modal, 'tab', 'two-tab storage event opens the "Saved in another tab" prompt');
      t.equal(afterConflict.saveLocked, false, 'two-tab notice does not lock saves (Owner Decision 14)');
      t.equal(await t.game('act', 'save'), true, 'manual save still succeeds after two-tab notice (the stored save is still this tab’s own)');

      // 3) CD-WF4-08 exact HSAR audioList() / audioRender() offline probe hooks.
      const list = await t.game('audioList');
      t.expect(
        list && !Array.isArray(list) && Array.isArray(list.music) && Array.isArray(list.ambience) && Array.isArray(list.sfx),
        `audioList() returns { music, ambience, sfx } object (got ${JSON.stringify(list)})`,
      );
      t.expect(list.sfx.includes('peacock') && list.sfx.includes('chop') && list.sfx.includes('quest') && list.sfx.length >= 20,
        `audioList().sfx lists active cues (${list.sfx.length})`);

      // Render offline with WAV while live audio is muted to prove independence from live mute.
      const resWav = await t.page.evaluate(async () => {
        window.__gwApp.settings.mute = true;
        window.__FV = { volume: 1.0 };
        const r = await window.__game.audioRender('peacock', 1.2, true);
        delete window.__FV;
        return r;
      });
      t.equal(resWav.seconds, 1.2, 'audioRender honors seconds argument');
      t.expect(typeof resWav.peak === 'number' && resWav.peak > 0 && resWav.peak <= 1, `audioRender returns positive peak (${resWav.peak})`);
      t.expect(typeof resWav.peakDb === 'number' && Number.isFinite(resWav.peakDb), `audioRender returns finite peakDb (${resWav.peakDb})`);
      t.expect(typeof resWav.rmsDb === 'number' && Number.isFinite(resWav.rmsDb), `audioRender returns finite rmsDb (${resWav.rmsDb})`);
      t.expect(typeof resWav.longestSilence === 'number' && resWav.longestSilence >= 0, `audioRender returns longestSilence (${resWav.longestSilence})`);
      t.expect(typeof resWav.stereo === 'number' && resWav.stereo >= 0, `audioRender returns stereo (${resWav.stereo})`);
      t.expect(typeof resWav.wav === 'string' && resWav.wav.startsWith('UklGR'), 'audioRender returns base64 RIFF/WAVE PCM16 WAV when wantWav=true');
      t.expect(resWav.built && Array.isArray(resWav.built.cues) && resWav.built.cues[0] === 'peacock', 'audioRender returns built metadata');

      // Verify window.__FV volume scaling & compound cue syntax & wantWav=false.
      const fvCheck = await t.page.evaluate(async () => {
        window.__FV = { volume: 0.25 };
        const lo = await window.__game.audioRender('chop+quest@0.1', 1.0, false);
        window.__FV = { volume: 1.0 };
        const hi = await window.__game.audioRender('chop+quest@0.1', 1.0, false);
        delete window.__FV;
        let badErr = null;
        try { await window.__game.audioRender('definitely-not-a-cue', 0.5, false); } catch (e) { badErr = String(e.message || e); }
        return { lo, hi, badErr };
      });
      t.equal(fvCheck.lo.wav, null, 'wantWav=false omits wav payload');
      t.expect(fvCheck.hi.peak > fvCheck.lo.peak, `window.__FV scales offline render peak (${fvCheck.lo.peak} -> ${fvCheck.hi.peak})`);
      t.expect(/unknown audio cue/.test(fvCheck.badErr || ''), `unknown cue rejects cleanly (${fvCheck.badErr})`);
    },
  },
];
