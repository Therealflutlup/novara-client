package de.flutlup.novara.module.impl;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import de.flutlup.novara.social.Granit;
import java.util.HashSet;
import java.util.Set;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;

/**
 * Freunde und Granit-Spieler leuchten in ihrer Farbe – aber nur, wenn du sie direkt siehst
 * (keine Umrisse durch Wände, damit es auf Servern erlaubt bleibt).
 */
public class PlayerHighlightModule extends Module {
    public static PlayerHighlightModule INSTANCE;
    public final BoolSetting friends = add(new BoolSetting("Freunde", true));
    public final ColorSetting friendColor = add(new ColorSetting("Farbe Freunde", 0.36f, 0.75f));
    public final BoolSetting granit = add(new BoolSetting("Granit-Spieler", true));
    public final ColorSetting granitColor = add(new ColorSetting("Farbe Granit", 0.07f, 0.75f));
    public final SliderSetting range = add(new SliderSetting("Reichweite", 8, 64, 32, 4));

    private Set<String> friendIds = new HashSet<>();
    private int friendsHash;

    public PlayerHighlightModule() {
        super("Spieler hervorheben", "Freunde und Granit-Spieler leuchten, wenn du sie siehst", Category.VISUAL);
        INSTANCE = this;
    }

    /** Farbe für den Umriss oder 0 (kein Umriss). */
    public static int colorFor(Entity e) {
        PlayerHighlightModule m = INSTANCE;
        if (m == null || !m.isEnabled() || !(e instanceof Player) || e == mc.player || mc.player == null) return 0;
        double r = m.range.get();
        if (e.distanceToSqr(mc.player) > r * r) return 0;
        String id = e.getUUID().toString();
        int color = 0;
        if (m.friends.isOn() && m.friendSet().contains(id)) color = m.friendColor.color();
        else if (m.granit.isOn() && CosmeticsManager.getInfo(e.getUUID()) != null) color = m.granitColor.color();
        if (color == 0) return 0;
        if (!mc.player.hasLineOfSight(e)) return 0; // nur direkt sichtbar
        return color & 0xFFFFFF;
    }

    private Set<String> friendSet() {
        var list = Granit.friends();
        if (list.hashCode() != friendsHash) {
            Set<String> s = new HashSet<>();
            for (var f : list) if (f.uuid() != null) s.add(f.uuid().toLowerCase(java.util.Locale.ROOT));
            friendIds = s;
            friendsHash = list.hashCode();
        }
        return friendIds;
    }
}
