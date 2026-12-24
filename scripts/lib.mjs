// Shared by check.mjs and build.mjs: reads content/ and validates it.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { CODE, MATH } from '../site/text.js';

export const ROOT = join(import.meta.dirname, '..');
export const CONTENT = join(ROOT, 'content');
const katex = createRequire(import.meta.url)('../site/vendor/katex/katex.min.js');
export const TYPES = ['mcq', 'multi', 'match', 'fill'];

const FIELDS = {
  mcq: ['correct', 'wrong'],
  multi: ['correct', 'wrong'],
  match: ['pairs', 'extra'],
  fill: ['blanks'],
};
const COMMON = ['id', 'type', 'topic', 'q', 'explain', 'image'];

const dirs = (path) =>
  existsSync(path)
    ? readdirSync(path, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
    : [];
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isTextList = (v, min) => Array.isArray(v) && v.length >= min && v.every(isText);
const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const hasRepeats = (list) => new Set(list.map((s) => s.trim())).size !== list.length;

function readJson(path, where, errors) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    errors.push(`${where}: ${e.message}`);
    return null;
  }
}

/** Every string inside a question, however deeply nested. */
const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

function checkMath(q) {
  const out = [];
  for (const text of strings(q)) {
    const plain = text.replace(CODE, '');
    for (const [, source] of plain.matchAll(MATH)) {
      if (/_{3,}/.test(source)) out.push('a ___ blank cannot be inside $math$');
      try {
        katex.renderToString(source, { throwOnError: true, strict: false });
      } catch (e) {
        out.push(`math "${source}": ${e.message}`);
      }
    }
    if (/(?<!\\)\$/.test(plain.replace(MATH, ''))) out.push(`unpaired $ in "${text.slice(0, 50)}" (write \\\\$ for a dollar sign)`);
  }
  return out;
}

function checkQuestion(q, subjectDir) {
  const out = [];
  if (!q || typeof q !== 'object' || Array.isArray(q)) return ['must be an object'];
  if (!/^[a-z0-9-]+$/.test(q.id ?? '')) out.push('id must be lowercase letters, digits and hyphens');
  if (!TYPES.includes(q.type)) return [...out, `type must be one of ${TYPES.join(', ')}`];
  for (const f of ['topic', 'q', 'explain']) if (!isText(q[f])) out.push(`${f} is required`);
  for (const key of Object.keys(q)) {
    if (![...COMMON, ...FIELDS[q.type]].includes(key)) out.push(`unknown field "${key}" for type ${q.type}`);
  }
  if (q.image !== undefined && !(isText(q.image) && existsSync(join(subjectDir, q.image)))) {
    out.push(`image not found: ${q.image}`);
  }

  if (q.type === 'mcq' || q.type === 'multi') {
    if (q.type === 'mcq' && !isText(q.correct)) out.push('correct must be one string');
    if (q.type === 'multi' && !isTextList(q.correct, 2)) out.push('correct must list at least 2 options');
    if (!isTextList(q.wrong, 1)) out.push('wrong must list at least 1 option');
    if (!out.length) {
      const options = [].concat(q.correct, q.wrong);
      if (hasRepeats(options)) out.push('two options are the same');
      if (options.some((o) => /\b(all|none|both) of (the )?(above|these)\b|\b(all|none) of the options\b/i.test(o))) {
        out.push('options are shuffled, so "all/none of the above" cannot be used');
      }
    }
  }
  if (q.type === 'match') {
    if (!Array.isArray(q.pairs) || q.pairs.length < 3 || !q.pairs.every((p) => isTextList(p, 2) && p.length === 2)) {
      out.push('pairs must list at least 3 [left, right] pairs');
    } else if (q.extra !== undefined && !isTextList(q.extra, 1)) {
      out.push('extra must list strings');
    } else {
      if (hasRepeats(q.pairs.map((p) => p[0]))) out.push('two left items are the same');
      if (hasRepeats([...q.pairs.map((p) => p[1]), ...(q.extra ?? [])])) out.push('two right items are the same');
    }
  }
  if (q.type === 'fill') {
    const gaps = (String(q.q).match(/_{3,}/g) ?? []).length;
    if (!gaps) out.push('q must contain ___ for each blank');
    if (!Array.isArray(q.blanks) || q.blanks.length !== gaps) {
      out.push(`blanks must have one entry per ___ (found ${gaps} in q)`);
    } else {
      for (const b of q.blanks) {
        const numeric = b && typeof b === 'object' && Number.isFinite(b.number) &&
          (b.tolerance === undefined || (Number.isFinite(b.tolerance) && b.tolerance >= 0));
        if (!numeric && !isTextList(b, 1)) {
          out.push('each blank is a list of accepted answers, or {"number": 5, "tolerance": 0.1}');
        }
      }
    }
  }
  return [...out, ...checkMath(q)];
}

