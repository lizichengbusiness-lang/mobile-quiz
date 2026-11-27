/* 逻辑学导论 · 刷题本 */
(function () {
  'use strict';

  const DATA = window.QUIZ_DATA;
  const QS = DATA.questions;
  const MAP = new Map(QS.map(q => [q.id, q]));
  const STORE_KEY = 'logic-quiz-v1';

  const TYPE_LABEL = { single: '单选题', multi: '多选题', judge: '判断题', fill: '填空题' };
  const TYPE_SHORT = { single: '单选', multi: '多选', judge: '判断', fill: '填空' };
  const MODE_LABEL = { normal: '', wrong: '错题本', fav: '收藏夹' };

  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.8l5.9-.9L12 3.6z"/></svg>',
    redo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v6h6"/><path d="M4.6 13a8 8 0 1 0 2-8L4 9"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    xcircle: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/></svg>',
    pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M14.5 6.5l3 3"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  };

  const el = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- state ---------- */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          results: parsed.results && typeof parsed.results === 'object' ? parsed.results : {},
          favorites: parsed.favorites && typeof parsed.favorites === 'object' ? parsed.favorites : {},
          prefs: parsed.prefs && typeof parsed.prefs === 'object' ? parsed.prefs : {},
          lastSession: parsed.lastSession || null,
        };
      }
    } catch (e) { /* 本地存储不可用时依旧可刷题 */ }
    return { results: {}, favorites: {}, prefs: {}, lastSession: null };
  }

  let state = loadState();
  let session = null;

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  /* ---------- helpers ---------- */
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function normalize(s) {
    return String(s || '')
      .trim()
      .toLowerCase()
      .replace(/[\s，。、；：,.;:!?！？“”"'‘’（）()《》<>·]/g, '')
      .replace(/的$/, '');
  }

  function answerText(q) {
    if (q.type === 'fill') return q.answer;
    if (q.type === 'judge') return q.answer.includes('A') ? '正确' : '错误';
    const map = new Map(q.options.map(o => [o.key, o.text]));
    return q.answer.split('').map(k => k + ' ' + (map.get(k) || '')).join('；');
  }

  function modeTitle(s) {
    if (!s) return '练习';
    if (s.mode === 'wrong') return '错题本';
    if (s.mode === 'fav') return '收藏夹';
    if (s.bank === 'fill') return '填空题';
    if (s.bank === 'mc') return '章节测试';
    return '全部题库';
  }

  function modeTag() {
    if (!session) return '';
    if (session.cram) return '背题模式';
    if (session.mode === 'wrong') return '错题重练';
    if (session.mode === 'fav') return '收藏复习';
    return session.order === 'random' ? '随机练习' : '顺序练习';
  }

  function isDone(id) {
    return !!(state.results[id] && session && !session.retry.has(id));
  }

  function pctLabel(done, total, rounded) {
    if (!total) return '0%';
    if (done > 0 && rounded === 0) return '<1%';
    return rounded + '%';
  }

  function resultOf(id) {
    return session && session.retry.has(id) ? null : state.results[id] || null;
  }

  function currentQ() {
    return session ? MAP.get(session.ids[session.index]) : null;
  }

  /* ---------- theme ---------- */
  function initTheme() {
    const saved = state.prefs.theme;
    const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = saved || (dark ? 'dark' : 'light');
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    state.prefs.theme = next;
    save();
  }

  /* ---------- home ---------- */
  function poolFor(mode) {
    if (mode === 'wrong') return QS.filter(q => state.results[q.id] && !state.results[q.id].correct);
    if (mode === 'fav') return QS.filter(q => state.favorites[q.id]);
    return QS;
  }

  function globalStats() {
    const ids = Object.keys(state.results);
    let correct = 0;
    ids.forEach(id => { if (state.results[id].correct) correct++; });
    return {
      total: QS.length,
      answered: ids.length,
      correct,
      accuracy: ids.length ? Math.round((correct / ids.length) * 100) : 0,
      wrong: ids.length - correct,
      favorites: Object.keys(state.favorites).length,
    };
  }

  function renderHome() {
    const s = globalStats();
    el('hero-total').textContent = s.total;

    el('home-stats').innerHTML = [
      { label: '题库总量', value: s.total, unit: '题', cls: '' },
      { label: '已练习', value: s.answered, unit: '题', cls: '' },
      { label: '正确率', value: s.accuracy, unit: '%', cls: 'accent' },
      { label: '错题', value: s.wrong, unit: '题', cls: '' },
      { label: '收藏', value: s.favorites, unit: '题', cls: 'gold' },
    ].map(x => `
      <div class="stat-card ${x.cls}">
        <div class="stat-label">${x.label}</div>
        <div class="stat-value">${x.value}<small>${x.unit}</small></div>
      </div>`).join('');

    el('bank-cards').innerHTML = DATA.meta.banks.map(bank => {
      const qs = QS.filter(q => q.bank === bank.id);
      const done = qs.filter(q => state.results[q.id]).length;
      const correct = qs.filter(q => state.results[q.id] && state.results[q.id].correct).length;
      const pct = qs.length ? Math.round((done / qs.length) * 100) : 0;
      const acc = done ? Math.round((correct / done) * 100) : 0;
      return `
        <article class="bank-card">
          <div class="bank-top">
            <div class="bank-icon">${bank.id === 'mc' ? '章' : '填'}</div>
            <span class="bank-tag">${esc(bank.types)}</span>
          </div>
          <div class="bank-title-row">
            <div>
              <h3>${esc(bank.name)}</h3>
              <p class="bank-meta">${esc(bank.desc)} · 共 ${qs.length} 题</p>
            </div>
            <div class="bank-count">${qs.length}<small>题</small></div>
          </div>
          <div class="bank-progress">
            <div class="progress-meta"><span>已完成 ${done} / ${qs.length}</span><span>正确率 ${acc}%</span></div>
            <div class="progress-track"><div class="progress-bar" style="width:${pct}%"></div></div>
          </div>
          <div class="bank-actions">
            <button class="btn primary small" data-action="start" data-bank="${bank.id}">顺序练习</button>
            <button class="btn ghost small" data-action="start" data-bank="${bank.id}" data-random="1">随机刷题</button>
          </div>
        </article>`;
    }).join('');

    const wrongCount = poolFor('wrong').length;
    const favCount = poolFor('fav').length;
    const last = state.lastSession;
    const lastValid = last && Array.isArray(last.ids) && last.ids.length && last.ids.every(id => MAP.has(id));
    const continueCard = lastValid ? `
      <button class="quick-card" data-action="resume">
        <span class="quick-icon">${ICON.clock}</span>
        <span class="quick-text">
          <strong>继续上次</strong>
          <span>${esc(modeTitle(last))} · 第 ${Math.min(last.index + 1, last.ids.length)} / ${last.ids.length} 题</span>
        </span>
        <span class="quick-arrow">${ICON.chevron}</span>
      </button>` : '';

    el('quick-actions').innerHTML = `
      <button class="quick-card" data-action="start" data-bank="all">
        <span class="quick-icon">${ICON.book}</span>
        <span class="quick-text"><strong>从头开始</strong><span>全部 ${QS.length} 道题 · 顺序练习</span></span>
        <span class="quick-arrow">${ICON.chevron}</span>
      </button>

      <button class="quick-card" data-action="start" data-mode="wrong" data-bank="all" ${wrongCount ? '' : 'disabled'}>
        <span class="quick-icon">${ICON.xcircle}</span>
        <span class="quick-text"><strong>错题重练</strong><span>${wrongCount ? `${wrongCount} 道待巩固` : '暂无错题'}</span></span>
        <span class="quick-arrow">${ICON.chevron}</span>
      </button>
      <button class="quick-card" data-action="start" data-mode="fav" data-bank="all" ${favCount ? '' : 'disabled'}>
        <span class="quick-icon">${ICON.star}</span>
        <span class="quick-text"><strong>收藏夹</strong><span>${favCount ? `${favCount} 道已收藏` : '还没有收藏'}</span></span>
        <span class="quick-arrow">${ICON.chevron}</span>
      </button>
      <button class="quick-card" data-action="start" data-bank="fill">
        <span class="quick-icon">${ICON.pen}</span>
        <span class="quick-text"><strong>填空题速练</strong><span>${DATA.meta.banks.find(b => b.id === 'fill').count} 道基本概念</span></span>
        <span class="quick-arrow">${ICON.chevron}</span>
      </button>`;

    el('continue-slot').innerHTML = continueCard;
  }

  /* ---------- session ---------- */
  function buildIds(cfg) {
    const list = poolFor(cfg.mode).filter(q =>
      (cfg.bank === 'all' || q.bank === cfg.bank) &&
      (cfg.section === 'all' || q.section === cfg.section) &&
      (cfg.type === 'all' || q.type === cfg.type)
    );
    const ids = list.map(q => q.id);
    return cfg.order === 'random' ? shuffle(ids) : ids;
  }

  function startSession(cfg) {
    const config = {
      mode: cfg.mode || 'normal',
      bank: cfg.bank || 'all',
      section: cfg.section || 'all',
      type: cfg.type || 'all',
      order: cfg.order || 'seq',
      cram: !!cfg.cram,
    };
    const ids = cfg.ids ? cfg.ids.slice() : buildIds(config);
    if (!ids.length) {
      toast(cfg.mode === 'wrong' ? '暂时没有错题' : cfg.mode === 'fav' ? '收藏夹还是空的' : '该范围暂无题目');
      return;
    }
    let index = Number.isInteger(cfg.index) ? cfg.index : 0;
    index = Math.max(0, Math.min(index, ids.length - 1));
    session = { ...config, ids, index, retry: new Set(), drafts: {} };
    el('view-home').hidden = true;
    el('view-practice').hidden = false;
    syncFilterUI();
    renderPractice(false);
    saveLast();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function syncFilterUI() {
    if (!session) return;

    if (session.bank === 'fill') {
      session.section = 'all';
    }
    if (session.type !== 'all') {
      const allowed = session.bank === 'fill' ? ['fill'] : session.bank === 'mc' ? ['single', 'multi', 'judge'] : ['single', 'multi', 'judge', 'fill'];
      if (!allowed.includes(session.type)) session.type = 'all';
    }

    document.querySelectorAll('#bank-seg button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.value === session.bank);
    });

    const sectionSel = el('section-select');
    if (session.bank === 'fill') {
      sectionSel.innerHTML = '<option value="all">填空题</option>';
      sectionSel.value = 'all';
      sectionSel.disabled = true;
    } else {
      sectionSel.disabled = false;
      const groups = {};
      DATA.meta.sections.forEach(s => {
        (groups[s.chapter] = groups[s.chapter] || []).push(s);
      });
      let html = '<option value="all">全部章节</option>';
      Object.keys(groups).sort((a, b) => a - b).forEach(ch => {
        html += `<optgroup label="第 ${ch} 章">`;
        groups[ch].forEach(s => {
          html += `<option value="${esc(s.name)}">${esc(s.name)}（${s.count}）</option>`;
        });
        html += '</optgroup>';
      });
      sectionSel.innerHTML = html;
      if (!Array.from(sectionSel.options).some(o => o.value === session.section)) session.section = 'all';
      sectionSel.value = session.section;
    }

    const typeSel = el('type-select');
    const allowedTypes = session.bank === 'fill' ? ['fill'] : session.bank === 'mc' ? ['single', 'multi', 'judge'] : ['single', 'multi', 'judge', 'fill'];
    typeSel.innerHTML = '<option value="all">全部题型</option>' +
      allowedTypes.map(t => `<option value="${t}">${TYPE_LABEL[t]}</option>`).join('');
    typeSel.value = session.type;

    const hideMetaFilters = session.bank === 'fill';
    sectionSel.closest('.select-wrap').hidden = hideMetaFilters;
    typeSel.closest('.select-wrap').hidden = hideMetaFilters;

    const orderBtn = el('order-btn');
    orderBtn.querySelector('span').textContent = session.order === 'random' ? '随机' : '顺序';
    orderBtn.classList.toggle('active', session.order === 'random');
    el('cram-btn').classList.toggle('active', session.cram);
  }

  function applyFilters() {
    if (!session) return;
    const curId = currentQ() ? currentQ().id : null;
    const ids = buildIds(session);
    session.ids = ids;
    session.index = curId ? Math.max(0, ids.indexOf(curId)) : 0;
    session.retry = new Set();
    session.drafts = {};
    if (!ids.length) session.index = 0;
    renderPractice(true);
    saveLast();
  }

  function showView(name) {
    const practice = name === 'practice';
    el('view-home').hidden = practice;
    el('view-practice').hidden = !practice;
    if (practice) {
      renderPractice(false);
    } else {
      if (session) {
        session.index = Math.max(0, Math.min(session.index, session.ids.length - 1));
        saveLast();
      }
      renderHome();
      document.title = '逻辑学导论 · 刷题本';
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function saveLast() {
    if (!session) return;
    state.lastSession = {
      mode: session.mode,
      bank: session.bank,
      section: session.section,
      type: session.type,
      order: session.order,
      cram: session.cram,
      ids: session.ids.slice(),
      index: session.index,
      updatedAt: Date.now(),
    };
    save();
  }

  function resumeSession() {
    const s = state.lastSession;
    if (!s || !Array.isArray(s.ids) || !s.ids.length || !s.ids.every(id => MAP.has(id))) {
      toast('上次练习记录不可用');
      return;
    }
    startSession({ ...s, ids: s.ids.slice(), index: s.index });
  }

  /* ---------- practice rendering ---------- */
  function renderPractice(animate) {
    if (!session) return;
    renderHeader();
    renderProgress();
    renderQuestion(animate);
    renderSidebar();
    renderNav();
  }

  function renderHeader() {
    el('practice-title').textContent = modeTitle(session);
    const parts = [];
    parts.push(`${session.ids.length} 题`);
    if (session.mode !== 'normal') parts.push(MODE_LABEL[session.mode]);
    if (session.bank !== 'fill' && session.section !== 'all') parts.push(session.section);
    if (session.type !== 'all') parts.push(TYPE_LABEL[session.type]);
    parts.push(session.order === 'random' ? '随机顺序' : '顺序排列');
    el('practice-sub').textContent = parts.join(' · ');
    document.title = (session.ids.length ? `第 ${session.index + 1} 题 · ` : '') + '逻辑学导论 · 刷题本';
  }

  function renderProgress() {
    const total = session.ids.length;
    const done = session.ids.filter(isDone).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    el('progress-label').textContent = `第 ${Math.min(session.index + 1, total)} / ${total} 题 · 已答 ${done}`;
    el('progress-pct').textContent = pctLabel(done, total, pct);
    el('progress-bar').style.width = pct + '%';
  }

  function optionKeyLabel(q, key) {
    if (q.type === 'judge') return key === 'A' ? ICON.check : ICON.x;
    return esc(key);
  }

  function stemHTML(q, showAnswer) {
    let html = esc(q.stem);
    if (q.type === 'fill') {
      html = html.replace(/_{3,}/g, () => showAnswer
        ? `<span class="blank filled">${esc(q.answer)}</span>`
        : '<span class="blank" aria-label="填空"></span>');
    }
    return html;
  }

  function feedbackHTML(q, res, cram) {
    if (cram) {
      return `
        <div class="feedback info">
          <div class="feedback-icon">${ICON.info}</div>
          <div class="feedback-body">
            <div class="feedback-title">背题模式 · 答案已展开</div>
            <div class="feedback-answer"><b>正确答案：</b>${esc(answerText(q))}</div>
            ${q.explanation ? `<div class="feedback-explain"><b>解析：</b>${esc(q.explanation)}</div>` : ''}
            ${q.note ? `<div class="feedback-note">${esc(q.note)}</div>` : ''}
          </div>
        </div>`;
    }
    if (!res) return '';
    const ok = res.correct;
    const userAnswer = q.type === 'fill' ? res.picked : res.picked.split('').join('');
    return `
      <div class="feedback ${ok ? 'correct' : 'wrong'}">
        <div class="feedback-icon">${ok ? ICON.check : ICON.x}</div>
        <div class="feedback-body">
          <div class="feedback-title">${ok ? '回答正确' : '回答错误'}</div>
          <div class="feedback-answer">
            <b>正确答案：</b>${esc(answerText(q))}
            ${q.type === 'fill' && !ok && userAnswer ? `<br><b>你的答案：</b>${esc(userAnswer)}` : ''}
          </div>
          ${q.explanation ? `<div class="feedback-explain"><b>解析：</b>${esc(q.explanation)}</div>` : ''}
          ${q.note ? `<div class="feedback-note">${esc(q.note)}</div>` : ''}
          <div class="feedback-actions">
            <button class="link" data-action="redo">重做此题</button>
            ${q.type === 'fill' && !ok ? '<button class="link" data-action="mark-correct">按答对处理</button>' : ''}
          </div>
        </div>
      </div>`;
  }

  function questionHTML(q) {
    const res = resultOf(q.id);
    const answered = !!res;
    const cram = session.cram;
    const picked = answered ? res.picked : (session.drafts[q.id] || (q.type === 'multi' ? [] : ''));
    const pickedKeys = q.type === 'multi' ? picked : String(picked || '').split('');
    const isFav = !!state.favorites[q.id];

    let options = '';
    if (q.type !== 'fill') {
      options = `<div class="options ${q.type === 'judge' ? 'judge' : ''}">` + q.options.map(o => {
        const classes = ['option'];
        let mark = '';
        if (answered || cram) {
          const correctKey = q.answer.includes(o.key);
          const selectedWrong = answered && pickedKeys.includes(o.key) && !correctKey;
          if (correctKey) { classes.push('correct'); mark = ICON.check; }
          else if (selectedWrong) { classes.push('wrong'); mark = ICON.x; }
          else classes.push('dimmed');
        } else if (pickedKeys.includes(o.key)) {
          classes.push('selected');
        }
        return `<button class="${classes.join(' ')}" data-action="pick" data-key="${esc(o.key)}" ${answered || cram ? 'disabled' : ''}>
          <span class="opt-key">${optionKeyLabel(q, o.key)}</span>
          <span class="opt-text">${esc(o.text)}</span>
          <span class="opt-mark">${mark}</span>
        </button>`;
      }).join('') + '</div>';
    }

    let fillRow = '';
    if (q.type === 'fill') {
      if (answered || cram) {
        const value = answered ? res.picked : q.answer;
        fillRow = `<div class="fill-row"><input class="fill-input" value="${esc(value)}" disabled aria-label="答案"></div>`;
      } else {
        fillRow = `
          <div class="fill-row">
            <input class="fill-input" id="fill-input" placeholder="输入答案…" autocomplete="off" value="${esc(session.drafts[q.id] || '')}" aria-label="填写答案">
            <button class="btn primary" data-action="submit-fill">提交答案</button>
          </div>`;
      }
    }

    let actions = '';
    if (q.type === 'multi' && !answered && !cram) {
      actions = `<div class="answer-actions">
        <span class="answer-hint">多选题，选好后提交</span>
        <button class="btn primary" data-action="submit-multi" ${pickedKeys.length ? '' : 'disabled'}>提交答案</button>
      </div>`;
    }

    return `
      <div class="q-top">
        <span class="q-number">第 ${session.index + 1} 题</span>
        <span class="badge ${q.type}">${TYPE_LABEL[q.type]}</span>
        <span class="badge section" title="${esc(q.section)}">${esc(q.section)}</span>
        <div class="q-actions">
          ${res && !session.retry.has(q.id) ? `<button class="q-icon-btn" data-action="redo" title="重做本题" aria-label="重做本题">${ICON.redo}</button>` : ''}
          <button class="q-icon-btn star ${isFav ? 'active' : ''}" data-action="toggle-favorite" title="${isFav ? '取消收藏' : '收藏本题'}" aria-label="${isFav ? '取消收藏' : '收藏本题'}">${ICON.star}</button>
        </div>
      </div>
      <h2 class="q-stem">${stemHTML(q, answered || cram)}</h2>
      ${options}
      ${fillRow}
      ${actions}
      ${feedbackHTML(q, res, cram)}`;
  }

  function renderQuestion(animate) {
    const card = el('question-card');
    const q = currentQ();
    if (!q) {
      card.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${ICON.book}</div>
          <strong>没有符合条件的题目</strong>
          <p>试试切换章节或题型，或者重置筛选条件回到全部题库。</p>
          <button class="btn ghost" data-action="reset-filters">重置筛选</button>
        </div>`;
      el('prev-btn').disabled = true;
      el('next-btn').disabled = true;
      return;
    }
    card.innerHTML = questionHTML(q);
    if (animate) {
      card.classList.remove('animate');
      void card.offsetWidth;
      card.classList.add('animate');
      card.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      });
    }
    el('prev-btn').disabled = session.index <= 0;
    el('next-btn').disabled = false;
  }

  function renderSidebar() {
    const total = session.ids.length;
    const doneIds = session.ids.filter(isDone);
    const done = doneIds.length;
    const correct = doneIds.filter(id => state.results[id].correct).length;
    const wrong = done - correct;
    const pct = total ? Math.round((done / total) * 100) : 0;

    el('side-mode').textContent = modeTag();
    const ring = el('side-ring');
    ring.style.setProperty('--p', pct);
    el('side-ring-text').textContent = pctLabel(done, total, pct);
    el('side-ring-stats').innerHTML = `
      <div class="ring-stat"><span>已答</span><b>${done} / ${total}</b></div>
      <div class="ring-stat"><span>答对</span><b class="correct">${correct}</b></div>
      <div class="ring-stat"><span>答错</span><b class="wrong">${wrong}</b></div>`;

    el('answer-grid').innerHTML = session.ids.map((id, i) => {
      const res = resultOf(id);
      const cls = res ? (res.correct ? 'correct' : 'wrong') : '';
      return `<button class="answer-cell ${cls} ${i === session.index ? 'current' : ''}" data-action="jump" data-index="${i}" title="第 ${i + 1} 题">${i + 1}</button>`;
    }).join('') || '<span class="answer-hint">暂无可练习题目</span>';
  }

  function renderNav() {
    const total = session.ids.length;
    el('prev-btn').disabled = session.index <= 0 || total === 0;
    const next = el('next-btn');
    next.disabled = total === 0;
    next.innerHTML = session.index >= total - 1 && total > 0
      ? `查看总结 ${ICON.chevron}`
      : `下一题 ${ICON.chevron}`;
  }

  /* ---------- answering ---------- */
  function commitAnswer(q, picked, correct) {
    state.results[q.id] = { picked, correct, ts: Date.now() };
    session.retry.delete(q.id);
    delete session.drafts[q.id];
    save();
    renderQuestion(false);
    renderProgress();
    renderSidebar();
    saveLast();
  }

  function pickOption(key) {
    const q = currentQ();
    if (!q || session.cram || resultOf(q.id)) return;
    if (q.type === 'multi') {
      const draft = new Set(session.drafts[q.id] || []);
      if (draft.has(key)) draft.delete(key); else draft.add(key);
      session.drafts[q.id] = Array.from(draft).sort().join('');
      renderQuestion(false);
      renderNav();
      return;
    }
    commitAnswer(q, key, key === q.answer);
  }

  function submitMulti() {
    const q = currentQ();
    if (!q) return;
    const picked = session.drafts[q.id] || '';
    if (!picked) { toast('请先选择答案'); return; }
    const correct = picked.split('').sort().join('') === q.answer.split('').sort().join('');
    commitAnswer(q, picked.split('').sort().join(''), correct);
  }

  function submitFill() {
    const q = currentQ();
    if (!q) return;
    const input = el('fill-input');
    if (!input) return;
    const value = input.value.trim();
    if (!value) { toast('请先填写答案'); input.focus(); return; }
    const correct = normalize(value) === normalize(q.answer);
    commitAnswer(q, value, correct);
  }

  function goNext() {
    if (!session || !session.ids.length) return;
    if (session.index < session.ids.length - 1) {
      session.index++;
      renderPractice(true);
      saveLast();
    } else {
      openSummary();
    }
  }

  function goPrev() {
    if (!session || session.index <= 0) return;
    session.index--;
    renderPractice(true);
    saveLast();
  }

  function jumpTo(index) {
    if (!session) return;
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= session.ids.length) return;
    session.index = i;
    closeModal();
    renderPractice(true);
    saveLast();
  }

  function jumpUnanswered() {
    if (!session) return;
    const idx = session.ids.findIndex(id => !isDone(id));
    if (idx === -1) { closeModal(); toast('本轮已全部作答'); return; }
    session.index = idx;
    closeModal();
    renderPractice(true);
    saveLast();
  }

  /* ---------- favorite / redo ---------- */
  function toggleFavorite() {
    const q = currentQ();
    if (!q) return;
    if (state.favorites[q.id]) {
      delete state.favorites[q.id];
      toast('已取消收藏');
    } else {
      state.favorites[q.id] = true;
      toast('已加入收藏');
    }
    save();
    const btn = document.querySelector('#question-card .star');
    if (btn) {
      btn.classList.toggle('active', !!state.favorites[q.id]);
      btn.title = state.favorites[q.id] ? '取消收藏' : '收藏本题';
      btn.setAttribute('aria-label', btn.title);
    }
  }

  function redoCurrent() {
    const q = currentQ();
    if (!q) return;
    session.retry.add(q.id);
    delete session.drafts[q.id];
    renderQuestion(false);
    renderProgress();
    renderSidebar();
    saveLast();
    const input = el('fill-input');
    if (input) input.focus();
  }

  function markCorrect() {
    const q = currentQ();
    if (!q) return;
    const res = state.results[q.id];
    if (!res) return;
    res.correct = true;
    save();
    renderQuestion(false);
    renderProgress();
    renderSidebar();
    saveLast();
    toast('已按答对记录');
  }

  /* ---------- modals ---------- */
  function openModal(html, wide) {
    el('modal-root').innerHTML = `
      <div class="modal-backdrop" data-action="modal-backdrop">
        <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          ${html}
        </div>
      </div>`;
    document.body.style.overflow = 'hidden';
    el('modal-root').querySelector('.modal-close').focus({ preventScroll: true });
  }

  function closeModal() {
    el('modal-root').innerHTML = '';
    document.body.style.overflow = '';
  }

  function modalHeader(title, sub) {
    return `<div class="modal-head">
      <div><h3 id="modal-title">${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
      <button class="modal-close" data-action="close-modal" aria-label="关闭">${ICON.close}</button>
    </div>`;
  }

  function openAnswerCard() {
    if (!session) return;
    const grid = session.ids.map((id, i) => {
      const res = resultOf(id);
      const cls = res ? (res.correct ? 'correct' : 'wrong') : '';
      return `<button class="answer-cell ${cls} ${i === session.index ? 'current' : ''}" data-action="jump" data-index="${i}">${i + 1}</button>`;
    }).join('');
    openModal(`
      ${modalHeader('答题卡', modeTitle(session) + ' · 共 ' + session.ids.length + ' 题')}
      <div class="modal-answer-grid">${grid || '<p class="modal-note">暂无题目</p>'}</div>
      <div class="modal-legend">
        <span><i class="dot correct"></i>答对</span>
        <span><i class="dot wrong"></i>答错</span>
        <span><i class="dot"></i>未答</span>
      </div>
      <div class="summary-actions">
        <button class="btn ghost small" data-action="jump-unanswered">定位未答</button>
        <button class="btn ghost small" data-action="show-summary">本轮总结</button>
      </div>`, true);
  }

  function openSummary() {
    if (!session) return;
    const ids = session.ids;
    const doneIds = ids.filter(isDone);
    const done = doneIds.length;
    const correct = doneIds.filter(id => state.results[id].correct).length;
    const wrong = done - correct;
    const unanswered = ids.length - done;
    const accuracy = done ? Math.round((correct / done) * 100) : 0;

    openModal(`
      ${modalHeader('本轮总结', modeTitle(session) + ' · ' + modeTag())}
      <div class="summary-stats">
        <div class="summary-stat"><span>已作答</span><b>${done} / ${ids.length}</b></div>
        <div class="summary-stat"><span>正确率</span><b style="color:var(--accent)">${accuracy}%</b></div>
        <div class="summary-stat"><span>答对</span><b style="color:var(--correct)">${correct}</b></div>
        <div class="summary-stat"><span>答错</span><b style="color:var(--wrong)">${wrong}</b></div>
      </div>
      <p class="modal-note">${unanswered ? `还有 ${unanswered} 道题未作答。` : '本轮题目已全部作答。'}${session.cram ? ' 背题模式不记录作答结果。' : ''}</p>
      <div class="summary-actions">
        ${unanswered ? '<button class="btn ghost small" data-action="jump-unanswered">去未答题</button>' : ''}
        <button class="btn ghost small" data-action="restart-session">再做一轮</button>
        ${wrong ? '<button class="btn primary small" data-action="start" data-mode="wrong" data-bank="all">错题重练</button>' : ''}
        <button class="btn ghost small" data-action="go-home">回到首页</button>
      </div>`, true);
  }

  function openHelp() {
    openModal(`
      ${modalHeader('使用说明')}
      <div class="help-list">
        <div class="help-item"><span class="num">1</span><div>选择题库后默认顺序练习。可用顶部筛选切换章节、题型，或开启<strong>随机</strong>与<strong>背题</strong>。</div></div>
        <div class="help-item"><span class="num">2</span><div>单选、判断题点击选项即判分；多选需选好后提交；填空题输入后提交，若表述等价可点「按答对处理」。</div></div>
        <div class="help-item"><span class="num">3</span><div>答错的题自动进入<strong>错题本</strong>，点按星标可加入<strong>收藏夹</strong>。右上角「重做」可不清除历史记录重新作答本题。</div></div>
        <div class="help-item"><span class="num">4</span><div>快捷键：<kbd>A</kbd>–<kbd>D</kbd> 或 <kbd>1</kbd>–<kbd>4</kbd> 选择，<kbd>Enter</kbd> 提交或下一题，<kbd>←</kbd> <kbd>→</kbd> 切换，<kbd>F</kbd> 收藏。</div></div>
      </div>
      <div class="modal-foot">
        <span class="hint">所有记录仅保存在本机浏览器。</span>
        <button class="link" data-action="confirm-clear">清除学习记录</button>
      </div>`);
  }

  function openNotes() {
    openModal(`
      ${modalHeader('题库修正说明', '数据来自 ' + DATA.meta.sources.join('、'))}
      <div class="modal-note">
        共整理 ${DATA.meta.total} 道题：章节测试 ${DATA.meta.banks.find(b => b.id === 'mc').count} 道，填空题 ${DATA.meta.banks.find(b => b.id === 'fill').count} 道。
        为保留原题库内容，仅对以下明显缺失处做了最小补全：
        <ul>${DATA.meta.corrections.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>
      <div class="modal-foot">
        <span class="hint">解析日期：${esc(DATA.meta.generatedAt)}</span>
        <button class="btn ghost small" data-action="close-modal">知道了</button>
      </div>`, true);
  }

  function openClearConfirm() {
    openModal(`
      ${modalHeader('清除学习记录', '此操作不可撤销')}
      <p class="modal-note">将删除所有答题记录、错题、收藏和上次练习位置。题库本身不受影响。</p>
      <div class="summary-actions">
        <button class="btn danger small" data-action="clear-data">确认清除</button>
        <button class="btn ghost small" data-action="close-modal">取消</button>
      </div>`);
  }

  function clearData() {
    const theme = state.prefs.theme;
    state = { results: {}, favorites: {}, prefs: { theme }, lastSession: null };
    session = null;
    save();
    closeModal();
    showView('home');
    toast('学习记录已清除');
  }

  function restartSession() {
    if (!session) return;
    session.retry = new Set(session.ids);
    session.drafts = {};
    session.index = 0;
    closeModal();
    renderPractice(true);
    saveLast();
  }

  /* ---------- toast ---------- */
  let toastTimer = null;
  function toast(message) {
    const root = el('toast-root');
    root.innerHTML = `<div class="toast">${esc(message)}</div>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { root.innerHTML = ''; }, 1800);
  }

  /* ---------- events ---------- */
  document.addEventListener('click', e => {
    if (e.target.classList && e.target.classList.contains('modal-backdrop')) {
      closeModal();
      return;
    }
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    switch (action) {
      case 'go-home': closeModal(); showView('home'); break;
      case 'start':
        closeModal();
        startSession({
          mode: target.dataset.mode || 'normal',
          bank: target.dataset.bank || 'all',
          order: target.dataset.random === '1' ? 'random' : 'seq',
        });
        break;
      case 'resume': resumeSession(); break;
      case 'toggle-theme': toggleTheme(); break;
      case 'show-help': openHelp(); break;
      case 'show-notes': openNotes(); break;
      case 'close-modal': closeModal(); break;
      case 'open-card': openAnswerCard(); break;
      case 'show-summary': openSummary(); break;
      case 'prev': goPrev(); break;
      case 'next': goNext(); break;
      case 'jump': jumpTo(target.dataset.index); break;
      case 'jump-unanswered': jumpUnanswered(); break;
      case 'pick': pickOption(target.dataset.key); break;
      case 'submit-multi': submitMulti(); break;
      case 'submit-fill': submitFill(); break;
      case 'mark-correct': markCorrect(); break;
      case 'redo': redoCurrent(); break;
      case 'toggle-favorite': toggleFavorite(); break;
      case 'toggle-order':
        if (!session) break;
        session.order = session.order === 'seq' ? 'random' : 'seq';
        applyFilters();
        syncFilterUI();
        toast(session.order === 'random' ? '已切换为随机顺序' : '已切换为顺序练习');
        break;
      case 'toggle-cram':
        if (!session) break;
        session.cram = !session.cram;
        syncFilterUI();
        renderPractice(false);
        saveLast();
        toast(session.cram ? '背题模式：直接显示答案' : '已退出背题模式');
        break;
      case 'reset-filters':
        if (!session) break;
        session.bank = 'all';
        session.section = 'all';
        session.type = 'all';
        syncFilterUI();
        applyFilters();
        break;
      case 'restart-session': restartSession(); break;
      case 'confirm-clear': openClearConfirm(); break;
      case 'clear-data': clearData(); break;
    }
  });

  document.addEventListener('click', e => {
    const bankBtn = e.target.closest('#bank-seg button');
    if (!bankBtn || !session) return;
    session.bank = bankBtn.dataset.value;
    if (session.bank === 'fill') session.section = 'all';
    session.type = 'all';
    syncFilterUI();
    applyFilters();
  });

  el('section-select').addEventListener('change', e => {
    if (!session) return;
    session.section = e.target.value;
    applyFilters();
  });

  el('type-select').addEventListener('change', e => {
    if (!session) return;
    session.type = e.target.value;
    applyFilters();
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'fill-input' && session) {
      session.drafts[currentQ() ? currentQ().id : ''] = e.target.value;
    }
  });

  document.addEventListener('keydown', e => {
    const modalOpen = !!el('modal-root').innerHTML;
    if (e.key === 'Escape') {
      if (modalOpen) closeModal();
      return;
    }
    if (modalOpen || !session || el('view-practice').hidden) return;

    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'select' || tag === 'textarea') return;
    const inFill = e.target.id === 'fill-input';

    if (e.key === 'ArrowRight' && !inFill) { e.preventDefault(); goNext(); return; }
    if (e.key === 'ArrowLeft' && !inFill) { e.preventDefault(); goPrev(); return; }

    if (e.key === 'Enter') {
      if (tag === 'button') return;
      const q = currentQ();
      if (!q) return;
      if (inFill) { e.preventDefault(); submitFill(); return; }
      if (resultOf(q.id) || session.cram) { goNext(); return; }
      if (q.type === 'multi') { submitMulti(); return; }
      goNext();
      return;
    }

    if (inFill) return;
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFavorite(); return; }

    const q = currentQ();
    if (!q || q.type === 'fill' || session.cram || resultOf(q.id)) return;
    let key = null;
    const upper = e.key.toUpperCase();
    if (/^[A-H]$/.test(upper)) key = upper;
    else if (/^[1-8]$/.test(e.key)) key = 'ABCDEFGH'[Number(e.key) - 1];
    if (key && q.options.some(o => o.key === key)) {
      e.preventDefault();
      pickOption(key);
    }
  });

  /* ---------- init ---------- */
  initTheme();
  renderHome();
  closeModal();
})();