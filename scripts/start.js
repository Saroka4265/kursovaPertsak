// Запуск Electron. VS Code ставить змінну ELECTRON_RUN_AS_NODE,
// і тоді Electron запускається без вікна, тому прибираємо її.
const { spawn } = require('child_process');
const electronPath = require('electron'); // повертає шлях до electron.exe

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, ['.'], { stdio: 'inherit', env });
child.on('close', code => process.exit(code ?? 0));
