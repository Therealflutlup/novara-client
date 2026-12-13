package de.flutlup.novara.gui;

import com.google.gson.JsonObject;
import de.flutlup.novara.cosmetics.BackendClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.social.Granit;
import de.flutlup.novara.social.Tags;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.List;
import java.util.Locale;

/** Team-Panel: Spieler, Rollen (Admin/Moderator/Supporter), VIP, Coins, Durchsagen und News. */
public class TeamScreen extends GranitScreen {
    private Field search, amount, broadcast, newsTitle, newsText;
    private Granit.TeamUser selected;
    private String pending;
    private long pendingAt;
    private boolean busy;
    private int listScroll;

    public TeamScreen(Screen parent) { super("Team-Panel", parent); }

    @Override
    protected void init() {
        layout(480, 320);
        search = field(px + 12, py + 30, 170, "Spieler suchen …", 16);
        amount = field(-500, -500, 60, "Coins", 7);
        amount.set("100");
        broadcast = field(-500, -500, 200, "Durchsage an alle Granit-Spieler", 200);
        newsTitle = field(-500, -500, 200, "News-Titel", 80);
        newsText = field(-500, -500, 200, "News-Text", 300);
        Granit.refreshTeam(null);
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        String me = Granit.roleName != null ? "Du bist " + Granit.roleName : "";
        txt(ctx, me, px + 14 + tw(title.getString()) + 10, py + 12, Tags.roleColor(Granit.role));

        // ---- Spielerliste ----
        int lx = px + 12, lw = 170, top = py + 50, bottom = py + ph - 10;
        List<Granit.TeamUser> all = Granit.team();
        String q = search.get().trim().toLowerCase(Locale.ROOT);
        List<Granit.TeamUser> list = all.stream().filter(u -> q.isEmpty() || u.name().toLowerCase(Locale.ROOT).contains(q)).toList();
        long online = all.stream().filter(Granit.TeamUser::online).count();
        txt(ctx, online + " online · " + all.size() + " Spieler", lx, top - 2, Theme.MUTED);
        int ly = top + 10, rowH = 22;
        int maxScroll = Math.max(0, list.size() * rowH - (bottom - ly));
        listScroll = Math.max(0, Math.min(listScroll, maxScroll));
        clip(ctx, lx, ly, lx + lw, bottom);
        int y = ly - listScroll;
        for (Granit.TeamUser u : list) {
            if (y + rowH > ly && y < bottom) {
                boolean sel = selected != null && selected.uuid().equals(u.uuid());
                boolean hover = Theme.inside(mx, my, lx, y, lw, rowH - 2) && my >= ly && my < bottom;
                card(ctx, lx, y, lw, rowH - 2, hover, sel ? Theme.ACCENT : 0);
                rect(ctx, lx + 5, y + 8, lx + 9, y + 12, u.online() ? 0xFF3DDC84 : 0xFF55575E);
                txt(ctx, fit(u.name(), lw - 70), lx + 13, y + 6, u.vip() ? Tags.VIP_NAME : Theme.TEXT);
                String tag = u.roleName() != null ? u.roleName() : String.format(Locale.GERMANY, "%,d", u.coins());
                txt(ctx, tag, lx + lw - 5 - tw(tag), y + 6, u.roleName() != null ? Tags.roleColor(u.role()) : Theme.ACCENT_2);
                if (my >= ly && my < bottom) regions.add(new Region(lx, y, lw, rowH - 2, () -> { selected = u; }));
            }
            y += rowH;
        }
        unclip(ctx);
        if (all.isEmpty()) txt(ctx, Granit.can("users") ? "Lade …" : "Keine Berechtigung", lx, ly + 4, Theme.MUTED);

        // ---- Aktionen ----
        int rx = lx + lw + 12, rw = px + pw - 12 - rx;
        int ry = py + 30;
        hideFields();
        if (selected != null) {
            Granit.TeamUser s = all.stream().filter(u -> u.uuid().equals(selected.uuid())).findFirst().orElse(selected);
            selected = s;
            card(ctx, rx, ry, rw, 34, false, 0);
            txtS(ctx, s.name(), rx + 8, ry + 6, s.vip() ? Tags.VIP_NAME : Theme.TEXT);
            String info = (s.roleName() != null ? s.roleName() + " · " : "") + (s.vip() ? (s.vipLifetime() ? "VIP ∞" : "VIP") + " · " : "")
                    + String.format(Locale.GERMANY, "%,d", s.coins()) + " Coins" + (s.discord() != null ? " · Discord: " + s.discord() : "");
            txt(ctx, fit(info, rw - 16), rx + 8, ry + 20, Theme.MUTED);
            ry += 40;

            if (Granit.can("coins") || Granit.can("coins_small")) {
                txt(ctx, "Coins", rx, ry + 4, Theme.TEXT);
                amount.move(rx + 40, ry, 60);
                button(ctx, rx + 104, ry, 50, 16, "Geben", mx, my, 0xFF3A2A1F, () -> coins(s, amountValue(), "add"));
                if (Granit.can("coins")) {
                    button(ctx, rx + 158, ry, 50, 16, "Setzen", mx, my, 0, () -> coins(s, amountValue(), "set"));
                    button(ctx, rx + 212, ry, rw - 212, 16, "+1.000", mx, my, 0, () -> coins(s, 1000, "add"));
                }
                ry += 22;
            }
            if (Granit.can("roles") && !"owner".equals(s.role())) {
                txt(ctx, "Rolle", rx, ry + 4, Theme.TEXT);
                int bx = rx + 40, bw = (rw - 40 - 12) / 4;
                String[][] roles = {{"admin", "Admin"}, {"mod", "Mod"}, {"supporter", "Supporter"}, {"none", "Keine"}};
                for (String[] r : roles) {
                    boolean cur = r[0].equals(s.role()) || (r[0].equals("none") && s.role() == null);
                    final String role = r[0];
                    int col = cur ? 0xFF3A2A1F : 0;
                    button(ctx, bx, ry, bw, 16, (cur ? "✔ " : "") + r[1], mx, my, col, () -> setRole(s, role));
                    bx += bw + 4;
                }
                ry += 22;
            }
            if (Granit.can("vip")) {
                txt(ctx, "VIP", rx, ry + 4, 0xFFFFD45A);
                int bw = (rw - 40 - 8) / 3;
                button(ctx, rx + 40, ry, bw, 16, "+30 Tage", mx, my, 0xFF4A3A12, () -> vip(s, "30d"));
                button(ctx, rx + 44 + bw, ry, bw, 16, "Lebenslang", mx, my, 0xFF4A3A12, () -> vip(s, "lifetime"));
                button(ctx, rx + 48 + bw * 2, ry, bw, 16, "Entfernen", mx, my, 0, () -> vip(s, "remove"));
                ry += 22;
            }
            if (Granit.can("grant")) {
                button(ctx, rx, ry, rw, 16, "Alles freischalten (Emotes + Cosmetics)", mx, my, 0, () -> grantAll(s));
                ry += 22;
            }
        } else {
            txt(ctx, "← Spieler auswählen", rx, ry + 6, Theme.MUTED);
            ry += 26;
        }

        // ---- Für alle ----
        ry = Math.max(ry + 4, py + 186);
        rect(ctx, rx, ry - 6, rx + rw, ry - 5, 0xFF2A2B30);
        if (Granit.can("broadcast")) {
            broadcast.move(rx, ry, rw - 66);
            button(ctx, rx + rw - 62, ry, 62, 16, "Senden", mx, my, 0xFF3A2A1F, this::sendBroadcast);
            ry += 22;
        }
        if (Granit.can("news")) {
            newsTitle.move(rx, ry, rw);
            newsText.move(rx, ry + 20, rw - 66);
            button(ctx, rx + rw - 62, ry + 20, 62, 16, "Posten", mx, my, 0, this::postNews);
            ry += 44;
        }
        txt(ctx, rolesHelp(), rx, py + ph - 14, Theme.MUTED);
    }

