/*! Odin — connexion par invitation signée (sans serveur).
 *  L'admin signe des invitations avec une clé ECDSA P-256 ; la clé publique est dans odin-config.json.
 */
(() => {
  'use strict';
  const BASE = document.currentScript ? document.currentScript.src : location.href;
  const te = new TextEncoder(), td = new TextDecoder();
  const enc = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const dec = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - (s.length % 4)) % 4); return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
  const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
    del(k) { try { localStorage.removeItem(k); } catch (_) {} },
  };

  // ---------- Vérification (relecteurs) ----------
  async function config() {
    try {
      const r = await fetch(new URL('odin-config.json', BASE).href + '?t=' + Date.now(), { cache: 'no-store' });
      if (r.status === 404) { ls.del('odin-cfg'); return null; }
      if (!r.ok) throw new Error();
      const c = await r.json(); ls.set('odin-cfg', c); return c;
    } catch (_) { return ls.get('odin-cfg'); }
  }
  async function verify(code, cfg) {
    if (!cfg || !cfg.pub) throw new Error('Odin n\'est pas encore initialisé par l\'administrateur.');
    const [p, s] = String(code).split('.');
    if (!p || !s) throw new Error('Lien d\'invitation invalide.');
    let ok = false;
    try {
      const key = await crypto.subtle.importKey('jwk', cfg.pub, ALG, false, ['verify']);
      ok = await crypto.subtle.verify(SIG, key, dec(s), dec(p));
    } catch (_) {}
    if (!ok) throw new Error('Invitation non reconnue.');
    const pl = JSON.parse(td.decode(dec(p)));
    if (pl.exp < Date.now()) throw new Error('Invitation expirée.');
    if ((cfg.revoked || []).includes(pl.id)) throw new Error('Invitation révoquée.');
    return pl;
  }
  // projects : dépôts accessibles (null = tous). Signé dans l'invitation, donc non modifiable par l'invité.
  const toAuth = (pl) => ({ name: pl.name, role: pl.role, id: pl.id, token: pl.tok, projects: pl.role !== 'admin' && Array.isArray(pl.projects) && pl.projects.length ? pl.projects : null });
  const extract = (str) => { const m = /odin-invite=([\w.\-]+)/.exec(str); return m ? m[1] : String(str).trim(); };

  const Auth = {
    lastError: '',
    extract,
    config,
    async projects() { const c = await config(); return (c && c.projects) || []; },
    async login(str) {
      const pl = await verify(extract(str), await config());
      ls.set('odin-session', { code: extract(str) });
      return toAuth(pl);
    },
    async current() {
      const s = ls.get('odin-session'); if (!s) return null;
      try { return toAuth(await verify(s.code, await config())); }
      catch (e) { Auth.lastError = e.message; ls.del('odin-session'); return null; }
    },
    logout() { ls.del('odin-session'); },
    code() { const s = ls.get('odin-session'); return s ? s.code : ''; },
    inviteLink(site, code) { const u = new URL(site); u.searchParams.set('odin', '1'); u.hash = 'odin-invite=' + code; return u.href; },

    // ---------- Admin ----------
    hasAdmin: () => !!ls.get('odin-admin'),
    exportBox: () => JSON.stringify(ls.get('odin-admin')),
    importBox(txt) { const b = JSON.parse(txt); if (!b.salt || !b.iv || !b.data) throw new Error('Sauvegarde invalide.'); ls.set('odin-admin', b); },
    async init({ repo, token, pass }) {
      const r = await api(repo, token, '');
      if (!r.permissions || !r.permissions.push) throw new Error('Ce jeton n\'a pas le droit d\'écrire dans ' + repo + '.');
      const kp = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
      const adm = { priv: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: await crypto.subtle.exportKey('jwk', kp.publicKey), token, repo, invites: [] };
      await putConfig(repo, token, { v: 1, pub: adm.pub, revoked: [], projects: [] });
      ls.set('odin-admin', await seal(adm, pass));
      return handle(adm, pass);
    },
    async unlock(pass) { return handle(await open(ls.get('odin-admin'), pass), pass); },
  };

  // ---------- Chiffrement local de la clé admin ----------
  async function kdf(pass, salt) {
    const m = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function seal(obj, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await kdf(pass, salt), te.encode(JSON.stringify(obj)));
    return { salt: enc(salt), iv: enc(iv), data: enc(ct) };
  }
  async function open(box, pass) {
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: dec(box.iv) }, await kdf(pass, dec(box.salt)), dec(box.data));
      return JSON.parse(td.decode(pt));
    } catch (_) { throw new Error('Mot de passe incorrect.'); }
  }

  // ---------- GitHub (écriture de la configuration publique) ----------
  async function api(repo, token, path, opt = {}) {
    const r = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      method: opt.method || 'GET',
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opt.body ? JSON.stringify(opt.body) : undefined,
    });
    if (r.status === 404 && opt.soft) return null;
    if (!r.ok) { const t = await r.json().catch(() => ({})); throw new Error(t.message || 'Erreur GitHub ' + r.status); }
    return r.json();
  }
  async function putConfig(repo, token, cfg) {
    const cur = await api(repo, token, '/contents/odin-config.json', { soft: true });
    const content = btoa(String.fromCharCode(...te.encode(JSON.stringify(cfg, null, 2) + '\n')));
    await api(repo, token, '/contents/odin-config.json', { method: 'PUT', body: { message: 'Odin : configuration', content, ...(cur ? { sha: cur.sha } : {}) } });
  }

  function handle(adm, pass) {
    const save = async () => ls.set('odin-admin', await seal(adm, pass));
    return {
      repo: adm.repo, token: adm.token,
      get invites() { return adm.invites; },
      async invite({ name, role, days, email, projects }) {
        const id = enc(crypto.getRandomValues(new Uint8Array(9)));
        const pl = { v: 1, id, name, role, exp: Date.now() + days * 864e5, tok: adm.token, ...(role !== 'admin' && projects && projects.length ? { projects } : {}) };
        const p = enc(te.encode(JSON.stringify(pl)));
        const key = await crypto.subtle.importKey('jwk', adm.priv, ALG, false, ['sign']);
        const sig = await crypto.subtle.sign(SIG, key, dec(p));
        const full = p + '.' + enc(sig);
        adm.invites.push({ id, name, role, exp: pl.exp, revoked: false, code: full, email: email || '', projects: pl.projects || [] });
        await save();
        return full;
      },
      // Projets suivis par Odin : liste publique (nom, dépôt, site) stockée dans odin-config.json.
      async saveProjects(list) {
        const cur = await api(adm.repo, adm.token, '/contents/odin-config.json');
        const cfg = JSON.parse(td.decode(Uint8Array.from(atob(cur.content.replace(/\n/g, '')), (c) => c.charCodeAt(0))));
        cfg.projects = list;
        await putConfig(adm.repo, adm.token, cfg);
        ls.set('odin-cfg', cfg);
      },
      // Retire une invitation de la liste locale (si elle est encore valable, on la révoque d'abord).
      async remove(id) {
        const x = adm.invites.find((i) => i.id === id);
        if (x && !x.revoked && x.exp > Date.now()) await this.revoke(id);
        adm.invites = adm.invites.filter((i) => i.id !== id);
        await save();
      },
      async revoke(id) {
        const cur = await api(adm.repo, adm.token, '/contents/odin-config.json');
        const cfg = JSON.parse(td.decode(Uint8Array.from(atob(cur.content.replace(/\n/g, '')), (c) => c.charCodeAt(0))));
        cfg.revoked = [...new Set([...(cfg.revoked || []), id])];
        await putConfig(adm.repo, adm.token, cfg);
        const x = adm.invites.find((i) => i.id === id); if (x) x.revoked = true;
        await save();
      },
    };
  }

  window.OdinAuth = Auth;
})();
