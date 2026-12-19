package de.flutlup.novara.gui;

import de.flutlup.novara.social.Granit;
import de.flutlup.novara.social.Platform;
import de.flutlup.novara.social.WorldShare;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.List;

/** Granit-Menü aus dem ESC-Menü: alles an einem Ort. */
public class GranitHubScreen extends GranitScreen {
    private record Tile(String title, String sub, int accent, Runnable open) {}
    private boolean busy;

    public GranitHubScreen(Screen parent) { super("Granit Client", parent); }

    @Override
    protected void init() {
        int n = tiles().size(), cols = n > 9 ? 4 : 3;
        layout(n > 9 ? 440 : 400, 32 + (n + cols - 1) / cols * 50 + 26);
        Granit.refreshMe(null);
        Granit.refreshFriends(null);
    }

    private List<Tile> tiles() {
        List<Tile> t = new ArrayList<>();
        long online = Granit.friends().stream().filter(Granit.Friend::online).count();
        int req = Granit.incoming().size();
        long worlds = Granit.friends().stream().filter(Granit.Friend::hostsWorld).count();
        String fsub = worlds > 0 ? worlds + (worlds == 1 ? " offene Welt" : " offene Welten") : req > 0 ? req + " neue Anfrage" + (req == 1 ? "" : "n") : online + " online";
        t.add(new Tile("Freunde", fsub, worlds > 0 ? 0xFFFFC94A : req > 0 ? 0xFFE5484D : 0xFF3DDC84, () -> open(new FriendsScreen(this))));
        if (Platform.canHostWorld() || WorldShare.hosting()) {
            t.add(new Tile(WorldShare.hosting() ? "Welt ist offen" : "Welt teilen", WorldShare.hosting() ? "Klick zum Schließen" : "Freunde einladen", 0xFFFFC94A, this::toggleWorld));
        }
        int un = de.flutlup.novara.social.Chat.unreadTotal();
        t.add(new Tile("Chat", un > 0 ? un + " ungelesen" : "Freunde & alle Spieler", un > 0 ? 0xFFE5484D : 0xFF60A5FA, () -> open(new ChatScreen(this))));
        long hostsN = Granit.friends().stream().filter(Granit.Friend::hostsWorld).count();
        t.add(new Tile("Server", hostsN > 0 ? hostsN + " offen bei Freunden" : "Freunde-Server beitreten", hostsN > 0 ? 0xFFFFC94A : 0xFF8B8D94, () -> open(new ServerScreen(this))))
;
        t.add(new Tile("Module", "Einstellungen & HUD", Theme.ACCENT, () -> open(new ClickGuiScreen())));
        t.add(new Tile("Shop", "● " + Granit.coinsText(), Theme.ACCENT_2, () -> open(new ShopScreen(this))));
        t.add(new Tile("Cosmetics", "Capes, Hüte, Flügel", 0xFFC084FC, () -> open(new CosmeticsScreen(this))));
        t.add(new Tile("Emotes", "Kreis mit B", 0xFF60A5FA, () -> open(new EmoteShopScreen(this))));
        t.add(new Tile("Belohnungen", Granit.dailyClaimed ? "Heute abgeholt" : "Tag " + Granit.dailyNext + " wartet", Granit.dailyClaimed ? Theme.MUTED : 0xFF3DDC84, () -> open(new RewardsScreen(this))));
        t.add(new Tile("VIP", Granit.vip ? "Aktiv" : "Mehr Coins & Logos", 0xFFFFD45A, () -> open(new VipScreen(this))));
        t.add(new Tile("Voice-Chat", !de.flutlup.novara.voice.GranitVoice.installed() ? "Nicht installiert" : de.flutlup.novara.voice.GranitVoice.speakers().isEmpty() ? "Menü & Einstellungen" : de.flutlup.novara.voice.GranitVoice.speakers().size() + " sprechen", 0xFF5EEAD4, this::openVoice));
        t.add(new Tile("Profil", "Logo & Farben", Theme.MUTED, () -> open(new AccountScreen(this))));
        if (Granit.isTeam()) t.add(new Tile("Team", Granit.roleName == null ? "" : Granit.roleName, 0xFFE5484D, () -> open(new TeamScreen(this))));
        return t;
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        List<Tile> list = tiles();
        int cols = list.size() > 9 ? 4 : 3, gap = 6;
        int x0 = px + 14, y0 = py + 32;
        int cw = (pw - 28 - gap * (cols - 1)) / cols, ch = 44;
        for (int i = 0; i < list.size(); i++) {
            Tile t = list.get(i);
            int x = x0 + (i % cols) * (cw + gap), y = y0 + (i / cols) * (ch + gap);
            boolean hover = Theme.inside(mx, my, x, y, cw, ch);
            float hv = Anim.to("hub." + t.title(), hover, 14f);
            card(ctx, x, y, cw, ch, hover, 0);
            rect(ctx, x, y + 6, x + 2, y + ch - 6, t.accent());
            txtS(ctx, t.title(), x + 10 + (int) (hv * 2), y + 10, Theme.TEXT);
            txt(ctx, fit(t.sub(), cw - 16), x + 10 + (int) (hv * 2), y + 25, Theme.MUTED);
            regions.add(new Region(x, y, cw, ch, t.open()));
        }
        String hint = "Rechte Shift öffnet direkt die Module";
        int rows = (list.size() + cols - 1) / cols;
        if (y0 + rows * (ch + gap) + 2 <= py + ph - 16) txt(ctx, hint, px + (pw - tw(hint)) / 2, py + ph - 16, 0xFF5A5C63);
    }

    private void openVoice() {
        if (!de.flutlup.novara.voice.GranitVoice.installed()) { say("Voice-Chat fehlt – im Launcher beim Profil „Voice-Chat“ einschalten", true); return; }
        if (!de.flutlup.novara.voice.GranitVoice.openMenu()) say("Drück V für das Voice-Chat-Menü", false);
    }

    private void toggleWorld() {
        if (WorldShare.hosting()) { WorldShare.close(); say("Welt für Freunde geschlossen", false); return; }
        if (busy) return;
        busy = true;
        say("Öffne Welt …", false);
        WorldShare.open(err -> { busy = false; say(err != null ? err : "Offen! Deine Freunde sehen jetzt „Beitreten“", err != null); });
    }
}