    private static String rolesHelp() {
        return "Admin: alles · Mod: Durchsagen, News, bis 1.000 Coins · Supporter: Spielerliste";
    }

    private void hideFields() {
        amount.move(-500, -500, 60);
        broadcast.move(-500, -500, 200);
        newsTitle.move(-500, -500, 200);
        newsText.move(-500, -500, 200);
    }

    private int amountValue() {
        try { return Integer.parseInt(amount.get().trim().replace(".", "")); } catch (Exception e) { return 0; }
    }

    private boolean confirm(String key, String question) {
        if (key.equals(pending) && System.currentTimeMillis() - pendingAt < 4000) { pending = null; return true; }
        pending = key;
        pendingAt = System.currentTimeMillis();
        say(question, false);
        return false;
    }

    private void coins(Granit.TeamUser u, int amt, String mode) {
        JsonObject b = new JsonObject();
        b.addProperty("target", u.uuid());
        b.addProperty("amount", amt);
        b.addProperty("mode", mode);
        run("coins", b, mode.equals("set") ? u.name() + " hat jetzt " + amt + " Coins" : u.name() + " +" + amt + " Coins");
    }

    private void setRole(Granit.TeamUser u, String role) {
        if (!confirm("role:" + u.uuid() + role, "Nochmal klicken: " + u.name() + " → " + (role.equals("none") ? "keine Rolle" : role))) return;
        JsonObject b = new JsonObject();
        b.addProperty("target", u.uuid());
        b.addProperty("role", role);
        run("role", b, role.equals("none") ? u.name() + " hat keine Rolle mehr" : u.name() + " ist jetzt " + role);
    }

