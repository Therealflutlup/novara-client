package de.flutlup.novara.util;

import net.fabricmc.fabric.api.event.player.AttackEntityCallback;
import net.minecraft.client.Minecraft;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import java.util.ArrayList;
import java.util.List;

/** Merkt sich eigene Treffer: Reichweite, Combo und letztes Ziel. Rein lokal, nur zur Anzeige. */
public final class CombatTracker {
    public static double lastReach;
    public static int combo;
    public static long lastHitAt;
    public static LivingEntity target;
    private static int lastTargetId = Integer.MIN_VALUE;
    private static int lastHurtTime;
    private static final List<Runnable> HIT_LISTENERS = new ArrayList<>();

    private CombatTracker() {}

    public static void onHit(Runnable r) { HIT_LISTENERS.add(r); }

    public static void init() {
        AttackEntityCallback.EVENT.register((player, world, hand, entity, hit) -> {
            if (!world.isClientSide() || player != Minecraft.getInstance().player) return InteractionResult.PASS;
            try { record(entity); } catch (Exception ignored) {}
            return InteractionResult.PASS;
        });
    }

    private static void record(Entity entity) {
        Minecraft mc = Minecraft.getInstance();
        Vec3 eye = mc.player.getEyePosition();
        AABB b = entity.getBoundingBox();
        double cx = Math.max(b.minX, Math.min(eye.x, b.maxX));
        double cy = Math.max(b.minY, Math.min(eye.y, b.maxY));
        double cz = Math.max(b.minZ, Math.min(eye.z, b.maxZ));
        lastReach = eye.distanceTo(new Vec3(cx, cy, cz));
        long now = System.currentTimeMillis();
        if (entity.getId() == lastTargetId && now - lastHitAt < 2500) combo++;
        else combo = 1;
        lastTargetId = entity.getId();
        lastHitAt = now;
        target = entity instanceof LivingEntity le ? le : null;
        for (Runnable r : HIT_LISTENERS) {
            try { r.run(); } catch (Exception ignored) {}
        }
    }

    /** Jeden Tick: Combo zuruecksetzen, wenn man selbst getroffen wird oder zu lange nichts passiert. */
    public static void tick() {
        Minecraft mc = Minecraft.getInstance();
        if (mc.player == null) { combo = 0; target = null; return; }
        int ht = mc.player.hurtTime;
        if (ht > lastHurtTime && ht > 0) combo = 0;
        lastHurtTime = ht;
        if (System.currentTimeMillis() - lastHitAt > 3000) combo = 0;
        if (target != null && (target.isRemoved() || System.currentTimeMillis() - lastHitAt > 5000)) target = null;
    }
}
