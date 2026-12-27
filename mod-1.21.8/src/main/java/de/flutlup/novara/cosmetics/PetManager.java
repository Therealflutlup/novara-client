package de.flutlup.novara.cosmetics;

import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.CapeModule;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.SpawnReason;
import net.minecraft.entity.attribute.EntityAttributeInstance;
import net.minecraft.entity.attribute.EntityAttributes;
import net.minecraft.entity.passive.IronGolemEntity;
import net.minecraft.entity.mob.MobEntity;
import net.minecraft.entity.passive.PassiveEntity;
import net.minecraft.util.math.MathHelper;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Haustiere sind reine Client-Objekte: echte Minecraft-Tiere, die nur auf deinem Bildschirm existieren
 * und ihrem Besitzer folgen. Der Server weiss nichts davon.
 */
public final class PetManager {
    private record Active(String petId, Entity entity) {}

    private static final Map<UUID, Active> PETS = new HashMap<>();
    private static final Set<Integer> PET_IDS = ConcurrentHashMap.newKeySet();
    private static final Random RANDOM = new Random();
    private static int nextId = -1_000_000;
    private static ClientWorld lastWorld;

    private PetManager() {}

    public static boolean isPet(int entityId) { return entityId <= -1_000_000 && PET_IDS.contains(entityId); }

