/*! Odin — revue de produit en situation réelle. Surcouche à poser sur un site.
 *  <script src="https://…/odin.js" data-repo="luxmodernis/Odin"></script>
 *  Activée par ?odin dans l'adresse (?odin=off pour désactiver).
 */
(() => {
  'use strict';
  if (window.__odin) return;
  const script = document.currentScript;
  const REPO = (script && script.dataset.repo) || 'luxmodernis/Odin';
  const HUB = script && script.src ? new URL('index.html', script.src).href : null;
  const MARK = '[Odin]';

  // ---------- Activation ----------
  const q = new URLSearchParams(location.search);
  let active = false;
  try {
    if (q.has('odin')) {
      if (q.get('odin') === 'off') sessionStorage.removeItem('odin-on');
      else sessionStorage.setItem('odin-on', '1');
    }
    active = sessionStorage.getItem('odin-on') === '1';
  } catch (_) { active = q.has('odin') && q.get('odin') !== 'off'; }
  if (!active) return;
  window.__odin = true;
  try { if (q.get('odin-embed') === '1') sessionStorage.setItem('odin-embed', '1'); } catch (_) {}
  let embedFlag = q.get('odin-embed') === '1'; try { embedFlag = embedFlag || sessionStorage.getItem('odin-embed') === '1'; } catch (_) {}
  const EMBED = embedFlag && window.parent !== window;          // affiché dans le hub (onglet Affichage)
  const HUB_ORIGIN = HUB ? new URL(HUB).origin : null;
  const clsOf = (w) => (w >= 1024 ? 'desktop' : w >= 600 ? 'tablet' : 'mobile');
  const CLS_NAME = { desktop: 'Desktop', tablet: 'Tablette', mobile: 'Mobile' };
  let screenInfo = null, pending = null, tempPin = null;
  const myScreen = () => screenInfo || { cls: clsOf(innerWidth), name: CLS_NAME[clsOf(innerWidth)], w: innerWidth, h: innerHeight };

  // ---------- Utilitaires ----------
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
    del(k) { try { localStorage.removeItem(k); } catch (_) {} },
  };
  const loadScript = (src) => new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s);
  });
  // Page courante : chemin + route de type #/… (sites à routage par hash)
  const curPath = () => location.pathname + (/^#\//.test(location.hash) ? location.hash : '');

  // ---------- GitHub ----------
  let auth = null; // session Odin : {name, role, id, token}, issue d'une invitation signée
  async function gh(path, { method = 'GET', body } = {}) {
    const r = await fetch('https://api.github.com' + path, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        ...(auth ? { Authorization: 'Bearer ' + auth.token } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) {
      const t = await r.json().catch(() => ({}));
      const e = new Error(t.message || 'Erreur ' + r.status); e.status = r.status; throw e;
    }
    return r.status === 204 ? null : r.json();
  }

  function parseIssue(i) {
    if (i.pull_request || !i.title.startsWith(MARK)) return null;
    const m = /<!-- odin:(.*?) -->/s.exec(i.body || '');
    if (!m) return null;
    let meta; try { meta = JSON.parse(m[1]); } catch (_) { return null; }
    const text = (i.body || '').split('\n\n---\n')[0];
    const img = /!\[Capture\]\((.*?)\)/.exec(i.body || '');
    return { n: i.number, text, meta, shot: img && img[1], open: i.state === 'open', author: meta.by || i.user.login,
      url: i.html_url, date: i.created_at, replies: i.comments };
  }

  // ---------- État ----------
  let issues = [];
  let mode = 'view';        // 'view' | 'comment'
  let panelOpen = false;
  let showResolved = false;
  let filter = 'page';      // 'page' | 'global' | 'all'
  let popup = null;         // {type, ...}
  let toastTimer;

  async function load() {
    if (EMBED) { parent.postMessage({ odin: 'refresh' }, '*'); return; }
    try {
      let all = [];
      for (let p = 1; p <= 5; p++) {
        const page = await gh(`/repos/${REPO}/issues?state=all&per_page=100&page=${p}`);
        all.push(...page);
        if (page.length < 100) break;
      }
      issues = all.map(parseIssue).filter(Boolean);
      render();
    } catch (e) { toast('Chargement impossible : ' + e.message); }
  }

  // ---------- DOM / Shadow ----------
  const host = h('div', { id: 'odin-host', style: 'position:fixed;inset:0;pointer-events:none;z-index:2147483647' });
  const root = host.attachShadow({ mode: 'open' });
  root.append(h('style', {}, `
    :host{all:initial}
    *{box-sizing:border-box;font:13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif}
    .bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:4px;align-items:center;
      background:#000;color:#fff;padding:6px;border-radius:12px;box-shadow:0 6px 24px #0006;pointer-events:auto;max-width:96vw;flex-wrap:wrap;justify-content:center}
    .bar b{padding:0 8px;color:#e5b2b4;font-size:14px}
    button{cursor:pointer;border:0;border-radius:8px;padding:7px 11px;background:#1a1a1a;color:#fff}
    button:hover{background:#2c2c2c}
    button.on{background:#e5b2b4;color:#000;font-weight:600}
    button.pri{background:#e5b2b4;color:#000;font-weight:600}
    button.ghost{background:transparent;color:#999}
    .pin{color:#000;position:fixed;width:26px;height:26px;margin:-26px 0 0 -13px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
      background:#e5b2b4;color:#000;display:grid;place-items:center;pointer-events:auto;cursor:pointer;border:2px solid #fff;box-shadow:0 2px 8px #0007}
    .pin span{transform:rotate(45deg);font-size:10px;font-weight:700}
    .pin.temp{background:#fff;color:#000;border-style:dashed;border-color:#e5b2b4}
    .pin.done{background:#999}.pin.glob{background:#000;color:#fff}
    .card{position:fixed;width:320px;max-width:94vw;background:#fff;color:#000;border-radius:12px;padding:12px;
      box-shadow:0 10px 36px #0006;pointer-events:auto;max-height:80vh;overflow:auto}
    .card h4{margin:0 0 8px;font-size:13px}
    textarea,input{width:100%;border:1px solid #ccc;border-radius:8px;padding:8px;background:#fff;color:#000;resize:vertical}
    .row{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;align-items:center}
    .card button{background:#f1f1f1;color:#000}
    .card button.pri{background:#e5b2b4}
    .card button.glob{background:#000;color:#fff}
    .muted{color:#666;font-size:12px}
    .msg{white-space:pre-wrap;margin:6px 0}
    .who{display:flex;gap:6px;align-items:center;font-weight:600}
    .av{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#e5b2b4;color:#000;font-size:11px;font-weight:700}
    .drawer{position:fixed;top:0;right:0;bottom:0;width:340px;max-width:92vw;background:#fff;color:#000;pointer-events:auto;
      box-shadow:-8px 0 30px #0005;display:flex;flex-direction:column}
    .drawer header{padding:12px;border-bottom:1px solid #e5e5e5;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
    .drawer header button{background:#f1f1f1;color:#000}
    .drawer header button.on{background:#e5b2b4}
    .list{overflow:auto;flex:1}
    .item{padding:10px 12px;border-bottom:1px solid #eee;cursor:pointer}
    .item:hover{background:#f8ecec}
    .item.done{opacity:.55}
    .tag{display:inline-block;background:#000;color:#fff;border-radius:6px;padding:0 6px;font-size:11px;margin-left:4px}
    img.shot{width:100%;border-radius:8px;margin-top:6px}
    .toast{position:fixed;left:50%;top:16px;transform:translateX(-50%);background:#000;color:#fff;padding:8px 14px;border-radius:10px;pointer-events:none}
    label{display:flex;gap:6px;align-items:center}
    label input{width:auto}
  `));
  const layer = h('div');
  root.append(layer);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Épingles ----------
  function selectorFor(el) {
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1 && n !== document.documentElement && parts.length < 30) {
      if (n.id && document.querySelectorAll('#' + CSS.escape(n.id)).length === 1) { parts.unshift('#' + CSS.escape(n.id)); break; }
      let s = n.localName;
      const p = n.parentElement;
      if (p) {
        const sib = [...p.children].filter((c) => c.localName === n.localName);
        if (sib.length > 1) s += `:nth-of-type(${sib.indexOf(n) + 1})`;
      }
      parts.unshift(s);
      n = p;
    }
    const sel = parts.join('>');
    try { if (document.querySelectorAll(sel).length === 1) return sel; } catch (_) {}
    return null;
  }
  function placeOf(meta) {
    let el = null;
    try { el = meta.sel && document.querySelector(meta.sel); } catch (_) {}
    if (el) {
      const r = el.getBoundingClientRect();
      return { x: r.left + meta.ox * r.width, y: r.top + meta.oy * r.height };
    }
    return { x: meta.px * document.documentElement.scrollWidth - scrollX, y: meta.py - scrollY };
  }
  const visible = (i) => i.meta.path === curPath() && (showResolved || i.open) && (!i.meta.screen || i.meta.screen.cls === myScreen().cls);

  function render() {
    layer.replaceChildren();
    // épingles
    for (const i of issues.filter(visible)) {
      const p = placeOf(i.meta);
      layer.append(h('div', {
        class: 'pin' + (i.open ? '' : ' done') + (i.meta.global ? ' glob' : ''), 'data-n': i.n,
        style: `left:${p.x}px;top:${p.y}px`, title: i.text.slice(0, 80),
        onclick: (e) => { e.stopPropagation(); openThread(i, p); },
      }, h('span', {}, '' + i.n)));
    }
    if (tempPin) { const tp = placeOf(tempPin); layer.append(h('div', { class: 'pin temp', style: `left:${tp.x}px;top:${tp.y}px` }, h('span', {}, '+'))); }
    if (!EMBED) {
    const openCount = issues.filter((i) => i.open).length;
    layer.append(h('div', { class: 'bar' },
      h('b', {}, 'ᛟ Odin'),
      h('button', { class: mode === 'comment' ? 'on' : '', onclick: () => setMode(mode === 'comment' ? 'view' : 'comment') },
        mode === 'comment' ? 'Cliquez sur la page…' : 'Commenter'),
      h('button', { class: panelOpen ? 'on' : '', onclick: () => { panelOpen = !panelOpen; render(); } }, `Liste (${openCount})`),
      HUB && window.top === window ? h('button', { onclick: () => open(HUB + '#view=split&repo=' + encodeURIComponent(REPO) + '&site=' + encodeURIComponent(location.origin + location.pathname) + (auth && OdinAuth.code() ? '&odin-invite=' + OdinAuth.code() : ''), '_blank') }, 'Affichage') : null,
      h('button', { onclick: loginCard }, auth ? auth.name : 'Connexion'),
      h('button', { class: 'ghost', title: 'Désactiver Odin', onclick: () => { location.search = (() => { const u = new URLSearchParams(location.search); u.set('odin', 'off'); return u.toString(); })(); } }, '✕')));
    if (panelOpen) layer.append(drawer());
    }
    if (popup) layer.append(popup.el);
  }

  function setMode(m) { mode = m; popup = null; document.documentElement.style.cursor = m === 'comment' ? 'crosshair' : ''; render(); }

  function toast(msg) {
    clearTimeout(toastTimer);
    layer.querySelector('.toast')?.remove();
    layer.append(h('div', { class: 'toast' }, msg));
    toastTimer = setTimeout(() => layer.querySelector('.toast')?.remove(), 3500);
  }

  // ---------- Panneau ----------
  function drawer() {
    const list = issues.filter((i) => (showResolved || i.open) &&
      (filter === 'all' || (filter === 'global' ? i.meta.global : i.meta.path === curPath())));
    const fb = (k, label) => h('button', { class: filter === k ? 'on' : '', onclick: () => { filter = k; render(); } }, label);
    return h('div', { class: 'drawer' },
      h('header', {}, fb('page', 'Cette page'), fb('global', 'Globaux'), fb('all', 'Tous'),
        h('button', { class: showResolved ? 'on' : '', onclick: () => { showResolved = !showResolved; render(); } }, 'Résolus'),
        h('button', { onclick: load }, '↻'),
        HUB ? h('button', { onclick: () => open(HUB, '_blank') }, 'Vue d\'ensemble') : null),
      h('div', { class: 'list' },
        list.length ? list.map((i) => h('div', { class: 'item' + (i.open ? '' : ' done'), onclick: () => focusIssue(i) },
          h('div', { class: 'who' }, '#' + i.n, i.meta.global ? h('span', { class: 'tag' }, 'Global') : null),
          h('div', {}, i.text.length > 140 ? i.text.slice(0, 140) + '…' : i.text),
          h('div', { class: 'muted' }, `${i.author} · ${i.meta.screen ? i.meta.screen.name + ' · ' : ''}${i.meta.path}`)))
          : h('div', { class: 'item muted' }, 'Aucun commentaire.')));
  }
  function focusIssue(i) {
    if (i.meta.path !== curPath()) { location.href = new URL(i.meta.path, location.origin).href; return; }
    let el = null; try { el = i.meta.sel && document.querySelector(i.meta.sel); } catch (_) {}
    (el || document.documentElement).scrollIntoView({ block: 'center' });
    setTimeout(() => openThread(i, placeOf(i.meta)), 350);
  }

  // ---------- Fenêtres ----------
  function cardAt(p, ...kids) {
    const x = clamp(p.x + 14, 8, innerWidth - 336), y = clamp(p.y - 10, 8, innerHeight - 260);
    return h('div', { class: 'card', style: `left:${x}px;top:${y}px`, onclick: (e) => e.stopPropagation() }, ...kids);
  }
  function loginCard() {
    if (auth) {
      popup = { el: cardAt({ x: innerWidth / 2 - 160, y: innerHeight - 200 },
        h('h4', {}, 'Connecté à Odin : ' + auth.name),
        h('div', { class: 'muted' }, auth.role === 'admin' ? 'Administrateur' : 'Relecteur'),
        ...(myProjects.length > 1 ? [h('div', { class: 'muted' }, 'Vos projets :'), ...myProjects.map((x) => h('div', { class: 'row' }, h('button', { disabled: x.repo === REPO, onclick: () => open(OdinAuth.inviteLink(x.site, OdinAuth.code()), '_blank') }, x.name + (x.repo === REPO ? ' (ici)' : ''))))] : []),
        h('div', { class: 'row' }, h('button', { onclick: () => { auth = null; OdinAuth.logout(); popup = null; render(); } }, 'Se déconnecter'),
          h('button', { onclick: () => { popup = null; render(); } }, 'Fermer'))) };
      return render();
    }
    const inp = h('input', { type: 'password', placeholder: 'Collez votre lien d\'invitation', autocomplete: 'off' });
    popup = { el: cardAt({ x: innerWidth / 2 - 160, y: innerHeight - 310 },
      h('h4', {}, 'Se connecter à Odin'),
      h('div', { class: 'muted' }, 'Ouvrez le lien d\'invitation reçu de votre administrateur, ou collez-le ici. Pas de compte à créer.'),
      h('div', { class: 'row' }, inp),
      h('div', { class: 'row' },
        h('button', { class: 'pri', onclick: () => signIn(inp.value) }, 'Se connecter'),
        h('button', { onclick: () => { popup = null; render(); } }, 'Annuler'))) };
    render();
  }
  // Projets de l'invité (avec adresse de site), pour passer de l'un à l'autre.
  let myProjects = [];
  async function checkAccess() {
    if (!auth) return;
    try { const all = await OdinAuth.projects(); myProjects = all.filter((x) => x.site && (!auth.projects || auth.projects.includes(x.repo))); } catch (_) {}
    if (auth.projects && !auth.projects.includes(REPO)) { toast('Votre invitation ne donne pas accès à ce projet.'); auth = null; render(); }
  }
  async function signIn(str) {
    try { auth = await OdinAuth.login(str); await checkAccess(); if (auth) toast('Bienvenue ' + auth.name); popup = null; render(); load(); }
    catch (e) { toast(e.message); }
  }

  async function openThread(i, p) {
    const body = h('div', { class: 'muted' }, 'Chargement…');
    const reply = h('textarea', { rows: 2, placeholder: 'Répondre…' });
    popup = { el: cardAt(p,
      h('div', { class: 'who' }, h('span', { class: 'av' }, (i.author[0] || '?').toUpperCase()), i.author, i.meta.global ? h('span', { class: 'tag' }, 'Global') : null, ' #' + i.n),
      h('div', { class: 'msg' }, i.text),
      i.shot ? h('img', { class: 'shot', src: i.shot, alt: 'Capture' }) : null,
      h('div', { class: 'muted' }, `${i.meta.vw}×${i.meta.vh} · ${i.open ? 'Ouvert' : 'Résolu'}`),
      body,
      auth ? [reply, h('div', { class: 'row' },
        h('button', { class: 'pri', onclick: async () => {
          if (!reply.value.trim()) return;
          try { await gh(`/repos/${REPO}/issues/${i.n}/comments`, { method: 'POST', body: { body: `<!--by:${auth.name.replace(/[<>]/g, '')}-->\n` + reply.value.trim() } }); openThread(i, p); }
          catch (e) { toast(e.message); }
        } }, 'Répondre'),
        h('button', { onclick: async () => {
          try { await gh(`/repos/${REPO}/issues/${i.n}`, { method: 'PATCH', body: { state: i.open ? 'closed' : 'open' } }); popup = null; await load(); broadcast(); }
          catch (e) { toast(e.message); }
        } }, i.open ? 'Marquer résolu' : 'Rouvrir'))] : h('div', { class: 'muted' }, 'Connectez-vous pour répondre.'),
      h('div', { class: 'row' }, h('button', { onclick: () => open(i.url, '_blank') }, 'GitHub'), h('button', { onclick: () => { popup = null; render(); } }, 'Fermer'))) };
    render();
    try {
      const cs = i.replies ? await gh(`/repos/${REPO}/issues/${i.n}/comments`) : [];
      body.replaceChildren(...cs.map((c) => { const m = /^<!--by:(.*?)-->\n?/.exec(c.body); return h('div', { class: 'msg' }, h('b', {}, (m ? m[1] : c.user.login) + ' : '), m ? c.body.slice(m[0].length) : c.body); }));
    } catch (_) { body.textContent = ''; }
  }

  function posOf(e) {
    const el = e.target;
    const r = el.getBoundingClientRect();
    return {
      sel: selectorFor(el),
      ox: r.width ? (e.clientX - r.left) / r.width : 0, oy: r.height ? (e.clientY - r.top) / r.height : 0,
      px: (e.clientX + scrollX) / document.documentElement.scrollWidth, py: e.clientY + scrollY,
      cx: e.clientX, cy: e.clientY,
    };
  }

  // Publie une issue : le pin est toujours rattaché à un écran (meta.screen).
  async function publish({ text, isGlobal, withShot, pos }) {
    const sc = myScreen();
    let shot = null;
    if (withShot) shot = await capture(pos).catch((err) => (toast('Capture ignorée : ' + err.message), null));
    const meta = { v: 1, path: curPath(), sel: pos.sel, ox: +pos.ox.toFixed(4), oy: +pos.oy.toFixed(4), px: +pos.px.toFixed(4), py: Math.round(pos.py),
      vw: innerWidth, vh: innerHeight, screen: { cls: sc.cls, name: sc.name, w: sc.w, h: sc.h }, ua: navigator.userAgent, global: isGlobal, by: auth.name };
    const bodyTxt = `${text}\n\n---\n📍 Page \`${meta.path}\` · écran **${sc.name}** ${meta.vw}×${meta.vh} · élément \`${meta.sel || 'n/a'}\`${isGlobal ? '\n🌐 **À appliquer partout sur le site.**' : ''}\n${location.href}\n` +
      (shot ? `\n![Capture](${shot})\n` : '') + `\n<!-- odin:${JSON.stringify(meta).replace(/>/g, '\\u003e')} -->`;
    const title = `${MARK} ${isGlobal ? '[Global] ' : ''}${text.split('\n')[0].slice(0, 70)}`;
    await gh(`/repos/${REPO}/issues`, { method: 'POST', body: { title, body: bodyTxt, labels: ['odin'].concat(isGlobal ? ['odin:global'] : []) } });
  }

  // Mode intégré au hub : le clic est transmis au panneau de droite du hub.
  function pick(e) {
    pending = posOf(e);
    tempPin = { sel: pending.sel, ox: pending.ox, oy: pending.oy, px: pending.px, py: pending.py };
    mode = 'view'; document.documentElement.style.cursor = '';
    render();
    parent.postMessage({ odin: 'pick', path: curPath() }, '*');
  }

  function composer(e) {
    const pos = posOf(e);
    const sc = myScreen();
    const ta = h('textarea', { rows: 4, placeholder: 'Décrivez le défaut…' });
    const shotBox = h('input', { type: 'checkbox', checked: 'checked' });
    const send = async (isGlobal, btns) => {
      const text = ta.value.trim();
      if (!text) return ta.focus();
      if (!auth) return toast('Connectez-vous d\'abord.'), loginCard();
      btns.forEach((b) => b.setAttribute('disabled', ''));
      try {
        await publish({ text, isGlobal, withShot: shotBox.checked, pos });
        popup = null; setMode('view'); await load(); broadcast(); toast('Commentaire publié.');
      } catch (err) { toast('Échec : ' + err.message); btns.forEach((b) => b.removeAttribute('disabled')); }
    };
    const b1 = h('button', { class: 'pri' }, 'Publier');
    const b2 = h('button', { class: 'glob', title: 'Correction valable pour tout le site' }, 'Appliquer partout');
    const b3 = h('button', { onclick: () => { popup = null; render(); } }, 'Annuler');
    b1.onclick = () => send(false, [b1, b2]); b2.onclick = () => send(true, [b1, b2]);
    popup = { el: cardAt({ x: e.clientX, y: e.clientY },
      h('h4', {}, 'Nouveau commentaire'),
      h('div', { class: 'muted' }, `Écran : ${sc.name} ${sc.w}×${sc.h}`), ta,
      h('label', { class: 'muted' }, shotBox, 'Joindre une capture'),
      h('div', { class: 'row' }, b1, b2, b3)) };
    render();
    layer.querySelector('textarea').focus();
  }

  async function capture(pos) {
    if (!window.html2canvas) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
    const S = 0.5;
    const c = await window.html2canvas(document.body, { scale: S, useCORS: true, logging: false, ignoreElements: (n) => n === host,
      x: scrollX, y: scrollY, width: innerWidth, height: innerHeight, windowWidth: document.documentElement.clientWidth, windowHeight: innerHeight });
    const g = c.getContext('2d');
    g.strokeStyle = '#e5b2b4'; g.lineWidth = 4; g.beginPath(); g.arc(pos.cx * S, pos.cy * S, 16, 0, 7); g.stroke();
    const b64 = c.toDataURL('image/jpeg', 0.6).split(',')[1];
    const path = `odin-captures/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const res = await gh(`/repos/${REPO}/contents/${path}`, { method: 'PUT', body: { message: 'Odin : capture', content: b64 } });
    return res.content.download_url;
  }

  // ---------- Événements ----------
  document.addEventListener('click', (e) => {
    if (e.target === host) return;
    if (mode === 'comment') { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); EMBED ? pick(e) : composer(e); }
    else if (popup) { popup = null; render(); }
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { popup ? (popup = null, render()) : mode === 'comment' && setMode('view'); } });
  let raf; const reflow = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!popup) render(); else repin(); }); };
  function repin() { /* ne pas détruire la fenêtre en cours de saisie */ for (const pin of layer.querySelectorAll('.pin')) {
    const i = issues.find((x) => x.n === +pin.dataset.n); if (!i) continue; const p = placeOf(i.meta); pin.style.left = p.x + 'px'; pin.style.top = p.y + 'px'; } }
  addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(repin); }, { passive: true });
  addEventListener('resize', reflow);
  addEventListener('hashchange', () => { popup = null; tempPin = null; pending = null; render(); });
  const broadcast = () => { if (window.parent !== window) parent.postMessage({ odin: 'refresh' }, '*'); };
  addEventListener('message', async (e) => {
    const d = e.data; if (!d || !d.odin) return;
    if (d.odin === 'refresh') { if (!EMBED) load(); return; }
    if (!EMBED || e.origin !== HUB_ORIGIN) return;           // ordres du hub uniquement
    if (d.odin === 'init') {
      screenInfo = d.screen; auth = d.auth; issues = d.issues || []; render();
      try {
        const f = JSON.parse(sessionStorage.getItem('odin-focus') || 'null');
        if (f && f.cls === screenInfo.cls) { sessionStorage.removeItem('odin-focus'); setTimeout(() => focusN(f.n), 400); }
      } catch (_) {}
      if (d.mode) setMode('comment');
    } else if (d.odin === 'issues') { issues = d.issues || []; if (!popup) render(); }
    else if (d.odin === 'mode') setMode(d.on ? 'comment' : 'view');
    else if (d.odin === 'cancel') { tempPin = null; pending = null; render(); }
    else if (d.odin === 'focus') focusN(d.n);
    else if (d.odin === 'submit') {
      if (!pending) return parent.postMessage({ odin: 'fail', message: 'Aucun pin posé.' }, '*');
      if (!auth) return parent.postMessage({ odin: 'fail', message: 'Connexion requise.' }, '*');
      try {
        await publish({ text: String(d.text || '').slice(0, 4000), isGlobal: !!d.global, withShot: !!d.shot, pos: pending });
        tempPin = null; pending = null; render(); parent.postMessage({ odin: 'done' }, '*');
      } catch (err) { parent.postMessage({ odin: 'fail', message: err.message }, '*'); }
    }
  });
  function focusN(n) {
    const i = issues.find((x) => x.n === n); if (!i) return;
    if (i.meta.path !== curPath()) {
      try { sessionStorage.setItem('odin-focus', JSON.stringify({ n, cls: myScreen().cls })); } catch (_) {}
      location.href = new URL(i.meta.path, location.origin).href; return;
    }
    focusIssue(i);
  }
  setInterval(() => { if (!EMBED && auth && !popup && document.visibilityState === 'visible') load(); }, 60000);

  const start = async () => {
    document.body.append(host); render();
    if (window.parent !== window) parent.postMessage({ odin: 'ready' }, '*');
    if (EMBED) return;                                           // le hub envoie session et commentaires
    try { await loadScript(new URL('odin-auth.js?v=7', script.src).href); } catch (_) { toast('Connexion Odin indisponible.'); load(); return; }
    const inv = /odin-invite=[\w.\-]+/.exec(location.hash);
    if (inv) {
      history.replaceState(null, '', location.pathname + location.search);
      await signIn(inv[0]);
    } else {
      auth = await OdinAuth.current(); await checkAccess();
      if (!auth && OdinAuth.lastError) toast(OdinAuth.lastError);
      render();
    }
    load();
  };
  if (document.body) start(); else addEventListener('DOMContentLoaded', start);
})();
