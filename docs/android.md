# Traverse for Android

Production package `studio.traverse.recap` targets API 37 and supports API 26 and up with a current Android System WebView. Debug installs use `studio.traverse.recap.debug` with separate data. Use Node 24, JDK 25 with the JDK 21 compiler toolchain for Capacitor plugins and the checked-in Gradle wrapper. Install Android SDK Platform 37.0, Build Tools 36.0.0, Platform Tools and optionally the emulator. Set `ANDROID_HOME` or set `sdk.dir` in the ignored `app/android/local.properties`.

## Check a release

Run `npm ci` first in a new checkout. Run from the repository root.

| Command | Purpose |
| --- | --- |
| `npm test` | Test matching, rendering, version consistency and edits |
| `npm run test:browser` | Exercise a real Chrome browser, offline reload and MP4 decoding |
| `npm run app:check` | Sync Android assets, run debug lint and unit tasks, and compile app and test APKs |
| `npm run app:apk` | Build the debug APK in `app/android/app/build/outputs/apk/debug/` |
| `npm run app:device` | Install debug instrumentation on connected test devices and run asset and WebView checks |
| `npm run app:bundle` | Build a release AAB, unsigned when signing variables are absent |
| `npm run app:play` | Require local upload signing before building a Play bundle |

Launch an emulator in Android Studio Device Manager or connect a test phone with USB debugging and approve the computer on the phone. Check `adb devices`. Only connect devices reserved for testing. The instrumentation test replaces the debug itinerary with fictional data. Use a fresh emulator or clean debug app. Test reports appear under `app/android/app/build/reports/androidTests/connected/`.

For v1.6.0, verify that Journey opens on the global demo on a fresh install. Check System, Light and Dark under Appearance. Switch between Journey, Itinerary and Film with a Paris scene selected and confirm the preview stays on Paris. Check the bottom controls in both orientations. The automated WebView tests include switching views, rendering a short MP4 and checking for the Share action.

In Itinerary → Trips, select Paris and Tokyo. Verify that All stays still lists four stays. Add one second per stop and check the film runtime. Return to the full year, confirm the pace remains and choose Normal to restore the original duration.

For manual QA, install the debug APK and open **Import timeline → Visit demo**. Check that Paris has two unselected matches. Choose just one and apply. In the itinerary, open **City zoom**, add a local stop, then choose **Keep city view**. Confirm that the separate attraction choice remains selected. Scrub and export a short clip at 30 fps, then at 60 fps. Check the result, cancel the system share sheet, reopen offline and verify the selected sight. Repeat with an actual Timeline file locally. Verify that a GPS-only file has no attraction matches. Test portrait, rotation, system insets, memory pressure and a long timeline on a physical phone. Repeat the smoke test on the Play internal track with the optimized build before wider distribution.

## Upload signing

For the Windows key created for v1.6.0, run `./scripts/sign-windows.ps1` from the repository root under the original Windows account. This uses `traverse-upload.p12` and a Windows-protected password in `%LOCALAPPDATA%\Traverse\Signing`. Back up the keystore and its password securely and separately. The DPAPI password file alone is not a portable backup. Keep this same upload identity for updates.

Use [Play App Signing](https://developer.android.com/studio/publish/app-signing) and an owner-controlled upload key. If this package already exists, use its registered upload key. For a new app use Android Studio's **Generate Signed Bundle / APK** dialog to create an upload keystore outside the repository. Back it up securely. Never commit the file or passwords.

Supply these variables through a local secret manager or a protected build environment.

- `TRAVERSE_STORE_FILE` holds the absolute keystore path.
- `TRAVERSE_STORE_PASSWORD` unlocks the keystore.
- `TRAVERSE_KEY_ALIAS` identifies the upload key.
- `TRAVERSE_KEY_PASSWORD` unlocks the key.

Run `npm run app:play`. Check `jarsigner -verify -verbose -certs app/android/app/build/outputs/bundle/release/app-release.aab` and compare the signer with the Play Console upload certificate. Only upload a verified signed bundle. Keep debug builds and unsigned bundles out of Play. For the next update run `npm run release:prepare` with a higher semantic version, a title and change notes. The script increments both native build numbers. Check the new version code against every prior Play track.

## Store handoff

- Confirm package availability and the developer identity in [Play Console](https://play.google.com/console/). Choose the internal track first.
- Supply a monitored support email, public [privacy policy](android-privacy.md) URL, developer details, content rating, target audience, ads and Data safety declarations. Publish the completed policy outside the private editor and link it from the app before submission. Check [Google Play user data guidance](https://support.google.com/googleplay/android-developer/answer/10144311). Review the final SDKs and permissions against the actual release. Local Timeline processing uses a user-selected file and requests no live GPS access. The user may hand off a film to another app or open an external guide.
- Upload the [512 px icon](../web/public/icon-512.png), the [feature graphic](play-feature.jpg) and screenshots captured from the release on Android. Keep personal itineraries out of screenshots. Confirm device compatibility and review the pre-launch report.
- For personal accounts opened after 13 November 2023, check [Google's closed testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465). At least 12 testers must stay opted in continuously for 14 days before applying for production access. Review any account-specific requirements in Play Console.

### Listing draft

**Traverse Studio**

Turn your Google Timeline into an animated travel film on your device.

Import a Timeline export or write your own route. Watch your year unfold on a map, choose the stops you want to remember, and turn them into a vertical MP4. Review attraction matches from your recorded visits. Pick a map style, adjust the pace and add your own captions. On supported devices you can add music. Preview the result before choosing where to share it.

Your itinerary is processed locally. Traverse requires no Google sign-in. Attraction coverage varies by location and Timeline format. Review location details before sharing.
