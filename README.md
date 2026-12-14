# Traverse Studio

Create a vertical travel film from a Google Maps Timeline export, a planned itinerary or a list of places you remember. Preview the journey on a map, set the pace of each trip and export an MP4 on your device.

[Open Traverse Studio](https://traverse-studio.web.app/) · [Download the Android APK](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.7.0/Traverse-v1.7.0.apk) · [Release notes](https://github.com/Abhijeet11a/traverse-studio/releases/tag/v1.7.0)

![Traverse Studio start screen with options to import visits, plan a route or enter trips manually](docs/start.png)

## Start a film

| Choose | What to do |
| --- | --- |
| **Import Google Timeline** | Select a JSON export, choose a recap year and review the merge radius. |
| **Plan an itinerary** | Paste dates and cities, one stay per line. You can also paste a [CSV itinerary](examples/world.csv). |
| **Enter trips manually** | Create an itinerary and save your starting city. In **Itinerary → Add stay**, enter each destination and its arrival and departure times in UTC. |
| **Explore a sample trip** | Try the map and editor with fictional visits. Your saved trip stays separate. |

Choose **Resume saved trip** to continue on this device. Select the Traverse logo to return to the start screen.

**Starting a new itinerary replaces the saved trip.** To add a stop to an existing trip, resume it and choose **Itinerary → Add stay**. The first stay covers the year until you add other stays.

### Find your Timeline file

On the phone that recorded your trips, open **Google Maps → profile picture → Your Timeline** and check that the dates you want are present.

1. Open the Android **Settings** app and choose **Location → Location services → Timeline**.
2. Tap **Export Timeline data → Continue**.
3. Choose **Downloads** and tap **Save**. Wait for **Export complete**.
4. In Traverse, choose **Import Google Timeline** and select the JSON file from Downloads. It is usually called `Timeline.json`.
5. Pick a year with recorded visits and select **Import itinerary**. Timeline stays require at least 15 stationary minutes.

For desktop use, transfer the export privately to your computer. See [Google Maps Timeline help](https://support.google.com/maps/answer/6258979?co=GENIE.Platform%3DAndroid&hl=en) or [download a fictional Timeline.json](https://github.com/Abhijeet11a/traverse-studio/releases/download/v1.7.0/Timeline.json) and select **2026**.

### Plan a route

Choose **Plan an itinerary**, paste the following example and select **2026**. Departure dates are exclusive. The first and last stops extend to the year boundaries.

```text
2026-04-10 to 2026-04-14: Paris
2026-04-14 to 2026-04-18: Lyon
2026-04-18 to 2026-04-22: Nice
```

## Edit and export

- **Journey** shows the route and travel statistics. Distances are estimates between stops. Review city labels and correct any misplaced pins in **Itinerary**.
- **Itinerary → Trips** lets you slow selected stops within a **Full year** film or make a **Trips only** cut. **City zoom** lets you include smaller stops within a city.
- **Film → Edit film → Look** offers Quick reel (15 seconds), Travel diary (30 seconds), Year in review (60 seconds) and Route overview (45 seconds). You can also select a format before importing. These are base durations. Extra time per stop and the outro extend the film.
- Edit the title, captions, timing and soundtrack. Choose **Apply edits**, then **Export film**. Keep Traverse open until the 1080 × 1920 MP4 is ready. Save it or use the device’s share menu where supported.

## Privacy and offline use

Traverse processes your location history, map and video on your device. Your saved project belongs to the current browser profile or Android app. Clearing site or app data removes it. Keep a private copy of your original file. Music must be reattached after a reload.

The website caches its map and editor for offline use after the first complete load. To check your version, see the footer or open **… → Releases**. If an older version remains open, finish editing and reopen the site while online.

## Credits

[GeoNames](web/public/data/cities-LICENSE.txt) · [Natural Earth](web/public/data/map-CREDITS.md) · [geoBoundaries](web/public/data/districts-LICENSE.txt) · [Wikivoyage](web/public/data/landmarks-CREDITS.txt) · [Font licenses](web/public/fonts/)
