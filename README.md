# Traverse Studio

Turn your Google Maps Timeline or a planned itinerary into a vertical travel film. Follow your route across an animated map, choose which stops to feature and save a 1080 × 1920 MP4. Traverse processes the journey on your device.

[Open the web app](https://traverse-studio.web.app/) · [Download the Android APK](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.7.0/Traverse-v1.7.0.apk) · [Latest release](https://github.com/Abhijeet11a/traverse-studio/releases/latest)

![Traverse Studio start screen with choices for Timeline import, itinerary planning and manual entry](docs/atlas-home.jpg)

[Quick start](#quick-start) · [Installation](#installation) · [Timeline export](#get-your-timeline-file) · [Itineraries](#create-an-itinerary-without-google-maps) · [Trip pacing](#choose-which-trips-to-feature) · [Film settings](#film-settings) · [Export](#export-and-share) · [Privacy](#privacy-and-offline-use) · [Troubleshooting](#troubleshooting)

## Quick start

Try a complete edit without providing any location history.

1. [Open Traverse Studio](https://traverse-studio.web.app/) and choose **Explore a sample trip**.
2. In **Journey**, follow the route from New York to Paris, Tokyo and back to New York. Select a marker to preview the arrival.
3. Open **Itinerary → Trips**. Keep **Full year** selected and check the trip that includes Paris and Tokyo.
4. Set **Slow down** to **+2 s / stop**. The two destinations receive four extra seconds in total.
5. Open **Film → Edit film → Look**, choose **Year in review** and select **Apply edits**.
6. Play the preview. With the outro set to zero, the film runs for **64 seconds**. Choose **Export film** to save it.

The sample runs separately from your saved itinerary. Select the Traverse logo to return to the start screen, then choose **Resume saved trip**.

> [!IMPORTANT]
> Creating a new itinerary or importing a file replaces the saved project in that browser or app. To add a stop to a trip you already started, use **Itinerary → Add stay**.

## Installation

### Web

Open [traverse-studio.web.app](https://traverse-studio.web.app/) in a modern browser. No Traverse account is required. Keep the page open during the first load so the browser can cache the editor and map data for offline use.

On a phone, you can add Traverse to your home screen from the browser menu. On a computer, you can import a file from your phone and edit on a larger screen.

### Android

1. Open the [GitHub release](https://github.com/Abhijeet11a/traverse-studio/releases/tag/v1.7.0) and expand **Assets**.
2. Download **Traverse-v1.7.0.apk** directly to your Android device.
3. Open the APK from **Downloads** and follow the Android installation prompts. If Android asks for permission to install from that source, grant it only if you trust the downloaded file.
4. Launch **Traverse Studio** and choose how to start your film.

The APK supports Android 8.0 and later. Keep Android System WebView up to date. The signed app and earlier debug builds have separate project storage.

| Release file | Purpose |
| --- | --- |
| [Traverse-v1.7.0.apk](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.7.0/Traverse-v1.7.0.apk) | Install the signed Android app. |
| [Traverse-v1.7.0-web.zip](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.7.0/Traverse-v1.7.0-web.zip) | Serve the extracted web build from a local HTTP server. |
| [Timeline.json](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.7.0/Timeline.json) | Test the importer with fictional visits from 2026. |
| [SHA256SUMS.txt](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.7.0/SHA256SUMS.txt) | Check the SHA-256 digest of each download. |

The hosted web editor and packaged Android releases are updated separately.

## Get your Timeline file

Use the Android phone that recorded the trips. In **Google Maps**, tap your profile picture and open **Your Timeline**. Check a few dates from the year you want to recap before exporting.

### Export from Android

1. Open your phone’s **Settings** app.
2. Go to **Location → Location services → Timeline**.
3. Tap **Export Timeline data**, then **Continue**.
4. Select **Downloads** or another folder you can find easily. Tap **Save**.
5. Wait for **Export complete**. Open **Files** and look in the folder you selected for the JSON export, usually named `Timeline.json`.

If the menus differ on your device, see [Google’s Timeline instructions for Android](https://support.google.com/maps/answer/6258979?co=GENIE.Platform%3DAndroid&hl=en). For desktop editing, transfer the file privately to your computer.

### Import into Traverse

1. Choose **Import Google Timeline** on the start screen. From the editor, choose **Import timeline** or **… → Import timeline**.
2. Select **Choose or drop a timeline** and pick the exported file.
3. Choose a **Recap year** containing recorded visits.
4. Review **Merge radius**. Start with 25 km. Reduce it if nearby towns should appear as separate destinations.
5. Choose a **Recap format** or keep your current settings. Select **Import itinerary**.
6. Check the map, dates and city labels before editing the film.

You can reopen the phone instructions from **Where do I find my Timeline file?** in the upload panel.

### Supported files

| Source | What to select |
| --- | --- |
| Google Maps device export | A JSON file containing Timeline segments, visits or recorded paths. |
| Older Google Takeout archive | Extract the ZIP first. Select a monthly Semantic Location History JSON file or `Records.json`. |
| Spreadsheet | A CSV or TSV file with dates and place names. Coordinates are optional. |
| Written itinerary | Choose **Plan an itinerary** and paste one dated stay per line. |

If a trip is missing from Google Maps itself, first check the account and device that recorded it. Traverse can only use the records in the file you select. You can add missing destinations manually.

## Create an itinerary without Google Maps

### Plan a route

Choose **Plan an itinerary**, paste the following route and select **2026**. This example uses London as the starting point and includes an 11-day trip through France.

```text
2026-01-01 to 2026-03-05: London
2026-03-05 to 2026-03-09: Paris
2026-03-09 to 2026-03-12: Lyon
2026-03-12 to 2026-03-16: Nice
2026-03-16 to 2027-01-01: London
```

Select **Build itinerary**. Open **Itinerary → Trips** to review the three away stops together. Including London at both ends gives Traverse a return point for the trip.

### Import a spreadsheet

Use the column names below. Coordinates help distinguish cities with the same name or place a pin more precisely.

```csv
start,end,place,lat,lng
2026-01-01,2026-04-10,New York,40.7128,-74.0060
2026-04-10,2026-04-24,Paris,48.8566,2.3522
2026-04-24,2026-05-15,Tokyo,35.6762,139.6503
2026-05-15,2027-01-01,New York,40.7128,-74.0060
```

For a longer example, open the [world tour CSV](examples/world.csv). To test attraction matching, use the [fictional visit records](examples/visits.json).

### Enter stays manually

1. Choose **Build a route** and enter the starting city. Add the country code to disambiguate cities, for example Paris, FR.
2. Select **Add stay** for each destination. Choose Flight, Car, Train, Ferry or Walk for the incoming leg. Use the arrows to reorder stops or the cross to remove one.
3. Optionally choose **Add photo**. JPEG, PNG and WebP files up to 8 MB are converted to local, reduced-size itinerary thumbnails. Photos are excluded from the film and are lost if you clear site data.
4. Choose **Save itinerary**. Open **Itinerary** to add or edit stops. Manual stops share the film time equally. Internal playback dates are synthetic and do not represent actual visits.

The Earth look uses shaded relief, progressive routes and an automatic overview. Country flags may display as two letters on devices without flag glyphs. Transport symbols represent the selected mode, and lines show approximate connections. Run `node scripts/manual-check.mjs` after building to exercise this workflow.

**Dated imports.** Departure dates are exclusive. A stay from March 5 to March 9 covers four days. Traverse converts timestamps with time-zone offsets to UTC, so a visit near midnight can appear on an adjacent date. The first and last stays extend to the year boundaries, and gaps extend the preceding stay for continuous playback.

## Review your journey

**Journey** shows the route, place count, estimated distance and number of stays. A return to the same city creates another stay. The sample journey therefore has four stays across three cities. Distance is measured between stops and can differ from the road, rail or flight distance you travelled.

### How Traverse identifies stays

- A Timeline stay needs at least 15 stationary minutes. Movement points along a route do not each become a destination.
- For GPS-only history, Traverse looks for at least three timed samples spanning 15 minutes within 200 metres of the first point.
- Nearby stops can be grouped into a city stay. The city with the most recorded time supplies the label, and its longest stop supplies the pin.
- **Recorded** time reflects qualifying observations. The film may cover a longer interval because playback fills gaps between visits.

### City zoom and visited places

| Control | When to use it |
| --- | --- |
| **City zoom** | Show smaller outings inside a city stay. Review the recorded stops, edit their labels and select up to six for the film. |
| **Keep city view** | Show the city as one destination without individual outings. |
| **Visited places** | Review attractions matched to recorded visits and choose which ones appear in the film. |

For attractions, Traverse searches its offline catalog within 50 km of the stay pin. A candidate also needs a recorded visit of at least five minutes and a close match to the venue. Passing nearby or typing a city into an itinerary does not qualify. Review the suggestions before including them, especially where several venues share a building.

## Choose which trips to feature

Open **Itinerary → Trips** to edit the saved project directly. To preview changes before saving, use **Film → Edit film → Trips**.

![Full-year trip pacing for Paris, Lyon and Nice, with the rest of the itinerary still visible](docs/trips.png)

| Goal | Steps |
| --- | --- |
| Keep the year at its original pace | Select **Full year** and leave every trip unchecked. |
| Slow down one holiday | In **Full year**, check the holiday and add 1, 2 or 4 seconds per stop. The other stays keep their original pace. |
| Make a separate trip film | Select **Trips only** and check the trips to include. The selected stops share the base runtime. |
| Correct a suggested trip | Expand **Choose a custom trip** and select the first and last stays you want. |

Traverse suggests round trips when the itinerary shows a departure from a recurring base and a later return. If you finished somewhere else or the export ends before you returned, choose the range manually.

**Example.** In the London itinerary above, Paris, Lyon and Nice occupy just 11 days of the year. Adding two seconds per stop gives those cities six extra seconds. A 60-second annual recap becomes 66 seconds before the outro. To spend the entire film on France, switch to **Trips only** and select the same trip.

## Film settings

Choose a preset before importing or open **Film → Edit film → Look**. Presets fill in the base duration, map style and camera mode. You can adjust each setting afterward.

| Recap format | Base duration | Map style | Camera |
| --- | ---: | --- | --- |
| Quick reel | 15 s | Night Shift | Follow traveler |
| Travel diary | 30 s | Voyage | Follow traveler |
| Year in review | 60 s | Atlas | Follow traveler |
| Route overview | 45 s | Postcard | Whole route |

| Editor section | Controls |
| --- | --- |
| **Look** | Choose a format or style, including Blueprint. Change the route color, camera, calendar and city labels. |
| **Text** | Set the opening title, choose a scene and add its caption. |
| **Timing** | Adjust base duration, choose 30 or 60 fps and set the outro length. |
| **Audio** | Add a supported soundtrack, choose its starting offset and adjust volume. |
| **Trips** | Choose the film scope and give selected trips more screen time. |

Use the preview scrubber to check short visits, title placement and the final scene. **Apply edits** saves the draft. Closing the editor without applying discards the draft.

## Export and share

1. Open **Film** and play the preview. Check that the runtime includes your trip adjustments and outro.
2. Select **Export film → Export MP4**. Select **Keep editing** to work on the itinerary while the current version renders. Reopen the progress button to cancel or retrieve the film. Keep this tab open. Closing or reloading it ends the job.
3. On the web, choose **Save MP4** or **Share film** where supported. On Android, choose **Save or share**.
4. Review the finished video for private locations, dates and captions before posting. Choose the destination app and confirm the post there.

The export captures the current settings, stays and music. Later edits apply to your next film. Each tab runs one job at a time. Unsupported browsers may use a slower foreground encoder.

The output is a vertical **9:16 H.264 MP4**. Audio export depends on AAC support. If the share menu is unavailable, save the MP4 and attach it from the destination app.

## Privacy and offline use

- **Search online** sends the city name to [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) only when requested. Choose a result to save it. GeoNames data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The free endpoint is for [non-commercial use](https://open-meteo.com/en/terms) below 600 requests per minute, 5,000 per hour and 10,000 per day. For an unlisted place, enter **City @ latitude, longitude** locally.

- **Location history** is processed on your device. The hosted editor does not need your Google sign-in. Keep the original export private.
- **Saved work** includes the itinerary, location labels, trip choices and film settings. The website and Android app maintain separate local projects. Clearing browser or app storage removes the saved project.
- **Music** is available for the current session. Reattach the original track after a reload.
- **Offline access** becomes available after the website finishes caching the editor and map data. The Android build bundles these resources.
- **Updates** appear in the footer and under **… → Releases**. Finish editing, reconnect and refresh to load a newer version. Save finished videos separately before changing projects.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| No stays found | Verify the recap year, extract any ZIP archive and confirm the export contains stationary visits. |
| Two nearby cities appear together | Reduce the merge radius and import again. Save your finished work first because reimporting replaces the project. |
| A city label is wrong | Edit the stay and supply the correct city or exact coordinates. Check the pin on the map. |
| A familiar attraction is missing | Check that the export contains an actual visit. The offline catalog may lack the venue or use another name. |
| A short holiday passes too quickly | Use **Full year** with extra time per stop, or select **Trips only** for a dedicated film. |
| Export takes a long time | Try 30 fps, a shorter base duration or a desktop browser. Keep the editor in the foreground. |
| The soundtrack is silent | Check the volume and offset, reattach the file and confirm the browser supports AAC encoding. |
| The website still shows an earlier version | Reopen the site online and allow the update to finish, then refresh. Avoid clearing site data if you need the saved itinerary. |

## Map data and credits

Traverse uses [GeoNames](web/public/data/cities-LICENSE.txt) for city lookup, [Natural Earth](web/public/data/map-CREDITS.md) for the map, [geoBoundaries](web/public/data/districts-LICENSE.txt) for district boundaries and [Wikivoyage](web/public/data/landmarks-CREDITS.txt) for attraction records. Geist, Manrope and Newsreader are bundled with their [font licenses](web/public/fonts/).

The travel film workflow was inspired by [Google Timeline Visualizer](https://github.com/mahlernim/google-timeline-visualizer).


## Development and verification

Use Node 24 or later and a local Chrome installation. Run `npm ci`, `npm test`, then `npm run build`. The release consistency test expects a clean checkout with only the tracked release directories. Run `npm run dev` for local editing.

- Run `npm run test:browser` for the built editor, audio, video and offline workflow. Run `npm run test:layout` for desktop and mobile checks. The scripts `start-check.mjs`, `import-check.mjs` and `trip-check.mjs` in `scripts/` test additional journeys.
- Run `node tests/export-worker-browser.mjs` to decode all 150 sample frames and exercise cancellation and software fallback. Run `node scripts/concurrency.mjs` against a local build for two independent browser sessions, capacity, retry, refresh and a simulated pending share.
- Run `node scripts/benchmark.mjs` for a five-second 30 fps portrait export. For comparison place a prior build under `exports/baseline-dist` and run the same command with `baseline`. Compare on the same device. CPU time covers Chrome processes. Windows memory samples sum working sets of the initially observed Chrome processes and can include shared pages.
- Run `node scripts/showcase.mjs` to render the silent 21-second demo with Chrome and the bundled FFmpeg. It samples the Three.js scene, actual editor states and a sample MP4 at 24 fps. The 1080p master stays under `exports/`. The optimized 720p MP4 and poster live in `web/public/`. The video is excluded from offline installation and loads when someone chooses **Watch demo**.

Firebase Hosting serves `dist/` on traverse-studio.web.app. No rendering service or location upload is required. The globe uses a pre-rendered texture derived from the same Natural Earth land, lakes and shaded relief as the editor. A still image covers reduced motion, data saving and unavailable WebGL.
