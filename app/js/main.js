// Arranque de Protop: pantalla de carga → inicio de sesión → proyectos → editor
import { $, esc, ico, toast, modal, closeModal, confirmBox, promptBox, menu, sleep } from './ui.js';
import { logoSVG } from './logo.js';
import { mountIntro, introDone, introAlways } from './intro.js';
import { VERSION } from './version.js';
import * as auth from './auth.js';
import * as store from './store.js';
import * as PR from './project.js';
import * as plat from './platform.js';
import { S, applyTheme, applyLayout } from './settings.js';
import { openEditor, closeEditor, bindFileInputs, syncTools, fit, renderPanel } from './editor.js';
import * as sync from './sync.js';
import { LESSONS, playLesson, lessonProject, openLesson } from './learn.js';
import * as FD from './folders.js';
import { PRIVACY, TERMS } from './legal.js';

let user = null;
let update = null;
const show = (id) => ['login', 'home', 'editor'].forEach((s) => $(s).classList.toggle('hide', s !== id));

/* ============ arranque ============ */
async function boot() {
  applyTheme(); applyLayout();
  // la escena de carga ocupa toda la pantalla; en la computadora empezó en su ventana y aquí solo se abre
  const sp = $('splash'), scene = mountIntro(sp, VERSION), skip = () => { scene.skip(); setTimeout(() => (sp.dataset.skip = 1), 700); }; sp.onpointerdown = skip;
  if (plat.desktop) { const link = (v) => { try { const o = JSON.parse(v || 'null'); if (o && Date.now() - o.began < 20000) { scene.sync(o); if (o.skip) skip(); } } catch (e) {} }; const o = localStorage.getItem('protop-splash'); try { if (o && Date.now() - JSON.parse(o).began < 2500) link(o); } catch (e) {} addEventListener('storage', (e) => { if (e.key === 'protop-splash') link(e.newValue); }); }
  const t0 = performance.now();
  await store.openStore(); store.persist();
  bindFileInputs(); bindStatic(); paintUpd(false);
  user = auth.current();
  const least = plat.desktop ? 3500 : 0; while ((performance.now() - t0 < least || !scene.over()) && !sp.dataset.skip) await sleep(40);
  introDone();
  setTimeout(() => scene.out(), 60);
  if (user) { goHome(); verifyAccount(); } else showLogin();
  plat.appReady();
  plat.desktop?.onOpenFile?.((f) => { if (user) openFile(new File([f.data], f.name)); else toast('Inicia sesión para abrir el proyecto'); });
  if (S.autoUpdate) setTimeout(() => checkUpdates(false), 4000);
  setInterval(() => checkUpdates(false), 30 * 60 * 1000);
  setInterval(() => { if (user) verifyAccount(); }, 6 * 60 * 60 * 1000);
}

// Rebote de una pelota en papel cebolla: rojo lo de antes, verde lo de después
function bounceArt() {
  const pts = [[70, 250, 0], [130, 150, 0], [205, 92, 0], [285, 96, 0], [355, 165, 0], [405, 268, 0], [440, 372, 1], [490, 262, 0], [560, 190, 0], [640, 176, 0], [715, 232, 0], [770, 372, 1]], n = pts.length;
  const ball = ([x, y, sq], cls, st) => `<ellipse class="${cls}" style="${st}" cx="${x}" cy="${y}" rx="${sq ? 45 : 34}" ry="${sq ? 24 : 34}"/>`;
  return `<svg viewBox="0 0 840 470" preserveAspectRatio="xMidYMid meet"><path class="ba-floor" d="M20 400H820"/>${[['ba-n', 1], ['ba-p', -1], ['ba-c', 0]].map(([c, o]) => pts.map((p, i) => ball(p, 'ba ' + c, `animation-delay:${(((i - o) % n + n) % n) * 0.14 - n * 0.14}s`)).join('')).join('')}
    ${pts.map((p, i) => `<rect class="ba-t" x="${24 + i * 66.4}" y="430" width="60" height="12" rx="3"/><rect class="ba ba-k" x="${24 + i * 66.4}" y="430" width="60" height="12" rx="3" style="animation-delay:${i * 0.14 - n * 0.14}s"/>`).join('')}</svg>`;
}

/* ============ inicio de sesión (cuenta RAIKI, la misma de ArkiPro) ============ */
function showLogin(msg) {
  show('login'); $('lgLogo').innerHTML = logoSVG({ tile: false, mono: 'currentColor' }); $('lgArt').innerHTML = bounceArt();
  const recent = auth.accounts().slice(0, 3);
  $('lgRecent').innerHTML = recent.map((a) => `<button type="button" data-e="${esc(a.email)}"><b>${esc((a.name || a.email)[0].toUpperCase())}</b>${esc(a.email)}</button>`).join('');
  $('lgRecent').onclick = (e) => { const b = e.target.closest('[data-e]'); if (b) { $('lgEmail').value = b.dataset.e; $('lgPass').focus(); } };
  if (recent.length && !$('lgEmail').value) $('lgEmail').value = recent[0].email;
  $('lgErr').textContent = msg || '';
  setTimeout(() => ($('lgEmail').value ? $('lgPass') : $('lgEmail')).focus(), 300);
}
async function submitLogin(e) {
  e.preventDefault(); const err = $('lgErr'); err.textContent = '';
  const email = $('lgEmail').value, pass = $('lgPass').value;
  if (!auth.validEmail(email)) { err.textContent = 'Revisa que el correo esté bien escrito, por ejemplo tu@arquizo.com'; return; }
  if (!pass) { err.textContent = 'Escribe tu contraseña.'; $('lgPass').focus(); return; }
  const go = $('lgGo'); go.disabled = true; go.textContent = 'Entrando…';
  try {
    user = await auth.login(email, pass, $('lgRemember').checked);
    auth.reportUse(VERSION);
    $('lgPass').value = '';
    const f = document.querySelector('.lg-form form');
    await f.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-16px)' }], { duration: 260, fill: 'forwards' }).finished;
    f.getAnimations().forEach((a) => a.cancel());
    goHome();
  } catch (x) { err.textContent = auth.explain(x); document.querySelector('.lg-form form').animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 260 }); }
  go.disabled = false; go.textContent = 'Entrar';
}
function forgot() {
  modal(`<h2>Olvidé mi contraseña</h2><p>Protop usa tu cuenta RAIKI, la misma de ArkiPro y Kivo. Para tener una contraseña nueva, genérala desde el panel RAIKI (en la ficha de la cuenta) o pídesela a quien administra tu cuenta. Con esa misma entras aquí.</p><div class="mbtns"><button class="primary" data-close>Entendido</button></div>`);
}
// Con internet, confirma que la cuenta sigue activa; si se cerró (contraseña cambiada o cuenta suspendida), pide entrar
async function verifyAccount() {
  const r = await auth.verify();
  if (r === 'ok') auth.reportUse(VERSION);
  if (r === 'closed') { if (!$('editor').classList.contains('hide')) await closeEditor(); user = null; showLogin('Tu sesión se cerró. Vuelve a entrar con tu cuenta RAIKI.'); }
}

