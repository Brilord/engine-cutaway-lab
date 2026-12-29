// v3.15.0: the Android APK is generated fresh by `npx cap add android` in CI (android/ is gitignored), so the
// VIBRATE permission that Android WebView's navigator.vibrate() needs is injected here after cap add/sync.
// Usage: node scripts/android-permissions.mjs [path/to/AndroidManifest.xml]
import {readFileSync, writeFileSync, existsSync} from 'node:fs';

const file = process.argv[2] || 'android/app/src/main/AndroidManifest.xml';
const PERM = '<uses-permission android:name="android.permission.VIBRATE" />';

if (!existsSync(file)) {
  console.error('AndroidManifest.xml not found: ' + file);
  process.exit(1);
}
let xml = readFileSync(file, 'utf8');
if (!/android\.permission\.VIBRATE/.test(xml)) {
  if (!/<\/manifest>/.test(xml)) {
    console.error('AndroidManifest.xml has no closing </manifest> tag');
    process.exit(1);
  }
  xml = xml.replace(/<\/manifest>/, '    ' + PERM + '\n</manifest>');
  writeFileSync(file, xml);
}
const ok = /android\.permission\.VIBRATE/.test(readFileSync(file, 'utf8'));
console.log('AndroidManifest VIBRATE permission: ' + (ok ? 'declared' : 'MISSING'));
process.exit(ok ? 0 : 1);
