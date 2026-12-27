package android.content;

import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.Resources;
import android.hardware.display.DisplayManager;
import android.util.Log;
import java.io.File;

/** The part of Android's Context the host classes and extensions call. */
public abstract class Context {
    public static final int MODE_PRIVATE = 0;

    public abstract File getCacheDir();

    public abstract File getFilesDir();

    public File getExternalCacheDir() {
        return getCacheDir();
    }

    public abstract String getPackageName();

    public abstract PackageManager getPackageManager();

    public abstract SharedPreferences getSharedPreferences(String name, int mode);

    public ApplicationInfo getApplicationInfo() {
        ApplicationInfo info = new ApplicationInfo();
        info.dataDir = getFilesDir().getPath();
        return info;
    }

    public Resources getResources() {
        return Resources.getSystem();
    }

    /** No screen to open it on: a source's settings link goes to the log. */
    public void startActivity(Intent intent) {
        Log.i("Intent", "Not started: " + intent);
    }

    public Context getApplicationContext() {
        return this;
    }

    public Object getSystemService(String name) {
        return "display".equals(name) ? new DisplayManager() : null;
    }
}
