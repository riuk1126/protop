// Guía de movimiento: DICE qué se podría dibujar después. Nunca dibuja nada en el lienzo.
// Cada paso: t = qué dibujar, d = cómo se ve, o = otra posibilidad, h = tiempo sugerido (en fotogramas a 24 fps)
export const ACTIONS = {
  salto: { n: 'Salto', steps: [
    { t: 'Agáchalo un poco', d: 'Dobla las rodillas y lleva los brazos hacia atrás. Es la preparación: avisa que va a saltar.', o: 'Si es un salto grande, agáchalo mucho más.', h: 3 },
    { t: 'Lo más abajo posible', d: 'Cuerpo aplastado y ancho, cabeza hacia abajo. Aquí junta la fuerza.', o: 'Repite casi la misma pose para que se sienta el peso.', h: 4 },
    { t: 'Despegue: estira todo', d: 'Cuerpo largo y delgado, piernas rectas y solo las puntas tocando el piso.', o: 'Exagera el estirón si es estilo chibi.', h: 1 },
    { t: 'Ya en el aire, subiendo', d: 'Sepáralo bastante del dibujo anterior. Los brazos van hacia arriba.', o: 'Deja la ropa y el pelo apuntando hacia abajo: van con retraso.', h: 2 },
    { t: 'El punto más alto', d: 'Recoge las piernas. El cuerpo vuelve a su tamaño normal.', o: 'Haz dos dibujos muy parecidos aquí: parece que flota.', h: 4 },
    { t: 'Empieza a caer', d: 'Bájalo un poco y estira las piernas buscando el piso. El pelo y la ropa quedan arriba.', o: 'Puede mirar hacia donde va a caer.', h: 2 },
    { t: 'Toca el piso', d: 'Pies en el suelo, con el cuerpo todavía estirado.', o: 'Puede caer primero con un pie.', h: 1 },
    { t: 'Aplástalo con el golpe', d: 'Rodillas muy dobladas y cuerpo ancho. Los brazos siguen bajando.', o: 'Agrega un poco de polvo a los lados.', h: 3 },
    { t: 'Se levanta un poquito de más', d: 'Pásate apenas de la pose normal, como un resorte.', o: 'Sáltate este paso si está cansado o pesa mucho.', h: 2 },
    { t: 'Vuelve a la pose normal', d: 'Regresa al dibujo del inicio. El pelo y la ropa llegan al último.', o: 'Deja esta pose más tiempo para que respire.', h: 8 },
  ] },
  caminata: { n: 'Caminata', loop: 0, steps: [
    { t: 'Contacto: piernas abiertas', d: 'El talón de adelante toca el piso y atrás apoya la punta. El brazo contrario va adelante.', o: 'Pasos más cortos si está triste o cansado.', h: 3 },
    { t: 'Bajada: el cuerpo más abajo', d: 'Toda la planta de adelante en el piso, con la rodilla doblada por el peso.', o: 'Bájalo más si es alguien pesado.', h: 3 },
    { t: 'Paso: una pierna cruza a la otra', d: 'Una pierna recta sostiene y la otra pasa doblada a su lado. Brazos cerca del cuerpo.', o: 'Levanta más la rodilla para una caminata alegre.', h: 3 },
    { t: 'Subida: el cuerpo más arriba', d: 'Se empuja con la punta del pie. La otra pierna sale hacia adelante.', o: 'Súbelo más para que parezca que rebota.', h: 3 },
    { t: 'Contacto con la otra pierna', d: 'Igual que el primer contacto, pero con brazos y piernas cambiados.', o: 'Duplica aquel dibujo y úsalo de base.', h: 3 },
    { t: 'Bajada con la otra pierna', d: 'El cuerpo vuelve a su punto más bajo.', o: 'La cabeza puede bajar un dibujo después que el cuerpo.', h: 3 },
    { t: 'Paso con la otra pierna', d: 'La pierna que estaba atrás pasa doblada al lado de la que sostiene.', o: 'Mueve un poco la cadera hacia la pierna de apoyo.', h: 3 },
    { t: 'Subida, y se repite', d: 'El cuerpo más arriba. El siguiente dibujo es otra vez el primer contacto.', o: 'Ya puedes reproducir en bucle para ver si camina parejo.', h: 3 },
  ] },
  carrera: { n: 'Carrera', loop: 0, steps: [
    { t: 'Contacto: cae con el pie adelante', d: 'Cuerpo inclinado hacia adelante y brazos doblados.', o: 'Más inclinado es más rápido.', h: 2 },
    { t: 'Bajada: aplasta la pierna', d: 'Rodilla bien doblada y el cuerpo en su punto más bajo.', o: 'La otra pierna ya viene muy doblada por detrás.', h: 2 },
    { t: 'Empuje: estira la pierna de atrás', d: 'Una línea larga desde el pie hasta la cabeza. La otra rodilla sube adelante.', o: 'Exagera la diagonal del cuerpo.', h: 2 },
    { t: 'En el aire: ningún pie toca', d: 'Piernas abiertas y el cuerpo en su punto más alto.', o: 'Agrega líneas de velocidad atrás.', h: 2 },
    { t: 'Contacto con la otra pierna', d: 'Como el primero, con brazos y piernas cambiados.', o: 'Duplica aquel dibujo y úsalo de base.', h: 2 },
    { t: 'Bajada con la otra pierna', d: 'El cuerpo vuelve a bajar.', o: 'El pelo sube cuando el cuerpo baja.', h: 2 },
    { t: 'Empuje con la otra pierna', d: 'Otra vez la diagonal larga.', o: 'Abre más los brazos.', h: 2 },
    { t: 'En el aire, y se repite', d: 'El siguiente dibujo es otra vez el primer contacto.', o: 'Reproduce en bucle para revisarlo.', h: 2 },
  ] },
  cabeza: { n: 'Girar la cabeza', steps: [
    { t: 'Los ojos se mueven primero', d: 'La cabeza sigue quieta y la mirada ya va hacia ese lado.', o: 'Gírala apenas al lado contrario, como preparación.', h: 3 },
    { t: 'Baja la cabeza y cierra los ojos', d: 'Empieza el giro bajando la barbilla. El giro va en arco, no en línea recta.', o: 'Deja los ojos entreabiertos si es un giro lento.', h: 2 },
    { t: 'La mitad del giro', d: 'La línea del centro de la cara ya cambió de lado. Es el punto más bajo del arco.', o: 'El pelo se queda atrás.', h: 2 },
    { t: 'Casi llega', d: 'Sube la barbilla y empieza a abrir los ojos.', o: 'Pásate un poco de la pose final.', h: 2 },
    { t: 'Pose final del giro', d: 'Ojos abiertos mirando al nuevo lado.', o: 'El pelo sigue de largo antes de quedarse quieto.', h: 3 },
    { t: 'El pelo se acomoda', d: 'La cabeza ya no se mueve: solo cambia el pelo, los aretes o la ropa.', o: 'Agrega un cambio de expresión.', h: 8 },
  ] },
  parpadeo: { n: 'Parpadeo', steps: [
    { t: 'Párpado a la mitad', d: 'Cambia solo los ojos y las cejas apenas bajan.', o: 'Pasa directo a cerrado para un parpadeo rápido.', h: 1 },
    { t: 'Ojos cerrados', d: 'La línea del ojo queda un poco más abajo del centro.', o: 'Mantenlo más tiempo si tiene sueño.', h: 2 },
    { t: 'Se abren a la mitad', d: 'Parecido al primer paso, con el párpado subiendo.', o: 'Aprovecha para cambiar hacia dónde mira.', h: 1 },
    { t: 'Ojos abiertos otra vez', d: 'Vuelve al dibujo inicial.', o: 'Ábrelos un poquito de más si se sorprende.', h: 24 },
  ] },
  saludo: { n: 'Saludar', loop: 3, steps: [
    { t: 'Baja un poco la mano', d: 'La preparación: el brazo va apenas al lado contrario.', o: 'El hombro sube antes que la mano.', h: 2 },
    { t: 'Sube el brazo', d: 'El codo va primero y la mano se queda atrás, doblada.', o: 'Inclina el cuerpo hacia el otro lado.', h: 2 },
    { t: 'Brazo arriba', d: 'La mano llega al último y se abre.', o: 'Agrega la sonrisa aquí.', h: 3 },
    { t: 'Mano hacia un lado', d: 'Gira desde el codo. Los dedos quedan un poco atrás.', o: 'Inclina la cabeza hacia ese lado.', h: 3 },
    { t: 'Mano al centro', d: 'La mano pasa por arriba, formando un arco.', o: 'Sáltate este paso para un saludo más rápido.', h: 2 },
    { t: 'Mano al otro lado', d: 'Como el lado anterior, en espejo. De aquí se repite.', o: 'Haz el movimiento cada vez más pequeño para terminar.', h: 3 },
  ] },
  golpe: { n: 'Golpe o lanzar', steps: [
    { t: 'Lleva el brazo hacia atrás', d: 'El cuerpo gira al lado contrario del golpe.', o: 'Más atrás significa más fuerza.', h: 4 },
    { t: 'Aguanta la carga', d: 'Casi la misma pose, un poquito más atrás.', o: 'Agrega un gesto de esfuerzo en la cara.', h: 4 },
    { t: 'La cadera sale primero', d: 'El cuerpo ya gira y el brazo todavía está atrás.', o: 'Da un paso adelante.', h: 1 },
    { t: 'El golpe', d: 'Brazo totalmente estirado. Sepáralo mucho del dibujo anterior para que sea rápido.', o: 'Dibuja la mano alargada, como una mancha de velocidad.', h: 1 },
    { t: 'Se pasa de largo', d: 'El brazo sigue de largo y el cuerpo se inclina.', o: 'Si golpea algo, haz que el objeto se deforme.', h: 3 },
    { t: 'Regresa a su pose', d: 'Vuelve despacio, con el pelo y la ropa al último.', o: 'Déjalo respirando agitado.', h: 8 },
  ] },
  hablar: { n: 'Hablar', loop: 0, steps: [
    { t: 'Boca cerrada (M, B, P)', d: 'Labios juntos y mandíbula arriba.', o: 'Usa esta boca también para las pausas.', h: 2 },
    { t: 'Boca abierta (A)', d: 'Baja la mandíbula: la cara se alarga un poco.', o: 'Sube las cejas en la palabra importante.', h: 3 },
    { t: 'Boca ancha (E, I)', d: 'Comisuras hacia los lados y dientes visibles.', o: 'Inclina apenas la cabeza.', h: 2 },
    { t: 'Boca redonda (O, U)', d: 'Labios hacia adelante y más pequeña.', o: 'Agrega un parpadeo.', h: 2 },
  ] },
  pelota: { n: 'Pelota que rebota', loop: 0, steps: [
    { t: 'Empieza a caer', d: 'Muy cerca del dibujo anterior: arriba va lento. Forma redonda.', o: 'Muévela también hacia un lado para que avance.', h: 2 },
    { t: 'Cae más rápido', d: 'Deja más distancia que antes y estírala un poco en la dirección en que cae.', o: 'Más distancia es más velocidad.', h: 1 },
    { t: 'Justo antes del piso', d: 'El espacio más grande de todos, y la forma más estirada.', o: 'No la estires si es una pelota dura.', h: 1 },
    { t: 'Aplastada en el piso', d: 'Ancha y bajita. Debe tener el mismo volumen, no hacerse más grande.', o: 'Una pelota pesada se aplasta menos.', h: 1 },
    { t: 'Sale hacia arriba', d: 'Estirada otra vez, con un espacio grande.', o: 'Agrega un poco de polvo en el piso.', h: 1 },
    { t: 'Frena al subir', d: 'Los espacios se achican y vuelve a ser redonda.', o: 'Que llegue más bajo que antes: pierde fuerza.', h: 2 },
    { t: 'Arriba del todo', d: 'Casi quieta. De aquí vuelve a caer.', o: 'Haz cada rebote más bajo hasta que se detenga.', h: 3 },
  ] },
  sorpresa: { n: 'Sorpresa', steps: [
    { t: 'Se encoge', d: 'Cabeza hacia abajo, ojos apretados y hombros arriba.', o: 'Encógelo mucho más si es cómico.', h: 3 },
    { t: 'Se estira de golpe', d: 'Cuerpo largo, ojos enormes, cejas y pelo arriba.', o: 'Los pies pueden despegarse del piso.', h: 2 },
    { t: 'La expresión más fuerte', d: 'Boca abierta y brazos separados del cuerpo.', o: 'Dos dibujos casi iguales, alternados, lo hacen temblar.', h: 6 },
    { t: 'Se acomoda', d: 'Baja a una pose sorprendida, pero más natural.', o: 'Agrega un parpadeo.', h: 8 },
  ] },
  respirar: { n: 'Respirar (quieto)', loop: 0, steps: [
    { t: 'Sube el pecho apenas', d: 'Cambio muy pequeño: pecho y hombros un poquito más arriba.', o: 'La cabeza sube un dibujo después.', h: 8 },
    { t: 'Lo más arriba', d: 'Un poco más que antes. Los brazos se separan apenas.', o: 'Agrega un parpadeo aquí.', h: 8 },
    { t: 'Baja a la mitad', d: 'Suelta el aire: los hombros bajan.', o: 'El pelo se mueve con retraso.', h: 8 },
    { t: 'Vuelve al inicio', d: 'Igual al primer dibujo, para que el bucle no salte.', o: 'Duplica el primer dibujo.', h: 8 },
  ] },
};

