package de.flutlup.novara.social;

import java.util.List;
import java.util.UUID;
import net.minecraft.text.MutableText;
import net.minecraft.text.Text;

/** Baut den Namen mit [Rolle], Logo und VIP-Farbe zusammen. */
public final class NameTags {
    private NameTags() {}

    public static Text decorate(UUID id, Text original, boolean withRole) {
        List<Tags.Part> parts = Tags.prefix(id, withRole);
        if (parts.isEmpty()) return original;
        MutableText out = Text.empty();
        for (Tags.Part p : parts) {
            MutableText c = Text.literal(p.text()).withColor(p.color() & 0xFFFFFF);
            if (p.bold()) c = c.styled(s -> s.withBold(true));
            out.append(c);
        }
        int nc = Tags.nameColor(id);
        out.append(nc >= 0 ? original.copy().withColor(nc & 0xFFFFFF) : original);
        return out;
    }
}
