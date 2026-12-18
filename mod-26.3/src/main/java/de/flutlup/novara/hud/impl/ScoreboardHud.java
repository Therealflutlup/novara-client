package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.numbers.NumberFormat;
import net.minecraft.network.chat.numbers.StyledFormat;
import net.minecraft.world.scores.DisplaySlot;
import net.minecraft.world.scores.Objective;
import net.minecraft.world.scores.PlayerScoreEntry;
import net.minecraft.world.scores.PlayerTeam;
import net.minecraft.world.scores.Scoreboard;

/** Eigenes Scoreboard: frei verschiebbar, Größe, Hintergrund, Punkte aus, Titel aus. Ersetzt das normale, solange es an ist. */
public class ScoreboardHud extends HudElement {
    public final BoolSetting numbers = add(new BoolSetting("Rote Zahlen", false));
    public final BoolSetting title = add(new BoolSetting("Titel", true));
    public final BoolSetting shadow = add(new BoolSetting("Textschatten", false));
    public final SliderSetting opacity = add(new SliderSetting("Hintergrund-Deckkraft", 0, 100, 30, 5));
    public final ModeSetting align = add(new ModeSetting("Titel ausrichten", "Mitte", "Mitte", "Links"));
    private static final Comparator<PlayerScoreEntry> ORDER = Comparator.comparing(PlayerScoreEntry::value).reversed()
            .thenComparing(PlayerScoreEntry::owner, String.CASE_INSENSITIVE_ORDER);

    public ScoreboardHud() { super("Scoreboard", "Scoreboard verschieben und anpassen", 0.985, 0.35, false); }

    /** Wird im Spiel-Mixin gefragt: normales Scoreboard ausblenden? */
    public static boolean replacing;

    @Override public void onEnable() { replacing = true; }
    @Override public void onDisable() { replacing = false; }

    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        replacing = isEnabled();
        Objective obj = null;
        Scoreboard sb = mc.level != null ? mc.level.getScoreboard() : null;
        if (sb != null) obj = sb.getDisplayObjective(DisplaySlot.SIDEBAR);
        List<Component[]> rows = new ArrayList<>();
        Component head;
        if (obj != null) {
            head = obj.getDisplayName();
            NumberFormat nf = obj.numberFormatOrDefault(StyledFormat.SIDEBAR_DEFAULT);
            final Scoreboard board = sb;
            sb.listPlayerScores(obj).stream().filter(e -> !e.isHidden()).sorted(ORDER).limit(15).forEach(e ->
                    rows.add(new Component[]{PlayerTeam.formatNameForTeam(board.getPlayersTeam(e.owner()), e.ownerName()), e.formatValue(nf)}));
        } else if (editor) {
            head = Component.literal("§e§lSERVER");
            for (String s : new String[]{"§7Granit Client", "", "Spieler: §a12", "Kills: §c3", "", "§egranit-client.de"})
                rows.add(new Component[]{Component.literal(s), Component.literal(String.valueOf(rows.size()))});
        } else { width = 0; height = 0; return; }

        int w = title.isOn() ? mc.font.width(head) : 0;
        for (Component[] r : rows) w = Math.max(w, mc.font.width(r[0]) + (numbers.isOn() ? mc.font.width(r[1]) + 8 : 0));
        w += 4;
        int lh = 9, top = title.isOn() ? lh + 1 : 0;
        width = w;
        height = top + rows.size() * lh + 1;
        int alpha = (int) Math.round(opacity.get() * 2.55);
        if (background.isOn() && alpha > 0) {
            if (title.isOn()) ctx.fill(0, 0, w, top, (Math.min(255, alpha + 25) << 24));
            ctx.fill(0, top, w, height, alpha << 24);
        }
        if (title.isOn()) {
            int tx = align.is("Mitte") ? (w - mc.font.width(head)) / 2 : 2;
            ctx.text(mc.font, head, tx, 1, 0xFFFFFFFF, shadow.isOn());
        }
        int y = top;
        for (Component[] r : rows) {
            ctx.text(mc.font, r[0], 2, y, 0xFFFFFFFF, shadow.isOn());
            if (numbers.isOn()) ctx.text(mc.font, r[1], w - 2 - mc.font.width(r[1]), y, 0xFFFFFFFF, shadow.isOn());
            y += lh;
        }
    }
}
