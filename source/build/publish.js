// node publish.js <app.asar> <repo> <ملاحظات...>
const fs = require('fs'), c = require('crypto'), [, , f, g, ...notes] = process.argv, v = require('/home/user/fekra-studio/package.json').version, b = fs.readFileSync(f);
for (const x of fs.readdirSync(g)) if (/^fekra-studio-.*\.asar$/.test(x)) fs.rmSync(`${g}/${x}`);
fs.writeFileSync(`${g}/fekra-studio-${v}.asar`, b); fs.writeFileSync(`${g}/latest.json`, JSON.stringify({ version: v, electron: '45', size: b.length, sha256: c.createHash('sha256').update(b).digest('hex'), notes }, null, 2) + '\n');
