package de.flutlup.novara.cosmetics;

import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.CapeModule;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.AgeableMob;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.attributes.AttributeInstance;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.animal.golem.IronGolem;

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
    private static ClientLevel lastWorld;

    private PetManager() {}

    public static boolean isPet(int entityId) { return entityId <= -1_000_000 && PET_IDS.contains(entityId); }

    public static void tick() {
        Minecraft mc = Minecraft.getInstance();
        ClientLevel world = mc.level;
        if (world != lastWorld) {
            PETS.clear();
            IDLE.clear();
            PET_IDS.clear();
            lastWorld = world;
        }
        if (world == null) return;
        boolean enabled = ModuleManager.on(CapeModule.class);

        Set<UUID> seen = new HashSet<>();
        if (enabled) {
            for (AbstractClientPlayer player : world.players()) {
                if (player != mc.player && !ModuleManager.get(CapeModule.class).others.isOn()) continue;
                CosmeticsManager.UserInfo info = CosmeticsManager.getInfo(player.getUUID());
                String petId = info == null ? null : info.pet();
                CosmeticRegistry.Pet def = petId == null ? null : CosmeticRegistry.PETS.get(petId);
                if (def == null || player.isSpectator() || player.isInvisible()) continue;
                seen.add(player.getUUID());

                Active active = PETS.get(player.getUUID());
                if (active != null && (!active.petId().equals(petId) || active.entity().isRemoved())) {
                    remove(world, active);
                    active = null;
                }
                if (active == null) {
                    Entity pet = spawn(world, def, player);
                    if (pet == null) continue;
                    active = new Active(petId, pet);
                    PETS.put(player.getUUID(), active);
                }
                follow(active.entity(), def, player);
                // Name ueber dem Haustier
                String petName = info.petName();
                Entity pe = active.entity();
                String curName = pe.hasCustomName() && pe.getCustomName() != null ? pe.getCustomName().getString() : null;
                if (!java.util.Objects.equals(petName, curName)) {
                    pe.setCustomName(petName == null ? null : net.minecraft.network.chat.Component.literal(petName));
                    pe.setCustomNameVisible(petName != null);
                }
                // Mini-Golem: haelt dir eine Mohnblume hin, solange du schleichst
                if (active.entity() instanceof IronGolem golem) {
                    boolean offer = player.isShiftKeyDown();
                    if (offer && golem.getOfferFlowerTick() < 20) golem.offerFlower(true);
                    else if (!offer && golem.getOfferFlowerTick() > 0) golem.offerFlower(false);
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

    private static Entity spawn(ClientLevel world, CosmeticRegistry.Pet def, AbstractClientPlayer owner) {
        try {
            Entity e = def.type().create(world, EntitySpawnReason.COMMAND);
            if (e == null) return null;
            int id = nextId--;
            e.setId(id);
            e.setSilent(true);
            e.setNoGravity(true);
            e.noPhysics = true;
            if (e instanceof AgeableMob p && def.baby()) p.setBaby(true);
            if (e instanceof Mob m) m.setNoAi(true);
            if (def.scale() != 1.0 && e instanceof LivingEntity le) {
                AttributeInstance scale = le.getAttribute(Attributes.SCALE);
                if (scale != null) scale.setBaseValue(def.scale());
            }
            double[] t = target(def, owner);
            e.snapTo(t[0], t[1], t[2], owner.getYRot(), 0);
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
    private static double[] target(CosmeticRegistry.Pet def, AbstractClientPlayer owner) {
        Idle st = IDLE.get(owner.getUUID());
        double yaw = Math.toRadians(owner.getVisualRotationYInDegrees());
        double x, z, y = owner.getY();
        int t = owner.tickCount;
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
    private static double ground(AbstractClientPlayer owner, double x, double z) {
        ClientLevel world = (ClientLevel) owner.level();
        double oy = owner.getY();
        for (int dy = 1; dy >= -4; dy--) {
            net.minecraft.core.BlockPos pos = net.minecraft.core.BlockPos.containing(x, oy + dy, z);
            net.minecraft.world.phys.shapes.VoxelShape shape = world.getBlockState(pos).getCollisionShape(world, pos);
            if (shape.isEmpty()) continue;
            double top = pos.getY() + shape.max(net.minecraft.core.Direction.Axis.Y);
            if (top <= oy + 1.1) return top;
        }
        return oy;
    }

    private static void follow(Entity pet, CosmeticRegistry.Pet def, AbstractClientPlayer owner) {
        Idle st = IDLE.computeIfAbsent(owner.getUUID(), k -> new Idle());
        double mx = owner.getX() - st.lx, mz = owner.getZ() - st.lz;
        st.lx = owner.getX();
        st.lz = owner.getZ();
        if (mx * mx + mz * mz > 0.0004 || !owner.onGround()) st.still = 0;
        else st.still++;
        if (st.still > 80 && owner.tickCount >= st.next) {
            // neuen Platz zum Herumschnueffeln waehlen (nicht direkt im Spieler)
            double a = RANDOM.nextDouble() * Math.PI * 2, r = 1.0 + RANDOM.nextDouble() * 1.6;
            st.ox = Math.cos(a) * r;
            st.oz = Math.sin(a) * r;
            st.next = owner.tickCount + 70 + RANDOM.nextInt(90);
        }

        double[] t = target(def, owner);
        double dx = t[0] - pet.getX(), dy = t[1] - pet.getY(), dz = t[2] - pet.getZ();
        double flat = Math.sqrt(dx * dx + dz * dz);
        if (flat > 10 || Math.abs(dy) > 6) {
            pet.snapTo(t[0], t[1], t[2], owner.getYRot(), 0);
            return;
        }
        // weich beschleunigen: weit weg = schneller, nah = gemuetlich
        double speed = Math.min(flat, flat > 3 ? 0.55 : flat > 1.2 ? 0.28 : 0.12);
        double k = flat > 1e-4 ? speed / flat : 0;
        double nx = pet.getX() + dx * k, nz = pet.getZ() + dz * k;
        double ny = pet.getY() + dy * (def.flying() ? 0.25 : 0.5);
        boolean moving = flat > 0.12;
        float yaw;
        if (moving) yaw = (float) (Mth.atan2(dz, dx) * 180.0 / Math.PI) - 90f;
        else {
            // still: zum Besitzer schauen
            double lx = owner.getX() - pet.getX(), lz = owner.getZ() - pet.getZ();
            yaw = (float) (Mth.atan2(lz, lx) * 180.0 / Math.PI) - 90f;
        }
        pet.moveOrInterpolateTo(new net.minecraft.world.phys.Vec3(nx, ny, nz), yaw, 0);
        pet.lerpHeadTo(yaw, 3);
        // Hund, Katze und Papagei setzen sich hin, wenn du lange stillstehst
        if (pet instanceof net.minecraft.world.entity.TamableAnimal tame) {
            boolean sit = st.still > 200 && !moving && !def.flying();
            if (tame.isInSittingPose() != sit) tame.setInSittingPose(sit);
        }
    }

    private static void remove(ClientLevel world, Active a) {
        PET_IDS.remove(a.entity().getId());
        world.removeEntity(a.entity().getId(), Entity.RemovalReason.DISCARDED);
    }

    public static void clear() {
        Minecraft mc = Minecraft.getInstance();
        if (mc.level != null) for (Active a : PETS.values()) remove(mc.level, a);
        PETS.clear();
        IDLE.clear();
    }

    /** Partikel-Auren um Spieler. */
    public static void tickAuras(int tick) {
        Minecraft mc = Minecraft.getInstance();
        if (mc.level == null || !ModuleManager.on(CapeModule.class)) return;
        for (AbstractClientPlayer player : mc.level.players()) {
            if (player != mc.player && !ModuleManager.get(CapeModule.class).others.isOn()) continue;
            if (player.isInvisible() || player.isSpectator()) continue;
            CosmeticsManager.UserInfo info = CosmeticsManager.getInfo(player.getUUID());
            if (info == null) continue;
            // Silvester-Emote: Feuerwerk explodiert im Hintergrund
            Object[] em = de.flutlup.novara.emote.EmoteManager.active(player.getUUID());
            if (em != null && "silvester".equals(em[0]) && tick % 14 == 0) {
                double bx = player.getX() + (RANDOM.nextDouble() - 0.5) * 7.0;
                double by = player.getY() + 3.5 + RANDOM.nextDouble() * 3.0;
                double bz = player.getZ() + (RANDOM.nextDouble() - 0.5) * 7.0;
                for (int fi = 0; fi < 26; fi++) {
                    double fa = RANDOM.nextDouble() * Math.PI * 2;
                    double fe = (RANDOM.nextDouble() - 0.5) * Math.PI;
                    double fs = 0.12 + RANDOM.nextDouble() * 0.22;
                    mc.level.addParticle(net.minecraft.core.particles.ParticleTypes.FIREWORK, bx, by, bz,
                            Math.cos(fa) * Math.cos(fe) * fs, Math.sin(fe) * fs, Math.sin(fa) * Math.cos(fe) * fs);
                }
            }
            // Spur: nur beim Laufen, an den Fuessen
            CosmeticRegistry.Aura trail = info.trail() == null ? null : CosmeticRegistry.TRAILS.get(info.trail());
            if (trail != null && tick % trail.every() == 0) {
                double mx = player.getX() - player.xo, mz = player.getZ() - player.zo;
                if (mx * mx + mz * mz > 0.0016) {
                    mc.level.addParticle(trail.particle(),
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
            mc.level.addParticle(aura.particle(),
                    player.getX() + Math.cos(a) * r,
                    player.getY() + 0.2 + RANDOM.nextDouble() * 1.8,
                    player.getZ() + Math.sin(a) * r,
                    0, 0.02, 0);
        }
    }
}
