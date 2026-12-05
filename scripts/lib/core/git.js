const path = require('path');
const { execSync } = require('child_process');

/** Files changed or untracked in git, relative to the current folder. */
function changedFiles() {
  try {
    const run = cmd => execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter(Boolean);
    const top = run('git rev-parse --show-toplevel')[0];
    const files = [...run('git diff --name-only HEAD'), ...run('git ls-files --others --exclude-standard')];
    return new Set(files.map(f => path.relative('.', path.join(top, f))));
  } catch {
    return null; // not a git repository: report everything
  }
}

module.exports = {
  changedFiles,
};
