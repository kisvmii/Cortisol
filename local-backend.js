// local-backend.js — a stand-in for the Node server, running entirely in the
// browser. Accounts and app data are stored in this browser's localStorage
// instead of on a server, so there's nothing to start and no port to worry
// about — open auth.html (e.g. with Live Server) and it works.
//
// Both auth.html and index.html already talk to an `api(path, opts)`
// function that returns a Promise and throws an Error with `.status` and
// `.data` on failure. This file implements that exact same contract, so
// nothing else in either page needs to change.
//
// NOTE: this is a demo convenience, not real security. Anyone using the
// same browser (or opening devtools) can read the data. Don't use it for
// accounts or data you actually care about.
(function(){
  'use strict';

  const USERS_KEY = 'cortisol_users';
  const SESSION_KEY = 'cortisol_session';
  const DATA_KEY_PREFIX = 'cortisol_data_';

  function getUsers(){
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || {}; }
    catch(e){ return {}; }
  }
  function saveUsers(users){ localStorage.setItem(USERS_KEY, JSON.stringify(users)); }
  function getSessionEmail(){ return localStorage.getItem(SESSION_KEY) || null; }
  function setSessionEmail(email){
    if(email) localStorage.setItem(SESSION_KEY, email);
    else localStorage.removeItem(SESSION_KEY);
  }
  function getUserData(email){
    try {
      const raw = localStorage.getItem(DATA_KEY_PREFIX + email);
      if(raw) return JSON.parse(raw);
    } catch(e){}
    return { checkins: [], workouts: [], goals: null, reminder: null, device: null };
  }
  function saveUserData(email, data){ localStorage.setItem(DATA_KEY_PREFIX + email, JSON.stringify(data)); }
  function wipeUserData(email){ localStorage.removeItem(DATA_KEY_PREFIX + email); }

  function makeError(status, message){ const e = new Error(message); e.status = status; e.data = { error: message }; return e; }

  async function sha256Hex(str){
    // Try native Web Crypto API first (most secure)
    if (crypto && crypto.subtle) {
      try {
        const enc = new TextEncoder().encode(str);
        const buf = await crypto.subtle.digest('SHA-256', enc);
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      } catch(e){
        console.warn('Web Crypto API failed, using fallback hashing');
      }
    }

    // Fallback: simple hash function (for compatibility with all devices)
    // Note: This is much weaker than SHA-256 but works everywhere
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(16).padStart(8, '0').repeat(8); // Pad to 64 chars like SHA-256
  }
  function randomHex(bytes){
    return Array.from(crypto.getRandomValues(new Uint8Array(bytes))).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function hashPassword(password){
    const salt = randomHex(16);
    const hash = await sha256Hex(salt + password);
    return salt + ':' + hash;
  }
  async function verifyPassword(password, stored){
    const [salt, hash] = String(stored || '').split(':');
    if(!salt || !hash) return false;
    const candidate = await sha256Hex(salt + password);
    return candidate === hash;
  }
  function newId(){
    return (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2)));
  }

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  async function api(path, opts){
    opts = opts || {};
    const method = (opts.method || 'GET').toUpperCase();
    let body = {};
    if(opts.body){ try { body = JSON.parse(opts.body); } catch(e){} }

    function requireAuth(){
      const email = getSessionEmail();
      if(!email || !getUsers()[email]) throw makeError(401, 'Not signed in.');
      return email;
    }

    // ---- auth ----
    if(path === '/api/auth/signup' && method === 'POST'){
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if(!name) throw makeError(400, 'Name is required.');
      if(name.length > 100) throw makeError(400, 'Name is too long.');
      if(!EMAIL_RE.test(email) || email.length > 254) throw makeError(400, 'Enter a valid email address.');
      if(password.length < 6) throw makeError(400, 'Password must be at least 6 characters.');
      if(password.length > 200) throw makeError(400, 'Password is too long.');
      const users = getUsers();
      if(users[email]) throw makeError(409, 'An account with this email already exists. Try logging in instead.');
      users[email] = { email, name, passwordHash: await hashPassword(password), createdAt: Date.now() };
      saveUsers(users);
      setSessionEmail(email);
      return { email, name };
    }

    if(path === '/api/auth/login' && method === 'POST'){
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const users = getUsers();
      const user = users[email];
      if(!user) throw makeError(404, 'No account found with that email. Try signing up.');
      if(!(await verifyPassword(password, user.passwordHash))) throw makeError(401, 'Incorrect password.');
      setSessionEmail(email);
      return { email: user.email, name: user.name };
    }

    if(path === '/api/auth/logout' && method === 'POST'){
      setSessionEmail(null);
      return { ok: true };
    }

    if(path === '/api/auth/me' && method === 'GET'){
      const email = getSessionEmail();
      const user = email ? getUsers()[email] : null;
      if(!user){ setSessionEmail(null); return { user: null }; }
      return { user: { email: user.email, name: user.name } };
    }

    if(path === '/api/auth/forgot-password' && method === 'POST'){
      const email = String(body.email || '').trim().toLowerCase();
      const newPassword = String(body.newPassword || '');
      if(newPassword.length < 6) throw makeError(400, 'New password must be at least 6 characters.');
      if(newPassword.length > 200) throw makeError(400, 'New password is too long.');
      const users = getUsers();
      const user = users[email];
      if(!user) throw makeError(404, 'No account found with that email.');
      user.passwordHash = await hashPassword(newPassword);
      saveUsers(users);
      return { ok: true };
    }

    // ---- account ----
    if(path === '/api/account/name' && method === 'PATCH'){
      const email = requireAuth();
      const name = String(body.name || '').trim();
      if(!name) throw makeError(400, 'Name is required.');
      if(name.length > 100) throw makeError(400, 'Name is too long.');
      const users = getUsers();
      users[email].name = name;
      saveUsers(users);
      return { ok: true, name };
    }

    if(path === '/api/account/password' && method === 'POST'){
      const email = requireAuth();
      const current = String(body.currentPassword || '');
      const next = String(body.newPassword || '');
      if(next.length < 6) throw makeError(400, 'New password must be at least 6 characters.');
      if(next.length > 200) throw makeError(400, 'New password is too long.');
      const users = getUsers();
      const user = users[email];
      if(!(await verifyPassword(current, user.passwordHash))) throw makeError(401, 'Current password is incorrect.');
      user.passwordHash = await hashPassword(next);
      saveUsers(users);
      return { ok: true };
    }

    if(path === '/api/account' && method === 'DELETE'){
      const email = requireAuth();
      const users = getUsers();
      delete users[email];
      saveUsers(users);
      wipeUserData(email);
      setSessionEmail(null);
      return { ok: true };
    }

    // ---- bulk data ----
    if(path === '/api/data' && method === 'GET'){
      return getUserData(requireAuth());
    }

    // ---- checkins ----
    if(path === '/api/data/checkins' && method === 'POST'){
      const email = requireAuth();
      const data = getUserData(email);
      const id = String(body.id || newId());
      const entry = {
        id,
        ts: Number(body.ts) || Date.now(),
        value: Math.max(1, Math.min(10, Number(body.value) || 5)),
        note: String(body.note || '').slice(0, 140),
        tags: Array.isArray(body.tags) ? body.tags : [],
      };
      const idx = data.checkins.findIndex((c) => c.id === id);
      if(idx !== -1) data.checkins[idx] = entry; else data.checkins.push(entry);
      saveUserData(email, data);
      return { id };
    }

    let m;
    if((m = path.match(/^\/api\/data\/checkins\/([^/]+)$/)) && method === 'DELETE'){
      const email = requireAuth();
      const data = getUserData(email);
      data.checkins = data.checkins.filter((c) => c.id !== decodeURIComponent(m[1]));
      saveUserData(email, data);
      return { ok: true };
    }

    if(path === '/api/data/checkins/clear' && method === 'POST'){
      const email = requireAuth();
      const data = getUserData(email);
      data.checkins = [];
      saveUserData(email, data);
      return { ok: true };
    }

    // ---- workouts ----
    if(path === '/api/data/workouts' && method === 'POST'){
      const email = requireAuth();
      const data = getUserData(email);
      const id = String(body.id || newId());
      const entry = {
        id,
        category: String(body.category || 'other'),
        minutes: Math.max(1, Math.min(240, Number(body.minutes) || 1)),
        note: String(body.note || '').slice(0, 140),
        ts: Number(body.ts) || Date.now(),
        source: body.source ? String(body.source) : null,
      };
      const idx = data.workouts.findIndex((w) => w.id === id);
      if(idx !== -1) data.workouts[idx] = entry; else data.workouts.push(entry);
      saveUserData(email, data);
      return { id };
    }

    if((m = path.match(/^\/api\/data\/workouts\/([^/]+)$/)) && method === 'DELETE'){
      const email = requireAuth();
      const data = getUserData(email);
      data.workouts = data.workouts.filter((w) => w.id !== decodeURIComponent(m[1]));
      saveUserData(email, data);
      return { ok: true };
    }

    if(path === '/api/data/workouts/clear' && method === 'POST'){
      const email = requireAuth();
      const data = getUserData(email);
      data.workouts = [];
      saveUserData(email, data);
      return { ok: true };
    }

    // ---- goals ----
    if(path === '/api/data/goals' && method === 'POST'){
      const email = requireAuth();
      const data = getUserData(email);
      data.goals = {
        checkinTarget: Math.max(1, Math.min(7, Number(body.checkinTarget) || 7)),
        trainingTarget: Math.max(1, Math.min(14, Number(body.trainingTarget) || 3)),
        mindfulTarget: Math.max(10, Math.min(600, Number(body.mindfulTarget) || 60)),
      };
      saveUserData(email, data);
      return { ok: true };
    }

    // ---- reminders ----
    if(path === '/api/data/reminders' && method === 'POST'){
      const email = requireAuth();
      const data = getUserData(email);
      data.reminder = {
        enabled: !!body.enabled,
        time: /^\d{2}:\d{2}$/.test(body.time) ? body.time : '20:00',
      };
      saveUserData(email, data);
      return { ok: true };
    }

    // ---- device ----
    if(path === '/api/data/device' && method === 'POST'){
      const email = requireAuth();
      const data = getUserData(email);
      data.device = body.info || null;
      saveUserData(email, data);
      return { ok: true };
    }

    if(path === '/api/data/device' && method === 'DELETE'){
      const email = requireAuth();
      const data = getUserData(email);
      data.device = null;
      saveUserData(email, data);
      return { ok: true };
    }

    throw makeError(404, 'Not found.');
  }

  window.api = api;
})();
