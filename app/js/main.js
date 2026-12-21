// Arranque de Protop: pantalla de carga → inicio de sesión → proyectos → editor
import { $, esc, ico, toast, modal, closeModal, confirmBox, promptBox, menu, sleep } from './ui.js';
import { logoSVG } from './logo.js';
import { mountSplash } from './splash.js';
import { VERSION } from './version.js';
import * as auth from './auth.js';
import * as store from './store.js';
import * as PR from './project.js';
import * as plat from './platform.js';
import { S, applyTheme, applyLayout } from './settings.js';
import { openEditor, closeEditor, bindFileInputs, syncTools, fit, renderPanel } from './editor.js';
import * as sync from './sync.js';

let user = null;
let update = null;
const show = (id) => ['login', 'home', 'editor'].forEach((s) => $(s).classList.toggle('hide', s !== id));

/* ============ arranque ============ */
async function boot() {
  applyTheme(); applyLayout();
  const showSplash = !plat.desktop; // en la computadora la pantalla de carga sale en su propia ventana
  const sp = $('splash');
  if (showSplash) mountSplash(sp, VERSION); else sp.remove();
  const t0 = performance.now();
  await store.openStore(); store.persist();
  bindFileInputs(); bindStatic(); paintUpd(false);
  user = auth.current();
  if (showSplash) { const wait = 2900 - (performance.now() - t0); if (wait > 0) await sleep(wait); sp.classList.add('out'); setTimeout(() => sp.remove(), 500); }
  if (user) { goHome(); verifyAccount(); } else showLogin();
  plat.appReady();
  plat.desktop?.onOpenFile?.((f) => { if (user) openFile(new File([f.data], f.name)); else toast('Inicia sesión para abrir el proyecto'); });
  if (S.autoUpdate) setTimeout(() => checkUpdates(false), 4000);
  setInterval(() => checkUpdates(false), 30 * 60 * 1000);
  setInterval(() => { if (user) verifyAccount(); }, 6 * 60 * 60 * 1000);
}

/* ============ inicio de sesión (cuenta RAIKI, la misma de ArkiPro) ============ */
function showLogin(msg) {
  show('login'); $('lgLogo').innerHTML = logoSVG();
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
  if (r === 'closed') { if (!$('editor').classList.contains('hide')) await closeEditor(); user = null; showLogin('Tu sesión se cerró. Vuelve a entrar con tu cuenta RAIKI.'); }
}

/* ============ proyectos ============ */
async function goHome() {
  if (!$('editor').classList.contains('hide')) { await closeEditor(); }
  document.body.classList.remove('focus', 'cine');
  show('home');
  $('hBrand').innerHTML = logoSVG() + 'Protop';
  const first = (user.name || user.email).split(' ')[0];
  $('hHello').textContent = `Hola, ${first}`;
  $('hAcct').innerHTML = `<b>${esc((user.name || user.email)[0].toUpperCase())}</b>${esc(user.email)}`;
  $('hTheme').innerHTML = ico(S.theme === 'dark' ? 'sun' : 'moon');
  await renderProjects();
  sync.setOpen(null); sync.kick(300);
}
async function renderProjects() {
  const g = $('pgrid'); const q = $('hSearch').value.trim().toLowerCase();
  let list = (await store.listProjects(user.email).catch(() => [])) || [];
  list.sort((a, b) => b.updated - a.updated);
  if (q) list = list.filter((p) => p.name.toLowerCase().includes(q));
  if (!list.length) { g.innerHTML = `<div class="pempty">${q ? 'No hay proyectos con ese nombre.' : 'Todavía no tienes proyectos. Toca <b>Nuevo proyecto</b> para empezar tu primera prueba de lápiz.'}</div>`; return; }
  g.innerHTML = list.map((p) => `<div class="pcard" data-id="${esc(p.id)}"><div class="th">${p.thumb && p.thumb.startsWith('data:image/') ? `<img alt="" src="${p.thumb}">` : ''}</div>
    <div class="pi"><div style="flex:1;min-width:0"><div class="pn">${esc(p.name)}</div><div class="pm">${p.drawings || 0} dibujos · ${p.length || 1} fot. · ${p.w}×${p.h} · ${when(p.updated)}</div></div>
    <button class="ib" data-more title="Opciones">${ico('more')}</button></div></div>`).join('');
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
  show('editor'); openEditor(P, editorHooks); $('eTheme').innerHTML = ico(S.theme === 'dark' ? 'sun' : 'moon');
  setTimeout(fit, 80);
}
const editorHooks = { onLayout: (m) => { S.layout = m; S.save(); applyLayout(); import('./editor.js').then((e) => e.renderPanel()); setTimeout(fit, 60); toast(m === 'tablet' ? 'Modo tablet: lienzo grande y herramientas al costado' : 'Modo estudio: todas las herramientas a la vista'); }, onHome: () => goHome(), onNew: () => newProject(), onOpenFile: () => $('fProj').click(), onSettings: () => settings(), onHelp: () => help(), onTheme: () => toggleTheme() };

