// Convierte dibujos grandes a PNG en segundo plano, para que guardar no trabe el lápiz
let c = null;
onmessage = async ({ data: { id, bmp } }) => {
  try {
    if (!c || c.width !== bmp.width || c.height !== bmp.height) c = new OffscreenCanvas(bmp.width, bmp.height);
    const x = c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(bmp, 0, 0); bmp.close();
    postMessage({ id, blob: await c.convertToBlob({ type: 'image/png' }) });
  } catch (e) { postMessage({ id, err: String(e) }); }
};
