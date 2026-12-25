package net.dimaskama.mcef.api;

// STUB – nur zum Kompilieren. Wird per build.gradle aus der fertigen Jar ausgeschlossen.
// Zur Laufzeit liefert die installierte MCEF-Modern-Mod die echte Klasse mit identischen Signaturen.
public interface MCEFApi {

    static Initialization initialize() {
        throw new UnsupportedOperationException("stub");
    }

    static MCEFApi getInstance() {
        throw new UnsupportedOperationException("stub");
    }

    MCEFBrowser createBrowser(String url, boolean transparent);

    interface Initialization {
        boolean isDone();

        float getPercentage();
    }
}