const SIZES = [['HD', 1280, 720, 'Liviano y rápido en la tablet'], ['Full HD', 1920, 1080, 'Más detalle, usa más memoria'], ['Cuadrado', 1080, 1080, 'Instagram'], ['Vertical', 1080, 1920, 'TikTok, Reels, Shorts'], ['4:3 clásico', 1440, 1080, 'Como el papel de animación'], ['Pequeño', 960, 540, 'Muchísimos dibujos, muy rápido']];
function newProject() {
  let sel = 0;
  const b = modal(`<h2>Nuevo proyecto</h2><p>Elige el tamaño del lienzo de tu animación.</p>
    <label class="fld">Nombre<input id="npN" value="Animación ${new Date().toLocaleDateString('es-PE')}"></label>
    <div id="npS">${SIZES.map((s, i) => `<button class="opt ${i ? '' : 'on'}" data-i="${i}"><span><b>${s[0]} · ${s[1]} × ${s[2]}</b><small>${s[3]}</small></span></button>`).join('')}
    <button class="opt" data-i="c"><span><b>Personalizado</b><small>Escribe el ancho y alto</small></span></button></div>
    <div class="grid2 hide" id="npC"><label class="fld">Ancho<input id="npW" type="number" value="1600" min="64" max="4096"></label><label class="fld">Alto<input id="npH" type="number" value="900" min="64" max="4096"></label></div>
    <label class="fld">Velocidad<select id="npF"><option value="12">12 fps (animación en dos)</option><option value="24" selected>24 fps (cine)</option><option value="30">30 fps (video)</option><option value="15">15 fps</option><option value="8">8 fps</option></select></label>
    <div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="npOk">Crear proyecto</button></div>`, { wide: true });
  b.querySelector('#npS').onclick = (e) => { const o = e.target.closest('[data-i]'); if (!o) return; sel = o.dataset.i; b.querySelectorAll('#npS .opt').forEach((x) => x.classList.toggle('on', x === o)); $('npC').classList.toggle('hide', sel !== 'c'); };
  b.querySelector('#npOk').onclick = async () => {
    let w, h; if (sel === 'c') { w = Math.max(64, Math.min(4096, +$('npW').value | 0)); h = Math.max(64, Math.min(4096, +$('npH').value | 0)); } else [, w, h] = SIZES[+sel];
    const P = PR.createProject({ owner: user.email, name: $('npN').value.trim() || 'Animación', w, h, fps: +$('npF').value, mode: 'etapas' });
    closeModal(); await PR.save(P, ''); startEditor(P);
  };
}
async function openFile(file) {
  if (!file) return;
  const b = modal(`<h2>Abriendo proyecto…</h2><div class="bar"><i id="ofBar"></i></div>`);
  try { const P = await PR.fromFile(file, user.email, (v) => ($('ofBar').style.width = v * 100 + '%')); await PR.save(P, ''); closeModal(); if (!$('editor').classList.contains('hide')) await closeEditor(); startEditor(P); toast('Proyecto abierto'); }
  catch (e) { closeModal(); toast('Ese archivo no es un proyecto de Protop'); }
}