// Paso que toca para un dibujo, contando desde el dibujo donde empezó la acción
export function stepFor(id, n) {
  const A = ACTIONS[id]; if (!A) return null; const N = A.steps.length; n = Math.max(0, n);
  if (n < N) return { ...A.steps[n], i: n, N, cycle: false };
  if (A.loop == null) return null;
  const L = N - A.loop; const i = A.loop + ((n - A.loop) % L); return { ...A.steps[i], i, N, cycle: true };
}

/* ---------- comparar los dos últimos dibujos (solo mide, no cambia nada) ---------- */
const W = 160; let cv = null;
export function measure(canvases, w, h) { // caja y centro de lo dibujado, en píxeles del lienzo
  const H = Math.max(1, Math.round(W * h / w)); cv = cv || document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, W, H);
  for (const c of canvases) if (c) x.drawImage(c, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1, sx = 0, sy = 0, n = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = d[(j * W + i) * 4 + 3]; if (a < 14) continue; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; sx += i * a; sy += j * a; n += a; }
  if (!n) return null; const k = w / W;
  return { cx: sx / n * k, cy: sy / n * k, w: (x1 - x0 + 1) * k, h: (y1 - y0 + 1) * k };
}
const px = (v) => { v = Math.abs(v); return v < 20 ? Math.max(1, Math.round(v)) : Math.round(v / 5) * 5; };
function dirTxt(dx, dy, k = 1) {
  dx *= k; dy *= k; const r = []; const big = Math.max(Math.abs(dx), Math.abs(dy));
  if (Math.abs(dx) > big * 0.3) r.push(`${px(dx)} px a la ${dx > 0 ? 'derecha' : 'izquierda'}`);
  if (Math.abs(dy) > big * 0.3) r.push(`${px(dy)} px hacia ${dy > 0 ? 'abajo' : 'arriba'}`);
  return r.join(' y ');
}
export function ideas(a, b, w) { // a = penúltimo dibujo, b = último
  if (!b) return null;
  if (!a) return { t: '¿Qué va a pasar con tu dibujo?', d: 'Elige una acción y te voy diciendo pose por pose. O prueba una de estas ideas:', list: [
    ['Prepáralo', 'antes de moverse, llévalo un poco al lado contrario.'], ['Muévelo poquito', 'los primeros dibujos van muy cerca: así arranca suave.'], ['Dale vida', 'deja el cuerpo igual y cambia solo los ojos o el pelo.']] };
  const dx = b.cx - a.cx, dy = b.cy - a.cy, dist = Math.hypot(dx, dy), gh = b.h / a.h - 1, gw = b.w / a.w - 1;
  if (dist > w * 0.012) return { t: `Se movió ${dirTxt(dx, dy)}`, d: 'Para el siguiente dibujo podrías:', list: [
    ['Seguir parejo', `otros ${dirTxt(dx, dy)}.`], ['Acelerar', `más separado: ${dirTxt(dx, dy, 1.5)}.`], ['Frenar', `más cerca: ${dirTxt(dx, dy, 0.5)}, y luego menos todavía.`]] };
  if (gh < -0.06) return { t: 'Se hizo más bajito', d: 'Parece que se agacha. Podrías:', list: [
    ['Bajar un poco más', 'y sostener esa pose: junta fuerza.'], ['Estirarlo de golpe', 'cuerpo largo hacia arriba, para saltar o pararse.'], ['Dejarlo ahí', 'dale más tiempo a este dibujo.']] };
  if (gh > 0.06) return { t: 'Se estiró hacia arriba', d: 'Podrías:', list: [
    ['Despegarlo del piso', 'el siguiente ya va en el aire.'], ['Volver a lo normal', 'pasándote un poquito, como un resorte.'], ['Mover lo suelto', 'pelo y ropa llegan un dibujo después.']] };
  if (Math.abs(gw) > 0.08) return { t: gw > 0 ? 'Se abrió hacia los lados' : 'Se cerró hacia el centro', d: 'Podrías:', list: [
    [gw > 0 ? 'Abrir un poco más' : 'Cerrar un poco más', 'con un cambio más pequeño que el anterior, para frenar.'], ['Regresar', 'por un camino en arco, no en línea recta.'], ['Mover lo suelto', 'pelo y ropa llegan un dibujo después.']] };
  return { t: 'Casi no cambió', d: 'Los dos últimos dibujos son muy parecidos. Podrías:', list: [
    ['Hacer un cambio más grande', 'para que el movimiento se note.'], ['Sostener la pose', 'sube el tiempo de este dibujo en vez de repetirlo.'], ['Dale vida', 'un parpadeo o el pelo, con el cuerpo quieto.']] };
}
