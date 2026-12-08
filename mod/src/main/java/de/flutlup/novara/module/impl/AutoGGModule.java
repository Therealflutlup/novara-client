package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.ModeSetting;

import java.util.Locale;

public class AutoGGModule extends Module {
    public final ModeSetting message = add(new ModeSetting("Nachricht", "gg", "gg", "GG", "gg wp", "Good Game!"));
    private static final String[] TRIGGERS = {
            "hat das spiel gewonnen", "has won the game", "won the game", "gewinner:", "winner:",
            "1st killer", "victory!", "sieg!", "das spiel ist vorbei", "game over", "you won", "du hast gewonnen"
    };
    private long lastSent;

    public AutoGGModule() {
        super("Auto-GG", "Schreibt am Rundenende automatisch \"gg\" in den Chat", Category.UTILITY);
    }

    public void onChat(String raw) {
        if (!isEnabled() || mc.getNetworkHandler() == null) return;
        String text = raw.toLowerCase(Locale.ROOT);
        for (String t : TRIGGERS) {
            if (text.contains(t) && System.currentTimeMillis() - lastSent > 10_000) {
                lastSent = System.currentTimeMillis();
                mc.getNetworkHandler().sendChatMessage(message.get());
                return;
            }
        }
    }
}
