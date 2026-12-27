package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.social.MediaLink;
import net.minecraft.client.gui.DrawContext;

/** Zeigt den Song, der gerade auf dem PC laeuft (Spotify & Co.) – kommt ueber den Granit Launcher. */
public class MusicHud extends HudElement {
    public final BoolSetting showCover = add(new BoolSetting("Cover", true));
    public final BoolSetting showBar = add(new BoolSetting("Fortschritt", true));
    public final BoolSetting hideIdle = add(new BoolSetting("Ausblenden ohne Musik", true));
    private String texFor = null;
    private Object tex = null;

    public MusicHud() { super("Spotify", "Zeigt den Song, der gerade auf deinem PC läuft (Spotify, YouTube …) – der Granit Launcher muss offen sein", 0.005, 0.62, false); }

    @Override protected void draw(DrawContext ctx, boolean editor) {
        MediaLink.tick();
        boolean has = MediaLink.available;
        if (!has && !editor && hideIdle.isOn()) { width = 1; height = 1; return; }
        String title = has ? MediaLink.title : editor ? "Song-Titel" : "Keine Musik";
        String artist = has ? MediaLink.artist : editor ? "Künstler" : "Launcher offen? Spotify läuft?";
        boolean cov = showCover.isOn();
        int left = cov ? 40 : 6;
        width = Math.max(150, left + Math.min(170, Math.max(mc.textRenderer.getWidth(title), mc.textRenderer.getWidth(artist))) + 8);
        height = 40;
        if (background.isOn()) {
            ctx.fill(0, 0, width, height, 0xB0000000);
            ctx.fill(0, 0, 2, height, 0xFF1DB954);
        }
        if (cov) {
            Object t = coverTexture();
            if (t != null) drawCover(ctx, t, 4, 4, 32);
            else {
                ctx.fill(4, 4, 36, 36, 0xFF1DB954);
                ctx.drawText(mc.textRenderer, "♫", 16, 16, 0xFF000000, false);
            }
        }
        int maxW = width - left - 6;
        ctx.drawText(mc.textRenderer, cut(title, maxW), left, 5, textColor.color(), true);
        ctx.drawText(mc.textRenderer, cut(artist, maxW), left, 16, 0xFFAAAAAA, true);
        if (showBar.isOn()) {
            long pos = has ? MediaLink.position() : 75_000, dur = has ? MediaLink.durMs : 200_000;
            int bw = width - left - 6;
            ctx.fill(left, 30, left + bw, 32, 0xFF404040);
            if (dur > 0) ctx.fill(left, 30, left + (int) (bw * Math.min(1.0, pos / (double) dur)), 32, 0xFF1DB954);
            String tt = (has && !MediaLink.playing ? "❚❚ " : "") + MediaLink.time(pos) + (dur > 0 ? " / " + MediaLink.time(dur) : "");
            int tw = mc.textRenderer.getWidth(tt);
            var m = ctx.getMatrices();
            m.pushMatrix(); m.translate(left + bw - tw * 0.7f, 22.5f); m.scale(0.7f, 0.7f);
            ctx.drawText(mc.textRenderer, tt, 0, 0, 0xFFCCCCCC, false);
            m.popMatrix();
        }
    }

    private String cut(String s, int w) {
        if (mc.textRenderer.getWidth(s) <= w) return s;
        while (s.length() > 1 && mc.textRenderer.getWidth(s + "…") > w) s = s.substring(0, s.length() - 1);
        return s + "…";
    }

    private Object coverTexture() {
        String id = MediaLink.coverId;
        byte[] png = MediaLink.cover;
        if (id == null || png == null) return null;
        if (!id.equals(texFor)) {
            texFor = id;
            try { tex = de.flutlup.novara.cosmetics.CosmeticsManager.registerImage("media_cover", net.minecraft.client.texture.NativeImage.read(new java.io.ByteArrayInputStream(png))); }
            catch (Exception e) { tex = null; }
        }
        return tex;
    }

    private void drawCover(DrawContext ctx, Object t, int x, int y, int s) {
        ctx.drawTexture(net.minecraft.client.gl.RenderPipelines.GUI_TEXTURED, (net.minecraft.util.Identifier) t, x, y, 0f, 0f, s, s, s, s, s, s);
    }
}