    private void vip(Granit.TeamUser u, String mode) {
        if (!confirm("vip:" + u.uuid() + mode, "Nochmal klicken: VIP " + mode + " für " + u.name())) return;
        JsonObject b = new JsonObject();
        b.addProperty("target", u.uuid());
        b.addProperty("mode", mode);
        run("vip", b, mode.equals("remove") ? "VIP entfernt" : "VIP für " + u.name() + " vergeben");
    }

    private void grantAll(Granit.TeamUser u) {
        if (!confirm("grant:" + u.uuid(), "Nochmal klicken: alles für " + u.name() + " freischalten")) return;
        JsonObject b = new JsonObject();
        b.addProperty("target", u.uuid());
        b.addProperty("category", "all");
        run("grant", b, "Alles für " + u.name() + " freigeschaltet");
    }

    private void sendBroadcast() {
        String t = broadcast.get().trim();
        if (t.isEmpty()) { say("Text fehlt", true); return; }
        JsonObject b = new JsonObject();
        b.addProperty("text", t);
        run("broadcast", b, "Durchsage gesendet");
        broadcast.set("");
    }

    private void postNews() {
        if (newsTitle.get().isBlank()) { say("Titel fehlt", true); return; }
        JsonObject b = new JsonObject();
        b.addProperty("title", newsTitle.get().trim());
        b.addProperty("text", newsText.get().trim());
        BackendClient.post("/api/news", b, CosmeticsManager.token()).thenAccept(r -> de.flutlup.novara.social.Platform.runOnMain(() -> {
            say("News veröffentlicht – erscheint im Launcher", false);
            newsTitle.set(""); newsText.set("");
        })).exceptionally(e -> { de.flutlup.novara.social.Platform.runOnMain(() -> say("News: " + e.getCause().getMessage(), true)); return null; });
    }

    private void run(String path, JsonObject body, String ok) {
        if (busy) return;
        busy = true;
        Granit.team(path, body, err -> { busy = false; say(err != null ? err : ok, err != null); });
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        listScroll -= (int) (v * 18);
        return true;
    }
}
