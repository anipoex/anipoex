package android.util;

import java.io.FilterInputStream;
import java.io.InputStream;

/** Decodes as it's read; characters outside the alphabet are skipped. */
public class Base64InputStream extends FilterInputStream {
    public Base64InputStream(InputStream in, int flags) {
        // The MIME decoder skips line breaks; the URL-safe one refuses them.
        super(((flags & Base64.URL_SAFE) != 0 ? java.util.Base64.getUrlDecoder() : java.util.Base64.getMimeDecoder()).wrap(in));
    }
}
