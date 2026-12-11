import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const output = '.tailwind.check.css';

try {
  execFileSync(
    process.execPath,
    ['node_modules/tailwindcss/lib/cli.js', '-i', './src/tailwind.css', '-o', output, '--minify'],
    { stdio: 'inherit' }
  );
  const committed = fs.readFileSync('tailwind.css');
  const generated = fs.readFileSync(output);
  if (!committed.equals(generated)) {
    console.error('tailwind.css 與來源不同步，請執行 npm run build:css 後重新提交。');
    process.exitCode = 1;
  }
} finally {
  fs.rmSync(output, { force: true });
}
