package de.flutlup.novara.gui;

import de.flutlup.novara.config.ConfigManager;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import de.flutlup.novara.module.setting.Setting;
import de.flutlup.novara.module.setting.SliderSetting;
import de.flutlup.novara.util.FpsBoost;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.text.Text;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Consumer;

/** Hauptmenue des Clients (Rechte Shift-Taste). */
public class ClickGuiScreen extends Screen {
    private static Category selected = Category.HUD;
    private static boolean granitTab;
    private int rowStep = 18;
    private static final Set<Module> EXPANDED = new HashSet<>();

    private final List<Region> regions = new ArrayList<>();
    private SliderSetting dragging;
    private ColorSetting draggingColor;
    private int dragX, dragW;
    private Module listening;
    private double scroll;
    private int contentHeight, viewHeight;
    private String toast;
    private long toastUntil;
    // Suche
    private static String query = "";
    private boolean searchFocus;
    private long switchedAt = System.currentTimeMillis();
    private String lastView = "";
    private double scrollTarget;

    private record Region(int x, int y, int w, int h, Consumer<Integer> onClick) {}

    public ClickGuiScreen() { super(Text.literal("Granit Client")); }

    @Override public boolean shouldPause() { return false; }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        super.render(ctx, mouseX, mouseY, delta);
        Anim.frame();
        float e = Theme.openEase(openedAt);
        var m = ctx.getMatrices();
        m.pushMatrix();
        m.translate(width / 2f, height / 2f + (1 - e) * 14f);
        m.scale(0.94f + 0.06f * e, 0.94f + 0.06f * e);
        m.translate(-width / 2f, -height / 2f);
        try {
            renderPanel(ctx, mouseX, mouseY, delta);
        } finally {
            m.popMatrix();
        }
    }

    private final long openedAt = System.currentTimeMillis();

    private void renderPanel(DrawContext ctx, int mouseX, int mouseY, float delta) {
        regions.clear();

        int w = Math.min(440, width - 16), h = Math.min(286, height - 16);
        int x = (width - w) / 2, y = (height - h) / 2;
        int side = 108;
        scroll = Anim.to("cg.scroll", (float) scrollTarget, 22f);

        // Fenster
        ctx.fill(x - 1, y - 1, x + w + 1, y + h + 1, 0x60000000);
        ctx.fill(x, y, x + w, y + h, Theme.BG);
        ctx.fill(x, y, x + side, y + h, Theme.SIDEBAR);
        Theme.gradientH(ctx, x, y, w, 2, Theme.ACCENT, Theme.ACCENT_2);

        // Logo
        ctx.drawText(textRenderer, "GRANIT", x + 10, y + 10, Theme.ACCENT, true);
        ctx.drawText(textRenderer, "CLIENT", x + 10 + textRenderer.getWidth("GRANIT "), y + 10, Theme.TEXT, true);

        // Kategorien (Zeilenhoehe passt sich an die Fensterhoehe an)
        int entries = Category.values().length + 5 + (de.flutlup.novara.social.Granit.isTeam() ? 1 : 0);
        rowStep = Math.max(11, Math.min(16, (h - 28 - 11 - 6 - 11 - 26) / entries));
        int rh = rowStep - 2, ty = (rh - 8) / 2;
        int cy = y + 26;
        sideLabel(ctx, "MODULE", x + 10, cy);
        cy += 11;
        // gleitende Markierung der gewaehlten Kategorie
        int selRow = query.isEmpty() ? java.util.Arrays.asList(Category.values()).indexOf(selected) : -1;
        float selY = Anim.to("cg.selY", selRow < 0 ? -1000 : cy + selRow * rowStep, 18f);
        float selA = Anim.to("cg.selA", selRow >= 0, 14f);
        if (selA > 0.02f && selY > -500) {
            int sy = Math.round(selY);
            Theme.roundRect(ctx, x + 5, sy, side - 10, rh, Theme.alpha(0xFF3A2A1F, selA));
            ctx.fill(x + 5, sy + 2, x + 7, sy + rh - 2, Theme.alpha(Theme.ACCENT, selA));
        }
        for (Category c : Category.values()) {
            boolean sel = c == selected && query.isEmpty();
            boolean hover = Theme.inside(mouseX, mouseY, x + 5, cy, side - 10, rh);
            float hv = Anim.to("cg.cat." + c.name(), hover && !sel, 16f);
            if (hv > 0.02f) Theme.roundRect(ctx, x + 5, cy, side - 10, rh, Theme.alpha(0xFF1A1B1F, hv));
            sideText(ctx, c.title, x + 12 + Math.round(2 * hv), cy + ty, sel ? Theme.TEXT : Theme.lerp(Theme.MUTED, Theme.TEXT, hv));
            final Category cat = c;
            regions.add(new Region(x + 5, cy, side - 10, rh, b -> { selected = cat; scrollTarget = 0; query = ""; searchFocus = false; granitTab = false; }));
            cy += rowStep;
        }

        // Granit-Bereich
        cy += 6;
        sideLabel(ctx, "GRANIT", x + 10, cy);
        cy += 11;
        cy = sideEntry(ctx, x, cy, side, "Shop", null, mouseX, mouseY, () -> open(new ShopScreen(this)));
        cy = sideEntry(ctx, x, cy, side, "Belohnungen", de.flutlup.novara.social.Granit.dailyClaimed || !de.flutlup.novara.social.Granit.loaded ? null : "!", mouseX, mouseY, () -> open(new RewardsScreen(this)));
        cy = sideEntry(ctx, x, cy, side, "★ VIP", null, mouseX, mouseY, () -> open(new VipScreen(this)));
        int req = de.flutlup.novara.social.Granit.incoming().size();
        cy = sideEntry(ctx, x, cy, side, "Freunde", req > 0 ? String.valueOf(req) : null, mouseX, mouseY, () -> open(new FriendsScreen(this)));
        cy = sideEntry(ctx, x, cy, side, "Mein Profil", null, mouseX, mouseY, () -> open(new AccountScreen(this)));
        if (de.flutlup.novara.social.Granit.isTeam()) {
            cy = sideEntry(ctx, x, cy, side, "Team-Panel", null, mouseX, mouseY, () -> open(new TeamScreen(this)));
        }

        // Werkzeuge unten (kompakt in einer Reihe)
        int by = y + h - 20, bw = (side - 10 - 4) / 3;
        sideButton(ctx, x + 5, by, bw, "HUD", mouseX, mouseY, () -> open(new HudEditorScreen(this)));
        sideButton(ctx, x + 7 + bw, by, bw, "⚡ FPS", mouseX, mouseY, () -> {
            FpsBoost.apply();
            showToast("FPS-Boost angewendet");
        });
        sideButton(ctx, x + 9 + bw * 2, by, bw, "Bilder", mouseX, mouseY, () -> {
            java.io.File dir = new java.io.File(GAMEDIR, "screenshots");
            dir.mkdirs();
            de.flutlup.novara.util.Files2.open(dir);
        });

        // Kopfzeile rechts: Coins, VIP, Rolle
        String coinsLabel = "● " + de.flutlup.novara.social.Granit.coinsText();
        int chipX = x + w - 8 - sideWidth(coinsLabel) - 10;
        Theme.roundRect(ctx, chipX, y + 7, sideWidth(coinsLabel) + 10, 13, 0xFF2A2116);
        sideText(ctx, coinsLabel, chipX + 5, y + 10, Theme.ACCENT_2);
        regions.add(new Region(chipX, y + 7, sideWidth(coinsLabel) + 10, 13, b -> open(new ShopScreen(this))));
        if (de.flutlup.novara.social.Granit.vip) {
            chipX -= 29;
            Theme.roundRect(ctx, chipX, y + 7, 25, 13, 0xFF5A4410);
            sideText(ctx, "VIP", chipX + 4, y + 10, 0xFFFFD45A);
        }
        if (de.flutlup.novara.social.Granit.roleName != null) {
            String rn = de.flutlup.novara.social.Granit.roleName;
            chipX -= sideWidth(rn) + 14;
            Theme.roundRect(ctx, chipX, y + 7, sideWidth(rn) + 10, 13, 0xFF1F2230);
            sideText(ctx, rn, chipX + 5, y + 10, de.flutlup.novara.social.Tags.roleColor(de.flutlup.novara.social.Granit.role));
        }

        // Suchfeld
        int cx = x + side + 8, cw = w - side - 16;
        int sx0 = cx, sw0 = Math.max(80, chipX - 6 - cx), sy0 = y + 7;
        boolean sHover = Theme.inside(mouseX, mouseY, sx0, sy0, sw0, 13);
        float sf = Anim.to("cg.search", searchFocus || sHover, 16f);
        Theme.roundRect(ctx, sx0, sy0, sw0, 13, Theme.lerp(0xFF16171A, 0xFF202227, sf));
        if (searchFocus) {
            ctx.fill(sx0 + 1, sy0 + 12, sx0 + sw0 - 1, sy0 + 13, Theme.ACCENT);
        }
        String shown = query.isEmpty() && !searchFocus ? "⌕ Module suchen …" : "⌕ " + query;
        int tcol = query.isEmpty() && !searchFocus ? 0xFF6A6C74 : Theme.TEXT;
        String fitted = shown;
        while (textRenderer.getWidth(fitted) > sw0 - 10 && fitted.length() > 3) fitted = "⌕ …" + fitted.substring(4);
        ctx.drawText(textRenderer, fitted, sx0 + 5, sy0 + 3, tcol, false);
        if (searchFocus && (System.currentTimeMillis() / 500) % 2 == 0) {
            int cxp = sx0 + 5 + textRenderer.getWidth(fitted);
            ctx.fill(cxp + 1, sy0 + 2, cxp + 2, sy0 + 11, Theme.ACCENT);
        }
        if (!query.isEmpty()) {
            int xx = sx0 + sw0 - 11;
            ctx.drawText(textRenderer, "×", xx, sy0 + 3, Theme.MUTED, false);
            regions.add(new Region(sx0 + sw0 - 14, sy0, 14, 13, b -> { query = ""; scrollTarget = 0; }));
        }
        regions.add(new Region(sx0, sy0, sw0 - (query.isEmpty() ? 0 : 14), 13, b -> searchFocus = true));

        // Inhalt
        int top = y + 26;
        viewHeight = h - 32;
        List<Module> list = new ArrayList<>();
        String q = query.trim().toLowerCase(Locale.ROOT);
        if (q.isEmpty()) list.addAll(ModuleManager.byCategory(selected));
        else for (Module mod : ModuleManager.all()) {
            if (mod.getName().toLowerCase(Locale.ROOT).contains(q) || mod.getDescription().toLowerCase(Locale.ROOT).contains(q)
                    || mod.getCategory().title.toLowerCase(Locale.ROOT).contains(q)) list.add(mod);
        }
        String view = q.isEmpty() ? "cat:" + selected.name() : "q:" + q;
        if (!view.equals(lastView)) { lastView = view; switchedAt = System.currentTimeMillis(); }
        float sw = Anim.smooth(Math.min(1f, (System.currentTimeMillis() - switchedAt) / 180f));
        int slide = Math.round((1 - sw) * 8);

        ctx.enableScissor(cx, top, cx + cw, top + viewHeight);
        int ry = top - (int) scroll + slide;
        if (list.isEmpty()) {
            String t = "Nichts gefunden für „" + query + "“";
            ctx.drawText(textRenderer, t, cx + (cw - textRenderer.getWidth(t)) / 2, top + 30, Theme.MUTED, false);
        }
        for (Module mod : list) {
            ry = drawModule(ctx, mod, cx, ry, cw, mouseX, mouseY, top, top + viewHeight, !q.isEmpty());
            ry += 3;
        }
        // Einblenden beim Wechsel
        if (sw < 1f) ctx.fill(cx, top, cx + cw, top + viewHeight, Theme.alpha(Theme.BG, 1 - sw));
        ctx.disableScissor();
        contentHeight = ry + (int) scroll - slide - top;
        if (scrollTarget > Math.max(0, contentHeight - viewHeight)) scrollTarget = Math.max(0, contentHeight - viewHeight);

        // Scrollbalken
        if (contentHeight > viewHeight) {
            int barH = Math.max(20, viewHeight * viewHeight / contentHeight);
            int barY = top + (int) ((viewHeight - barH) * (scroll / (contentHeight - viewHeight)));
            ctx.fill(x + w - 4, barY, x + w - 2, barY + barH, 0x60FFFFFF);
        }

        if (toast != null && System.currentTimeMillis() < toastUntil) {
            int tw = textRenderer.getWidth(toast) + 16;
            Theme.roundRect(ctx, (width - tw) / 2, y + h + 6, tw, 16, Theme.ACCENT);
            ctx.drawText(textRenderer, toast, (width - tw) / 2 + 8, y + h + 10, Theme.TEXT, false);
        }
    }

    private void sideButton(DrawContext ctx, int x, int y, int w, String label, int mx, int my, Runnable action) {
        boolean hover = Theme.inside(mx, my, x, y, w, 15);
        float hv = Anim.to("cg.btn." + label, hover, 16f);
        Theme.roundRect(ctx, x, y, w, 15, Theme.lerp(0xFF1A1B1F, 0xFF3A2A1F, hv));
        ctx.drawText(textRenderer, label, x + (w - textRenderer.getWidth(label)) / 2, y + 4, Theme.TEXT, false);
        regions.add(new Region(x, y, w, 15, b -> action.run()));
    }

    // ---- kleine Hilfen fuer die Seitenleiste ----
    private static final java.io.File GAMEDIR = net.minecraft.client.MinecraftClient.getInstance().runDirectory;
    private void open(Screen s) { client.setScreen(s); }
    private void sideText(DrawContext ctx, String s, int x, int y, int color) { ctx.drawText(textRenderer, s, x, y, color, false); }
    private int sideWidth(String s) { return textRenderer.getWidth(s); }
    private void sideLabel(DrawContext ctx, String s, int x, int y) { sideText(ctx, s, x, y, 0xFF5C5E66); }

    private int sideEntry(DrawContext ctx, int x, int cy, int side, String label, String badge, int mx, int my, Runnable r) {
        int rh = rowStep - 2, ty = (rh - 8) / 2;
        boolean hover = Theme.inside(mx, my, x + 5, cy, side - 10, rh);
        float hv = Anim.to("cg.side." + label, hover, 16f);
        if (hv > 0.02f) Theme.roundRect(ctx, x + 5, cy, side - 10, rh, Theme.alpha(0xFF1A1B1F, hv));
        sideText(ctx, label, x + 12 + Math.round(2 * hv), cy + ty, Theme.lerp(0xFFC9CBD1, Theme.TEXT, hv));
        sideText(ctx, "›", x + side - 14 + Math.round(2 * hv), cy + ty, Theme.lerp(0xFF45474E, Theme.ACCENT, hv));
        if (badge != null) {
            int bw = Math.max(10, sideWidth(badge) + 6);
            Theme.roundRect(ctx, x + side - 20 - bw, cy + ty - 1, bw, 10, 0xFFE5484D);
            sideText(ctx, badge, x + side - 20 - bw + (bw - sideWidth(badge)) / 2, cy + ty, 0xFFFFFFFF);
        }
        regions.add(new Region(x + 5, cy, side - 10, rh, b -> r.run()));
        return cy + rowStep;
    }

    private void showToast(String text) { toast = text; toastUntil = System.currentTimeMillis() + 2000; }

    private boolean visible(int y, int h, int top, int bottom) { return y + h > top && y < bottom; }

    private int drawModule(DrawContext ctx, Module m, int x, int y, int w, int mx, int my, int top, int bottom, boolean showCat) {
        boolean open = EXPANDED.contains(m);
        int headH = 24;
        boolean hover = Theme.inside(mx, my, x, y, w, headH) && my >= top && my < bottom;
        float hv = Anim.to(m, hover, 16f);
        float on = Anim.to("on." + m.getName(), m.isEnabled(), 14f);
        Theme.roundRect(ctx, x, y, w, headH, Theme.lerp(Theme.CARD, Theme.CARD_HOVER, hv));
        if (on > 0.02f) ctx.fill(x, y + 3, x + 2, y + headH - 3, Theme.alpha(Theme.ACCENT, on));
        ctx.drawText(textRenderer, m.getName(), x + 8, y + 4, Theme.lerp(0xFFD1D5DB, Theme.TEXT, on), false);
        int tagW = 0;
        if (showCat) {
            String cat = m.getCategory().title;
            tagW = textRenderer.getWidth(cat) + 8;
            Theme.roundRect(ctx, x + w - 44 - tagW, y + 6, tagW, 11, 0xFF26282D);
            ctx.drawText(textRenderer, cat, x + w - 40 - tagW, y + 8, Theme.MUTED, false);
        }
        String desc = trim(m.getDescription(), w - 62 - tagW);
        ctx.drawText(textRenderer, desc, x + 8, y + 14, Theme.MUTED, false);
        Theme.toggle(ctx, x + w - 28, y + 7, on);
        float ex = Anim.to("exp." + m.getName(), open, 16f);
        ctx.drawText(textRenderer, ex > 0.5f ? "▾" : "▸", x + w - 39, y + 8, Theme.lerp(Theme.MUTED, Theme.ACCENT, ex), false);
        if (visible(y, headH, top, bottom)) {
            regions.add(new Region(x + w - 32, y, 32, headH, b -> m.toggle()));
            regions.add(new Region(x, y, w - 32, headH, b -> {
                if (!EXPANDED.remove(m)) EXPANDED.add(m);
            }));
        }
        y += headH;
        if (ex < 0.01f) return y;

        // Einstellungen (klappen weich auf)
        int rowH = 14;
        int full = 2 + (m.getSettings().size() + 1) * rowH + 2;
        int shownH = Math.round(full * Anim.smooth(ex));
        int clipTop = Math.max(top, y), clipBottom = Math.min(bottom, y + shownH);
        if (clipBottom <= clipTop) return y + shownH;
        ctx.enableScissor(x, clipTop, x + w, clipBottom);
        int sx = x + 10, sw = w - 20;
        int yy = y;
        ctx.fill(x, yy, x + w, yy + 2, Theme.CARD);
        yy += 2;
        for (Setting<?> s : m.getSettings()) {
            ctx.fill(x, yy, x + w, yy + rowH, 0xFF17171F);
            ctx.drawText(textRenderer, s.getName(), sx, yy + 3, 0xFFD1D5DB, false);
            boolean vis = yy >= clipTop && yy + rowH <= clipBottom && ex > 0.9f;
            final int ry = yy;
            if (s instanceof BoolSetting b) {
                Theme.toggle(ctx, sx + sw - 20, yy + 2, Anim.to(b, b.isOn(), 14f));
                if (vis) regions.add(new Region(sx, ry, sw, rowH, btn -> b.toggle()));
            } else if (s instanceof SliderSetting sl) {
                int tw = 100, tx = sx + sw - tw;
                ctx.drawText(textRenderer, sl.display(), tx - 6 - textRenderer.getWidth(sl.display()), yy + 3, Theme.MUTED, false);
                ctx.fill(tx, yy + 6, tx + tw, yy + 8, Theme.OFF);
                int kx = tx + Math.round(Anim.to(sl, (float) sl.getPercent(), 20f) * tw);
                ctx.fill(tx, yy + 6, kx, yy + 8, Theme.ACCENT);
                ctx.fill(kx - 2, yy + 3, kx + 2, yy + 11, 0xFFFFFFFF);
                if (vis) regions.add(new Region(tx - 3, ry, tw + 6, rowH, btn -> {
                    dragging = sl; dragX = tx; dragW = tw;
                }));
            } else if (s instanceof ModeSetting md) {
                String label = "‹ " + md.get() + " ›";
                int lw = textRenderer.getWidth(label);
                ctx.drawText(textRenderer, label, sx + sw - lw, yy + 3, Theme.ACCENT_2, false);
                if (vis) regions.add(new Region(sx, ry, sw, rowH, btn -> md.cycle(btn == 1 ? -1 : 1)));
            } else if (s instanceof ColorSetting col) {
                int tw = 80, tx = sx + sw - tw - 40;
                for (int i = 0; i < tw; i++) {
                    ctx.fill(tx + i, yy + 4, tx + i + 1, yy + 10, ColorSetting.hsb(i / (float) tw, 0.8f, 1f));
                }
                int kx = tx + (int) (col.getHue() * tw);
                ctx.fill(kx - 1, yy + 2, kx + 1, yy + 12, 0xFFFFFFFF);
                ctx.fill(sx + sw - 34, yy + 2, sx + sw - 22, yy + 12, col.color());
                ctx.drawText(textRenderer, col.isChroma() ? "RGB" : "W", sx + sw - 18, yy + 3, col.isChroma() ? Theme.ACCENT_2 : Theme.MUTED, false);
                if (vis) {
                    regions.add(new Region(tx, ry, tw, rowH, btn -> { draggingColor = col; dragX = tx; dragW = tw; }));
                    regions.add(new Region(sx + sw - 20, ry, 20, rowH, btn -> { if (btn == 1) col.setWhite(); else col.toggleChroma(); }));
                    regions.add(new Region(sx + sw - 34, ry, 12, rowH, btn -> col.setWhite()));
                }
            }
            yy += rowH;
        }
        // Tastenbelegung
        ctx.fill(x, yy, x + w, yy + rowH, 0xFF17171F);
        ctx.drawText(textRenderer, "Taste zum Umschalten", sx, yy + 3, 0xFFD1D5DB, false);
        String keyName = listening == m ? "… Taste drücken" : (m.getKey() < 0 ? "keine" : keyName(m.getKey()));
        int kw = textRenderer.getWidth("[" + keyName + "]");
        ctx.drawText(textRenderer, "[" + keyName + "]", sx + sw - kw, yy + 3, listening == m ? Theme.ACCENT : Theme.ACCENT_2, false);
        if (yy >= clipTop && yy + rowH <= clipBottom && ex > 0.9f) {
            final int ky = yy;
            regions.add(new Region(sx, ky, sw, rowH, btn -> {
                if (btn == 1) { m.setKey(-1); listening = null; }
                else listening = m;
            }));
        }
        yy += rowH;
        ctx.fill(x, yy, x + w, yy + 2, 0xFF17171F);
        ctx.disableScissor();
        // Inhalts-Clip wiederherstellen
        return y + shownH;
    }

    private String keyName(int key) {
        try {
            return net.minecraft.client.util.InputUtil.Type.KEYSYM.createFromCode(key).getLocalizedText().getString().toUpperCase(Locale.ROOT);
        } catch (Exception e) {
            return "#" + key;
        }
    }

    private String trim(String s, int maxW) {
        if (textRenderer.getWidth(s) <= maxW) return s;
        while (s.length() > 3 && textRenderer.getWidth(s + "…") > maxW) s = s.substring(0, s.length() - 1);
        return s + "…";
    }

    @Override
    public boolean mouseClicked(net.minecraft.client.gui.Click click, boolean doubled) {
        double mx = click.x(), my = click.y(); int button = click.button();
        searchFocus = false;
        for (int i = regions.size() - 1; i >= 0; i--) {
            Region r = regions.get(i);
            if (Theme.inside(mx, my, r.x(), r.y(), r.w(), r.h())) {
                r.onClick().accept(button);
                if (dragging != null) dragging.setFromPercent((mx - dragX) / dragW);
                if (draggingColor != null) draggingColor.setHue((float) ((mx - dragX) / dragW));
                return true;
            }
        }
        return super.mouseClicked(click, doubled);
    }

    @Override
    public boolean mouseDragged(net.minecraft.client.gui.Click click, double dx, double dy) {
        double mx = click.x(), my = click.y(); int button = click.button();
        if (dragging != null) { dragging.setFromPercent((mx - dragX) / dragW); return true; }
        if (draggingColor != null) { draggingColor.setHue((float) ((mx - dragX) / dragW)); return true; }
        return super.mouseDragged(click, dx, dy);
    }

    @Override
    public boolean mouseReleased(net.minecraft.client.gui.Click click) {
        double mx = click.x(), my = click.y(); int button = click.button();
        dragging = null;
        draggingColor = null;
        return super.mouseReleased(click);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        scrollTarget = Math.max(0, Math.min(Math.max(0, contentHeight - viewHeight), scrollTarget - v * 24));
        return true;
    }

    @Override
    public boolean keyPressed(net.minecraft.client.input.KeyInput input) {
        int keyCode = input.key(), scanCode = input.scancode(), modifiers = input.modifiers();
        if (listening != null) {
            if (keyCode == org.lwjgl.glfw.GLFW.GLFW_KEY_ESCAPE || keyCode == org.lwjgl.glfw.GLFW.GLFW_KEY_BACKSPACE || keyCode == org.lwjgl.glfw.GLFW.GLFW_KEY_DELETE) listening.setKey(-1);
            else listening.setKey(keyCode);
            listening = null;
            return true;
        }
        if (keyCode == org.lwjgl.glfw.GLFW.GLFW_KEY_ESCAPE && (!query.isEmpty() || searchFocus)) {
            query = ""; searchFocus = false; scrollTarget = 0;
            return true;
        }
        if (keyCode == org.lwjgl.glfw.GLFW.GLFW_KEY_BACKSPACE && (searchFocus || !query.isEmpty())) {
            if (!query.isEmpty()) query = (modifiers & 2) != 0 ? "" : query.substring(0, query.length() - 1);
            scrollTarget = 0;
            return true;
        }
        if (keyCode == 70 && (modifiers & 2) != 0) { searchFocus = true; return true; } // Strg+F
        return super.keyPressed(input);
    }

    @Override
    public boolean charTyped(net.minecraft.client.input.CharInput event) {
        if (listening != null) return true;
        String c = event.asString();
        if (c.isEmpty() || Character.isISOControl(c.charAt(0))) return false;
        if (!searchFocus && c.equals(" ")) return false;
        if (query.length() < 32) { query += c; searchFocus = true; scrollTarget = 0; }
        return true;
    }

    @Override
    public void removed() {
        ConfigManager.save();
        super.removed();
    }
}
