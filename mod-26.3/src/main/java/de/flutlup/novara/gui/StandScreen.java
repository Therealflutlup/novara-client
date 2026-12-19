package de.flutlup.novara.gui;

import de.flutlup.novara.cosmetics.StandManager;
import de.flutlup.novara.social.Granit;
import de.flutlup.novara.social.Platform;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Rüstungsständer einrichten: Skin, eigene Cosmetics und Pose. Alle Granit-Spieler sehen das Ergebnis. */
public class StandScreen extends GranitScreen {
    private final UUID stand;
    private final StandManager.Stand work;
    private final boolean existed;
    private Field skinField;
    private int part = 3; // rechter Arm
    private int dragAxis = -1;
    private int barX, barW;
    private boolean busy;
    private static final String[] AXES = {"Vor / Zurück", "Drehen", "Zur Seite"};
    private java.util.List<de.flutlup.novara.cosmetics.ModelManager.Info> models = new ArrayList<>();

    public StandScreen(Screen parent, UUID stand) {
        super("Rüstungsständer", parent);
        this.stand = stand;
        StandManager.Stand cur = StandManager.get(stand);
        existed = cur != null;
        if (cur != null) work = cur.copy();
        else {
            work = new StandManager.Stand();
            work.skin = Platform.playerName();
            for (int i = 0; i < 6; i++) work.pose[i] = StandManager.PRESETS[0][i].clone();
            StandManager.skinInfo(work.skin, slim -> work.slim = slim);
        }
        StandManager.preview(stand, work);
    }

