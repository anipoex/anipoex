package android.media;

import android.graphics.Bitmap;
import java.util.List;

/** Reads frames from a video, which no host here decodes: only pages made from one fail. */
public class MediaMetadataRetriever {
    public void setDataSource(MediaDataSource source) {
        throw new UnsupportedOperationException("Pages made from a video aren't supported on this device");
    }

    public String extractMetadata(int key) {
        return null;
    }

    public List<Bitmap> getFramesAtIndex(int index, int count) {
        return List.of();
    }

    public void release() {}
}
