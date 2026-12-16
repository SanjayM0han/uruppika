package app.tillpayday;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * A password on a backup file. The file's text is encrypted with AES-256 in GCM mode under a key made from the password
 * (PBKDF2, HMAC-SHA256), and written as one line: a marker, then salt, nonce and ciphertext in base 64.
 * Without the password the file cannot be read, by this app or anything else. Pure Java, so it runs in tests.
 */
public final class Crypt {
    private Crypt() {}

    public static final String MARK = "URUPPIKA-LOCKED-1:";
    private static final int ROUNDS = 120000;

    public static boolean sealed(String text) { return text != null && text.startsWith(MARK); }

    public static String seal(String text, String pw) throws Exception {
        byte[] salt = new byte[16], iv = new byte[12];
        SecureRandom r = new SecureRandom();
        r.nextBytes(salt);
        r.nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key(pw, salt), new GCMParameterSpec(128, iv));
        byte[] ct = c.doFinal(text.getBytes(StandardCharsets.UTF_8));
        byte[] all = new byte[28 + ct.length];
        System.arraycopy(salt, 0, all, 0, 16);
        System.arraycopy(iv, 0, all, 16, 12);
        System.arraycopy(ct, 0, all, 28, ct.length);
        return MARK + Base64.getEncoder().encodeToString(all);
    }

    /** The text inside, or null when the password is wrong or the file is damaged. */
    public static String open(String text, String pw) {
        try {
            if (!sealed(text) || pw == null) return null;
            byte[] all = Base64.getDecoder().decode(text.substring(MARK.length()).trim());
            if (all.length < 44) return null;
            byte[] salt = new byte[16], iv = new byte[12];
            System.arraycopy(all, 0, salt, 0, 16);
            System.arraycopy(all, 16, iv, 0, 12);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(pw, salt), new GCMParameterSpec(128, iv));
            return new String(c.doFinal(all, 28, all.length - 28), StandardCharsets.UTF_8);
        } catch (Throwable e) {
            return null;
        }
    }

    private static SecretKeySpec key(String pw, byte[] salt) throws Exception {
        SecretKeyFactory f = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
        return new SecretKeySpec(f.generateSecret(new PBEKeySpec(pw.toCharArray(), salt, ROUNDS, 256)).getEncoded(), "AES");
    }
}
