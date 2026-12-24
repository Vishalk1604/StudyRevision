// Runs one set of questions: asking, checking and the results page.
import { format, escapeHtml } from './text.js';

export const TYPE_NAMES = { mcq: 'One answer', multi: 'Several answers', match: 'Match', fill: 'Fill in the blanks' };
const ASK = {
  mcq: 'Choose one answer.',
  multi: 'Choose every right answer.',
  match: 'Pick a row, then pick its match.',
  fill: 'Type the missing words.',
};
const LETTERS = 'ABCDEFGHIJKL';

export function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const loosen = (s) => s.toLowerCase().replace(/[\s\-‐-–_]+/g, '').replace(/[.,;:]+$/, '');

export function blankIsRight(blank, typed) {
  if (Array.isArray(blank)) return loosen(typed) !== '' && blank.some((a) => loosen(a) === loosen(typed));
  const text = typed.replace(/[\s,%]/g, '').replace('−', '-');
  if (text === '' || Number.isNaN(Number(text))) return false;
  return Math.abs(Number(text) - blank.number) <= (blank.tolerance ?? 0) + Math.abs(blank.number) * 1e-9;
}
const blankAnswer = (blank) => (Array.isArray(blank) ? blank[0] : String(blank.number));

function setUp(item) {
  const { q } = item;
  const state = { item, status: null };
  if (q.type === 'mcq' || q.type === 'multi') {
    const right = [].concat(q.correct);
    const all = [...right, ...q.wrong];
    const isTrueFalse = all.length === 2 && all.every((o) => /^(true|false)$/i.test(o));
    state.options = (isTrueFalse ? all.sort().reverse() : shuffle(all)).map((text) => ({ text, right: right.includes(text) }));
    state.chosen = new Set();
  } else if (q.type === 'match') {
    state.rows = shuffle(q.pairs);
    state.pool = shuffle([...q.pairs.map((p) => p[1]), ...(q.extra ?? [])]);
    state.placed = state.rows.map(() => null);
    state.active = 0;
  } else {
    state.typed = q.blanks.map(() => '');
  }
  return state;
}

function isReady(s) {
  if (s.chosen) return s.chosen.size > 0;
  if (s.placed) return s.placed.every((p) => p !== null);
  return s.typed.every((t) => t.trim() !== '');
}

function grade(s) {
  const { q } = s.item;
  if (s.options) return s.options.every((o, i) => o.right === s.chosen.has(i));
  if (s.placed) return s.rows.every((row, i) => s.pool[s.placed[i]] === row[1]);
  return q.blanks.every((b, i) => blankIsRight(b, s.typed[i]));
}

/** Right answer as HTML, for the results page. */
function answerHtml(q) {
  if (q.type === 'mcq') return format(q.correct);
  if (q.type === 'multi') return `<ul>${q.correct.map((c) => `<li>${format(c)}</li>`).join('')}</ul>`;
  if (q.type === 'match') {
    return `<table>${q.pairs.map(([l, r]) => `<tr><th scope="row">${format(l)}</th><td>${format(r)}</td></tr>`).join('')}</table>`;
  }
  return q.blanks.map((b) => format(blankAnswer(b))).join(', ');
}

const readable = (q) => format(q.q).replace(/_{3,}/g, '<span class="gap">     </span>');

/**
 * items: [{ q, base, save(right) }]   base is the folder for images
 * onLeave() goes back to the subject; onRetry(items) starts a new run.
 */
