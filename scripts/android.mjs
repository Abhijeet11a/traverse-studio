import { spawnSync } from 'node:child_process';
const action = process.argv[2] || 'debug';
const tasks = new Map([
  ['debug', 'assembleDebug'],
  ['check', 'testDebugUnitTest lintDebug assembleDebug assembleDebugAndroidTest'],
  ['device', 'connectedDebugAndroidTest'],
  ['bundle', 'bundleRelease'],
  ['signed', 'bundleRelease'],
]);
if (!tasks.has(action)) throw new Error('Unknown Android build target');
if (action === 'signed') {
  for (const key of ['STORE_FILE', 'STORE_PASSWORD', 'KEY_ALIAS', 'KEY_PASSWORD']) {
    if (!process.env['TRAVERSE_' + key])
      throw new Error('Set TRAVERSE_' + key + ' in your local build environment.');
  }
}
const task = tasks.get(action);
const windows = process.platform === 'win32';
const result = spawnSync(
  windows ? 'cmd.exe' : 'sh',
  windows ? ['/d', '/c', 'gradlew.bat ' + task] : ['gradlew', ...task.split(' ')],
  { cwd: 'app/android', stdio: 'inherit', windowsHide: true },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