/* ============ proyectos ============ */
async function goHome() {
  if (!$('editor').classList.contains('hide')) { await closeEditor(); }
  document.body.classList.remove('focus', 'cine');
  $('toast').classList.remove('show');
  show('home');
  $('hBrand').innerHTML = logoSVG({ tile: false, mono: 'currentColor' });
  homeView('open'); $('hSearch').value = '';
  await renderProjects();
  sync.setOpen(null); sync.kick(300);
}
function legal([t, h]) { modal(`<h2>${t}</h2><div class="legal">${h}</div><div class="mbtns"><button class="primary" data-close>Listo</button></div>`, { wide: true }); }
function homeView(v) {
  document.querySelectorAll('[data-hv]').forEach((b) => { b.classList.toggle('on', b.dataset.hv === v); b.setAttribute('aria-current', b.dataset.hv === v ? 'page' : 'false'); });
  for (const [k, id] of [['open', 'hvOpen'], ['learn', 'hvLearn']]) $(id).classList.toggle('hide', k !== v);
  $('hMain').scrollTop = 0; if (v === 'learn') renderLearn();
}
function renderLearn() {
  const g = $('lGrid'); if (g.firstChild) return;
  g.innerHTML = LESSONS.map((l) => `<button class="pcard" data-l="${l.id}"><span class="th"><canvas width="480" height="270"></canvas></span><span class="pi"><span><b class="pn">${esc(l.t)}</b><span class="pm">${esc(l.s)}</span></span></span></button>`).join('');
  g.querySelectorAll('canvas').forEach((c, i) => playLesson(c, LESSONS[i]));
  g.onclick = (e) => { const b = e.target.closest('[data-l]'); if (b) openLesson(LESSONS.find((l) => l.id === b.dataset.l), async (L) => { const P = lessonProject(L, user.email); await PR.save(P, cover(P)); startEditor(P); }); };
  $('lHelp').innerHTML = HELP.map(([t, h]) => `<details><summary>${t}${ico('down')}</summary><div>${h}</div></details>`).join('');
}
const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function cover(P) { const c = document.createElement('canvas'); c.width = 360; c.height = Math.round(360 * P.h / P.w); const x = c.getContext('2d'); x.fillStyle = P.paper; x.fillRect(0, 0, c.width, c.height); x.drawImage(P.layers.find((L) => L.kind === 'boceto').cels[0].c, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.75); }
let here = null; // carpeta abierta en el inicio
const nd = (p) => (p.mode === 'etapas' ? Math.round((p.drawings || 0) / 3) : p.drawings || 0);
const img = (p) => (p.thumb && p.thumb.startsWith('data:image/') ? `<img alt="" draggable="false" loading="lazy" src="${p.thumb}">` : '');
const count = (n) => (n ? `${n} ${n === 1 ? 'animación' : 'animaciones'}` : 'Vacía');
const allProjects = async () => ((await store.listProjects(user.email).catch(() => [])) || []).sort((a, b) => b.updated - a.updated);
const inFolder = (p) => (FD.folder(user.email, p.folder) ? p.folder : null); // si la carpeta ya no existe, vuelve al inicio
async function renderProjects() {
  const q = plain($('hSearch').value.trim()), list = await allProjects(); if (here && !FD.folder(user.email, here)) here = null;
  const F = FD.folder(user.email, here);
  const card = (p) => `<div class="pcard doc" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="Abrir ${esc(p.name)}"><div class="th">${img(p)}</div>
    <div class="dcap"><div><b class="pn">${esc(p.name)}</b><span class="pm">${nd(p)} ${nd(p) === 1 ? 'dibujo' : 'dibujos'} · ${((p.length || 1) / (p.fps || 24)).toLocaleString('es-PE', { maximumFractionDigits: 1 })} s · ${when(p.updated)}</span></div><button data-more title="Opciones" aria-label="Opciones de ${esc(p.name)}">${ico('more')}</button></div></div>`;
  $('hSearch').classList.toggle('hide', !q && list.length < 10);
  $('fHead').classList.toggle('hide', !F || !!q); if (F) $('fHead').innerHTML = `<button id="fBack" data-drop="" title="Volver a todos los documentos">${ico('prev')}<span>Documentos</span></button><h1 style="--fc:${F.color}">${ico('folder')}<span>${esc(F.name)}</span></h1><button class="ib" id="fMore" title="Opciones de la carpeta" aria-label="Opciones de la carpeta">${ico('more')}</button><button id="fAdd">${ico('plus')}<span>Agregar animaciones</span></button>`;
  const roots = !F && !q && (list.length || FD.folders(user.email).length); $('fGrid').classList.toggle('hide', !roots);
  $('fGrid').innerHTML = roots ? FD.folders(user.email).map((f) => { const n = list.filter((p) => p.folder === f.id).length; return `<div class="fold" data-f="${esc(f.id)}" data-drop="${esc(f.id)}" style="--fc:${f.color}" tabindex="0" role="button" aria-label="Carpeta ${esc(f.name)}">${ico('folder')}<span><b>${esc(f.name)}</b><small>${count(n)}</small></span><button data-fmore title="Opciones de la carpeta" aria-label="Opciones de ${esc(f.name)}">${ico('more')}</button></div>`; }).join('') + `<button class="fold new" id="fNew">${ico('plus')}<span>Nueva carpeta</span></button>` : '';
  const show = q ? list.filter((p) => plain(p.name).includes(q)) : list.filter((p) => inFolder(p) === (F ? F.id : null));
  $('pgrid').innerHTML = show.map(card).join('') || (q ? '<div class="pempty">No hay proyectos con ese nombre.</div>' : F ? '<div class="pempty mid">Esta carpeta está vacía.</div>' : '');
}
async function moveTo(ids, f) {
  for (const id of ids) { const m = await store.getProject(id); if (!m || (m.folder || null) === (f || null)) continue; m.folder = f || null; m.syncDirty = true; m.updated = (m.updated || Date.now()) + 1; await store.putProject(m); }
  await renderProjects(); sync.kick(500); const F = FD.folder(user.email, f); toast((ids.length === 1 ? 'Animación movida' : `${ids.length} animaciones movidas`) + (F ? ` a «${F.name}»` : ' a Documentos'));
}
// crear o editar una carpeta: nombre y color
function folderBox(f, done) {
  let color = f?.color || FD.COLORS[FD.folders(user.email).length % FD.COLORS.length];
  const b = modal(`<h2>${f ? 'Editar carpeta' : 'Nueva carpeta'}</h2><label class="fld">Nombre<input id="fdN" maxlength="60" value="${esc(f?.name || '')}" placeholder="Por ejemplo: Prácticas"></label>
    <div class="fcols" role="group" aria-label="Color">${FD.COLORS.map((c, i) => `<button data-c="${c}" style="--fc:${c}" aria-label="Color ${i + 1}">${ico('folder')}</button>`).join('')}</div>
    <div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="fdOk">${f ? 'Guardar' : 'Crear carpeta'}</button></div>`);
  const paint = () => b.querySelectorAll('[data-c]').forEach((x) => { x.classList.toggle('on', x.dataset.c === color); x.setAttribute('aria-pressed', x.dataset.c === color); }); paint();
  b.querySelectorAll('[data-c]').forEach((x) => (x.onclick = () => { color = x.dataset.c; paint(); }));
  const i = b.querySelector('#fdN'), go = () => { const name = i.value.trim(); if (!name) { i.focus(); return toast('Ponle un nombre a la carpeta'); } closeModal(); const id = FD.saveFolder(user.email, { id: f?.id, name, color }); done ? done(id) : renderProjects(); };
  b.querySelector('#fdOk').onclick = go; i.onkeydown = (e) => { if (e.key === 'Enter') go(); }; setTimeout(() => { i.focus(); i.select(); }, 40);
}
function folderMenu(a, id) {
  const f = FD.folder(user.email, id); if (!f) return;
  menu(a, [
    { icon: 'text', label: 'Cambiar nombre o color', run: () => folderBox(f) }, { icon: 'plus', label: 'Agregar animaciones', run: () => addTo(id) }, '-',
    { icon: 'trash', label: 'Borrar carpeta', danger: true, run: () => confirmBox('¿Borrar la carpeta?', `Se borra «${f.name}», pero no tus animaciones: vuelven a Documentos.`, 'Borrar carpeta', () => { FD.deleteFolder(user.email, id); if (here === id) here = null; renderProjects(); }) },
  ]);
}
function pickFolder(id, now) {
  const L = FD.folders(user.email), b = modal(`<h2>Mover a una carpeta</h2><div class="flist">${now ? `<button data-to="">${ico('home')}<span>Documentos</span></button>` : ''}${L.filter((f) => f.id !== now).map((f) => `<button data-to="${esc(f.id)}" style="--fc:${f.color}">${ico('folder')}<span>${esc(f.name)}</span></button>`).join('')}<button id="flN">${ico('plus')}<span>Nueva carpeta</span></button></div><div class="mbtns"><button data-close>Cancelar</button></div>`);
  b.querySelectorAll('[data-to]').forEach((x) => (x.onclick = () => { closeModal(); moveTo([id], x.dataset.to); })); b.querySelector('#flN').onclick = () => folderBox(null, (f) => moveTo([id], f));
}
async function addTo(fid) {
  const L = (await allProjects()).filter((p) => p.folder !== fid); if (!L.length) return toast('No hay otras animaciones para agregar');
  const on = new Set(), b = modal(`<h2>Agregar a «${esc(FD.folder(user.email, fid).name)}»</h2><div class="fpick">${L.map((p) => `<button data-p="${esc(p.id)}" aria-pressed="false"><span class="th">${img(p)}</span><b>${esc(p.name)}</b><small>${esc(FD.folder(user.email, p.folder)?.name || '')}</small></button>`).join('')}</div><div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="fpOk" disabled>Agregar</button></div>`, { wide: true });
  b.querySelector('.fpick').onclick = (e) => { const x = e.target.closest('[data-p]'); if (!x) return; const id = x.dataset.p; on.has(id) ? on.delete(id) : on.add(id); x.classList.toggle('on', on.has(id)); x.setAttribute('aria-pressed', on.has(id)); b.querySelector('#fpOk').disabled = !on.size; b.querySelector('#fpOk').textContent = on.size ? `Agregar ${on.size}` : 'Agregar'; };
  b.querySelector('#fpOk').onclick = () => { closeModal(); moveTo([...on], fid); };
}
// arrastrar una animación a una carpeta: con el mouse directo; con el dedo o el lápiz, mantén presionado y mueve
function bindDrag() {
  const root = $('hvOpen'); let d = null, eat = false;
  const quit = () => { if (!d) return; clearTimeout(d.t); d.g?.remove(); d.el.classList.remove('lifted'); document.querySelectorAll('.dropon').forEach((x) => x.classList.remove('dropon')); document.body.classList.remove('fdrag'); d = null; };
  const lift = () => { if (!d || d.g) return; eat = true; const r = d.el.querySelector('.th').getBoundingClientRect(); d.g = d.el.querySelector('.th').cloneNode(true); d.g.className = 'fghost'; d.g.style.height = 150 * r.height / r.width + 'px'; document.body.append(d.g); d.el.classList.add('lifted'); document.body.classList.add('fdrag'); put(); };
  const put = () => { d.g.style.transform = `translate(${d.x - 75}px,${d.y - 50}px)`; const o = document.elementFromPoint(d.x, d.y)?.closest('[data-drop]'); if (o !== d.over) { d.over?.classList.remove('dropon'); o?.classList.add('dropon'); d.over = o; } };
  root.addEventListener('pointerdown', (e) => { eat = false; quit(); const el = e.target.closest('.pcard'); if (!el || e.button || e.target.closest('[data-more]')) return; d = { el, id: el.dataset.id, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, mouse: e.pointerType === 'mouse', p: e.pointerId }; if (!d.mouse) d.t = setTimeout(() => { navigator.vibrate?.(15); lift(); }, 380); });
  addEventListener('pointermove', (e) => { if (!d || e.pointerId !== d.p) return; d.x = e.clientX; d.y = e.clientY; if (!d.g) { if (Math.hypot(d.x - d.sx, d.y - d.sy) < 9) return; if (!d.mouse) return quit(); lift(); } put(); });
  addEventListener('pointerup', (e) => { if (!d || e.pointerId !== d.p) return; const { g, over, id, el, x, y, sx, sy } = d; quit(); if (!g) return; if (over) moveTo([id], over.dataset.drop); else if (Math.hypot(x - sx, y - sy) < 9) cardMenuHome(el.querySelector('[data-more]'), id); });
  addEventListener('pointercancel', quit);
  root.addEventListener('touchmove', (e) => { if (d?.g) e.preventDefault(); }, { passive: false }); root.addEventListener('contextmenu', (e) => { if (e.target.closest('.pcard')) e.preventDefault(); });
  root.addEventListener('click', (e) => { if (eat) { eat = false; e.stopPropagation(); e.preventDefault(); } }, true);
}
async function cardMenuHome(a, id) {
  const m = await store.getProject(id); if (!m) return;
  menu(a, [
    { icon: 'folder', label: 'Abrir', run: () => openProject(id) },
    { icon: 'text', label: 'Cambiar nombre', run: () => promptBox('Nombre de la animación', 'Nombre', m.name, async (v) => { const n = await store.getProject(id); n.name = v; n.syncDirty = true; n.updated = Date.now(); await store.putProject(n); renderProjects(); sync.kick(500); }) },
    { icon: 'folderin', label: 'Mover a una carpeta', run: () => pickFolder(id, inFolder(m)) },
    { icon: 'dup', label: 'Duplicar', run: async () => { await PR.duplicate(id, user.email); renderProjects(); sync.kick(500); } }, '-',
    { icon: 'trash', label: 'Borrar', danger: true, run: () => confirmBox('¿Borrar la animación?', `«${m.name}» se borrará de este equipo y de la nube (también de tus otros equipos). No se puede recuperar.`, 'Borrar', async () => { await PR.remove(id); renderProjects(); }) },
  ]);
}
// fotos o escaneos: cada imagen es un dibujo en el Boceto, para dibujar encima
async function fromPhotos(files) {
  files = [...files].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); if (!files.length) return;
  modal(`<h2>${files.length === 1 ? 'Abriendo la foto…' : `Abriendo ${files.length} fotos…`}</h2><div class="bar"><i id="phBar"></i></div>`);
  let P = null, n = 0;
  for (const f of files) {
    try {
      const bmp = await createImageBitmap(f);
      if (!P) { const k = Math.min(1, 1920 / Math.max(bmp.width, bmp.height)), ev = (v) => Math.max(64, Math.round(v * k / 2) * 2); P = PR.createProject({ owner: user.email, name: files.length === 1 ? f.name.replace(/\.[^.]+$/, '') : 'Animación con fotos', w: ev(bmp.width), h: ev(bmp.height), fps: 24 }); }
      if (n) P.layers.forEach((L) => L.cels.push(PR.newCel(P)));
      const c = P.layers.find((L) => L.kind === 'boceto').cels[n], s = Math.min(P.w / bmp.width, P.h / bmp.height), w = bmp.width * s, h = bmp.height * s;
      c.c.getContext('2d').drawImage(bmp, (P.w - w) / 2, (P.h - h) / 2, w, h); c._drawn = true; c.dirty = true; if (files.length > 1) P.layers.forEach((L) => (L.cels[n].hold = 2)); bmp.close?.(); n++;
    } catch (e) { console.warn(e); }
    if ($('phBar')) $('phBar').style.width = n / files.length * 100 + '%'; await sleep(0);
  }
  closeModal(); if (!P) return toast('No se pudo abrir esa imagen');
  P.al = P.layers.findIndex((L) => L.kind === 'linea'); P.folder = here; await PR.save(P, cover(P)); startEditor(P); toast(n === 1 ? 'La foto está en Boceto. Dibuja encima en Vector.' : `${n} fotos en Boceto. Dibuja encima en Vector.`, 3500);
}
function when(t) {
  const d = (Date.now() - t) / 1000; if (d < 60) return 'ahora'; if (d < 3600) return `hace ${Math.floor(d / 60)} min`; if (d < 86400) return `hace ${Math.floor(d / 3600)} h`;
  return new Date(t).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
}
async function openProject(id) {
  const b = modal(`<h2>Abriendo…</h2><div class="bar"><i id="opBar"></i></div>`);
  const P = await PR.load(id, (v) => ($('opBar').style.width = v * 100 + '%'));
  closeModal(); if (!P) return toast('No se encontró el proyecto');
  startEditor(P);
}
function startEditor(P) {
  sync.setOpen(P);
  show('editor'); openEditor(P, editorHooks);
  setTimeout(fit, 80);
}
const editorHooks = { onUpdate: () => (update ? updateBox() : checkUpdates(true)), onHome: () => goHome(), onNew: () => newProject(), onOpenFile: () => $('fProj').click(), onSettings: () => settings(), onHelp: () => help(), onTheme: () => toggleTheme() };