export function runQuiz(root, { title, items, onLeave, onRetry }) {
  const states = items.map(setUp);
  let at = 0;

  function track() {
    const marks = states.map((s, i) => `<i class="${s.status ?? ''}${i === at ? ' here' : ''}"></i>`).join('');
    const right = states.filter((s) => s.status === 'right').length;
    const wrong = states.filter((s) => s.status === 'wrong').length;
    return `<div class="track${states.length > 60 ? ' dense' : ''}" role="img" aria-label="Question ${at + 1} of ${states.length}. ${right} right, ${wrong} wrong.">${marks}</div>`;
  }

  function optionsHtml(s) {
    const { q } = s.item;
    const kind = q.type === 'mcq' ? 'radio' : 'checkbox';
    return `<ul class="options">${s.options.map((o, i) => {
      const chosen = s.chosen.has(i);
      let mark = '';
      let note = '';
      if (s.status) {
        if (o.right) [mark, note] = ['is-right', chosen || q.type === 'mcq' ? 'Right answer' : 'Right answer you missed'];
        else if (chosen) [mark, note] = ['is-wrong', 'Not right'];
      }
      return `<li><label class="option ${mark}">
        <input type="${kind}" name="option" value="${i}" ${chosen ? 'checked' : ''} ${s.status ? 'disabled' : ''}>
        <span class="bubble ${kind}" aria-hidden="true">${LETTERS[i] ?? i + 1}</span>
        <span class="option-text">${format(o.text)}</span>
        ${note ? `<span class="note">${note}</span>` : ''}
      </label></li>`;
    }).join('')}</ul>`;
  }

  function matchHtml(s) {
    const rows = s.rows.map(([left, right], i) => {
      const p = s.placed[i];
      const ok = p !== null && s.pool[p] === right;
      const mark = s.status ? (ok ? 'is-right' : 'is-wrong') : i === s.active ? 'is-active' : '';
      return `<li class="pair ${mark}">
        <span class="left">${format(left)}</span>
        <button type="button" class="slot" data-slot="${i}" ${s.status ? 'disabled' : ''}
          ${!s.status && i === s.active ? 'aria-current="true"' : ''}>${p === null ? '<span class="quiet">Pick a match</span>' : format(s.pool[p])}</button>
        ${s.status && !ok ? `<span class="fix">Right match: ${format(right)}</span>` : ''}
      </li>`;
    }).join('');
    const pool = s.status ? '' : `<div class="pool" role="group" aria-label="Matches to pick from">
      <p class="now">${s.active >= 0 ? `Match for <strong>${format(s.rows[s.active][0])}</strong>` : 'Pick a row to change its match.'}</p>${s.pool.map((text, i) =>
      `<button type="button" class="chip" data-chip="${i}" ${s.placed.includes(i) ? 'disabled' : ''}>${format(text)}</button>`).join('')}</div>`;
    return `<ul class="pairs">${rows}</ul>${pool}`;
  }

  function fillHtml(s) {
    const { q } = s.item;
    let n = -1;
    return format(q.q).replace(/_{3,}/g, () => {
      n += 1;
      const blank = q.blanks[n];
      const ok = s.status && blankIsRight(blank, s.typed[n]);
      const width = Math.min(24, Math.max(6, blankAnswer(blank).length + 3));
      return `<input class="blank ${s.status ? (ok ? 'is-right' : 'is-wrong') : ''}" data-blank="${n}" aria-label="Blank ${n + 1}"
        style="width:${width}ch" value="${escapeHtml(s.typed[n])}" autocomplete="off" autocapitalize="off" spellcheck="false" ${s.status ? 'disabled' : ''}>`
        + (s.status && !ok ? `<span class="fix">${format(blankAnswer(blank))}</span>` : '');
    });
  }

  function verdict(s) {
    if (!s.status) return '';
    const { q } = s.item;
    let line = s.status === 'right' ? 'Right' : 'Not right';
    if (s.status === 'wrong' && s.placed) {
      line = `${s.rows.filter((r, i) => s.pool[s.placed[i]] === r[1]).length} of ${s.rows.length} matched`;
    }
    const canOverride = q.type === 'fill' && s.status === 'wrong' && q.blanks.some(Array.isArray);
    return `<div class="verdict ${s.status}"><p class="line">${line}</p><p>${format(q.explain)}</p>
      ${canOverride ? '<button type="button" class="link" data-do="override">I meant the same thing, count it as right</button>' : ''}</div>`;
  }

  function render(focus) {
    const s = states[at];
    const { q, base } = s.item;
    const isFill = q.type === 'fill';
    const last = at === states.length - 1;
    root.innerHTML = `
      <div class="bar"><button type="button" class="link" data-do="leave">Stop and see results</button><span>${at + 1} of ${states.length}</span></div>
      ${track()}
      <form class="question ${q.type}">
        <div class="prompt">
          <p class="topic">${escapeHtml(q.topic)}</p>
          <div class="ask" id="ask" tabindex="-1">${isFill ? fillHtml(s) : format(q.q)}</div>
          ${q.image ? `<img src="${escapeHtml(base + q.image)}" alt="Picture for this question">` : ''}
          ${s.status ? '' : `<p class="quiet hint">${ASK[q.type]}</p>`}
        </div>
        <div class="reply">
          ${s.options ? `<div role="group" aria-labelledby="ask">${optionsHtml(s)}</div>` : ''}${s.placed ? matchHtml(s) : ''}
          <div aria-live="polite">${verdict(s)}</div>
        </div>
        <div class="actions">
          <button class="main" type="submit">${s.status ? (last ? 'See results' : 'Next question') : 'Check answer'}</button>
          ${at > 0 ? '<button type="button" data-do="back">Previous</button>' : ''}
          ${s.status ? '' : `<button type="button" data-do="skip">Skip</button>`}
        </div>
      </form>`;
    const submit = root.querySelector('.main');
    submit.disabled = !s.status && !isReady(s);
    if (focus === 'submit') submit.focus({ preventScroll: true });
    if (focus === 'question') {
      window.scrollTo(0, 0);
      const blank = isFill && !s.status && matchMedia('(pointer: fine)').matches && root.querySelector('.blank');
      (blank || root.querySelector('.ask')).focus({ preventScroll: true });
    }
  }

  function go(to) {
    if (to >= states.length) return results();
    at = to;
    render('question');
  }

  function check() {
    const s = states[at];
    if (s.status) return go(at + 1);
    if (!isReady(s)) return;
    const right = grade(s);
    s.status = right ? 'right' : 'wrong';
    s.item.save(right);
    render('submit');
    root.querySelector('.verdict').scrollIntoView({ block: 'nearest' });
  }

  root.onsubmit = (e) => { e.preventDefault(); check(); };
  root.oninput = (e) => {
    const s = states[at];
    if (e.target.matches('.blank')) s.typed[e.target.dataset.blank] = e.target.value;
    else if (e.target.name === 'option') {
      const i = Number(e.target.value);
      if (s.item.q.type === 'mcq') s.chosen = new Set([i]);
      else if (e.target.checked) s.chosen.add(i);
      else s.chosen.delete(i);
    } else return;
    root.querySelector('.main').disabled = !isReady(s);
  };
  root.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const s = states[at];
    const { slot, chip } = button.dataset;
    if (slot !== undefined) {
      s.active = Number(slot);
      s.placed[slot] = null;
      render();
      root.querySelector(`[data-slot="${slot}"]`).focus();
    } else if (chip !== undefined) {
      if (s.placed[s.active] !== null) s.active = s.placed.indexOf(null);
      if (s.active < 0) return;
      s.placed[s.active] = Number(chip);
      const next = s.placed.indexOf(null, s.active);
      s.active = next >= 0 ? next : s.placed.indexOf(null);
      render();
      (root.querySelector('.chip:not(:disabled)') && s.active >= 0 ? root.querySelector('.chip:not(:disabled)') : root.querySelector('.main')).focus({ preventScroll: true });
    }
    switch (button.dataset.do) {
      case 'leave': return results();
      case 'back': return go(at - 1);
      case 'skip': return go(at + 1);
      case 'override':
        s.status = 'right';
        s.item.save(true);
        return render('submit');
    }
  };
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('.blank')) return;
    const s = states[at];
    if (!s?.options) return;
    if (/^[1-9]$/.test(e.key) && !s.status) root.querySelectorAll('input[name=option]')[e.key - 1]?.click();
    // Enter on a radio or checkbox does not submit in every browser.
    else if (e.key === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); check(); }
  };
  document.addEventListener('keydown', onKey);

  function results() {
    stop();
    const answered = states.filter((s) => s.status);
    if (!answered.length) return onLeave();
    const right = answered.filter((s) => s.status === 'right').length;
    const missed = states.filter((s) => s.status === 'wrong');
    const left = states.length - answered.length;
    at = -1;
    root.innerHTML = `
      <div class="bar"><button type="button" class="link" data-do="done">Back to ${escapeHtml(title)}</button></div>
      ${track().replace(/aria-label="[^"]*"/, `aria-label="${right} right, ${missed.length} wrong, ${left} not answered"`)}
      <h1 tabindex="-1">${right} of ${answered.length} right</h1>
      ${left ? `<p class="quiet">${left} not answered.</p>` : ''}
      <div class="actions">
        ${missed.length ? `<button type="button" class="main" data-do="missed">Try the ${missed.length} you missed</button>` : ''}
        <button type="button" data-do="again">Start this set again</button>
      </div>
      ${missed.length ? `<h2>What to look at again</h2><ol class="review">${missed.map(({ item: { q } }) => `
        <li><p class="topic">${escapeHtml(q.topic)}</p><div class="ask">${readable(q)}</div>
          <div class="answer">${answerHtml(q)}</div><p class="quiet">${format(q.explain)}</p></li>`).join('')}</ol>` : ''}`;
    window.scrollTo(0, 0);
    root.querySelector('h1').focus({ preventScroll: true });
    root.onclick = (e) => {
      const action = e.target.closest('button')?.dataset.do;
      if (action === 'done') onLeave();
      if (action === 'missed') onRetry(missed.map((s) => s.item));
      if (action === 'again') onRetry(items);
    };
  }

  function stop() {
    document.removeEventListener('keydown', onKey);
    root.onclick = root.onsubmit = root.oninput = null;
  }

  render('question');
  return stop;
}
