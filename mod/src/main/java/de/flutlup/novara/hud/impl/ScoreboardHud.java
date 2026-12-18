package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.text.Text;
import net.minecraft.scoreboard.number.NumberFormat;
import net.minecraft.scoreboard.number.StyledNumberFormat;
import net.minecraft.scoreboard.ScoreboardDisplaySlot;
import net.minecraft.scoreboard.ScoreboardObjective;
import net.minecraft.scoreboard.ScoreboardEntry;
import net.minecraft.scoreboard.Team;
import net.minecraft.scoreboard.Scoreboard;

/** Eigenes Scoreboard: frei verschiebbar, Größe, Hintergrund, Punkte aus, Titel aus. Ersetzt das normale, solange es an ist. */
public class ScoreboardHud extends HudElement {
    public final BoolSetting numbers = add(new BoolSetting("Rote Zahlen", false));
    public final BoolSetting title = add(new BoolSetting("Titel", true));
    public final BoolSetting shadow = add(new BoolSetting("Textschatten", false));
    public final SliderSetting opacity = add(new SliderSetting("Hintergrund-Deckkraft", 0, 100, 30, 5));
    public final ModeSetting align = add(new ModeSetting("Titel ausrichten", "Mitte", "Mitte", "Links"));
    private static final Comparator<ScoreboardEntry> ORDER = Comparator.comparing(ScoreboardEntry::value).reversed()
            .thenComparing(ScoreboardEntry::owner, String.CASE_INSENSITIVE_ORDER);

    public ScoreboardHud() { super("Scoreboard", "Scoreboard verschieben und anpassen", 0.985, 0.35, false); }

    /** Wird im Spiel-Mixin gefragt: normales Scoreboard ausblenden? */
    public static boolean replacing;

    @Override public void onEnable() { replacing = true; }
    @Override public void onDisable() { replacing = false; }

    @Override protected void draw(DrawContext ctx, boolean editor) {
        replacing = isEnabled();
        ScoreboardObjective obj = null;
        Scoreboard sb = mc.world != null ? mc.world.getScoreboard() : null;
        if (sb != null) obj = sb.getObjectiveForSlot(ScoreboardDisplaySlot.SIDEBAR);
        List<Text[]> rows = new ArrayList<>();
        Text head;
        if (obj != null) {
            head = obj.getDisplayName();
            NumberFormat nf = obj.getNumberFormatOr(StyledNumberFormat.RED);
            final Scoreboard board = sb;
            sb.getScoreboardEntries(obj).stream().filter(e -> !e.hidden()).sorted(ORDER).limit(15).forEach(e ->
                    rows.add(new Text[]{Team.decorateName(board.getScoreHolderTeam(e.owner()), e.name()), e.formatted(nf)}));
        } else if (editor) {
            head = Text.literal("§e§lSERVER");
            for (String s : new String[]{"§7Granit Client", "", "Spieler: §a12", "Kills: §c3", "", "§egranit-client.de"})
                rows.add(new Text[]{Text.literal(s), Text.literal(String.valueOf(rows.size()))});
        } else { width = 0; height = 0; return; }

        int w = title.isOn() ? mc.textRenderer.getWidth(head) : 0;
        for (Text[] r : rows) w = Math.max(w, mc.textRenderer.getWidth(r[0]) + (numbers.isOn() ? mc.textRenderer.getWidth(r[1]) + 8 : 0));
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
            int tx = align.is("Mitte") ? (w - mc.textRenderer.getWidth(head)) / 2 : 2;
            ctx.drawText(mc.textRenderer, head, tx, 1, 0xFFFFFFFF, shadow.isOn());
        }
        int y = top;
        for (Text[] r : rows) {
            ctx.drawText(mc.textRenderer, r[0], 2, y, 0xFFFFFFFF, shadow.isOn());
            if (numbers.isOn()) ctx.drawText(mc.textRenderer, r[1], w - 2 - mc.textRenderer.getWidth(r[1]), y, 0xFFFFFFFF, shadow.isOn());
            y += lh;
        }
    }
}