/** Load content/. `only` limits it to "sem-7" or "sem-7/subject". */
export function load(only = '') {
  const [onlySem, onlySubject] = only.replace(/^content\//, '').replace(/\/$/, '').split('/');
  const errors = [];
  const semesters = [];
  for (const sem of dirs(CONTENT)) {
    if (onlySem && sem !== onlySem) continue;
    if (!/^sem-\d+$/.test(sem)) {
      errors.push(`content/${sem}: semester folders are named sem-<number>`);
      continue;
    }
    const subjects = [];
    for (const slug of dirs(join(CONTENT, sem))) {
      if (onlySubject && slug !== onlySubject) continue;
      const dir = join(CONTENT, sem, slug);
      const where = `content/${sem}/${slug}`;
      if (!/^[a-z0-9-]+$/.test(slug)) errors.push(`${where}: folder name must be lowercase letters, digits and hyphens`);
      const info = readJson(join(dir, 'subject.json'), `${where}/subject.json`, errors);
      if (!info) continue;
      if (!isText(info.name)) errors.push(`${where}/subject.json: name is required`);
      if (info.link !== undefined && !/^https:\/\//.test(info.link)) errors.push(`${where}/subject.json: link must start with https://`);

      const modules = [];
      for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'subject.json')) {
        const at = `${where}/${file}`;
        const number = Number(/^module-(\d+)\.json$/.exec(file)?.[1]);
        if (!number) {
          errors.push(`${at}: module files are named module-<number>.json`);
          continue;
        }
        const data = readJson(join(dir, file), at, errors);
        if (!data) continue;
        if (!isText(data.title)) errors.push(`${at}: title is required`);
        if (!isTextList(data.sources, 1)) errors.push(`${at}: sources must list the course files used`);
        if (!Array.isArray(data.questions) || !data.questions.length) {
          errors.push(`${at}: questions must be a non-empty list`);
          continue;
        }
        const ids = new Set();
        const texts = new Set();
        data.questions.forEach((q, i) => {
          for (const problem of checkQuestion(q, dir)) errors.push(`${at} question ${i + 1} (${q?.id ?? 'no id'}): ${problem}`);
          if (ids.has(q?.id)) errors.push(`${at} question ${i + 1}: id "${q.id}" is used twice`);
          ids.add(q?.id);
          // Match questions often share a stem, so the pairs count as part of the text.
          const text = isText(q?.q) ? norm(q.q + (q.type === 'match' ? JSON.stringify(q.pairs) : '')) : null;
          if (text && texts.has(text)) errors.push(`${at} question ${i + 1} (${q.id}): same question text as an earlier one`);
          texts.add(text);
        });
        modules.push({ number, file, data });
      }
      modules.sort((a, b) => a.number - b.number);
      if (info.link && modules.length) errors.push(`${where}: a linked subject has no module files`);
      subjects.push({ slug, info, modules });
    }
    semesters.push({ id: sem, number: Number(sem.slice(4)), subjects });
  }
  if (only && !semesters.some((s) => !onlySubject || s.subjects.length || errors.length)) errors.push(`Nothing found at content/${only}`);
  semesters.sort((a, b) => a.number - b.number);
  return { semesters, errors };
}
