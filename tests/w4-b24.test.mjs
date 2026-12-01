// Wave 4 Follow-up Batch W4-B24-hotfix regression tests:
// - Ruling 11 (Decision 178): shared/tools/inline.mjs rejects stray/mid-line export & import keywords and syntax-parses
//   every bundled script before writing index.html.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INLINE = path.join(ROOT, 'shared', 'tools', 'inline.mjs');

function mkFixture(dir, files) {
  fs.mkdirSync(path.join(dir, 'src', 'js'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'index.html'), '<!doctype html><html><body><script type="module" src="js/main.js"></script></body></html>\n');
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, 'src', 'js', rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
}

export const tests = [
  {
    name: 'Ruling 11: inline.mjs rejects mid-line export, stray import, and syntax errors before writing output',
    node: true,
    async run(t) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'w4-b24-inline-'));
      try {
        const runBuild = (sub, files) => {
          const dir = path.join(tmp, sub);
          mkFixture(dir, files);
          const out = path.join(dir, 'index.html');
          const r = spawnSync(process.execPath, [INLINE, dir, '--out', out], { encoding: 'utf8' });
          return { status: r.status, out, exists: fs.existsSync(out), err: (r.stderr || r.stdout || '').trim() };
        };

        // 1) Clean build with valid module exports and property access obj.export / string 'export' succeeds.
        const ok = runBuild('ok', {
          'a.js': 'export const val = 42;\nexport const note = "export import";\nexport const obj = { export: 1 };\nexport const read = () => obj.export;\n',
          'main.js': 'import { val, read } from "./a.js";\nwindow.__v = val + read();\n',
        });
        t.equal(ok.status, 0, `valid module fixture builds cleanly (${ok.err})`);
        t.equal(ok.exists, true, 'valid build writes output file');

        // 2) Mid-line export (the W3-B10 trap) fails the build before writing index.html.
        const midExp = runBuild('mid-export', {
          'a.js': 'const x = 1; export const activeParticleCount = () => x;\n',
          'main.js': 'import { activeParticleCount } from "./a.js";\nwindow.__v = activeParticleCount();\n',
        });
        t.expect(midExp.status !== 0, `mid-line export fails build (exit ${midExp.status})`);
        t.expect(/stray export/i.test(midExp.err), `mid-line export error names stray export (${midExp.err})`);
        t.equal(midExp.exists, false, 'mid-line export fails before writing output file');

        // 3) Mid-line / stray import fails the build before writing index.html.
        const midImp = runBuild('mid-import', {
          'a.js': 'export const v = 1;\n',
          'main.js': 'const x = 1; import { v } from "./a.js";\nwindow.__v = x + v;\n',
        });
        t.expect(midImp.status !== 0, `mid-line import fails build (exit ${midImp.status})`);
        t.expect(/stray import/i.test(midImp.err), `mid-line import error names stray import (${midImp.err})`);
        t.equal(midImp.exists, false, 'mid-line import fails before writing output file');

        // 4) Syntax error inside a module fails via bundle syntax parse before writing output.
        const badSyn = runBuild('bad-syntax', {
          'main.js': 'const x = (1 + 2;\n',
        });
        t.expect(badSyn.status !== 0, `syntax error fails build (exit ${badSyn.status})`);
        t.expect(/SyntaxError/i.test(badSyn.err), `syntax error surfaces SyntaxError (${badSyn.err})`);
        t.equal(badSyn.exists, false, 'syntax error fails before writing output file');
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },
];
