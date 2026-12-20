package de.flutlup.novara.plus;

import java.util.ArrayList;
import java.util.List;
import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.tags.BlockTags;
import net.minecraft.util.Mth;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.monster.Enemy;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.ClipContext;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;

/** GPWorld fuer Minecraft 26.3 (Mojang-Namen). */
public final class GPAdapter implements GPWorld {
    public static final GPAdapter I = new GPAdapter();
    private final Minecraft mc = Minecraft.getInstance();
    private BlockPos miningPos = null;

    private BlockState st(int x, int y, int z) { return mc.level.getBlockState(new BlockPos(x, y, z)); }

    public boolean ready() { return mc.level != null && mc.player != null && mc.gameMode != null; }
    public boolean allowed() {
        if (mc.hasSingleplayerServer()) return true;
        var e = mc.getCurrentServer();
        return e != null && e.ip != null && (e.ip.startsWith("127.0.0.1:") || e.ip.startsWith("localhost"));
    }

    public boolean solid(int x, int y, int z) { BlockPos p = new BlockPos(x, y, z); return !mc.level.getBlockState(p).getCollisionShape(mc.level, p).isEmpty(); }
    public boolean passable(int x, int y, int z) { BlockPos p = new BlockPos(x, y, z); BlockState s = mc.level.getBlockState(p); return s.getCollisionShape(mc.level, p).isEmpty() && s.getFluidState().isEmpty(); }
    public boolean liquid(int x, int y, int z) { return !st(x, y, z).getFluidState().isEmpty(); }
    public boolean breakable(int x, int y, int z) {
        BlockPos p = new BlockPos(x, y, z); BlockState s = mc.level.getBlockState(p);
        if (s.isAir() || !s.getFluidState().isEmpty()) return false;
        float h = s.getDestroySpeed(mc.level, p);
        return h >= 0 && h < 30;
    }
    public boolean replaceable(int x, int y, int z) { return st(x, y, z).canBeReplaced(); }
    public String blockId(int x, int y, int z) { return BuiltInRegistries.BLOCK.getKey(st(x, y, z).getBlock()).toString(); }
    public String blockName(int x, int y, int z) { return st(x, y, z).getBlock().getName().getString(); }
    public boolean isLog(int x, int y, int z) { return st(x, y, z).is(BlockTags.LOGS); }
    public boolean isOre(int x, int y, int z) { String id = blockId(x, y, z); return id.endsWith("_ore") || id.endsWith("ancient_debris"); }

    public double px() { return mc.player.getX(); }
    public double py() { return mc.player.getY(); }
    public double pz() { return mc.player.getZ(); }
    public double eyeY() { return mc.player.getEyeY(); }
    public boolean onGround() { return mc.player.onGround() || mc.player.isInWater(); }

    public void look(double x, double y, double z) {
        double dx = x - mc.player.getX(), dy = y - mc.player.getEyeY(), dz = z - mc.player.getZ();
        double h = Math.sqrt(dx * dx + dz * dz);
        mc.player.setYRot((float) (Mth.atan2(dz, dx) * 180 / Math.PI) - 90f);
        mc.player.setXRot((float) -(Mth.atan2(dy, h) * 180 / Math.PI));
        mc.player.setYHeadRot(mc.player.getYRot());
    }
    public void move(boolean forward, boolean jump, boolean sprint) {
        mc.options.keyUp.setDown(forward);
        mc.options.keyJump.setDown(jump);
        mc.options.keySprint.setDown(sprint);
    }
    public void release() { move(false, false, false); }

    public boolean mine(int x, int y, int z) {
        BlockPos p = new BlockPos(x, y, z);
        if (mc.level.getBlockState(p).isAir() || passable(x, y, z) && !breakable(x, y, z)) { miningPos = null; return true; }
        if (!p.equals(miningPos)) { bestTool(mc.level.getBlockState(p)); miningPos = p; mc.gameMode.startDestroyBlock(p, face(p)); }
        mc.gameMode.continueDestroyBlock(p, face(p));
        mc.player.swing(InteractionHand.MAIN_HAND, net.minecraft.world.item.component.SwingAnimation.DEFAULT, true);
        return mc.level.getBlockState(p).isAir();
    }
    public void stopMining() { if (miningPos != null) { mc.gameMode.stopDestroyBlock(); miningPos = null; } }

    private Direction face(BlockPos p) {
        Vec3 c = Vec3.atCenterOf(p);
        return Direction.getApproximateNearest(mc.player.getX() - c.x, mc.player.getEyeY() - c.y, mc.player.getZ() - c.z);
    }

    private void bestTool(BlockState s) {
        var inv = mc.player.getInventory();
        int best = inv.getSelectedSlot(); float bs = inv.getItem(best).getDestroySpeed(s);
        for (int i = 0; i < 9; i++) { float v = inv.getItem(i).getDestroySpeed(s); if (v > bs + 0.01f) { bs = v; best = i; } }
        inv.setSelectedSlot(best);
    }

    private boolean buildable(ItemStack s) {
        if (s.isEmpty() || !(s.getItem() instanceof BlockItem bi)) return false;
        BlockState d = bi.getBlock().defaultBlockState();
        return d.isCollisionShapeFullBlock(mc.level, BlockPos.ZERO) && !d.hasBlockEntity() && bi.getBlock() != net.minecraft.world.level.block.Blocks.TNT && !d.is(BlockTags.SAND);
    }

