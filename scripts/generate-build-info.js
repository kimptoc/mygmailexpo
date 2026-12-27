const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Expo's build servers may not have the git history, but they do provide the commit.
function getCommit() {
  if (process.env.EAS_BUILD_GIT_COMMIT_HASH) {
    return process.env.EAS_BUILD_GIT_COMMIT_HASH.slice(0, 7);
  }
  try {
    return execSync('git rev-parse HEAD', {
      cwd: path.join(__dirname, '..'),
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()
      .slice(0, 7);
  } catch {
    return '';
  }
}

const buildDate = new Date().toISOString();
const buildInfo = {
  buildDate,
  commit: getCommit(),
};

const outputPath = path.join(__dirname, '../constants/build-info.json');

fs.writeFileSync(outputPath, JSON.stringify(buildInfo, null, 2));

console.log(`Build info generated: ${buildDate} ${buildInfo.commit}`);
