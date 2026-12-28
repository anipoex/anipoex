package android.app;

import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import java.io.File;
import java.util.Map;

/**
 * Where extensions look, through reflection, for a screen to put a dialog on:
 * the app, taken as always open.
 */
public final class ActivityThread {
    private static volatile ActivityThread current;

    final Map<Object, ActivityClientRecord> mActivities;

    private ActivityThread(Application app) {
        mActivities = Map.of("app", new ActivityClientRecord(new Screen(app)));
    }

    public static void attach(Application app) {
        current = new ActivityThread(app);
    }

    public static ActivityThread currentActivityThread() {
        return current;
    }

    static final class ActivityClientRecord {
        final boolean paused = false;
        final Activity activity;

        ActivityClientRecord(Activity activity) {
            this.activity = activity;
        }
    }

    private static final class Screen extends Activity {
        private final Application app;

        Screen(Application app) {
            this.app = app;
        }

        @Override
        public Application getApplication() {
            return app;
        }

        @Override
        public boolean isFinishing() {
            return false;
        }

        @Override
        public boolean isDestroyed() {
            return false;
        }

        @Override
        public File getCacheDir() {
            return app.getCacheDir();
        }

        @Override
        public File getFilesDir() {
            return app.getFilesDir();
        }

        @Override
        public String getPackageName() {
            return app.getPackageName();
        }

        @Override
        public PackageManager getPackageManager() {
            return app.getPackageManager();
        }

        @Override
        public SharedPreferences getSharedPreferences(String name, int mode) {
            return app.getSharedPreferences(name, mode);
        }
    }
}
