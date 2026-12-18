package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import de.flutlup.novara.voice.GranitVoice;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.PlayerSkinDrawer;
import net.minecraft.client.network.PlayerListEntry;
import net.minecraft.client.util.SkinTextures;

/** Zeigt, wer gerade im Voice-Chat spricht (Simple Voice Chat). */
public class VoiceHud extends HudElement {
    public final BoolSetting selfShown = add(new BoolSetting("Mich selbst zeigen", true));
    public final BoolSetting heads = add(new BoolSetting("Köpfe", true));
    public final SliderSetting max = add(new SliderSetting("Max. Einträge", 1, 10, 5, 1));

    public VoiceHud() { super("Voice-Chat", "Zeigt, wer gerade spricht (Simple Voice Chat)", 0.01, 0.55, true); }

    private record Row(String name, SkinTextures skin, boolean whisper) {}

    @Override protected void draw(DrawContext ctx, boolean editor) {
        List<Row> rows = new ArrayList<>();
        if (editor) {
            rows.add(new Row("Amir", null, false));
            rows.add(new Row("BlockMeister", null, true));
        } else {
            if (selfShown.isOn() && GranitVoice.selfTalking() && mc.player != null)
                rows.add(new Row(mc.player.getGameProfile().getName(), skinOf(mc.player.getUuid()), false));
            for (UUID id : GranitVoice.speakers()) {
                if (rows.size() >= max.get()) break;
                if (mc.player != null && id.equals(mc.player.getUuid())) continue;
                PlayerListEntry info = mc.getNetworkHandler() != null ? mc.getNetworkHandler().getPlayerListEntry(id) : null;
                rows.add(new Row(info != null ? info.getProfile().getName() : "Spieler", info != null ? info.getSkinTextures() : null, GranitVoice.whispering(id)));
            }
        }
        if (rows.isEmpty()) { width = 0; height = 0; return; }
        int lh = 14, w = 0;
        for (Row r : rows) w = Math.max(w, mc.textRenderer.getWidth(r.name()) + (heads.isOn() ? 14 : 0) + 18);
        width = w; height = rows.size() * lh;
        int y = 0;
        long t = System.currentTimeMillis();
        for (Row r : rows) {
            if (background.isOn()) ctx.fill(0, y, w, y + lh - 2, 0x66000000);
            int x = 2;
            if (heads.isOn()) {
                if (r.skin() != null) PlayerSkinDrawer.draw(ctx, r.skin(), x, y + 1, 10);
                else ctx.fill(x, y + 1, x + 10, y + 11, 0xFF6B4A3A);
                x += 13;
            }
            // pulsierender Lautsprecher
            int pulse = (int) (Math.sin(t / 90.0) * 1.5 + 1.5);
            int col = r.whisper() ? 0xFF9CA3AF : 0xFF3DDC84;
            ctx.fill(x, y + 4, x + 2, y + 8, col);
            ctx.fill(x + 2, y + 3, x + 4, y + 9, col);
            ctx.fill(x + 5 + pulse, y + 2, x + 6 + pulse, y + 10, col & 0x99FFFFFF);
            ctx.drawText(mc.textRenderer, r.name(), x + 12, y + 3, r.whisper() ? 0xFFB0B0B0 : 0xFFFFFFFF, true);
            y += lh;
        }
    }

    private SkinTextures skinOf(UUID id) {
        PlayerListEntry info = mc.getNetworkHandler() != null ? mc.getNetworkHandler().getPlayerListEntry(id) : null;
        return info != null ? info.getSkinTextures() : null;
    }
}