    @Override
    protected void init() {
        boolean ext3d = Granit.ext("stand3d");
        layout(440, ext3d ? 322 : 286);
        if (ext3d) de.flutlup.novara.cosmetics.ModelManager.mine().thenAccept(l -> models = l).exceptionally(e -> null);
        skinField = field(px + 14, py + 44, 112, "Minecraft-Name", 16);
        skinField.set(work.skin == null ? "" : work.skin);
        Granit.refreshShop(null);
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int lx = px + 14, rx = px + 150, rw = pw - 164;

        // --- Links: Skin und Cosmetics ---
        txt(ctx, "Skin von", lx, py + 32, Theme.MUTED);
        button(ctx, lx + 116, py + 44, 14, 16, "✔", mx, my, 0xFF3A2A1F, this::applySkin);
        String arms = work.slim ? "Schmale Arme" : "Breite Arme";
        button(ctx, lx, py + 64, 130, 14, arms, mx, my, 0, () -> work.slim = !work.slim);

        int y = py + 88;
        txt(ctx, "Cosmetics (deine eigenen)", lx, y, Theme.MUTED);
        y += 12;
        y = cosmeticRow(ctx, mx, my, lx, y, "Cape", "capes", work.cape, v -> work.cape = v);
        y = cosmeticRow(ctx, mx, my, lx, y, "Hut", "hats", work.hat, v -> work.hat = v);
        y = cosmeticRow(ctx, mx, my, lx, y, "Flügel", "wings", work.wings, v -> work.wings = v);
        if (Granit.ext("stand3d")) {
            y += 4;
            txt(ctx, "3D-Model (Erweiterung)", lx, y, Theme.MUTED);
            y += 12;
            int idx = -1;
            String mname = "Keins (Spieler)";
            for (int i = 0; i < models.size(); i++) if (models.get(i).id().equals(work.model)) { idx = i; mname = models.get(i).name(); }
            if (work.model != null && idx < 0) mname = "Fremdes Model";
            final int cur = idx;
            button(ctx, lx, y, 14, 14, "‹", mx, my, 0, () -> { if (models.isEmpty()) { say("Lade Models im Launcher hoch: Erweiterungen → 3D-Models", false); return; } int n = cur - 1; work.model = n < -1 ? models.get(models.size() - 1).id() : n == -1 ? null : models.get(n).id(); });
            txt(ctx, fit(mname, 98), lx + 18, y + 4, work.model == null ? Theme.MUTED : Theme.TEXT);
            button(ctx, lx + 120, y, 14, 14, "›", mx, my, 0, () -> { if (models.isEmpty()) { say("Lade Models im Launcher hoch: Erweiterungen → 3D-Models", false); return; } int n = cur + 1; work.model = n >= models.size() ? null : models.get(n).id(); });
            y += 17;
            if (work.model != null) {
                button(ctx, lx, y, 20, 14, "−", mx, my, 0, () -> work.modelScale = Math.max(0.25f, Math.round((work.modelScale - 0.25f) * 4) / 4f));
                txt(ctx, "×" + work.modelScale, lx + 24, y + 4, Theme.TEXT);
                button(ctx, lx + 52, y, 20, 14, "+", mx, my, 0, () -> work.modelScale = Math.min(8f, work.modelScale + 0.25f));
                button(ctx, lx + 76, y, 28, 14, "⟳", mx, my, 0, () -> work.modelRot = (work.modelRot + 90f) % 360f);
                button(ctx, lx + 106, y, 14, 14, "↓", mx, my, 0, () -> work.modelY = Math.max(-32f, work.modelY - 1f));
                button(ctx, lx + 120, y, 14, 14, "↑", mx, my, 0, () -> work.modelY = Math.min(32f, work.modelY + 1f));
                y += 17;
            }
        }

        y += 6;
        txt(ctx, "Fertige Posen", lx, y, Theme.MUTED);
        y += 12;
        for (int i = 0; i < StandManager.PRESET_NAMES.length; i++) {
            final int idx = i;
            int bx = lx + (i % 2) * 66, by = y + (i / 2) * 17;
            button(ctx, bx, by, 64, 15, StandManager.PRESET_NAMES[i], mx, my, 0, () -> {
                for (int k = 0; k < 6; k++) work.pose[k] = StandManager.PRESETS[idx][k].clone();
            });
        }

        // --- Rechts: Pose ---
        txt(ctx, "Körperteil", rx, py + 32, Theme.MUTED);
        for (int i = 0; i < 6; i++) {
            final int idx = i;
            int bx = rx + (i % 3) * (rw / 3), by = py + 44 + (i / 3) * 18;
            boolean sel = part == i;
            button(ctx, bx, by, rw / 3 - 4, 15, StandManager.PART_NAMES[i], mx, my, sel ? 0xFF3A2A1F : 0, () -> part = idx);
            if (sel) rect(ctx, bx + 3, by + 14, bx + rw / 3 - 7, by + 15, Theme.ACCENT);
        }
        int sy = py + 92;
        barX = rx;
        barW = rw - 40;
        for (int a = 0; a < 3; a++) {
            float v = work.pose[part][a];
            txt(ctx, AXES[a], rx, sy, Theme.TEXT);
            String val = Math.round(v) + "°";
            txt(ctx, val, rx + rw - tw(val), sy, Theme.ACCENT_2);
            int by = sy + 12;
            Theme.roundRect(ctx, barX, by + 3, barW, 4, 0xFF2A2B31);
            float p = (v + 180f) / 360f;
            rect(ctx, barX + barW / 2, by + 2, barX + barW / 2 + 1, by + 8, 0xFF55575E);
            int kx = barX + Math.round(p * barW);
            Theme.roundRect(ctx, kx - 3, by, 7, 10, dragAxis == a || Theme.inside(mx, my, kx - 4, by - 1, 9, 12) ? 0xFFFFFFFF : Theme.ACCENT);
            final int axis = a;
            regions.add(new Region(barX - 4, by - 2, barW + 8, 14, () -> { dragAxis = axis; setFromMouse(mx); }));
            button(ctx, rx + rw - 34, by - 1, 16, 12, "−", mx, my, 0, () -> nudge(axis, -5));
            button(ctx, rx + rw - 16, by - 1, 16, 12, "+", mx, my, 0, () -> nudge(axis, 5));
            sy += 30;
        }
        button(ctx, rx, sy, 90, 15, "Teil zurücksetzen", mx, my, 0, () -> work.pose[part] = new float[]{0, 0, 0});
        button(ctx, rx + 94, sy, 90, 15, "Spiegeln", mx, my, 0, this::mirror);
        txt(ctx, "Tipp: Zieh die Regler – der Ständer bewegt sich sofort mit.", rx, sy + 22, 0xFF5A5C63);

        // --- Unten ---
        int fy = py + ph - 26;
        if (existed) button(ctx, px + 14, fy, 90, 18, "Zurücksetzen", mx, my, 0xFF3A1F1F, this::remove);
        button(ctx, px + pw - 194, fy, 86, 18, "Abbrechen", mx, my, 0, this::onClose);
        button(ctx, px + pw - 104, fy, 90, 18, "Speichern", mx, my, 0xFF1F3A26, this::save);
    }

