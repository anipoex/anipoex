package android.os;

import java.io.Closeable;
import java.io.File;
import java.io.FileNotFoundException;

/** A file to read, by its path: the app reads it, not a descriptor. */
public class ParcelFileDescriptor implements Closeable {
    public static final int MODE_READ_ONLY = 0x10000000;

    private final File file;

    private ParcelFileDescriptor(File file) {
        this.file = file;
    }

    public static ParcelFileDescriptor open(File file, int mode) throws FileNotFoundException {
        if (mode != MODE_READ_ONLY) throw new UnsupportedOperationException("ParcelFileDescriptor only reads");
        if (!file.isFile()) throw new FileNotFoundException(file.getPath());
        return new ParcelFileDescriptor(file);
    }

    public File getFile() {
        return file;
    }

    @Override
    public void close() {}
}
