// Copia la versión de package.json dentro de la app (app/js/version.js)
const fs = require('fs'), path = require('path');
const v = require('../package.json').version;
fs.writeFileSync(path.join(__dirname, '..', 'app', 'js', 'version.js'), `// La escribe scripts/version.js con la versión de package.json\nexport const VERSION = '${v}';\n`);
console.log('Versión ' + v);
