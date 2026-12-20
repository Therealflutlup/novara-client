package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.FreelookModule;
import net.minecraft.client.render.Camera;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Camera.class)
public abstract class CameraMixin {
    @Shadow protected abstract void setRotation(float yaw, float pitch);
    @Shadow protected abstract void setPos(double x, double y, double z);
    @Shadow private boolean thirdPerson;

    /** Granit+ Kommando-Ansicht: Kamera schwebt schraeg ueber dem Spieler. */
    @Inject(method = "update", at = @At("TAIL"))
    private void novara$plus(CallbackInfo ci) {
        if (!de.flutlup.novara.plus.Commander.active()) return;
        de.flutlup.novara.plus.Commander.updateCamera(1f);
        thirdPerson = true;
        setRotation(de.flutlup.novara.plus.Commander.camYaw, de.flutlup.novara.plus.Commander.camPitch);
        setPos(de.flutlup.novara.plus.Commander.camX, de.flutlup.novara.plus.Commander.camY, de.flutlup.novara.plus.Commander.camZ);
    }

    @Shadow private float yaw;
    @Shadow private float pitch;

    // ordinal 0 = in der Lore, ordinal 1 = normal (beide VOR dem Abstand fuer 3. Person,
    // damit die Kamera um den Spieler kreist statt nur den Kopf zu drehen)
    @Inject(method = "update", at = @At(value = "INVOKE",
            target = "Lnet/minecraft/client/render/Camera;setRotation(FF)V", ordinal = 0, shift = At.Shift.AFTER))
    private void novara$freelookCart(CallbackInfo ci) { novara$applyFreelook(); }

    @Inject(method = "update", at = @At(value = "INVOKE",
            target = "Lnet/minecraft/client/render/Camera;setRotation(FF)V", ordinal = 1, shift = At.Shift.AFTER))
    private void novara$freelook(CallbackInfo ci) { novara$applyFreelook(); }

    private void novara$applyFreelook() {
        if (ModuleManager.all().isEmpty()) return;
        FreelookModule f = ModuleManager.get(FreelookModule.class);
        float[] r = f.camera(yaw, pitch);
        if (r != null) setRotation(r[0], r[1]);
    }

    /** Freelook: Mausrad aendert den Kamera-Abstand. */
    @org.spongepowered.asm.mixin.injection.ModifyVariable(method = "clipToSpace", at = @At("HEAD"), argsOnly = true)
    private float novara$distance(float d) {
        if (ModuleManager.all().isEmpty()) return d;
        return d * ModuleManager.get(FreelookModule.class).distanceScale();
    }
}
