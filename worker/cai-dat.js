import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { connect } from './may-tram.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const webCfg = await fs.readFile(path.join(HERE, '..', 'config.js'), 'utf8').catch(() => '');
let apiUrl = webCfg.match(/API_URL:\s*'([^']+)'/)?.[1] || '';
while (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(apiUrl)) apiUrl = (await rl.question('Dan dia chi Apps Script (ket thuc bang /exec): ')).trim();
for (;;) {
  const secret = (await rl.question('Dan ma ket noi roi bam Enter: ')).trim();
  try {
    await connect(apiUrl, secret)('poll');
    await fs.writeFile(path.join(HERE, 'cau-hinh.json'), JSON.stringify({ apiUrl, secret }, null, 2));
    break;
  } catch (e) { console.log('Chua ket noi duoc: ' + e.message); }
}
rl.close();
if (process.env.APPDATA) { // tự chạy ngầm mỗi khi đăng nhập Windows
  const startup = path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'MaiHomeAuto.vbs');
  // UTF-16 để đường dẫn có dấu tiếng Việt vẫn chạy đúng
  await fs.writeFile(startup, '\ufeffCreateObject("WScript.Shell").Run """' + path.join(HERE, 'chay-ngam.bat') + '""", 0, False\r\n', 'utf16le');
}
console.log('Da ket noi thanh cong.');
