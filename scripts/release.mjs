import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';


const [action, requested, title, ...notes] = process.argv.slice(2);
const read = (path) => readFileSync(path, 'utf8');
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
const android = 'app/android/app/build.gradle';
const ios = 'app/ios/App/App.xcodeproj/project.pbxproj';
const version = requested || pkg.version;
const dir = 'releases/v' + version;
const file = dir + '/release.json';
function prepare() {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(requested) || !title || !notes.length)
    throw new Error('Usage: npm run release:prepare -- 1.1.0 "Title" "First change" "Second change"');
  if (version.localeCompare(pkg.version, 'en', { numeric: true }) <= 0 || existsSync(dir))
    throw new Error('Choose a new, higher version.');
  const gradle = read(android),
    project = existsSync(ios) ? read(ios) : null;
  const build = Number(gradle.match(/versionCode (\d+)/)[1]) + 1;
  if (
    !gradle.includes('versionName "' + pkg.version + '"') ||
    (project !== null && !project.includes('MARKETING_VERSION = ' + pkg.version + ';'))
  )
    throw new Error('Synchronize native versions first.');
  pkg.version = lock.version = lock.packages[''].version = version;
  const updates = new Map([
    ['package.json', json(pkg)],
    ['package-lock.json', json(lock)],
    [
      android,
      gradle
        .replace(/versionName "[^"]+"/, 'versionName "' + version + '"')
        .replace(/versionCode \d+/, 'versionCode ' + build),
    ],
  ]);
  if (project) updates.set(ios, project
    .replace(/MARKETING_VERSION = [^;]+;/g, 'MARKETING_VERSION = ' + version + ';')
    .replace(/CURRENT_PROJECT_VERSION = \d+;/g, 'CURRENT_PROJECT_VERSION = ' + build + ';'));
  const previous = new Map([...updates.keys()].map((path) => [path, read(path)]));
  mkdirSync(dir);
  try {
    for (const [path, contents] of updates) writeFileSync(path, contents);
    writeFileSync(
      file,
      json({ version, date: new Intl.DateTimeFormat('sv-SE').format(new Date()), title, changes: notes }),
    );
  } catch (error) {
    for (const [path, contents] of previous) writeFileSync(path, contents);
    rmSync(file, { force: true });
    throw error;
  }
  console.log('Prepared ' + file);
}
async function pack() {
  const { zipSync } = await import('fflate');
  if (JSON.parse(read(file)).version !== pkg.version || lock.version !== pkg.version)
    throw new Error('Release versions differ.');
  const archive = 'Traverse-v' + version + '-web.zip';
  const files = {};
  for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files[relative('dist', path).replaceAll('\\', '/')] = readFileSync(path);
  }
  const data = zipSync(files, { level: 6 });
  const digest = createHash('sha256').update(data).digest('hex');
  const target = join(dir, archive);
  if (existsSync(target))
    throw new Error('This version is already packaged. Prepare a new version first.');
  writeFileSync(target + '.tmp', data, { flag: 'wx' });
  try {
    writeFileSync(join(dir, 'SHA256SUMS.txt'), digest + '  ' + archive + '\n');
    renameSync(target + '.tmp', target);
  } finally {
    rmSync(target + '.tmp', { force: true });
  }
  console.log(target, digest);
}
if (action === 'prepare') prepare();
else if (action === 'pack') await pack();
else throw new Error('Choose prepare or pack.');
