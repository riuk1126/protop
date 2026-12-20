// Arma el paquete de actualización (el mismo para la computadora y la tablet) en la carpeta "site"
const fs = require('fs'), path = require('path'), AdmZip = require('adm-zip');
const pkg = require('../package.json'); const v = pkg.version;
const root = path.join(__dirname, '..'); const out = path.join(root, 'site');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const zip = new AdmZip(); zip.addLocalFolder(path.join(root, 'app')); zip.writeZip(path.join(out, `app-${v}.zip`));
const notes = (process.env.NOTES || pkg.protop.notes || 'Mejoras y correcciones.').replace(/\s*\[[a-z]+\]/gi, '').replace(/^Protop [0-9.]+:\s*/, '').trim();
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({
  version: v, minShell: pkg.protop.minShell, notes, bundle: `app-${v}.zip`, date: new Date().toISOString(),
  apk: 'https://github.com/riuk1126/protop/releases/latest/download/Protop.apk',
}, null, 2));
// también queda la app web para probarla en el navegador
fs.cpSync(path.join(root, 'app'), path.join(out, 'web'), { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), '<!DOCTYPE html><meta charset="utf-8"><title>Protop</title><meta http-equiv="refresh" content="0;url=web/">');
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('Paquete ' + v + ' listo en site/');
