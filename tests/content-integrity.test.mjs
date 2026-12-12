import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function walkJson(dir) {
  const res = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) res.push(...walkJson(full));
    else if (entry.name.endsWith('.json')) res.push(full);
  }
  return res.sort();
}

test('all 34 English lessons migrated with valid items and custom scenes', () => {
  const files = walkJson(path.join(ROOT, 'src/content/lessons'));
  assert.equal(files.length, 34);
  for (const f of files) {
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.ok(doc.items.length > 0, `Empty items in ${f}`);
    if (doc.scene && doc.scene !== 'colors-grid') {
      const svgPath = path.join(ROOT, 'src/assets/scenes', `${doc.scene}.svg`);
      assert.ok(fs.existsSync(svgPath), `Missing custom SVG scene ${svgPath}`);
    }
  }
});

test('all 12 Vocab 4-in-1 reinforcements migrated', () => {
  const files = walkJson(path.join(ROOT, 'src/content/reinforcements'));
  assert.equal(files.length, 12);
  for (const f of files) {
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.ok(doc.topics.length >= 1, `Missing topics in ${f}`);
    assert.ok(doc.topics[0].days.length >= 1, `Missing days in ${f}`);
  }
});

test('both Grade 1 and Grade 3 workbooks migrated', () => {
  const files = walkJson(path.join(ROOT, 'src/content/workbooks'));
  assert.equal(files.length, 2);
  const kinds = files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')).kind).sort();
  assert.deepEqual(kinds, ['g1', 'g3']);
});

test('all 7 exam sets (35 exams, including Cong nghe) migrated uniformly', () => {
  const files = walkJson(path.join(ROOT, 'src/content/exams'));
  assert.equal(files.length, 7);
  let totalExams = 0;
  for (const f of files) {
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.equal(doc.exams.length, 5, `Expected 5 exams in ${f}`);
    totalExams += doc.exams.length;
  }
  assert.equal(totalExams, 35);
});

test('built PWA assets and Service Worker exist after build', () => {
  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(distDir)) return;
  assert.ok(fs.existsSync(path.join(distDir, 'sw.js')), 'Missing dist/sw.js');
  assert.ok(fs.existsSync(path.join(distDir, 'pwa-manifest-data.json')), 'Missing dist/pwa-manifest-data.json');
  assert.ok(fs.existsSync(path.join(distDir, 'manifest.webmanifest')), 'Missing dist/manifest.webmanifest');
  assert.ok(fs.existsSync(path.join(distDir, '404.html')), 'Missing dist/404.html');
  const manifestData = JSON.parse(fs.readFileSync(path.join(distDir, 'pwa-manifest-data.json'), 'utf8'));
  assert.ok(manifestData.grades['lop-1'].pages.length >= 26, 'Expected >= 26 pages for lop-1');
  assert.ok(manifestData.grades['lop-3'].pages.length >= 30, 'Expected >= 30 pages for lop-3');
  assert.ok(manifestData.grades['lop-1'].audio.length > 500, 'Expected offline audio list for lop-1');
  assert.ok(manifestData.grades['lop-3'].audio.length > 500, 'Expected offline audio list for lop-3');

  // Verify Grade 3 English prioritizes daily learning before review exams
  const en3Html = fs.readFileSync(path.join(distDir, 'lop-3/tieng-anh/index.html'), 'utf8');
  const hocIdx = en3Html.indexOf('id="panel-hoc"');
  const onTapIdx = en3Html.indexOf('id="panel-on-tap"');
  assert.ok(hocIdx > 0 && onTapIdx > hocIdx, 'Expected daily learning panel before review exam panel');
  assert.match(en3Html, /id="panel-on-tap"[^>]*class="[^"]*\bhidden\b/, 'Expected review exam tab panel hidden by default when subject has daily learning');
});
