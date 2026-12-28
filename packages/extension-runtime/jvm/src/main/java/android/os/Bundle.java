package android.os;

/** For the activity callbacks' signatures and the WebView patch helper. */
public final class Bundle extends BaseBundle {
    public void putBundle(String key, Bundle value) {
        values.put(key, value);
    }

    public Bundle getBundle(String key) {
        return values.get(key) instanceof Bundle value ? value : null;
    }
}