    private interface Setter { void set(String v); }

    /** Zeile mit ‹ Name › zum Durchschalten durch eigene Sachen. */
    private int cosmeticRow(GuiGraphicsExtractor ctx, int mx, int my, int x, int y, String label, String cat, String current, Setter set) {
        List<Granit.Item> owned = new ArrayList<>();
        for (Granit.Category c : Granit.shop()) if (c.id().equals(cat)) for (Granit.Item i : c.items()) if (i.owned()) owned.add(i);
        String name = "Keins";
        int idx = -1;
        for (int i = 0; i < owned.size(); i++) if (owned.get(i).id().equals(current)) { idx = i; name = owned.get(i).name(); }
        txt(ctx, label, x, y + 4, Theme.MUTED);
        final int cur = idx;
        button(ctx, x + 38, y, 14, 14, "‹", mx, my, 0, () -> { int n = cur - 1; set.set(n < 0 ? (cur == -1 && !owned.isEmpty() ? owned.get(owned.size() - 1).id() : null) : owned.get(n).id()); });
        txt(ctx, fit(name, 62), x + 56, y + 4, current == null ? Theme.MUTED : Theme.TEXT);
        button(ctx, x + 120, y, 14, 14, "›", mx, my, 0, () -> { int n = cur + 1; set.set(n >= owned.size() ? null : owned.get(n).id()); });
        return y + 17;
    }

    private void setFromMouse(double mx) {
        if (dragAxis < 0) return;
        float p = (float) Math.max(0, Math.min(1, (mx - barX) / barW));
        float v = p * 360f - 180f;
        if (Math.abs(v) < 4) v = 0; // einrasten bei 0
        work.pose[part][dragAxis] = Math.round(v);
    }

    private void nudge(int axis, float d) {
        float v = work.pose[part][axis] + d;
        if (v > 180) v -= 360;
        if (v < -180) v += 360;
        work.pose[part][axis] = v;
    }

    /** Pose des gewählten Arms/Beins auf die andere Seite übertragen. */
    private void mirror() {
        int other = switch (part) { case 2 -> 3; case 3 -> 2; case 4 -> 5; case 5 -> 4; default -> -1; };
        if (other < 0) { say("Nur für Arme und Beine", true); return; }
        float[] a = work.pose[part];
        work.pose[other] = new float[]{a[0], -a[1], -a[2]};
    }

    private void applySkin() {
        String n = skinField.get().trim();
        if (!n.matches("[A-Za-z0-9_]{1,16}")) { say("Ungültiger Minecraft-Name", true); return; }
        work.skin = n;
        StandManager.skinInfo(n, slim -> work.slim = slim);
        say("Skin von " + n + " wird geladen …", false);
    }

    private void save() {
        if (busy) return;
        String n = skinField.get().trim();
        if (n.matches("[A-Za-z0-9_]{1,16}") && !n.equalsIgnoreCase(work.skin)) work.skin = n;
        busy = true;
        StandManager.save(stand, work, err -> {
            busy = false;
            if (err != null) { say(err, true); return; }
            StandManager.stopPreview();
            minecraft.gui.setScreen(parent);
        });
    }

    private void remove() {
        if (busy) return;
        busy = true;
        StandManager.remove(stand, err -> {
            busy = false;
            if (err != null) { say(err, true); return; }
            StandManager.stopPreview();
            minecraft.gui.setScreen(parent);
        });
    }

    @Override
    public boolean mouseDragged(net.minecraft.client.input.MouseButtonEvent click, double dx, double dy) {
        double mx = click.x(), my = click.y(); int button = click.button();
        if (dragAxis >= 0) { setFromMouse(mx); return true; }
        return super.mouseDragged(click, dx, dy);
    }

    @Override
    public boolean mouseReleased(net.minecraft.client.input.MouseButtonEvent click) {
        double mx = click.x(), my = click.y(); int button = click.button();
        dragAxis = -1;
        return super.mouseReleased(click);
    }

    @Override
    public void onClose() {
        StandManager.stopPreview();
        super.onClose();
    }

    @Override
    protected boolean onEnter() { applySkin(); return true; }
}
