package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.StandStateAccess;
import java.util.UUID;
import net.minecraft.client.renderer.entity.state.ArmorStandRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;

@Mixin(ArmorStandRenderState.class)
public abstract class ArmorStandStateMixin implements StandStateAccess {
    @Unique private UUID novara$uuid;

    @Override public UUID novara$standUuid() { return novara$uuid; }
    @Override public void novara$setStandUuid(UUID id) { novara$uuid = id; }
}
