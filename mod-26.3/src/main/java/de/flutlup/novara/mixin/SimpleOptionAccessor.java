package de.flutlup.novara.mixin;

import net.minecraft.client.OptionInstance;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

@Mixin(OptionInstance.class)
public interface SimpleOptionAccessor {
    /** Setzt den Wert ohne Gueltigkeitspruefung (fuer Fullbright). */
    @Accessor("value")
    void novara$setValue(Object value);
}
