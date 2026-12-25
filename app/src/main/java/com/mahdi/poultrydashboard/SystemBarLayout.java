package com.mahdi.poultrydashboard;

import android.app.Activity;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Paint;
import android.os.Build;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;

/** Keeps the complete WebView viewport inside the phone's unobscured area. */
final class SystemBarLayout {
    private SystemBarLayout() {}

    /** Paint the actual top inset dark while retaining a light keyboard/navigation area. */
    private static final class SafeAreaFrame extends FrameLayout {
        private final Paint statusPaint = new Paint();
        SafeAreaFrame(Activity activity) {
            super(activity);
            statusPaint.setColor(0xff18191d);
            setWillNotDraw(false);
        }
        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            canvas.drawRect(0, 0, getWidth(), getPaddingTop(), statusPaint);
        }
    }

    @SuppressWarnings("deprecation")
    static FrameLayout attach(Activity activity, View content, int backgroundColor) {
        Window window = activity.getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        window.setSoftInputMode((window.getAttributes().softInputMode
                & ~WindowManager.LayoutParams.SOFT_INPUT_MASK_ADJUST)
                | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // Android 15 enforces this for target SDK 35. Handle it explicitly on 11+.
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                int lightBars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(
                        WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS, lightBars);
            }
        } else {
            View decor = window.getDecorView();
            decor.setSystemUiVisibility((decor.getSystemUiVisibility()
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR)
                    & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        }

        FrameLayout safeArea = new SafeAreaFrame(activity);
        safeArea.setBackgroundColor(backgroundColor);
        safeArea.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        safeArea.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                // Union takes the greatest obstruction on each edge, never their sum.
                Insets blocked = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(blocked.left, blocked.top, blocked.right, blocked.bottom);
                // Native padding owns the safe area; don't inset WebView/CSS a second time.
                return WindowInsets.CONSUMED;
            }

            int left = insets.getSystemWindowInsetLeft();
            int top = insets.getSystemWindowInsetTop();
            int right = insets.getSystemWindowInsetRight();
            int bottom = insets.getSystemWindowInsetBottom();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                DisplayCutout cutout = insets.getDisplayCutout();
                if (cutout != null) {
                    left = Math.max(left, cutout.getSafeInsetLeft());
                    top = Math.max(top, cutout.getSafeInsetTop());
                    right = Math.max(right, cutout.getSafeInsetRight());
                    bottom = Math.max(bottom, cutout.getSafeInsetBottom());
                }
            }
            view.setPadding(left, top, right, bottom);
            WindowInsets consumed = insets.consumeSystemWindowInsets().consumeStableInsets();
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? consumed.consumeDisplayCutout() : consumed;
        });
        activity.setContentView(safeArea);
        safeArea.requestApplyInsets();
        return safeArea;
    }
}
