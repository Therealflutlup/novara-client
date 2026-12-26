package de.flutlup.novara.social;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Was vor einem Namen steht: [Rolle] Logo, VIP-Spieler mit goldenem Namen. */
public final class Tags {
    private Tags() {}

    /** Ein farbiges Textstueck. */
    public record Part(String text, int color, boolean bold) {}

    public static final int ROLE_OWNER = 0xFFFF5555, ROLE_ADMIN = 0xFFFF5555, ROLE_MOD = 0xFF55AAFF, ROLE_SUPPORTER = 0xFF55FF7F;
    public static final int ROLE_DEV = 0xFFB267FF;
    public static final int VIP_NAME = 0xFFFFC94A, ICON = 0xFFFFAA00;

    /** Teile vor dem Namen; leer, wenn der Spieler kein Granit nutzt. */
    public static List<Part> prefix(UUID id, boolean withRole) {
        List<Part> out = new ArrayList<>();
        CosmeticsManager.UserInfo u = CosmeticsManager.getInfo(id);
        if (u == null) return out;
        if (withRole && u.roleName() != null) {
            out.add(new Part("[" + u.roleName() + "] ", roleColor(u.role()), true));
        }
        String icon = u.icon() == null ? "G" : u.icon();
        // Das Granit-G ist fett, damit es wie ein Abzeichen aussieht
        out.add(new Part(icon + " ", u.vip() ? VIP_NAME : ICON, icon.equals("G")));
        return out;
    }

    /** Farbe fuer den Namen selbst (VIP gold), sonst -1 = unveraendert. */
    public static int nameColor(UUID id) {
        CosmeticsManager.UserInfo u = CosmeticsManager.getInfo(id);
        return u != null && u.vip() ? VIP_NAME : -1;
    }

    public static int roleColor(String role) {
        if (role == null) return 0xFFFFFFFF;
        return switch (role) {
            case "owner" -> ROLE_OWNER;
            case "admin" -> ROLE_ADMIN;
            case "dev" -> ROLE_DEV;
            case "mod" -> ROLE_MOD;
            default -> ROLE_SUPPORTER;
        };
    }
}
