package android.os;

import java.util.HashMap;
import java.util.Map;

/** Android's plain values by key; R8 names this class in calls on a Bundle. */
public class BaseBundle {
    final Map<String, Object> values = new HashMap<>();

    BaseBundle() {}

    public void putInt(String key, int value) {
        values.put(key, value);
    }

    public String getString(String key) {
        return values.get(key) instanceof String value ? value : null;
    }
}
