// Tomar fotos: en la tablet abre la cámara del equipo; en la computadora, una ventana con la cámara web
import { $, ico, modal, closeModal, toast, mk } from './ui.js';
import { android } from './platform.js';

export async function takePhotos(onFiles) {
  if (android || !navigator.mediaDevices?.getUserMedia) return pick('fCam', onFiles);
  let st; try { st = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, facingMode: 'environment' }, audio: false }); } catch (e) { toast(e.name === 'NotFoundError' ? 'No encontré una cámara en este equipo' : 'No se pudo abrir la cámara. Revisa el permiso o si otro programa la está usando.', 4000); return; }
  const stop = () => st.getTracks().forEach((t) => t.stop()), shots = [];
  const b = modal(`<h2>Cámara</h2><div class="cam"><video autoplay playsinline muted></video><div class="cams"></div></div><div class="mbtns"><button data-close>Cancelar</button><button id="cmT">${ico('photo')}Tomar foto</button><button class="primary" id="cmG" disabled>Usar foto</button></div>`, { wide: true, onClose: stop });
  const v = b.querySelector('video'); v.srcObject = st; const go = b.querySelector('#cmG');
  b.querySelector('#cmT').onclick = async () => {
    if (!v.videoWidth) return; const c = mk(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); shots.push(new File([blob], `foto${String(shots.length + 1).padStart(3, '0')}.jpg`, { type: 'image/jpeg' }));
    const i = document.createElement('img'); i.alt = ''; i.src = URL.createObjectURL(blob); b.querySelector('.cams').append(i); i.scrollIntoView({ inline: 'end', block: 'nearest' });
    go.disabled = false; go.textContent = shots.length === 1 ? 'Usar foto' : `Usar ${shots.length} fotos`;
  };
  go.onclick = () => { stop(); closeModal(); onFiles(shots); };
}
export function pick(id, onFiles) { const i = $(id); i.onchange = () => { const f = [...i.files]; i.value = ''; if (f.length) onFiles(f); }; i.click(); }