/* ============ ajustes, ayuda, tema ============ */
function toggleTheme() { S.theme = S.theme === 'dark' ? 'light' : 'dark'; S.save(); applyTheme(); $('hTheme').innerHTML = $('eTheme').innerHTML = ico(S.theme === 'dark' ? 'sun' : 'moon'); }
function settings() {
  const b = modal(`<h2>Ajustes</h2>
    <h3>Lápiz y tableta gráfica</h3>
    <label class="fld">Sensibilidad a la presión<select id="stC"><option value="0.6">Suave: con poca presión ya sale grueso</option><option value="1">Normal</option><option value="1.6">Firme: hay que apretar más</option><option value="2.2">Muy firme</option></select></label>
    <label class="chk"><input type="checkbox" id="stPen"> Solo el lápiz dibuja (los dedos mueven y hacen zoom, así la palma no raya)</label>
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="stMouse"> Con el mouse, simular presión según la velocidad</label>
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="stRot"> Girar el lienzo con dos dedos</label>
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="stTap"> Toque con dos dedos = deshacer · con tres = rehacer</label>
    <label class="fld">Tiempo quieto para hacer una forma perfecta<select id="stH"><option value="300">Rápido (0,3 s)</option><option value="450">Normal (0,45 s)</option><option value="700">Lento (0,7 s)</option></select></label>
    <h3>Apariencia</h3>
    <label class="chk"><input type="checkbox" id="stDark"> Tema oscuro</label>
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="stLefty"> Soy zurdo (herramientas a la derecha)</label>
    <label class="fld">Pantalla del editor<select id="stLay"><option value="tablet">Modo tablet: lienzo grande, herramientas al costado</option><option value="studio">Modo estudio: todo a la vista</option></select></label>
    <label class="chk"><input type="checkbox" id="stPalm" > Al usar el lápiz, el dedo solo mueve el lienzo (palma automática)</label>
    <h3>Cuenta RAIKI</h3>
    <p style="margin:0 0 10px">${esc(user?.name || '')} · ${esc(user?.email || '')}</p>
    <div class="row"><button id="stName">${ico('user')}Cambiar nombre</button><button id="stPass">${ico('lock')}Cambiar contraseña</button><button id="stOut">${ico('logout')}Cerrar sesión</button></div>
    <h3>Actualizaciones</h3>
    <p style="margin:0 0 10px">Versión ${VERSION} · ${plat.where === 'desktop' ? 'Computadora' : plat.where === 'android' ? 'Tablet Android' : 'Navegador'}</p>
    <label class="chk"><input type="checkbox" id="stAuto"> Buscar actualizaciones solo</label>
    <div class="row" style="margin-top:10px"><button id="stUpd">${ico('refresh')}Buscar actualización ahora</button></div>
    <div class="mbtns"><button class="primary" data-close>Listo</button></div>`, { wide: true });
  $('stC').value = String(S.curve); $('stPen').checked = S.penOnly; $('stMouse').checked = S.mouseSpeed; $('stRot').checked = S.twoFingerRotate; $('stTap').checked = S.twoTapUndo;
  $('stH').value = String(S.shapeHold); $('stLay').value = S.layout; $('stPalm').checked = S.autoPalm; $('stDark').checked = S.theme === 'dark'; $('stLefty').checked = S.lefty; $('stAuto').checked = S.autoUpdate;
  const bind = (id, fn) => ($(id).onchange = (e) => { fn(e.target); S.save(); syncTools?.(); });
  bind('stC', (t) => (S.curve = +t.value)); bind('stPen', (t) => (S.penOnly = t.checked)); bind('stMouse', (t) => (S.mouseSpeed = t.checked));
  bind('stRot', (t) => (S.twoFingerRotate = t.checked)); bind('stTap', (t) => (S.twoTapUndo = t.checked)); bind('stH', (t) => (S.shapeHold = +t.value));
  bind('stDark', (t) => { S.theme = t.checked ? 'dark' : 'light'; applyTheme(); }); bind('stAuto', (t) => (S.autoUpdate = t.checked));
  bind('stLay', (t) => { S.layout = t.value; applyLayout(); renderPanel(); setTimeout(fit, 60); }); bind('stPalm', (t) => (S.autoPalm = t.checked));
  bind('stLefty', (t) => { S.lefty = t.checked; const r = $('rail'); r.style.order = S.lefty ? 2 : 0; applyLayout(); setTimeout(fit, 60); });
  $('stName').onclick = () => promptBox('Tu nombre', 'Nombre', user.name, (v) => { auth.rename(user.email, v); user.name = v; toast('Nombre cambiado'); });
  $('stPass').onclick = () => {
    const m = modal(`<h2>Cambiar contraseña</h2><p>Cambia la contraseña de tu cuenta RAIKI: también cambia para ArkiPro y Kivo.</p><label class="fld">Contraseña nueva (mínimo ${auth.MIN_CLAVE} caracteres)<input id="cpN" type="password" autocomplete="new-password"></label><label class="fld">Repítela<input id="cpN2" type="password" autocomplete="new-password"></label><p class="err" id="cpE"></p><div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="cpOk">Cambiar</button></div>`);
    m.querySelector('#cpOk').onclick = async () => { if ($('cpN').value !== $('cpN2').value) { $('cpE').textContent = 'Las contraseñas no coinciden'; return; } try { await auth.changePassword(user.email, $('cpN').value); closeModal(); toast('Contraseña cambiada'); } catch (e) { $('cpE').textContent = auth.explain(e); } };
  };
  $('stOut').onclick = async () => { closeModal(); if (!$('editor').classList.contains('hide')) await closeEditor(); await auth.logout(); user = null; showLogin(); };
  $('stUpd').onclick = () => { closeModal(); checkUpdates(true); };
}
function help() {
  modal(`<h2>Ayuda rápida</h2>
    <h3>Con el lápiz y los dedos</h3>
    <div class="kbd"><kbd>Mantén quieto</kbd><span>Al terminar un trazo, deja el lápiz quieto un momento: se vuelve línea, círculo, elipse, rectángulo, triángulo o arco perfecto. Sin soltar, mueve para ajustar el tamaño.</span>
    <kbd>2 dedos</kbd><span>Arrastra para mover, pellizca para zoom y gira libremente, como en Procreate. Un toque rápido con dos dedos deshace; con tres, rehace.</span>
    <kbd>Palma automática</kbd><span>Cuando usas el lápiz, el dedo ya no raya: solo mueve el lienzo.</span>
    <kbd>Solo lápiz</kbd><span>Botón del lápiz arriba: la palma y los dedos ya no dibujan.</span>
    <kbd>Presión</kbd><span>Funciona con el lápiz de la tablet y con tabletas gráficas (Wacom, Huion, XP-Pen). Ajusta la sensibilidad en Ajustes.</span></div>
    <h3>Sin capas: Boceto → Vector → Color</h3>
    <p>Cada dibujo tiene tres pestañas que van siempre juntas. Bocetea en <b>Boceto</b>; en <b>Vector</b> toca <b>Pasar a vector</b> para limpiar el boceto o repásalo con tinta; en <b>Color</b> usa el <b>Bote</b> o <b>Pintar zona</b> para colorear sin tapar la línea. El boceto se ve suave debajo y puedes ocultarlo con el ojo.</p>
    <h3>Tamaño y opacidad</h3>
    <p>Sube o baja las barras del costado. Sin soltar, aleja el dedo hacia un lado para ajustar más fino.</p>
    <h3>Color rápido</h3>
    <p>Arrastra el círculo de color y suéltalo dentro de una zona para pintarla. En la pestaña Color, <b>Pintar los demás</b> lleva esos colores a los otros dibujos.</p>
    <h3>Tus pinceles</h3>
    <p>Toca el pincel dos veces para abrir la lista. La estrella lo pone en Favoritos, arriba de la lista; <b>Crear pincel</b> e <b>Importar</b> agregan los tuyos (.brush y .brushset de Procreate, .abr de Photoshop o una imagen). Se sincronizan con tu cuenta.</p>
    <h3>Opciones de un dibujo</h3>
    <p>Mantén presionado un dibujo abajo (o clic derecho): duplicar, mover, copiar, elegir varios o eliminar. Mantén y mueve para cambiar el orden; con el mouse, solo arrástralo.</p>
    <h3>Pantalla</h3>
    <p><b>Modo tablet</b>: lienzo grande, herramientas al costado y la animación pequeña abajo. <b>Modo estudio</b>: todas las herramientas a la vista. El botón <b>PRO</b> del Modo tablet muestra las herramientas del estudio sin salir. Cambia de modo en Ajustes.</p>
    <h3>Atajos de teclado</h3>
    <div class="kbd"><kbd>B · E · G · K · L · T</kbd><span>Pincel, borrador, bote, pintar zona, lazo, texto</span><kbd>V · H · Z · I</kbd><span>Transformar, mover vista, zoom, gotero</span>
    <kbd>, .  ← →</kbd><span>Dibujo anterior / siguiente</span><kbd>↑ ↓</kbd><span>Cambiar de pestaña (Boceto, Vector, Color)</span>
    <kbd>Espacio</kbd><span>Mantén para mover la vista · Shift+Espacio o P: reproducir</span><kbd>N</kbd><span>Dibujo en blanco</span>
    <kbd>O</kbd><span>Papel cebolla</span><kbd>Shift</kbd><span>Mientras dibujas: línea recta</span><kbd>[ ]</kbd><span>Tamaño del pincel</span>
    <kbd>R · M · 0</kbd><span>Girar, espejo, ajustar a pantalla</span><kbd>F</kbd><span>Modo enfoque</span>
    <kbd>Ctrl+Z / Ctrl+Y</kbd><span>Deshacer / rehacer</span><kbd>Ctrl+C / Ctrl+V</kbd><span>Copiar / pegar dibujos o recortes</span><kbd>Ctrl+D</kbd><span>Duplicar dibujo</span><kbd>Ctrl+S</kbd><span>Guardar</span><kbd>Ctrl+E</kbd><span>Exportar</span></div>
    <h3>Cómo funciona el tiempo</h3>
    <p>Cada dibujo dura uno o más fotogramas: usa − y + en la barra de reproducción, o arrastra su borde en la Línea de tiempo. A 24 fps, un dibujo que dura 2 fotogramas es animación «en dos».</p>
    <div class="mbtns"><button class="primary" data-close>Entendido</button></div>`, { wide: true });
}