    public int buildBlocks() {
        var inv = mc.player.getInventory();
        int bestSlot = -1, best = 0;
        if (buildable(inv.getItem(inv.getSelectedSlot()))) return inv.getItem(inv.getSelectedSlot()).getCount();
        for (int i = 0; i < 9; i++) { ItemStack s = inv.getItem(i); if (buildable(s) && s.getCount() > best) { best = s.getCount(); bestSlot = i; } }
        if (bestSlot >= 0) inv.setSelectedSlot(bestSlot);
        return best;
    }

    public boolean place(int x, int y, int z) {
        BlockPos p = new BlockPos(x, y, z);
        if (!mc.level.getBlockState(p).canBeReplaced()) return false;
        if (buildBlocks() <= 0) return false;
        if (mc.player.getBoundingBox().intersects(new AABB(p))) return false;
        for (Direction d : new Direction[]{Direction.DOWN, Direction.NORTH, Direction.SOUTH, Direction.WEST, Direction.EAST, Direction.UP}) {
            BlockPos n = p.relative(d);
            if (!solid(n.getX(), n.getY(), n.getZ())) continue;
            Direction side = d.getOpposite();
            Vec3 hit = Vec3.atCenterOf(n).add(side.getStepX() * 0.5, side.getStepY() * 0.5, side.getStepZ() * 0.5);
            var r = mc.gameMode.useItemOn(mc.player, InteractionHand.MAIN_HAND, new BlockHitResult(hit, side, n, false));
            if (r.consumesAction()) { mc.player.swing(InteractionHand.MAIN_HAND, net.minecraft.world.item.component.SwingAnimation.DEFAULT, true); return true; }
        }
        return false;
    }

    public double reach() { return mc.player.blockInteractionRange(); }

    private Ent ent(Entity e) {
        boolean item = e instanceof ItemEntity;
        String name = item ? ((ItemEntity) e).getItem().getHoverName().getString() : e.getName().getString();
        return new Ent(e.getId(), name, e.getX(), e.getY(), e.getZ(), e.getBbHeight(), e instanceof Enemy, e instanceof Player, item);
    }
    public List<Ent> entities(double range) {
        List<Ent> out = new ArrayList<>();
        for (Entity e : mc.level.entitiesForRendering()) {
            if (e == mc.player || !e.isAlive()) continue;
            if (!(e instanceof LivingEntity) && !(e instanceof ItemEntity)) continue;
            if (e.distanceToSqr(mc.player) > range * range) continue;
            out.add(ent(e));
        }
        return out;
    }
    public Ent entity(int id) {
        Entity e = mc.level.getEntity(id);
        return e == null || !e.isAlive() ? null : ent(e);
    }
    public boolean attackReady() { return mc.player.getAttackStrengthScale(0.5f) >= 0.92f; }
    public void attack(int id) {
        Entity e = mc.level.getEntity(id);
        if (e == null) return;
        mc.gameMode.attack(mc.player, e);
        mc.player.swing(InteractionHand.MAIN_HAND, net.minecraft.world.item.component.SwingAnimation.DEFAULT, true);
    }

    public Hit pick(double ox, double oy, double oz, double dx, double dy, double dz, double range) {
        Vec3 a = new Vec3(ox, oy, oz), b = a.add(dx * range, dy * range, dz * range);
        BlockHitResult bh = mc.level.clip(new ClipContext(a, b, ClipContext.Block.OUTLINE, ClipContext.Fluid.NONE, mc.player));
        double bd = bh.getType() == HitResult.Type.MISS ? Double.MAX_VALUE : bh.getLocation().distanceToSqr(a);
        Entity best = null; double ed = bd; Vec3 ep = null;
        for (Entity e : mc.level.entitiesForRendering()) {
            if (e == mc.player || !(e instanceof LivingEntity) || !e.isAlive()) continue;
            var hit = e.getBoundingBox().inflate(0.2).clip(a, b);
            if (hit.isPresent()) { double d = hit.get().distanceToSqr(a); if (d < ed) { ed = d; best = e; ep = hit.get(); } }
        }
        if (best != null) return new Hit(2, 0, 0, 0, best.getId(), best.getName().getString(), ep.x, ep.y, ep.z);
        if (bh.getType() == HitResult.Type.MISS) return Hit.NONE;
        BlockPos p = bh.getBlockPos();
        return new Hit(1, p.getX(), p.getY(), p.getZ(), -1, blockName(p.getX(), p.getY(), p.getZ()), bh.getLocation().x, bh.getLocation().y, bh.getLocation().z);
    }

    public float fov() { return mc.options.fov().get(); }
    public boolean keyDown(int k) { return InputConstants.isKeyDown(k); }
    public void say(String text) { if (mc.player != null) mc.player.sendSystemMessage(Component.literal("§6[Granit+] §f" + text)); }
    private boolean prevCull = true;
    public void setCulling(boolean on) {
        if (!on) { prevCull = mc.smartCull; mc.smartCull = false; }
        else mc.smartCull = prevCull;
    }
}
