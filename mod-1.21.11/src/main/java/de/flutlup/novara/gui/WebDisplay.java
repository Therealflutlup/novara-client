package de.flutlup.novara.gui;

// Prueft, ob die MCEF-Modern-Browser-Engine installiert ist. So bleibt das Web-Display optional:
// ohne die Lib macht Sneak+Rechtsklick auf Black Concrete einfach nichts.
public final class WebDisplay {
    private WebDisplay() {}

    private static Boolean present;

    public static boolean available() {
        if (present == null) {
            try {
                Class.forName("net.dimaskama.mcef.api.MCEFApi");
                present = Boolean.TRUE;
            } catch (Throwable t) {
                present = Boolean.FALSE;
            }
        }
        return present;
    }
}