    public static void tick() {
        MinecraftClient mc = MinecraftClient.getInstance();
        ClientWorld world = mc.world;
        if (world != lastWorld) {
            PETS.clear();
            PET_IDS.clear();
            IDLE.clear();
            lastWorld = world;
        }
        if (world == null) return;
        boolean enabled = ModuleManager.on(CapeModule.class);

        Set<UUID> seen = new HashSet<>();
        if (enabled) {
            for (AbstractClientPlayerEntity player : world.getPlayers()) {
                if (player != mc.player && !ModuleManager.get(CapeModule.class).others.isOn()) continue;
                CosmeticsManager.UserInfo info = CosmeticsManager.getInfo(player.getUuid());
                String petId = info == null ? null : info.pet();
                CosmeticRegistry.Pet def = petId == null ? null : CosmeticRegistry.PETS.get(petId);
                if (def == null || player.isSpectator() || player.isInvisible()) continue;
                seen.add(player.getUuid());

                Active active = PETS.get(player.getUuid());
                if (active != null && (!active.petId().equals(petId) || active.entity().isRemoved())) {
                    remove(world, active);
                    active = null;
                }
                if (active == null) {
                    Entity pet = spawn(world, def, player);
                    if (pet == null) continue;
                    active = new Active(petId, pet);
                    PETS.put(player.getUuid(), active);
                }
                follow(active.entity(), def, player);
                // Name ueber dem Haustier
                String petName = info.petName();
                Entity pe = active.entity();
                String curName = pe.hasCustomName() && pe.getCustomName() != null ? pe.getCustomName().getString() : null;
                if (!java.util.Objects.equals(petName, curName)) {
                    pe.setCustomName(petName == null ? null : net.minecraft.text.Text.literal(petName));
                    pe.setCustomNameVisible(petName != null);
                }
                // Mini-Golem: haelt dir eine Mohnblume hin, solange du schleichst
                if (active.entity() instanceof IronGolemEntity golem) {
                    boolean offer = player.isSneaking();
                    if (offer && golem.getLookingAtVillagerTicks() < 20) golem.setLookingAtVillager(true);
                    else if (!offer && golem.getLookingAtVillagerTicks() > 0) golem.setLookingAtVillager(false);
                }
            }
        }

        Iterator<Map.Entry<UUID, Active>> it = PETS.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<UUID, Active> e = it.next();
            if (!seen.contains(e.getKey())) {
                remove(world, e.getValue());
                it.remove();
            }
        }
    }

    private static Entity spawn(ClientWorld world, CosmeticRegistry.Pet def, AbstractClientPlayerEntity owner) {
        try {
            Entity e = def.type().create(world, SpawnReason.COMMAND);
            if (e == null) return null;
            int id = nextId--;
            e.setId(id);
            e.setSilent(true);
            e.setNoGravity(true);
            e.noClip = true;
            if (e instanceof PassiveEntity p && def.baby()) p.setBaby(true);
            if (e instanceof MobEntity m) m.setAiDisabled(true);
            if (def.scale() != 1.0 && e instanceof LivingEntity le) {
                EntityAttributeInstance scale = le.getAttributeInstance(EntityAttributes.SCALE);
                if (scale != null) scale.setBaseValue(def.scale());
            }
            double[] t = target(def, owner);
            e.refreshPositionAndAngles(t[0], t[1], t[2], owner.getYaw(), 0);
            PET_IDS.add(id);
            world.addEntity(e);
            return e;
        } catch (Exception ex) {
            NovaraClient.LOGGER.warn("[Granit] Haustier konnte nicht erzeugt werden", ex);
            return null;
        }
    }

    /** Zustand pro Besitzer: steht er still, darf das Haustier herumstreunen oder sich hinsetzen. */
    private static final class Idle {
        double lx, lz, ox, oz;
        int still, next;
    }
    private static final Map<UUID, Idle> IDLE = new HashMap<>();

    /** Platz schraeg hinter dem Besitzer – oder beim Herumstehen ein zufaelliger Platz in der Naehe. */
    private static double[] target(CosmeticRegistry.Pet def, AbstractClientPlayerEntity owner) {
        Idle st = IDLE.get(owner.getUuid());
        double yaw = Math.toRadians(owner.getBodyYaw());
        double x, z, y = owner.getY();
        int t = owner.age;
        if (st != null && st.still > 80) {
            if (def.flying()) {
                double a = t * 0.035;
                x = owner.getX() + Math.cos(a) * 1.4;
                z = owner.getZ() + Math.sin(a) * 1.4;
            } else {
                x = owner.getX() + st.ox;
                z = owner.getZ() + st.oz;
            }
        } else {
            double side = 0.8, back = 0.9;
            x = owner.getX() + Math.cos(yaw) * side + Math.sin(yaw) * back;
            z = owner.getZ() + Math.sin(yaw) * side - Math.cos(yaw) * back;
        }
        if (def.flying()) y += 1.4 + Math.sin(t * 0.12) * 0.15 + Math.sin(t * 0.031) * 0.1;
        else y = ground(owner, x, z);
        return new double[]{x, y, z};
    }

    /** Boden unter (x, z) in Hoehe des Besitzers suchen (Stufen, Treppen, Teppiche). */
    private static double ground(AbstractClientPlayerEntity owner, double x, double z) {
        net.minecraft.client.world.ClientWorld world = net.minecraft.client.MinecraftClient.getInstance().world;
        double oy = owner.getY();
        for (int dy = 1; dy >= -4; dy--) {
            net.minecraft.util.math.BlockPos pos = net.minecraft.util.math.BlockPos.ofFloored(x, oy + dy, z);
            net.minecraft.util.shape.VoxelShape shape = world.getBlockState(pos).getCollisionShape(world, pos);
            if (shape.isEmpty()) continue;
            double top = pos.getY() + shape.getMax(net.minecraft.util.math.Direction.Axis.Y);
            if (top <= oy + 1.1) return top;
        }
        return oy;
    }

    private static void follow(Entity pet, CosmeticRegistry.Pet def, AbstractClientPlayerEntity owner) {
        Idle st = IDLE.computeIfAbsent(owner.getUuid(), k -> new Idle());
        double mx = owner.getX() - st.lx, mz = owner.getZ() - st.lz;
        st.lx = owner.getX();
        st.lz = owner.getZ();
        if (mx * mx + mz * mz > 0.0004 || !owner.isOnGround()) st.still = 0;
        else st.still++;
        if (st.still > 80 && owner.age >= st.next) {
            // neuen Platz zum Herumschnueffeln waehlen (nicht direkt im Spieler)
            double a = RANDOM.nextDouble() * Math.PI * 2, r = 1.0 + RANDOM.nextDouble() * 1.6;
            st.ox = Math.cos(a) * r;
            st.oz = Math.sin(a) * r;
            st.next = owner.age + 70 + RANDOM.nextInt(90);
        }

        double[] t = target(def, owner);
        double dx = t[0] - pet.getX(), dy = t[1] - pet.getY(), dz = t[2] - pet.getZ();
        double flat = Math.sqrt(dx * dx + dz * dz);
        if (flat > 10 || Math.abs(dy) > 6) {
            pet.refreshPositionAndAngles(t[0], t[1], t[2], owner.getYaw(), 0);
            return;
        }
        // weich beschleunigen: weit weg = schneller, nah = gemuetlich
        double speed = Math.min(flat, flat > 3 ? 0.55 : flat > 1.2 ? 0.28 : 0.12);
        double k = flat > 1e-4 ? speed / flat : 0;
        double nx = pet.getX() + dx * k, nz = pet.getZ() + dz * k;
        double ny = pet.getY() + dy * (def.flying() ? 0.25 : 0.5);
        boolean moving = flat > 0.12;
        float yaw;
        if (moving) yaw = (float) (MathHelper.atan2(dz, dx) * 180.0 / Math.PI) - 90f;
        else {
            // still: zum Besitzer schauen
            double lx = owner.getX() - pet.getX(), lz = owner.getZ() - pet.getZ();
            yaw = (float) (MathHelper.atan2(lz, lx) * 180.0 / Math.PI) - 90f;
        }
        pet.updateTrackedPositionAndAngles(new net.minecraft.util.math.Vec3d(nx, ny, nz), yaw, 0);
        pet.updateTrackedHeadRotation(yaw, 3);
        // Hund, Katze und Papagei setzen sich hin, wenn du lange stillstehst
        if (pet instanceof net.minecraft.entity.passive.TameableEntity tame) {
            boolean sit = st.still > 200 && !moving && !def.flying();
            if (tame.isInSittingPose() != sit) tame.setInSittingPose(sit);
        }
    }

    private static void remove(ClientWorld world, Active a) {
        PET_IDS.remove(a.entity().getId());
        world.removeEntity(a.entity().getId(), Entity.RemovalReason.DISCARDED);
    }

    public static void clear() {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.world != null) for (Active a : PETS.values()) remove(mc.world, a);
        PETS.clear();
        IDLE.clear();
    }

    /** Partikel-Auren um Spieler. */
    public static void tickAuras(int tick) {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.world == null || !ModuleManager.on(CapeModule.class)) return;
        for (AbstractClientPlayerEntity player : mc.world.getPlayers()) {
            if (player != mc.player && !ModuleManager.get(CapeModule.class).others.isOn()) continue;
            if (player.isInvisible() || player.isSpectator()) continue;
            CosmeticsManager.UserInfo info = CosmeticsManager.getInfo(player.getUuid());
            if (info == null) continue;
            // Silvester-Emote: Feuerwerk explodiert im Hintergrund
            Object[] em = de.flutlup.novara.emote.EmoteManager.active(player.getUuid());
            if (em != null && "silvester".equals(em[0]) && tick % 14 == 0) {
                double bx = player.getX() + (RANDOM.nextDouble() - 0.5) * 7.0;
                double by = player.getY() + 3.5 + RANDOM.nextDouble() * 3.0;
                double bz = player.getZ() + (RANDOM.nextDouble() - 0.5) * 7.0;
                for (int fi = 0; fi < 26; fi++) {
                    double fa = RANDOM.nextDouble() * Math.PI * 2;
                    double fe = (RANDOM.nextDouble() - 0.5) * Math.PI;
                    double fs = 0.12 + RANDOM.nextDouble() * 0.22;
                    mc.world.addParticleClient(net.minecraft.particle.ParticleTypes.FIREWORK, bx, by, bz,
                            Math.cos(fa) * Math.cos(fe) * fs, Math.sin(fe) * fs, Math.sin(fa) * Math.cos(fe) * fs);
                }
            }
            // Spur: nur beim Laufen, an den Fuessen
            CosmeticRegistry.Aura trail = info.trail() == null ? null : CosmeticRegistry.TRAILS.get(info.trail());
            if (trail != null && tick % trail.every() == 0) {
                double mx = player.getX() - player.lastX, mz = player.getZ() - player.lastZ;
                if (mx * mx + mz * mz > 0.0016) {
                    mc.world.addParticleClient(trail.particle(),
                            player.getX() - mx * 2 + (RANDOM.nextDouble() - 0.5) * 0.3,
                            player.getY() + 0.1,
                            player.getZ() - mz * 2 + (RANDOM.nextDouble() - 0.5) * 0.3,
                            0, 0.01, 0);
                }
            }
            if (info.aura() == null) continue;
            CosmeticRegistry.Aura aura = CosmeticRegistry.AURAS.get(info.aura());
            if (aura == null || tick % aura.every() != 0) continue;
            double a = RANDOM.nextDouble() * Math.PI * 2;
            double r = 0.6 + RANDOM.nextDouble() * 0.3;
            mc.world.addParticleClient(aura.particle(),
                    player.getX() + Math.cos(a) * r,
                    player.getY() + 0.2 + RANDOM.nextDouble() * 1.8,
                    player.getZ() + Math.sin(a) * r,
                    0, 0.02, 0);
        }
    }
}