/* ============ actualizaciones (la misma para PC y tablet) ============ */
function paintUpd(busy) {
  for (const id of ['hUpd', 'eUpd']) {
    const el = $(id); if (!el) continue;
    el.classList.toggle('has', !!update); el.classList.toggle('busy', !!busy);
    el.innerHTML = ico('refresh') + (busy ? 'Buscando…' : update ? `Actualizar a ${esc(update.remote.version)}` : 'Actualizar');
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
  for (const id of ['hSync', 'eSync']) { const el = $(id); if (!el) continue; el.dataset.s = st.status; el.innerHTML = ico(st.status === 'offline' ? 'eyeoff' : 'refresh') + `<span>${esc(txt)}</span>`; el.title = st.detail || txt; }
}
function bindStatic() {
  sync.onState(paintSync);
  addEventListener('protop:synced', () => { if (!$('home').classList.contains('hide')) renderProjects(); });
  $('hSync').onclick = $('eSync').onclick = () => { sync.syncAll(); toast(navigator.onLine ? 'Sincronizando con tu cuenta…' : 'Sin internet: se sincroniza cuando vuelva la conexión'); };
  $('lgForm').addEventListener('submit', submitLogin);
  $('lgForgot').onclick = forgot;
  $('hNew').innerHTML = ico('plus') + 'Nuevo proyecto'; $('hNew').onclick = newProject;
  $('hOpenFile').innerHTML = ico('import') + 'Abrir proyecto .protop'; $('hOpenFile').onclick = () => $('fProj').click();
  $('fProj').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; openFile(f); };
  $('hSettings').innerHTML = ico('gear'); $('hSettings').onclick = settings;
  $('hTheme').onclick = toggleTheme;
  $('hAcct').onclick = (e) => menu(e.currentTarget, [
    { icon: 'gear', label: 'Ajustes', run: settings }, { icon: 'help', label: 'Ayuda', run: help },
    { icon: 'logout', label: 'Cerrar sesión', run: async () => { await auth.logout(); user = null; showLogin(); } },
  ]);
  $('hSearch').oninput = () => renderProjects();
  $('pgrid').onclick = (e) => {
    const card = e.target.closest('.pcard'); if (!card) return; const id = card.dataset.id;
    if (e.target.closest('[data-more]')) {
      return menu(e.target.closest('[data-more]'), [
        { icon: 'folder', label: 'Abrir', run: () => openProject(id) },
        { icon: 'text', label: 'Cambiar nombre', run: async () => { const m = await store.getProject(id); promptBox('Nombre del proyecto', 'Nombre', m.name, async (v) => { m.name = v; m.syncDirty = true; m.updated = Date.now(); await store.putProject(m); renderProjects(); sync.kick(500); }); } },
        { icon: 'dup', label: 'Duplicar', run: async () => { await PR.duplicate(id, user.email); renderProjects(); sync.kick(500); } },
        { icon: 'trash', label: 'Borrar', run: async () => { const m = await store.getProject(id); confirmBox('¿Borrar el proyecto?', `«${m.name}» se borrará de este equipo y de la nube (también de tus otros equipos). No se puede recuperar.`, 'Borrar', async () => { await PR.remove(id); renderProjects(); }); } },
      ]);
    }
    openProject(id);
  };
  addEventListener('beforeunload', () => { if (!$('editor').classList.contains('hide')) closeEditor(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !$('editor').classList.contains('hide')) import('./editor.js').then((m) => m.saveNow()); });
}

boot();
