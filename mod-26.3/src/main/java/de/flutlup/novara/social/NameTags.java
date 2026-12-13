package de.flutlup.novara.social;

import java.util.List;
import java.util.UUID;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.MutableComponent;

/** Baut den Namen mit [Rolle], Logo und VIP-Farbe zusammen (Version 26.3). */
public final class NameTags {
    private NameTags() {}

    public static Component decorate(UUID id, Component original, boolean withRole) {
        List<Tags.Part> parts = Tags.prefix(id, withRole);
        if (parts.isEmpty()) return original;
        MutableComponent out = Component.empty();
        for (Tags.Part p : parts) {
            MutableComponent c = Component.literal(p.text()).withColor(p.color() & 0xFFFFFF);
            if (p.bold()) c = c.withStyle(s -> s.withBold(true));
            out.append(c);
        }
        int nc = Tags.nameColor(id);
        out.append(nc >= 0 ? original.copy().withColor(nc & 0xFFFFFF) : original);
        return out;
    }
}
