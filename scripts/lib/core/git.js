const path = require('path');
const { execSync } = require('child_process');

/** Files changed or untracked in git, relative to the current folder. */
function changedFiles() {
  try {
    const run = cmd => execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter(Boolean);
    // Both sides are made relative to the repository root, as git sees it: comparing absolute
    // paths breaks when the folder was reached through a short (8.3) path or a link
    const here = run('git rev-parse --show-prefix')[0] || '.';
    const files = [...run('git diff --name-only HEAD'), ...run('git ls-files --others --exclude-standard --full-name')];
    return new Set(files.map(f => path.relative(here, f)));
  } catch {
    return null; // not a git repository: report everything
  }
}

module.exports = {
  changedFiles,
};
