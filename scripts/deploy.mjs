// Builds the site and publishes dist/ to the gh-pages branch, which GitHub Pages serves.
// Usage: npm run deploy
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

// npm is a .cmd file on Windows and needs a shell; git does not, and a shell would split its arguments
const run = (cmd, args, cwd = '.') =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit', shell: cmd === 'npm' && process.platform === 'win32' });
const out = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();

const remote = out('git', ['remote', 'get-url', 'origin']);
run('npm', ['run', 'build']);
writeFileSync('dist/.nojekyll', '');

run('git', ['init', '-q', '-b', 'gh-pages'], 'dist');
run('git', ['add', '-A'], 'dist');
run('git', ['-c', 'user.name=deploy', '-c', 'user.email=deploy@users.noreply.github.com', 'commit', '-q', '-m', 'Deploy site'], 'dist');
run('git', ['push', '-f', '-q', remote, 'gh-pages'], 'dist');
console.log('\nDeployed. The site updates in about a minute.');
