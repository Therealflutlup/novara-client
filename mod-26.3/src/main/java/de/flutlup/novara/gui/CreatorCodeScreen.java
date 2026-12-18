package de.flutlup.novara.gui;

import de.flutlup.novara.social.Granit;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

/** Creator-Code eingeben: Rabatt im Shop, der Creator bekommt einen Anteil. */
public class CreatorCodeScreen extends GranitScreen {
    private Field code;
    private boolean busy;

    public CreatorCodeScreen(Screen parent) { super("Creator-Code", parent); }

    @Override
    protected void init() {
        layout(300, 130);
        code = field(px + 14, py + 58, pw - 28, "Code eingeben", 20);
        if (Granit.creatorCode != null) code.set(Granit.creatorCode);
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int x = px + 14, w = pw - 28;
        if (Granit.creatorCode != null) {
            txt(ctx, "Du unterstützt " + Granit.creatorName + ".", x, py + 32, Theme.TEXT);
            txt(ctx, Granit.creatorDiscount + " % Rabatt auf alles im Shop.", x, py + 44, 0xFF3DDC84);
        } else {
            txt(ctx, "Unterstütze einen Creator und spar bei", x, py + 32, Theme.MUTED);
            txt(ctx, "jedem Kauf im Shop.", x, py + 44, Theme.MUTED);
        }
        int by = py + 84;
        if (Granit.creatorCode != null) {
            button(ctx, x, by, 80, 18, "Entfernen", mx, my, 0, () -> save(""));
            button(ctx, x + w - 110, by, 110, 18, "Übernehmen", mx, my, 0xFF3A2A1F, () -> save(code.get()));
        } else button(ctx, x, by, w, 18, "Übernehmen", mx, my, 0xFF3A2A1F, () -> save(code.get()));
    }

    private void save(String c) {
        if (busy) return;
        busy = true;
        Granit.setCreator(c, err -> {
            busy = false;
            if (err != null) say(err, true);
            else say(Granit.creatorCode != null ? "Danke! Du unterstützt jetzt " + Granit.creatorName : "Creator-Code entfernt", false);
        });
    }

    @Override
    protected boolean onEnter() { save(code.get()); return true; }
}
