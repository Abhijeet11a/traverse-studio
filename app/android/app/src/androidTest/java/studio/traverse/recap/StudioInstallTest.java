package studio.traverse.recap;

import static org.junit.Assert.*;

import android.content.Context;
import androidx.test.core.app.ActivityScenario;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Instrumented test, which will execute on an Android device.
 *
 * @see <a href="http://d.android.com/tools/testing">Testing documentation</a>
 */
@RunWith(AndroidJUnit4.class)
public class StudioInstallTest {

    private String evaluate(ActivityScenario<MainActivity> launch, String script) throws Exception {
        LinkedBlockingQueue<String> result = new LinkedBlockingQueue<>();
        launch.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(script, result::offer));
        return result.poll(10, TimeUnit.SECONDS);
    }

    private void waitFor(ActivityScenario<MainActivity> launch, String condition) throws Exception {
        for (int i = 0; i < 160; i++) {
            if ("true".equals(evaluate(launch, "Boolean(" + condition + ")"))) return;
            Thread.sleep(500);
        }
        fail("WebView did not reach " + condition);
    }

    @Test
    public void startsWithFilmChoicesAndPresets() throws Exception {
        try (ActivityScenario<MainActivity> launch = ActivityScenario.launch(MainActivity.class)) {
            waitFor(launch, "document.querySelector('#welcome:not([hidden]) [data-start=paste]')?.onclick");
            evaluate(launch, "document.querySelector('[data-start=paste]').click()");
            waitFor(launch, "document.querySelector('#paste-pane:not([hidden])') && document.querySelector('#start-format')?.options.length === 5");
            evaluate(launch, "document.querySelector('#close-dialog').click();document.querySelector('#explore').click()");
            waitFor(launch, "document.body.dataset.view === 'studio' && document.querySelector('#settings:enabled')");
            evaluate(launch, "document.querySelector('#settings').click();const preset=document.querySelector('#edit-format');preset.value='print';preset.dispatchEvent(new Event('change'))");
            waitFor(launch, "document.querySelector('#duration').value === '45' && document.querySelector('#camera').value === 'fixed'");
            evaluate(launch, "document.querySelector('#close-dialog').click()");
        }
    }

    @Test
    public void importsDemoAndOptsIntoOneVisit() throws Exception {
        try (ActivityScenario<MainActivity> launch = ActivityScenario.launch(MainActivity.class)) {
            waitFor(launch, "document.querySelector('#import:enabled')?.onclick");
            evaluate(launch, "document.querySelector('#import').click();document.querySelector('#load-visits').click()");
            waitFor(launch, "document.querySelector('#dialog:not([open])') && document.querySelector('#stat-stays').textContent === '4'");
            evaluate(launch, "document.querySelector('#nearby').click()");
            waitFor(launch, "document.querySelectorAll('#poi-list input').length === 2");
            assertEquals("0", evaluate(launch, "document.querySelectorAll('#poi-list input:checked').length"));
            evaluate(launch, "document.querySelector('#poi-list input').click(); document.querySelector('#poi-apply').click()");
            waitFor(launch, "document.querySelector('#nearby').dataset.enabled === 'true'");
        }
    }

    @Test
    public void localStopsRequireOptInAndCanBeRemoved() throws Exception {
        try (ActivityScenario<MainActivity> launch = ActivityScenario.launch(MainActivity.class)) {
            waitFor(launch, "document.querySelector('#import:enabled')?.onclick");
            evaluate(launch, "document.querySelector('#import').click();document.querySelector('#load-visits').click()");
            waitFor(launch, "document.querySelector('#dialog:not([open])') && document.querySelector('[data-outings]')");
            evaluate(launch, "document.querySelector('[data-outings]').click()");
            assertEquals("true", evaluate(launch, "document.querySelector('#outing-apply').disabled"));
            evaluate(launch, "document.querySelector('#outing-list input[type=checkbox]').click();document.querySelector('#outing-apply').click()");
            waitFor(launch, "document.querySelector('[data-outings]').dataset.on === 'true'");
            evaluate(launch, "document.querySelector('[data-outings]').click();document.querySelector('#outing-skip').click()");
            waitFor(launch, "document.querySelector('[data-outings]').dataset.on === 'false'");
        }
    }

    @Test
    public void switchesViewsAndRendersOfflineDemo() throws Exception {
        try (ActivityScenario<MainActivity> launch = ActivityScenario.launch(MainActivity.class)) {
            waitFor(launch, "document.querySelector('#import:enabled')?.onclick");
            evaluate(launch, "document.querySelector('#import').click();document.querySelector('#load-sample').click()");
            waitFor(launch, "document.querySelector('#stat-stays').textContent==='4' && document.querySelector('#stat-places').textContent==='3'");
            evaluate(launch, "document.querySelector('#theme').click();document.querySelector('[data-scheme=dark]').click()");
            waitFor(launch, "document.documentElement.dataset.theme==='dark' && document.documentElement.scrollWidth<=innerWidth");
            evaluate(launch, "document.querySelector('#itinerary-nav').click()");
            waitFor(launch, "document.body.dataset.view==='itinerary' && document.querySelector('#stays').innerText.includes('Tokyo')");
            evaluate(launch, "document.querySelector('#trips-toggle').click();document.querySelector('#trip-panel [data-trip]').click()");
            waitFor(launch, "document.querySelectorAll('#scene-list button').length===4 && document.querySelector('#total-time').textContent==='00:28'");
            evaluate(launch, "document.querySelector('#trip-panel [data-only-trips]').click();document.querySelector('#trip-panel [data-trip]').click()");
            waitFor(launch, "document.querySelectorAll('#scene-list button').length===2 && document.querySelectorAll('#stays li').length===4");
            evaluate(launch, "let pace=document.querySelector('#trip-panel [data-pace]');pace.value='1';pace.dispatchEvent(new Event('change'))");
            waitFor(launch, "document.querySelector('#total-time').textContent==='00:26'");
            evaluate(launch, "document.querySelector('#trip-panel [data-all-trips]').click()");
            waitFor(launch, "document.querySelectorAll('#scene-list button').length===4 && document.querySelector('#total-time').textContent==='00:26'");
            evaluate(launch, "document.querySelector('#film-nav').click()");
            waitFor(launch, "document.body.dataset.view==='film' && document.querySelector('#settings:enabled')");
            evaluate(launch, "document.querySelector('#settings').click();document.querySelector('[data-panel=timing]').click();"
                     + "for(const [id,v] of [['duration',1],['fps',30]]){let c=document.getElementById(id);c.value=v;c.dispatchEvent(new Event('input'))}"
                     + "document.querySelector('#film-editor button[type=submit]').click()");
            waitFor(launch, "!document.querySelector('#dialog').open && document.querySelector('#total-time').textContent==='00:03'");
            evaluate(launch, "document.querySelector('#export').click();document.querySelector('#start-export').click()");
            waitFor(launch, "document.querySelector('.result-video') || document.querySelector('#retry')");
            assertEquals("true",evaluate(launch, "Boolean(document.querySelector('.result-video') && document.querySelector('#export-actions button'))"));
            evaluate(launch, "document.querySelector('#close-dialog').click();document.querySelector('#theme').click();document.querySelector('[data-scheme=system]').click();document.querySelector('#studio-nav').click()");
        }
    }

    @Test
    public void bundlesStudioAndAtlas() throws Exception {
        // Context of the app under test.
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();

        assertEquals("studio.traverse.recap.debug", appContext.getPackageName());
        for (String asset : new String[]{"public/index.html", "public/data/map-world.json", "public/data/cities1000.tsv", "public/data/landmarks.bin"}) {
            try (java.io.InputStream stream = appContext.getAssets().open(asset)) {
                assertTrue(stream.read() >= 0);
            }
        }
    }
}
