package dalvik.system;

/**
 * The JVM can't load dex: this exists only so classes that name it verify, and
 * an extension that tries it gets an exception it falls back from.
 */
public class DexClassLoader extends ClassLoader {
    public DexClassLoader(String dexPath, String optimizedDirectory, String librarySearchPath, ClassLoader parent) {
        super(parent);
        throw new UnsupportedOperationException("Dex can't be loaded on this host");
    }
}
