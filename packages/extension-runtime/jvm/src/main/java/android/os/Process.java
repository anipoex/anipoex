package android.os;

public final class Process {
    private static final long START = SystemClock.elapsedRealtime();

    private Process() {}

    /** When this class first loaded: java.base has no process start on iOS. */
    public static long getStartElapsedRealtime() {
        return START;
    }
}
