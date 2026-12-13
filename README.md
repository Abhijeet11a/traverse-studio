# Traverse Studio

Turn a Google Maps Timeline export or a hand-written itinerary into a vertical travel film. Follow the route, tune each scene, then render and share an MP4 from your device.

[Open Traverse Studio](https://traverse-studio.web.app/) · [Find your Timeline file](#get-your-timeline-file) · [Add trips manually](#add-trips-manually) · [Create a film](#create-a-film) · [Privacy](#privacy-and-cost) · [Build](#build-and-test) · [Releases](https://github.com/Abhijeet11a/traverse-studio/releases)

![Journey in light mode with a New York, Paris and Tokyo route](docs/studio.png)

## Explore v1.6.1

New to Traverse? Open **Import timeline → Upload file → Where do I find my Timeline file?** for phone instructions. On a small screen, look under **… → Import timeline**. You can also [download a fictional Timeline.json](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.6.1/Timeline.json) and select **2026**, or choose **Visit demo** to try the [same sample](examples/visits.json) without replacing your saved trip.

**Journey** opens on the route. Try a marker, expand the map, or select **Visited places** to review recorded attractions. The map fits the trip automatically and uses a polar view for wide routes at suitable latitudes. The film preview sits alongside the map on wide screens and collapses to a compact player on phones.

**Itinerary** shows stays in order. Choose a row to find it on the map, use the pencil to edit it or choose **City zoom** to add recorded local stops. Use the page selector to jump through a long year.

**Film** keeps the 9∶16 preview and scenes together. Select a scene, scrub to a moment, then open **Edit film** for Look, Text, Timing, Audio and Trips. Changing the studio appearance leaves your film colors alone.

Use the sun or moon in the top bar to select **System**, **Light** or **Dark**. The preference stays on this device. On phones, switch views from the bottom bar and open **…** for more actions.

![The global demo in dark mode](docs/night.png)

### Try the demo safely

The fictional 2026 journey starts in New York, spends April 10–24 in Paris and April 24–May 15 in Tokyo, then returns to New York. Four stays, three cities and about 26,401 km illustrate a round trip. The map lines connect recorded points and do not represent flight tracks.

Choose **Import timeline → Global demo** to try it. All three demo choices keep changes in session storage. If a saved trip exists, select **… → Back to my trip** to reopen it. Save any finished video and keep the original music file before switching. Starting a manual project or importing another file replaces the saved itinerary.

## Release status

The web editor and command-line renderer run locally. Android and iOS source projects share the editor. The [v1.6.1 release](https://github.com/Abhijeet11a/traverse-studio/releases/tag/v1.6.1) includes the web ZIP and an Android APK for testing. Physical-device verification and store distribution are pending. The [version history](releases/) records changes and the in-app **Releases** view reads the same files.

| Platform | Entry point | Rendering and sharing |
| --- | --- | --- |
| Computer or mobile web | Open the web build in a modern browser | WebCodecs H.264 with a bundled software fallback. Save MP4 or use file sharing where available |
| Android | [Android project](app/android/) | Capacitor WebView, local file cache and Android share sheet |
| iPhone | Safari or [iOS project](app/ios/) | Web editor or native share sheet in the compiled app |
| Desktop CLI | [Export command](#export-from-the-command-line) | Local Canvas and FFmpeg, H.264, yuv420p and fast start |

## Use the web build

Open [traverse-studio.web.app](https://traverse-studio.web.app/) in a modern browser. To run a local copy, [download the web ZIP](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.6.1/Traverse-v1.6.1-web.zip) and extract it into a new directory. Serve that directory at the root of a local HTTP server. With Python installed, run the following inside the extracted directory.

```sh
python -m http.server 8080 --bind 127.0.0.1
```

Open [localhost:8080](http://127.0.0.1:8080/). Opening the HTML file directly prevents workers and local data requests from loading. The production build caches the editor, atlas, city database, fonts and encoders after a successful first load on localhost or HTTPS. Reopen the same address to work offline. Browser storage can be cleared or evicted.

## Android and iPhone

On Android, open the hosted web build in Chrome, then choose **Install app** or **Add to Home screen** from the menu. On iPhone, open it in Safari and choose **Share → Add to Home Screen**. The native projects have separate [build instructions](#native-builds).

### Get your Timeline file

On the phone that recorded your trips, open **Google Maps → profile picture → Your Timeline**. Check that the dates you want are there. Your personal file comes from that device. Keep it private and never post it in a GitHub issue.

#### Android

1. Open the phone’s **Settings → Location → Location services → Timeline**.
2. Tap **Export Timeline data → Continue**.
3. Choose **Downloads** and tap **Save**. Wait for **Export complete**.
4. Open **Files → Downloads** and look for the JSON export, usually named `Timeline.json`. If you chose another folder, look there instead.

[Google Maps Help for Android](https://support.google.com/maps/answer/6258979?co=GENIE.Platform%3DAndroid&hl=en)

#### iPhone or iPad

1. Open **Google Maps → profile picture → Settings → Location & Privacy**.
2. Tap **Export Timeline data**, then **Save to Files** in the share sheet.
3. Choose a folder, tap **Save**, then open that folder in **Files**. Look for `location-history.json`. You can use the original filename.

[Google Maps Help for iPhone and iPad](https://support.google.com/maps/answer/6258979?co=GENIE.Platform%3DiOS&hl=en)

#### Import into Traverse

1. Open [Traverse Studio](https://traverse-studio.web.app/) on your phone or transfer the file privately to your computer. A new import replaces the saved project on that device.
2. Select **Import timeline → Upload file → Choose or drop a timeline**. Pick the exported JSON. For older Takeout backups, extract the archive first and choose `Records.json` or a monthly Semantic Location History JSON.
3. Select a **Recap year** with recorded visits, review the **Merge radius** and choose **Import itinerary**. Check the map and stays before exporting your film. Timeline stays need at least 15 stationary minutes.

### Add trips manually

1. Choose **Import timeline → Manual**, set the **Recap year** and select **Create itinerary**. This starts a new itinerary and replaces any saved project.
2. Enter your starting city and choose **Save stay**. Leave both coordinates blank to look up the city offline. This first stay fills the year.
3. Choose **Itinerary → Add stay** for each destination. Enter the place and arrival and departure times in UTC, then choose **Save stay**. Repeat in travel order.

Already have an itinerary? Use **Itinerary → Add stay** directly to add a missing stop. For a list of dates and places, use **Import timeline → Paste itinerary** to start a new project.

## Choose a trip or slow it down

Open **Itinerary → Trips**. **All stays** keeps the complete editable year. Switching views alone leaves the film unchanged. Changes in the itinerary save immediately. For a preview before saving, open **Film → Edit film → Trips** instead and choose **Apply edits** when ready. Close the editor to discard its draft.

| Goal | Controls |
| --- | --- |
| Film a single trip | Choose **Trips only** and check the trip. The base runtime is shared evenly between its stops. |
| Combine trips | Check more trips. They play in date order, with a cut across omitted stays. |
| Slow a trip inside a year | Choose **Full year** and check the trip. Each stop gets 2 extra seconds by default. Choose 1, 2 or 4 seconds per stop. Every other stay keeps its original duration. |
| Make a custom trip | Choose the first and last stays. Use **Slow down in full year** or **Add to film** depending on the selected mode. |
| Reset | Choose **Full year** and uncheck each slowed trip. This resets its pace to **Normal**. Removing a custom trip only removes that grouping. |

Film coverage and pacing are separate. Switching to **Full year** preserves your pace settings and remembers which trips you chose for **Trips only**. Existing project cuts reopen in their original mode.

An 11-day trip through Paris, Lyon and Nice in March gets about 0.71 seconds in a 24-second calendar recap. Adding 2 seconds per stop gives it about 6.71 seconds and makes the film 30 seconds long. Other stays keep their original timing. The preview, scene list, soundtrack mix and MP4 use the new runtime. **Timing → Seconds** sets the base length before extra time and the outro. A selected-trip film always reserves at least one frame per stop.

![Trip selection and independent pacing](docs/trips.png)

Suggestions look for a return to a recurring location. Pins within 3 km can match across different labels, or within 25 km when the city names match. Traverse ranks potential bases by time spent there, counting at most 30 days per stay to limit the influence of year-end gaps. It uses the first qualifying base and suggests intervals with a stay at least 10 km away. The base stays are left out of these suggestions. A stop can appear more than once. These are estimates based on the existing itinerary, so the travel dates can include gaps between recorded stops.

Use a custom trip for an unfinished journey, an alternative base or a shorter cut. Custom ranges replace overlapping unused suggestions. To avoid double-counting, remove overlapping saved ranges or reset their checkboxes and pace first. Changing or deleting a stay can invalidate a saved trip boundary. Review the film scope before exporting. Importing a different project resets the trip choices. The command-line exporter still uses its calendar clock.

## Create a film

1. Open **Import timeline**. Select a year, choose a file or paste an itinerary, and set the merge radius. Import replaces the active project. **Manual** starts a blank itinerary. The global demo and [World tour](examples/world.csv) are available without a file.
2. Check the dates and pins. Click a place to seek to its arrival. Drag the map, zoom in, or fit the entire journey. Use the pencil to rename, reposition or remove a stay. Clear both coordinates to resolve a new city by name.
3. Open **Film → Edit film**. Pick a look, set an opening title, and select a scene to add a caption. Choose a fixed overview or a moving camera, adjust colors, and toggle the calendar and city labels.
4. Choose 30 or 60 fps, calendar duration and optional outro. Under **Audio → Soundtrack**, add a browser-decodable audio file up to 64 MB on devices with AAC encoding. Set an offset and volume. Short tracks repeat and fade out at the end. Reattach music after reloading.
5. Preview and scrub the film. Choose **Apply edits**, then **Export film → Export 1080×1920 MP4**. Keep the app open while it renders. The exported video begins with your map and title.
6. Review the finished file and use **Save MP4** or **Share film** on the web. On Android, choose **Save or share**. The device lists available destinations. Choose the receiving app and confirm the post there. If file sharing is unavailable, save the MP4 and attach it in the destination app.

![Editing a multistop journey](docs/editor.png)

### City zoom and recorded stays

**Coming from a release before v1.3** — Save any finished film before importing the original JSON again. Earlier projects lack the individual stops needed to recalculate a stay. Import replaces the current project.

The itinerary starts with a city view. Under a city, choose **City zoom** to review local stops, check up to six, edit their film labels, and choose **Zoom in**. This activates the Follow camera. **Keep city view** removes the local choices for that stay. Returning to the same city later gives you a fresh selection. The separate **Visited places** feature still controls attractions.

- Timeline imports use visits lasting at least 15 minutes within the selected year. When visit records are present, travel paths and activity endpoints cannot start a stay. Visits overlapping recorded rail journeys are excluded. A pause under an hour with rail legs ending and starting within ten minutes of it is treated as a transfer.
- For GPS-only history, at least three distinct timed samples must span 15 minutes within 200 m of the first point, with gaps of at most 15 minutes. Movement intervals and reported errors over 200 m break the sequence. An export with too little evidence prompts you to choose another file or enter stays manually.
- Within the merge radius (25 km by default), the city with the most recorded time supplies the label. The longest stop in that city sets the pin. Successive cities with at least 24 hours of recorded time each can become separate stays inside that radius. The **recorded** duration sums time at qualifying stops, excluding the gaps filled for playback. Edited intervals and manual stays use the calendar duration.
- Local stops within a stay are available from 1 to 50 km from its pin. Home-tagged points are excluded from the local list. Nearby repeats with the same area name within 1 km are grouped, with the longest visit shown. A stop can be an area, shop or other destination. Only matched attractions appear in **Visited places**.
- A supplied city field takes priority. The worldwide GeoNames fallback favours large city centres over much smaller neighbourhoods within 4 km. A [geoBoundaries extract](web/public/data/districts-LICENSE.txt) also checks district containment near 319 urban centres in India. District boundaries and urban radii are estimates. Use the pencil to correct a stay or edit a local label before sharing. To regenerate the extract from public sources, install Shapely 2 and run `python scripts/districts.py`.

![Optional local stops in a fictional Tokyo itinerary](docs/city-zoom-mobile.png)

### Visited places

Choose **Import timeline → Visit demo** to try [four fictional trips](examples/visits.json), or import your own Google Timeline JSON. Open **Visited places** on the map, choose a stay or country, review dates and durations, then check up to six attractions per stay. Applying selections uses the Follow camera. Turn off **Show in film** to hide all selections without losing them. Each return trip has its own list.

The bundled Wikivoyage catalog first limits the search to 50 km from the stay pin. To qualify, an attraction also needs an explicit Timeline `visit` or `placeVisit` with at least five recorded minutes during that stay in the selected year. Travel paths, isolated GPS fixes, manual stays, year-filling gaps and city names never create matches.

- With a venue name, the normalized name must agree and the recorded location must be within 100 m of the guide pin.
- With no venue name, the stop must fall within 25 m and there must be no differently named sight within 60 m.
- Reported location uncertainty above 30 m, low confidence, and home, school or work labels disqualify a stop. Numeric probabilities must reach 80% when present. Repeated visits to the same sight during a stay use the first qualifying stop.

Review each match before including it. Timeline classifications and guide coordinates can be wrong. Two businesses in one building can share a pin. Missing, translated or differently named listings and large sites can yield no match. The app never falls back to adding popular places in that city.

For a silent demo video, run `npm run export -- --input examples/visits.json --nearby --duration 16 --outro 2 --style atlas --title "Places I remember" --output exports/visits.mp4`. In the CLI, `--nearby` opts in to up to six qualifying visits per stay. Omit it for a route-only export. Use the editor to choose individual visits.

![Reviewing Timeline matches in the editor](docs/nearby.png)

### Film styles

| Look | Appearance |
| --- | --- |
| Voyage | Ocean blue, a coral arrival pin, editorial location titles and a moving progress line |
| Atlas | Light terrain, dotted paths and a compact calendar |
| Night Shift | Midnight terrain, bright continuous routes and a pulsing arrival |
| Postcard | Warm paper, print texture, angled serif titles and a film border |
| Blueprint | Blue map grid, mono lettering and a bright progress line |

### Supported data and precision

The importer recognizes on-device arrays and semanticSegments with visits, activities and timeline paths, legacy locations and timelineObjects, latitude/longitude pairs, E7 coordinates, geo strings and timestamp offsets. CSV, TSV and dated lines work too.

```csv
start,end,place,lat,lng
2026-01-01,2026-05-01,"London, GB",,
2026-05-01,2026-09-01,Tokyo,35.6762,139.6503
2026-09-01,2027-01-01,Auckland,-36.8485,174.7633
```

The text form accepts one line per stay, for example `2026-01-01 to 2026-03-01: Lisbon`. For ambiguous names use a quoted city and two-letter country code or provide coordinates. City names are estimates from the bundled GeoNames index. Rural locations can appear as coordinates. Route lengths sum great-circle distances between stops. The displayed arcs illustrate travel between observations.

Timeline timestamps with offsets are converted to UTC. The playback year and date boundaries use UTC, so a late local arrival may land on a different calendar day. Departure is exclusive. A stay ending on January 1 of the next year covers all of December 31. The first and last stops extend to the year boundaries. Gaps extend the preceding stay. Adding an interval splits an existing stay. Editing a boundary moves the neighboring boundary. At 24 seconds each month receives two seconds, each day shares its month equally, and a 60 fps render contains 1,440 frames. The outro adds frames after December. A visit shorter than one frame may have no visible frame. Increase the runtime or simplify the itinerary for very dense histories.

## Privacy and cost

Import, mapping, city lookup, audio processing and rendering run on your device. No account, paid map key, hosted rendering service or per-export fee is required for local use. Hosting, distribution accounts and third-party services can have separate costs.

The active itinerary, trip date ranges, pacing choices, local stop coordinates and labels, matched attraction details and visit times, source label and film settings are stored in local browser storage. The original JSON and music stay outside the saved project. Native sharing stages an MP4 in app cache. Replacing a project clears its captions and music. Clear the site's data or app storage to remove the saved itinerary. Sharing transfers the chosen film to the destination. Review visible names and dates before posting.

## Build and test

Use Node 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

The Vite commands print their local address. Stop a running server with Ctrl+C before starting the next command in the same terminal. For browser verification, install Chrome and run `npm run test:browser`. It builds the web app, imports a six-city route, checks that manual stops have no visits, adds and removes a fictional local stop across a reload, selects a visit from the four-city demo, edits a film, exports an MP4, checks narrow screens and reloads offline in an isolated browser context. Outputs go into the ignored exports directory. After building, run `npm run test:layout` to exercise both themes across 15 viewport sizes, check session isolation and generate screenshots. Set `BROWSER_CHANNEL=msedge` to repeat the checks in Edge. Run `node scripts/trip-check.mjs` after building to test multi-trip selection, an 11-day fixture and frame comparisons between two MP4 exports and their previews.

### Export from the command line

```sh
npm run export -- --sample --output exports/demo.mp4
npm run export -- --input examples/world.csv --year 2026 --style pulse --title "Around the world" --fps 60 --duration 24 --outro 2 --output exports/world.mp4
npm run export -- --input "Timeline.json" --year 2025 --radius-km 15 --fps 30 --output exports/recap-2025.mp4
npm run export -- --help
```

Choose a fresh output name. The CLI preserves existing files. Available style keys are `voyage`, `atlas`, `pulse`, `print` and `electric`. Set `FFMPEG_PATH` to override the bundled executable. The CLI produces silent video from the supplied input. Use the visual editor for music and scene captions.

### Native builds

Android needs Android Studio, JDK 25, a JDK 21 compiler toolchain, Android SDK Platform 37.0 and Build Tools 36.0.0. Set ANDROID_HOME or configure the SDK in Android Studio. The project targets Android API 37 with minimum API 26.

```sh
npm run app:android
npm run app:apk
```

Open `app/android` in Android Studio. The debug build goes to `app/android/app/build/outputs/apk/debug/app-debug.apk`. See the [Android release guide](docs/android.md) for emulator and device checks, upload signing, an app listing draft and Play Console handoff.

For iOS, use macOS with Xcode and Swift Package Manager. Run the sync on the Mac to create the local Capacitor package link and resolve the native plugins.

```sh
npm run app:ios
npx cap open ios
```

Select a signing team and test file import, video playback, export and sharing on a physical device. Both native projects consume the same production build. Run the matching sync after web changes.

### Project layout

| Path | Responsibility |
| --- | --- |
| web/src/core | Timeline parsing, equal-month clock and pure camera state |
| web/src/data | Background import worker, gazetteer and test itinerary |
| web/src/render | Offline map, visual styles, audio mix and deterministic export |
| web/src/ui | Editable project, playback, editor and sharing |
| web/public | Atlas, city data, installation manifest and local assets |
| app/android, app/ios | Native projects and platform configuration |
| scripts | CLI export, offline packaging, browser checks and releases |
| tests, examples | Regression tests and reusable input |
| releases/vX.Y.Z | Release notes, generated web ZIP and checksum |

## Release a new version

Keep one shared source tree. Use a patch for fixes, a minor version for backward-compatible features and a major version for breaking changes. Prepare the next version once, then review the generated changes.

```sh
npm run release:prepare -- 1.7.0 "New film styles" "Added a new camera preset" "Improved route labels"
npm run test:browser
npm run release:pack
```

Preparation updates package metadata, Android and iOS versions and build numbers, and creates the next release entry. Packaging runs tests, builds the offline site and writes a versioned ZIP and SHA-256 checksum. Existing archives are protected. Commit the reviewed source and release entry, tag the commit with the same version, and attach the ZIP, checksum and any separately signed native artifacts to the matching GitHub Release.

## Troubleshooting

- **No locations found** — Check the year in UTC and confirm the file is an extracted export. For a large file, use the desktop CLI or a smaller monthly export. Parsing requires memory for the selected file.
- **Wrong place name** — Supply exact coordinates, qualify a name by country, or edit the label. Reduce the merge radius to distinguish nearby places.
- **Slow export** — Try 30 fps or a shorter duration. Software encoding can be slow on phones. Keep the editor active until the file is ready.
- **Audio unavailable** — Some browsers decode music but lack an AAC encoder. Use silent export or another device with AAC support.

## Data and acknowledgments

Geist, Manrope and Newsreader are served locally with their [SIL Open Font Licenses](web/public/fonts/).

The [GeoNames database](https://www.geonames.org/) is distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [city data credits](web/public/data/cities-LICENSE.txt) and [Natural Earth map credits](web/public/data/map-CREDITS.md). The film workflow was inspired by [Google Timeline Visualizer](https://github.com/mahlernim/google-timeline-visualizer). Traverse has its own interface, rendering code and version history.


The [offline attraction catalog](web/public/data/landmarks-CREDITS.txt) uses English Wikivoyage data under CC BY-SA 4.0. To rebuild it, install Python packages pyshp and shapely 2, then run `python scripts/landmarks.py enwikivoyage-latest-pages-articles.xml.bz2 ne_50m_admin_0_countries.zip` with the [Wikimedia dump](https://dumps.wikimedia.org/enwikivoyage/latest/) and the [Natural Earth country polygons](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/).
