// Pages: #/sem-7 (subjects) and #/sem-7/<subject> (choose modules and start).
import { runQuiz, shuffle, TYPE_NAMES } from './quiz.js';
import { escapeHtml, prepareMath } from './text.js';

const SEMESTERS = 8;
const root = document.getElementById('app');
const getJson = async (path) => {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Progress is kept in this browser: one entry per module, { questionId: 1 (right) | 0 (wrong) }.
const store = {
  read(key) { try { return JSON.parse(localStorage.getItem(`revision:${key}`)) ?? {}; } catch { return {}; } },
  write(key, value) { try { localStorage.setItem(`revision:${key}`, JSON.stringify(value)); } catch { /* private window */ } },
  remove(key) { try { localStorage.removeItem(`revision:${key}`); } catch { /* private window */ } },
};
const countRight = (key) => Object.values(store.read(key)).filter(Boolean).length;

const meter = (right, total) =>
  `<span class="meter" role="img" aria-label="${right} of ${total} answered right"><i style="width:${total ? (100 * right) / total : 0}%"></i></span>`;

let index;
let stopQuiz = () => {};

function semesterPage(sem) {
  const bubbles = Array.from({ length: SEMESTERS }, (_, i) => i + 1).map((n) => {
    const found = index.find((s) => s.number === n && s.subjects.length);
    if (!found) return `<li><span class="bubble big empty" title="Nothing added yet">${n}</span></li>`;
    return `<li><a class="bubble big ${n === sem.number ? 'filled' : ''}" href="#/${found.id}" ${n === sem.number ? 'aria-current="page"' : ''} aria-label="Semester ${n}">${n}</a></li>`;
  }).join('');
  const rows = sem.subjects.map((s) => {
    if (s.link) {
      return `<li><a class="row" href="${escapeHtml(s.link)}" target="_blank" rel="noopener">
        <span class="name">${escapeHtml(s.name)}</span><span class="quiet">${escapeHtml(s.code ?? '')}</span>
        <span class="side">Opens its own website</span></a></li>`;
    }
    const total = s.modules.reduce((sum, m) => sum + m.count, 0);
    const right = s.modules.reduce((sum, m) => sum + Math.min(m.count, countRight(`${sem.id}/${s.slug}/${m.number}`)), 0);
    return `<li><a class="row" href="#/${sem.id}/${s.slug}">
      <span class="name">${escapeHtml(s.name)}</span><span class="quiet">${escapeHtml(s.code ?? '')}</span>
      <span class="side">${total ? `${meter(right, total)}${plural(s.modules.length, 'module')}, ${plural(total, 'question')}` : 'No questions yet'}</span></a></li>`;
  }).join('');
  document.title = `Semester ${sem.number} revision`;
  root.innerHTML = `
    <nav aria-label="Semester"><ul class="semesters">${bubbles}</ul></nav>
    <h1 tabindex="-1">Semester ${sem.number}</h1>
    <ul class="rows">${rows}</ul>`;
}

async function subjectPage(sem, subject) {
  document.title = subject.name;
  const base = `content/${sem.id}/${subject.slug}/`;
  const head = `<div class="bar"><a class="link" href="#/${sem.id}">Semester ${sem.number}</a><span>${escapeHtml(subject.code ?? '')}</span></div>
    <h1 tabindex="-1">${escapeHtml(subject.name)}</h1>`;
  if (!subject.modules.length) {
    root.innerHTML = `${head}<p>No questions have been added for this subject yet.</p>`;
    return;
  }
  const route = location.hash;
  const modules = await Promise.all(subject.modules.map(async (m) => {
    const data = await getJson(`${base}module-${m.number}.json`);
    return { ...data, number: m.number, key: `${sem.id}/${subject.slug}/${m.number}` };
  }));
  await prepareMath(JSON.stringify(modules));
  if (location.hash !== route) return;

  const pick = {
    modules: new Set(modules.map((m) => m.number)),
    types: new Set(Object.keys(TYPE_NAMES)),
    topic: '',
    only: 'all',
    length: '20',
  };

  const candidates = () => modules.filter((m) => pick.modules.has(m.number)).flatMap((m) => {
    const seen = store.read(m.key);
    return m.questions
      .filter((q) => pick.types.has(q.type) && (!pick.topic || q.topic === pick.topic))
      .filter((q) => pick.only === 'all' || (pick.only === 'new' ? !(q.id in seen) : seen[q.id] === 0))
      .map((q) => ({ q, base, save: (right) => store.write(m.key, { ...store.read(m.key), [q.id]: right ? 1 : 0 }) }));
  });

  function start(items) {
    stopQuiz();
    stopQuiz = runQuiz(root, { title: subject.name, items, onLeave: () => { show(); window.scrollTo(0, 0); }, onRetry: (again) => start(shuffle(again)) });
  }

  function topicOptions() {
    const topics = [...new Set(modules.filter((m) => pick.modules.has(m.number)).flatMap((m) => m.questions.map((q) => q.topic)))];
    if (!topics.includes(pick.topic)) pick.topic = '';
    return `<option value="">All topics</option>${topics.map((t) =>
      `<option ${t === pick.topic ? 'selected' : ''} value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}`;
  }

  function refresh() {
    root.querySelector('[name=topic]').innerHTML = topicOptions();
    const found = candidates().length;
    const count = pick.length === 'all' ? found : Math.min(found, Number(pick.length));
    const button = root.querySelector('.main');
    button.disabled = !found;
    button.textContent = found ? `Start ${plural(count, 'question')}` : 'No questions match';
  }

  function show() {
    stopQuiz();
    const select = (name, label, options) => `<label class="field">${label}<select name="${name}">${options.map(([v, t]) =>
      `<option value="${v}" ${pick[name] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    const anyProgress = modules.some((m) => Object.keys(store.read(m.key)).length);
    root.innerHTML = `${head}
      <form class="setup">
        <fieldset><legend>Modules</legend><ul class="rows">${modules.map((m) => {
          const seen = store.read(m.key);
          const right = m.questions.filter((q) => seen[q.id]).length;
          return `<li><label class="row"><input type="checkbox" name="module" value="${m.number}" ${pick.modules.has(m.number) ? 'checked' : ''}>
            <span class="bubble" aria-hidden="true">${m.number}</span><span class="name">${escapeHtml(m.title)}</span>
            <span class="side">${meter(right, m.questions.length)}${right} of ${m.questions.length} right</span></label></li>`;
        }).join('')}</ul></fieldset>
        <fieldset><legend>Question types</legend><div class="types">${Object.entries(TYPE_NAMES).map(([type, name]) => {
          const n = modules.reduce((sum, m) => sum + m.questions.filter((q) => q.type === type).length, 0);
          return n ? `<label class="type"><input type="checkbox" name="type" value="${type}" ${pick.types.has(type) ? 'checked' : ''}>
            <span class="bubble checkbox" aria-hidden="true"></span>${name}</label>` : '';
        }).join('')}</div></fieldset>
        <div class="fields">
          <label class="field">Topic<select name="topic"></select></label>
          ${select('only', 'Which questions', [['all', 'All'], ['new', 'Not tried yet'], ['wrong', 'Wrong last time']])}
          ${select('length', 'How many', [['10', '10'], ['20', '20'], ['40', '40'], ['all', 'All of them']])}
        </div>
        <div class="actions"><button class="main" type="submit"></button>
          ${anyProgress ? '<button type="button" class="link" data-do="reset">Clear my progress in this subject</button>' : ''}</div>
      </form>`;
    refresh();
    root.onchange = (e) => {
      const { name, value, checked } = e.target;
      if (name === 'module') pick.modules[checked ? 'add' : 'delete'](Number(value));
      else if (name === 'type') pick.types[checked ? 'add' : 'delete'](value);
      else pick[name] = value;
      refresh();
    };
    root.onsubmit = (e) => {
      e.preventDefault();
      const items = shuffle(candidates());
      root.onchange = null;
      start(pick.length === 'all' ? items : items.slice(0, Number(pick.length)));
    };
    root.onclick = (e) => {
      const button = e.target.closest('[data-do=reset]');
      if (!button) return;
      if (button.dataset.sure) {
        modules.forEach((m) => store.remove(m.key));
        show();
      } else {
        button.dataset.sure = '1';
        button.textContent = 'Clear it? Press again to confirm';
      }
    };
  }
  show();
}

async function route() {
  stopQuiz();
  stopQuiz = () => {};
  root.onclick = root.onsubmit = root.onchange = root.oninput = null;
  try {
    index ??= await getJson('content/index.json');
    const [semId, slug] = location.hash.replace(/^#\/?/, '').split('/');
    const withSubjects = index.filter((s) => s.subjects.length);
    const sem = withSubjects.find((s) => s.id === semId) ?? withSubjects.at(-1);
    if (!sem) {
      root.innerHTML = '<h1>Study Revision</h1><p>No subjects have been added yet.</p>';
      return;
    }
    const subject = sem.id === semId && sem.subjects.find((s) => s.slug === slug && !s.link);
    if (subject) await subjectPage(sem, subject);
    else semesterPage(sem);
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    root.innerHTML = '<h1>The questions did not load</h1><p>Check your connection, then <a href="">reload the page</a>.</p>';
  }
}

addEventListener('hashchange', async () => {
  await route();
  root.querySelector('h1')?.focus({ preventScroll: true });
});
route();
