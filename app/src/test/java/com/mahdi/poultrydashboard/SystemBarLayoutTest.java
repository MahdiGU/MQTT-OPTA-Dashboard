package com.mahdi.poultrydashboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Insets;
import android.graphics.Rect;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import java.util.Collections;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.util.ReflectionHelpers;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
public class SystemBarLayoutTest {
    private ActivityController<Activity> controller;
    private FrameLayout root;
    private View content;

    @Before public void setUp() {
        // Plain Activity and View: no farm login, MQTT, foreground service or cloud writes.
        controller = Robolectric.buildActivity(Activity.class).setup();
        content = new View(controller.get());
        root = SystemBarLayout.attach(controller.get(), content, 0xfff5f6f8);
    }

    @After public void tearDown() { controller.pause().stop().destroy(); }

    private void layout(int width, int height) {
        root.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
        root.layout(0, 0, width, height);
    }

    @Test public void portraitKeepsViewportBelowStatusBarAndAboveButtons() {
        WindowInsets result = root.dispatchApplyWindowInsets(new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.statusBars(), Insets.of(0, 84, 0, 0))
                .setInsets(WindowInsets.Type.navigationBars(), Insets.of(0, 0, 0, 126)).build());
        layout(1080, 2400);
        assertEquals(84, content.getTop());
        assertEquals(2274, content.getBottom());
        assertEquals(1080, content.getWidth());
        assertTrue(result.isConsumed());
    }

    @Test public void tallerCutoutWinsWithoutAddingStatusHeightTwice() {
        WindowInsets insets = new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.statusBars(), Insets.of(0, 72, 0, 0))
                .setInsets(WindowInsets.Type.displayCutout(), Insets.of(0, 132, 0, 0)).build();
        root.dispatchApplyWindowInsets(insets);
        root.dispatchApplyWindowInsets(insets);
        layout(1080, 2400);
        assertEquals(132, content.getTop());
        assertEquals(2268, content.getHeight());
    }

    @Test public void rotationReplacesPaddingAndProtectsSideCutout() {
        root.dispatchApplyWindowInsets(new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.statusBars(), Insets.of(0, 84, 0, 0)).build());
        root.dispatchApplyWindowInsets(new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.displayCutout(), Insets.of(144, 0, 0, 0))
                .setInsets(WindowInsets.Type.navigationBars(), Insets.of(0, 0, 108, 0)).build());
        layout(2400, 1080);
        assertEquals(144, content.getLeft());
        assertEquals(2292, content.getRight());
        assertEquals(0, content.getTop());
        assertEquals(1080, content.getBottom());
    }

    @Test public void keyboardUsesLargerBottomInsetAndRestoresOnClose() {
        root.dispatchApplyWindowInsets(new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.navigationBars(), Insets.of(0, 0, 0, 72))
                .setInsets(WindowInsets.Type.ime(), Insets.of(0, 0, 0, 810)).build());
        layout(1080, 2400);
        assertEquals(1590, content.getBottom());
        root.dispatchApplyWindowInsets(new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.navigationBars(), Insets.of(0, 0, 0, 72)).build());
        layout(1080, 2400);
        assertEquals(2328, content.getBottom());
    }

    @Test public void noObstructionMeansNoHardcodedGap() {
        root.dispatchApplyWindowInsets(new WindowInsets.Builder().build());
        layout(1080, 2400);
        assertEquals(0, content.getTop());
        assertEquals(2400, content.getHeight());
    }

    @Test @org.robolectric.annotation.GraphicsMode(org.robolectric.annotation.GraphicsMode.Mode.NATIVE)
    public void darkStatusInsetKeepsLightNavigationAndSafeContent() {
        root.dispatchApplyWindowInsets(new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.statusBars(), Insets.of(0, 28, 0, 0))
                .setInsets(WindowInsets.Type.navigationBars(), Insets.of(0, 0, 0, 36)).build());
        layout(360, 800);
        Bitmap bitmap = Bitmap.createBitmap(360, 800, Bitmap.Config.ARGB_8888);
        root.draw(new Canvas(bitmap));
        assertEquals(0xff18191d, bitmap.getPixel(180, 10));
        assertEquals(0xfff5f6f8, bitmap.getPixel(180, 790));
        assertEquals(28, content.getTop());
        assertEquals(764, content.getBottom());
        bitmap.recycle();
    }

    @Test @Config(sdk = 29) @SuppressWarnings("deprecation")
    public void android10CombinesLegacyInsetsWithDisplayCutout() {
        DisplayCutout cutout = new DisplayCutout(new Rect(120, 0, 0, 0),
                Collections.singletonList(new Rect(0, 200, 120, 400)));
        root.dispatchApplyWindowInsets(new WindowInsets.Builder()
                .setSystemWindowInsets(Insets.of(0, 70, 0, 96))
                .setDisplayCutout(cutout).build());
        layout(2400, 1080);
        assertEquals(120, content.getLeft());
        assertEquals(70, content.getTop());
        assertEquals(984, content.getBottom());
    }

    @Test @Config(sdk = 26) @SuppressWarnings("deprecation")
    public void android8PreservesVisibleSystemBarsAndSafeViewport() {
        WindowInsets legacy = ReflectionHelpers.callConstructor(WindowInsets.class,
                ReflectionHelpers.ClassParameter.from(Rect.class, new Rect(0, 64, 0, 112)));
        root.dispatchApplyWindowInsets(legacy);
        layout(1080, 1920);
        assertEquals(64, content.getTop());
        assertEquals(1808, content.getBottom());
        int flags = controller.get().getWindow().getDecorView().getSystemUiVisibility();
        assertEquals(0, flags & (View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION));
        assertEquals(0, flags & View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        assertTrue((flags & View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR) != 0);
    }
}
