import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Script } from 'node:vm';
import { renderGuide } from './render.mjs';

const base = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const topics = [{ title:'הושבה', items:['בחירת שולחן','הזמנת מקום'] }];
const first = {version:'1.8.0', build:15, status:'submitted', topics};
const live = {...first, status:'available'};
const next = {...first, version:'1.9.0', build:16};
const available = html => [...html.matchAll(/<span class="status available">בנייה (\d+)/g)].map(m => m[1]);

test('the unchanged guide remains byte identical without releases', () => {
  assert.equal(renderGuide(base, []), base);
});

test('submission keeps the last confirmed build available', () => {
  const page = renderGuide(base, [first]);
  assert.deepEqual(available(page), ['14']);
  assert.match(page, /בנייה 15 · הוגשה לבדיקה/);
  assert.match(page, /href="#release-15">הוגשה לבדיקה/);
  assert.match(page, /href="#current">זמין ב־/);
  assert.doesNotMatch(page, /בנייה 15 · זמינה/);
});

test('one available badge survives another submission and promotion', () => {
  const pending = renderGuide(base, [live,next]);
  assert.deepEqual(available(pending), ['15']);
  assert.match(pending, /בנייה 14 · גרסה קודמת/);
  assert.match(pending, /בנייה 16 · הוגשה לבדיקה/);
  assert.ok(pending.indexOf('id="release-16"') < pending.indexOf('id="release-15"'));
  const approved = renderGuide(base, [live,{...next,status:'available'}]);
  assert.deepEqual(available(approved), ['16']);
  assert.match(approved, /בנייה 15 · גרסה קודמת/);
  assert.doesNotMatch(approved, /זמינותה לבודקים עדיין לא אושרה|מתוך 10|2026-12-29/);
  assert.match(approved, /counter\(pages\)/);
  assert.match(approved, /href="#release-16">זמין ב־/);
});

test('the standalone guide retains every baseline item, search and unique topic links', () => {
  const page = renderGuide(base,[live,next]);
  const list = html => html.match(/<li>.*?<\/li>/g);
  assert.deepEqual(list(page).slice(4), list(base));
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const [,target] of page.matchAll(/(?:href="#|option value=")([^"]+)"/g)) assert.ok(ids.includes(target), target);
  assert.match(page, /<option value="topic-15-1">הושבה<\/option>/);
  assert.match(page, /<details id="topic-15-1" [^>]*open>/);
  assert.match(page, /data-terms="1\.8\.0 בנייה 15/);
  assert.match(page, /groups\[0\]\.dataset.version/);
  new Script(page.split('<script>').at(-1).split('</script>')[0]);
});

test('public strings cannot inject markup, attributes or replacement tokens', () => {
  const str = `<tag>"'&$&$1</script>`;
  const page = renderGuide(base,[{...live,version:str,topics:[{title:str,items:[str]}]}]);
  assert.ok(page.includes('&lt;tag&gt;&quot;&#39;&amp;$&amp;$1&lt;/script&gt;'));
  assert.ok(!page.includes(str));
  assert.equal(page.match(/<\/script>/g).length, base.match(/<\/script>/g).length);
});

test('incompatible templates and out of order or duplicate builds fail closed', () => {
  assert.throws(() => renderGuide('missing', [live]));
  for (const entries of [[first,first],[next,live],[{...first,build:14}],[{...first,status:'draft'}]])
    assert.throws(() => renderGuide(base, entries));
});
