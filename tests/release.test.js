import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const read = (path) => readFileSync(path, 'utf8');
test('latest release, web and native version counters agree', () => {
  const { version } = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const releases = readdirSync('releases')
    .filter((d) => /^v\d+\.\d+\.\d+$/.test(d))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  assert.equal(releases.at(-1), 'v' + version);
  assert.equal(JSON.parse(read('releases/v' + version + '/release.json')).version, version);
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  const gradle = read('app/android/app/build.gradle');
  assert.equal(gradle.match(/versionName "([^"]+)"/)[1], version);
  const build = Number(gradle.match(/versionCode (\d+)/)[1]);
  assert.ok(build >= releases.length);
  const path = 'app/ios/App/App.xcodeproj/project.pbxproj';
  if (!existsSync(path)) return;
  const project = read(path);
  for (const [key, current] of [
    ['MARKETING_VERSION', version],
    ['CURRENT_PROJECT_VERSION', String(build)],
  ]) {
    const values = [...project.matchAll(new RegExp(key + ' = ([^;]+);', 'g'))];
    assert.ok(values.length >= 2);
    for (const [, actual] of values) assert.equal(actual, current);
  }
});
