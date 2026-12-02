// Private E2E data: the answers, typed notes and expected scores a journey spec needs.
// Added 2026-12-02.
//
// The repo is public and the QA docs' answers must never be committed (CLAUDE.md), so this
// data lives OUTSIDE git, in the main checkout's git-ignored .e2e-private/ folder:
//   <main checkout>/.e2e-private/answers/<name>.json     for example hdesk-m01.json
// It is not under .claude/, so an unattended autopilot session can write it when the
// runner adds that folder with --add-dir.
//
// Every git worktree finds the same folder: the main checkout is the folder that holds
// git's common .git directory. Set E2E_PRIVATE_DIR to use another folder.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT } = require('./staging');

function mainCheckoutRoot(cwd = ROOT) {
  try {
    const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd, encoding: 'utf8' }).trim();
    // Relative (".git") in the main checkout, absolute in a worktree.
    return path.dirname(path.resolve(cwd, common));
  } catch (_) {
    return cwd;
  }
}

const PRIVATE_DIR = path.resolve(process.env.E2E_PRIVATE_DIR || path.join(mainCheckoutRoot(), '.e2e-private'));
const ANSWERS_DIR = path.join(PRIVATE_DIR, 'answers');

// Throws unless git ignores the file, so an answers file can never be staged by mistake
// (for example in a checkout still on a branch made before .gitignore had .e2e-private/).
// Asks the repository that holds the file. Exit 1 = not ignored. Any other non-zero exit
// (the file is outside every repository, or git is missing) means git can't stage it.
// Added 2026-12-02 after review: protect the folder before answers are written there.
function assertIgnored(file) {
  try {
    execFileSync('git', ['check-ignore', '-q', file], { cwd: path.dirname(file), stdio: 'ignore' });
  } catch (err) {
    if (err && err.status === 1) {
      throw new Error(
        `Refusing to use ${file}: git does not ignore it here, so it could be committed. ` +
        'Add the line /.e2e-private/ to .git/info/exclude (or merge master, which ignores it), then run again.'
      );
    }
  }
}

// Reads <PRIVATE_DIR>/answers/<name>.json. Throws a clear error when it is missing or not
// git-ignored, so a spec fails at its first step instead of typing wrong answers.
function loadAnswers(name) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(name))) {
    throw new Error(`Answers name must be lowercase words joined by hyphens, for example hdesk-m01. Got: ${name}`);
  }
  const file = path.join(ANSWERS_DIR, `${name}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(
      `Missing private answers file ${file}. Write it from the QA docs before running this spec. ` +
      'It must stay in .e2e-private/ and never be committed.'
    );
  }
  assertIgnored(file);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

module.exports = { PRIVATE_DIR, ANSWERS_DIR, loadAnswers, mainCheckoutRoot, assertIgnored };