const SIZES = [['HD', 1280, 720, 'Liviano y rápido en la tablet'], ['Full HD', 1920, 1080, 'Más detalle, usa más memoria'], ['4K', 3840, 2160, 'Máximo detalle, ideal en la PC y para animaciones cortas'], ['Cuadrado', 1080, 1080, 'Instagram'], ['Vertical', 1080, 1920, 'TikTok, Reels, Shorts'], ['4:3 clásico', 1440, 1080, 'Como el papel de animación'], ['Pequeño', 960, 540, 'Muchísimos dibujos, muy rápido']];
const inHome = () => !$('home').classList.contains('hide');
async function newProject() {
  const used = new Set((await allProjects()).map((p) => p.name)); let num = 1; while (used.has('Animación ' + num)) num++;
  let sel = 0;
  const shape = (w, h) => { const k = 46 / Math.max(w, h); return `<i style="width:${Math.round(w * k)}px;height:${Math.round(h * k)}px"></i>`; };
  const b = modal(`<h2>Nuevo proyecto</h2>
    <label class="fld">Nombre<input id="npN" value="Animación ${num}"></label>
    <h3>Forma del lienzo</h3><div id="npS" class="shapes">${SIZES.map((s, i) => `<button class="${i ? '' : 'on'}" data-i="${i}"><span class="shp">${shape(s[1], s[2])}</span><b>${s[0]}</b><small>${s[1]} × ${s[2]}</small><small>${s[3]}</small></button>`).join('')}
    <button data-i="c"><span class="shp"><i class="dash"></i></span><b>A tu medida</b><small>Escribe ancho y alto</small></button></div>
    <div class="grid2 hide" id="npC"><label class="fld">Ancho<input id="npW" type="number" value="1600" min="64" max="4096"></label><label class="fld">Alto<input id="npH" type="number" value="900" min="64" max="4096"></label></div>
    <label class="fld">Velocidad<select id="npF"><option value="12">12 fps (menos dibujos)</option><option value="24" selected>24 fps (cine)</option><option value="30">30 fps (video)</option><option value="15">15 fps</option><option value="8">8 fps</option></select></label>
    <div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="npOk">${ico('plus')}Crear proyecto</button></div>`, { wide: true });
  b.querySelector('#npS').onclick = (e) => { const o = e.target.closest('[data-i]'); if (!o) return; sel = o.dataset.i; b.querySelectorAll('#npS button').forEach((x) => x.classList.toggle('on', x === o)); $('npC').classList.toggle('hide', sel !== 'c'); };
  b.querySelector('#npOk').onclick = async () => {
    let w, h; if (sel === 'c') { w = Math.max(64, Math.min(4096, +$('npW').value | 0)); h = Math.max(64, Math.min(4096, +$('npH').value | 0)); } else [, w, h] = SIZES[+sel];
    const P = PR.createProject({ owner: user.email, name: $('npN').value.trim() || 'Animación', w, h, fps: +$('npF').value, mode: 'etapas' });
    P.folder = inHome() ? here : null; closeModal(); await PR.save(P, ''); startEditor(P);
  };
}
async function openFile(file) {
  if (!file) return;
  const b = modal(`<h2>Abriendo proyecto…</h2><div class="bar"><i id="ofBar"></i></div>`);
  try { const P = await PR.fromFile(file, user.email, (v) => ($('ofBar').style.width = v * 100 + '%')); P.folder = inHome() ? here : null; await PR.save(P, ''); closeModal(); if (!$('editor').classList.contains('hide')) await closeEditor(); startEditor(P); toast('Proyecto abierto'); }
  catch (e) { closeModal(); toast('Ese archivo no es un proyecto de Protop'); }
}

