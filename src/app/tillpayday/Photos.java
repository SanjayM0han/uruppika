package app.tillpayday;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.util.Base64;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;

/** A photo of a bill, made small enough to keep: at most 1400 pixels on its longer side, turned the right way up, as a JPEG the page can show. */
final class Photos {
    private Photos() {}

    static final int MAX = 1400;

    /** "data:image/jpeg;base64,..." or null when the bytes are not a picture. */
    static String dataUrl(byte[] raw) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
            int longer = Math.max(o.outWidth, o.outHeight);
            if (longer <= 0) return null;
            int sample = 1;
            while (longer / (sample * 2) >= MAX) sample *= 2;
            o = new BitmapFactory.Options();
            o.inSampleSize = sample;
            Bitmap b = BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
            if (b == null) return null;
            int deg = 0;
            try {
                int or = new ExifInterface(new ByteArrayInputStream(raw)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                deg = or == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : or == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : or == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
            } catch (Throwable e) { /* no orientation recorded */ }
            float k = (float) MAX / Math.max(b.getWidth(), b.getHeight());
            if (k < 1f || deg != 0) {
                Matrix m = new Matrix();
                if (k < 1f) m.postScale(k, k);
                if (deg != 0) m.postRotate(deg);
                Bitmap t = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
                if (t != b) b.recycle();
                b = t;
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.JPEG, 70, out);
            b.recycle();
            return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Throwable e) {
            return null;
        }
    }
}