/* ============ ajustes, ayuda, tema ============ */
function toggleTheme() { S.theme = S.theme === 'dark' ? 'light' : 'dark'; S.save(); applyTheme(); syncTools(); }
function settings() {
  const sw = (id, t, d = '') => `<label class="chk sw"><span>${t}${d ? `<small>${d}</small>` : ''}</span><input type="checkbox" id="${id}"></label>`;
  modal(`<h2>Ajustes</h2><div class="sets">
    <section><h3>Lápiz</h3>
    <label class="fld">Sensibilidad a la presión<select id="stC"><option value="0.6">Suave: con poca presión ya sale grueso</option><option value="1">Normal</option><option value="1.6">Firme: hay que apretar más</option><option value="2.2">Muy firme</option></select></label>
    <label class="fld">Tiempo quieto para la forma perfecta<select id="stH"><option value="300">Rápido (0,3 s)</option><option value="450">Normal (0,45 s)</option><option value="700">Lento (0,7 s)</option></select></label>
    ${sw('stPen', 'Solo el lápiz dibuja', 'Los dedos mueven y hacen zoom')}${sw('stPalm', 'Palma automática', 'Al usar el lápiz, el dedo solo mueve el lienzo')}${sw('stMouse', 'Presión con el mouse', 'Según la velocidad del trazo')}</section>
    <section><h3>Gestos</h3>${sw('stRot', 'Girar el lienzo con dos dedos')}${sw('stTap', 'Deshacer con un toque', 'Dos dedos deshacen, tres rehacen')}
    <h3>Pantalla</h3>${sw('stPro', 'Herramientas Pro', 'Línea de tiempo, X-Sheet, zoom, giro y más')}${sw('stDark', 'Tema oscuro')}<div class="hand" role="group" aria-label="Mano con la que dibujas"><button data-hand="0">${ico('brush')}Diestro</button><button data-hand="1">${ico('brush', 'fx')}Zurdo</button></div></section>
    <section><h3>Cuenta RAIKI</h3><p>${esc(user?.name || '')}<br>${esc(user?.email || '')}</p>
    <div class="col"><button id="stName">${ico('user')}Cambiar nombre</button><button id="stPass">${ico('lock')}Cambiar contraseña</button><button id="stOut">${ico('logout')}Cerrar sesión</button></div></section>
    <section><h3>Actualizaciones</h3><p>Versión ${VERSION} · ${plat.where === 'desktop' ? 'Computadora' : plat.where === 'android' ? 'Tablet Android' : 'Navegador'}</p>
    ${sw('stAuto', 'Buscar actualizaciones solo')}${sw('stIntro', 'Al abrir, la historia completa de Fenso')}<div class="col"><button id="stUpd">${ico('refresh')}Buscar ahora</button></div></section></div>
    <div class="mbtns"><button class="primary" data-close>Listo</button></div>`, { wide: true });
  $('stC').value = String(S.curve); $('stPen').checked = S.penOnly; $('stMouse').checked = S.mouseSpeed; $('stRot').checked = S.twoFingerRotate; $('stTap').checked = S.twoTapUndo;
  $('stH').value = String(S.shapeHold); $('stPro').checked = S.pro; $('stPalm').checked = S.autoPalm; $('stDark').checked = S.theme === 'dark'; $('stAuto').checked = S.autoUpdate; $('stIntro').checked = introAlways();
  const bind = (id, fn) => ($(id).onchange = (e) => { fn(e.target); S.save(); syncTools?.(); });
  bind('stC', (t) => (S.curve = +t.value)); bind('stPen', (t) => (S.penOnly = t.checked)); bind('stMouse', (t) => (S.mouseSpeed = t.checked));
  bind('stRot', (t) => (S.twoFingerRotate = t.checked)); bind('stTap', (t) => (S.twoTapUndo = t.checked)); bind('stH', (t) => (S.shapeHold = +t.value));
  bind('stDark', (t) => { S.theme = t.checked ? 'dark' : 'light'; applyTheme(); }); bind('stAuto', (t) => (S.autoUpdate = t.checked)); bind('stIntro', (t) => introAlways(t.checked));
  bind('stPro', (t) => { S.pro = t.checked; applyLayout(); renderPanel(); setTimeout(fit, 60); }); bind('stPalm', (t) => (S.autoPalm = t.checked));
  const hand = () => document.querySelectorAll('[data-hand]').forEach((b) => { const on = !!+b.dataset.hand === !!S.lefty; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); hand();
  document.querySelectorAll('[data-hand]').forEach((b) => (b.onclick = () => { S.lefty = !!+b.dataset.hand; S.save(); applyLayout(); hand(); setTimeout(fit, 60); }));
  $('stName').onclick = () => promptBox('Tu nombre', 'Nombre', user.name, (v) => { auth.rename(user.email, v); user.name = v; toast('Nombre cambiado'); });
  $('stPass').onclick = () => {
    const m = modal(`<h2>Cambiar contraseña</h2><p>Cambia la contraseña de tu cuenta RAIKI: también cambia para ArkiPro y Kivo.</p><label class="fld">Contraseña nueva (mínimo ${auth.MIN_CLAVE} caracteres)<input id="cpN" type="password" autocomplete="new-password"></label><label class="fld">Repítela<input id="cpN2" type="password" autocomplete="new-password"></label><p class="err" id="cpE"></p><div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="cpOk">Cambiar</button></div>`);
    m.querySelector('#cpOk').onclick = async () => { if ($('cpN').value !== $('cpN2').value) { $('cpE').textContent = 'Las contraseñas no coinciden'; return; } try { await auth.changePassword(user.email, $('cpN').value); closeModal(); toast('Contraseña cambiada'); } catch (e) { $('cpE').textContent = auth.explain(e); } };
  };
  $('stOut').onclick = async () => { closeModal(); if (!$('editor').classList.contains('hide')) await closeEditor(); await auth.logout(); user = null; showLogin(); };
  $('stUpd').onclick = () => { closeModal(); checkUpdates(true); };
}
const HELP = [
  ['Con el lápiz y los dedos', `<div class="kbd"><kbd>Mantén quieto</kbd><span>Al terminar un trazo, deja el lápiz quieto un momento: se vuelve línea, círculo, elipse, rectángulo, triángulo o arco perfecto. Sin soltar, mueve para ajustar el tamaño.</span>
    <kbd>2 dedos</kbd><span>Arrastra para mover, pellizca para zoom y gira libremente, como en Procreate. Un toque rápido con dos dedos deshace; con tres, rehace.</span>
    <kbd>Palma automática</kbd><span>Cuando usas el lápiz, el dedo ya no raya: solo mueve el lienzo.</span>
    <kbd>Solo lápiz</kbd><span>En Ajustes, o arriba con Pro encendido: la palma y los dedos ya no dibujan.</span>
    <kbd>Presión</kbd><span>Funciona con el lápiz de la tablet y con tabletas gráficas (Wacom, Huion, XP-Pen). Ajusta la sensibilidad en Ajustes.</span></div>`],
  ['Tres pasos: Boceto, Vector y Color', `<p>Cada dibujo tiene tres pasos que van siempre juntos. Bocetea en <b>Boceto</b>; en <b>Vector</b> toca <b>Pasar a vector</b> para limpiar el boceto o repásalo con tinta; en <b>Color</b> usa el <b>Bote</b> o <b>Pintar zona</b> para colorear sin tapar la línea. El boceto se ve suave debajo y con el ojo lo ocultas o cambias su intensidad.</p>`],
  ['Tamaño y opacidad', `<p>Sube o baja las barras del costado. Sin soltar, aleja el dedo hacia un lado para ajustar más fino.</p>`],
  ['Color rápido', `<p>Arrastra el círculo de color y suéltalo dentro de una zona para pintarla. En el paso Color, <b>Pintar los demás</b> lleva esos colores a los otros dibujos.</p>`],
  ['Tus pinceles', `<p>Toca el pincel que está debajo del color para abrir la lista. La estrella lo pone en Favoritos, arriba de la lista; <b>Crear pincel</b> e <b>Importar</b> agregan los tuyos (.brush y .brushset de Procreate, .abr de Photoshop o una imagen). Se sincronizan con tu cuenta.</p>`],
  ['Los dibujos de abajo', `<p>El ancho de cada dibujo es su tiempo: arrastra su borde derecho para alargarlo o acortarlo. Toca el dibujo elegido y cambia su tiempo ahí mismo con − y +; «Todos» pone ese tiempo a todos. Mantén presionado un dibujo para duplicar, mover, copiar, borrar o elegir varios. Mantén y mueve para cambiar el orden; con el mouse, solo arrástralo.</p>`],
  ['Ruta del movimiento', `<p>Toca el botón de la ruta, debajo de deshacer y rehacer, y dibuja la línea por donde va a pasar tu personaje. Cada marca es un dibujo y el punto grande es en el que estás. Puedes cambiar cuántas marcas hay y cómo se reparten. Con <b>Editar</b> mueves los puntos de la curva, y con <b>Listo</b> queda transparente para que dibujes encima. Es solo una guía: no sale en el video.</p>`],
  ['Pro', `<p>El botón <b>Pro</b> muestra la línea de tiempo, la X-Sheet, el zoom, el giro, las rectas, las guías y la reproducción por partes. Tócalo otra vez para ocultarlos.</p>`],
  ['Atajos de teclado', `<div class="kbd"><kbd>B · E · G · K · L · T</kbd><span>Pincel, borrador, bote, pintar zona, lazo, texto</span><kbd>V · H · Z · I</kbd><span>Transformar, mover vista, zoom, gotero</span>
    <kbd>, .  ← →</kbd><span>Dibujo anterior / siguiente</span><kbd>↑ ↓</kbd><span>Cambiar de paso (Boceto, Vector, Color)</span>
    <kbd>Espacio</kbd><span>Mantén para mover la vista · Shift+Espacio o P: reproducir</span><kbd>N</kbd><span>Dibujo en blanco</span>
    <kbd>O</kbd><span>Papel cebolla</span><kbd>Shift</kbd><span>Mientras dibujas: línea recta</span><kbd>[ ]</kbd><span>Tamaño del pincel</span>
    <kbd>R · M · 0</kbd><span>Girar, espejo, ajustar a pantalla</span><kbd>F</kbd><span>Solo el lienzo</span>
    <kbd>Ctrl+Z / Ctrl+Y</kbd><span>Deshacer / rehacer</span><kbd>Ctrl+C / Ctrl+V</kbd><span>Copiar / pegar dibujos o recortes</span><kbd>Ctrl+D</kbd><span>Duplicar dibujo</span><kbd>Ctrl+S</kbd><span>Guardar</span><kbd>Ctrl+E</kbd><span>Exportar</span></div>`],
  ['Cómo funciona el tiempo', `<p>Cada dibujo dura uno o más fotogramas: arrastra su borde derecho, o tócalo y usa − y +. Las marcas de abajo son sus fotogramas y la morada es donde estás. A 24 fps, un dibujo que dura 2 fotogramas es animación «en dos».</p>`],
];
function help() { modal(`<h2>Ayuda</h2><div class="lhelp">${HELP.map(([t, h], i) => `<details ${i ? '' : 'open'}><summary>${t}${ico('down')}</summary><div>${h}</div></details>`).join('')}</div><div class="mbtns"><button class="primary" data-close>Entendido</button></div>`, { wide: true }); }

/* ============ actualizaciones (la misma para PC y tablet) ============ */
function paintUpd(busy) {
  for (const id of ['hUpd', 'eUpd']) {
    const el = $(id); if (!el) continue;
    el.classList.toggle('hide', !update && !busy); el.classList.toggle('has', !!update); el.classList.toggle('busy', !!busy);
    el.innerHTML = ico('refresh') + (busy ? 'Buscando…' : update ? `Actualizar a ${esc(update.remote.version)}` : '');
    el.onclick = () => (update ? updateBox() : checkUpdates(true));
  }
}
async function checkUpdates(manual) {
  if (manual) paintUpd(true);
  try {
    const r = await plat.checkUpdate(); update = r.state === 'latest' ? null : r;
    paintUpd(false);
    if (manual) { if (update) updateBox(); else toast(`Ya tienes la última versión (${VERSION})`); }
  } catch (e) { paintUpd(false); if (manual) toast('No se pudo buscar actualizaciones. Revisa tu internet.'); }
}
function updateBox() {
  const v = update.remote;
  const b = modal(`<h2>Protop ${esc(v.version)} está lista</h2><p>${esc(v.notes || 'Mejoras y correcciones.')}</p>
    ${update.state === 'installer' ? `<p class="small">Esta versión trae cambios grandes y necesita ${plat.android ? 'instalar el APK nuevo (Android te pedirá confirmar)' : 'el instalador nuevo'}.</p>` : '<p class="small">Se descarga dentro de la app y se reinicia sola. Tus proyectos no se tocan.</p>'}
    <div class="bar hide" id="upBar"><i></i></div><p class="small mute" id="upMsg"></p>
    <div class="mbtns"><button data-close>Después</button><button class="primary" id="upGo">${ico('refresh')}Actualizar ahora</button></div>`);
  b.querySelector('#upGo').onclick = async () => {
    b.querySelector('#upGo').disabled = true; b.querySelector('#upBar').classList.remove('hide');
    try {
      if (!$('editor').classList.contains('hide')) await closeEditor();
      const r = await plat.applyUpdate(update, (p) => (b.querySelector('#upBar i').style.width = p + '%'));
      $('upMsg').textContent = r === 'permission' ? 'Permite a Protop instalar apps y vuelve a tocar «Actualizar ahora».' : r === 'external' ? 'Se abrió la página de descarga del instalador nuevo.' : 'Reiniciando…';
      if (r === 'permission') b.querySelector('#upGo').disabled = false;
    } catch (e) { $('upMsg').textContent = 'No se pudo actualizar: ' + (e?.message || e); b.querySelector('#upGo').disabled = false; }
  };
}

/* ============ eventos fijos ============ */
function paintSync(st) {
  const txt = { idle: 'Nube', syncing: 'Sincronizando…', ok: 'Sincronizado', offline: 'Sin internet · guardado en el equipo', nosession: 'Vuelve a entrar para sincronizar', error: 'No se pudo sincronizar' }[st.status] || 'Nube';
  for (const id of ['hSync', 'eSync']) { const el = $(id); if (!el) continue; el.dataset.s = st.status; el.innerHTML = ico({ ok: 'cloudok', offline: 'cloudoff', error: 'cloudoff', nosession: 'cloudoff', syncing: 'refresh' }[st.status] || 'cloud'); el.title = st.detail || txt; el.setAttribute('aria-label', txt); }
}
function bindStatic() {
  sync.onState(paintSync);
  addEventListener('protop:synced', () => { if (!$('home').classList.contains('hide')) renderProjects(); });
  $('hSync').onclick = $('eSync').onclick = () => { sync.syncAll(); toast(navigator.onLine ? 'Sincronizando con tu cuenta…' : 'Sin internet: se sincroniza cuando vuelva la conexión'); };
  $('lgForm').addEventListener('submit', submitLogin);
  $('lgForgot').onclick = forgot;
  const tile = (id, i, t) => { $(id).innerHTML = ico(i); $(id).title = t; $(id).setAttribute('aria-label', t); };
  tile('hOpenFile', 'folder', 'Abrir desde una carpeta'); tile('hPhotos', 'image', 'Fotos'); tile('hNew', 'plus', 'Nuevo');
  document.querySelectorAll('[data-hv]').forEach((b) => (b.onclick = () => { if (b.dataset.hv === 'open' && b.classList.contains('on')) { here = null; $('hSearch').value = ''; renderProjects(); } homeView(b.dataset.hv); }));
  const pick = (id, fn) => { const i = $(id); i.onchange = () => { const f = [...i.files]; i.value = ''; if (f.length) fn(f); }; i.click(); };
  $('hSettings').innerHTML = ico('gear'); $('hSettings').onclick = settings; $('hInfo').innerHTML = ico('help');
  $('hInfo').onclick = (e) => menu(e.currentTarget, [{ icon: 'lock', label: 'Política de privacidad', run: () => legal(PRIVACY) }, { icon: 'paper', label: 'Términos y condiciones', run: () => legal(TERMS) }]);
  $('hPhotos').onclick = () => pick('fPhotos', fromPhotos);
  $('hNew').onclick = newProject;
  $('hOpenFile').onclick = () => $('fProj').click();
  $('fProj').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && /^image\//.test(f.type)) fromPhotos([f]); else openFile(f); };
  $('home').ondragover = (e) => e.preventDefault(); $('home').ondrop = (e) => { e.preventDefault(); const f = [...e.dataTransfer.files]; if (!f.length) return; if (/\.(protop|zip)$/i.test(f[0].name)) openFile(f[0]); else fromPhotos(f); };
  $('hSearch').oninput = () => renderProjects();
  bindDrag();
  const openF = (id) => { here = id || null; $('hMain').scrollTop = 0; renderProjects(); };
  $('fGrid').onclick = (e) => { const m = e.target.closest('[data-fmore]'), f = e.target.closest('[data-f]'); if (e.target.closest('#fNew')) return folderBox(); if (m) return folderMenu(m, f.dataset.f); if (f) openF(f.dataset.f); };
  $('fGrid').onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('[data-f]')) openF(e.target.dataset.f); };
  $('fHead').onclick = (e) => { if (e.target.closest('#fBack')) openF(null); else if (e.target.closest('#fMore')) folderMenu($('fMore'), here); else if (e.target.closest('#fAdd')) addTo(here); };
  $('pgrid').onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('.pcard')) openProject(e.target.dataset.id); };
  $('pgrid').onclick = (e) => {
    const card = e.target.closest('.pcard'); if (!card) return; const id = card.dataset.id;
    const mo = e.target.closest('[data-more]'); if (mo) return cardMenuHome(mo, id);
    openProject(id);
  };
  addEventListener('beforeunload', () => { if (!$('editor').classList.contains('hide')) closeEditor(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !$('editor').classList.contains('hide')) import('./editor.js').then((m) => m.saveNow()); });
}

// Justo después de un trazo, el navegador se come el siguiente toque: si no llega el clic, lo damos nosotros
(() => {
  let d = null, got = 0, mine = 0, due = null; const flush = () => { const f = due; due = null; f?.(); };
  addEventListener('pointerdown', (e) => { flush(); const el = e.pointerType !== 'mouse' && e.target.closest?.('button,.card'); d = el ? { el, x: e.clientX, y: e.clientY, t: performance.now() } : null; }, true);
  addEventListener('click', (e) => { if (e.isTrusted && performance.now() - mine < 400) { e.stopPropagation(); e.preventDefault(); return; } got = performance.now(); }, true);
  addEventListener('pointerup', (e) => {
    const k = d; d = null; if (!k || performance.now() - k.t > 380 || Math.hypot(e.clientX - k.x, e.clientY - k.y) > 10) return; const t = performance.now();
    due = () => { if (got >= t || !k.el.isConnected || k.el.disabled) return; k.el.click(); mine = performance.now(); }; setTimeout(flush, 90);
  }, true);
})();

boot();
