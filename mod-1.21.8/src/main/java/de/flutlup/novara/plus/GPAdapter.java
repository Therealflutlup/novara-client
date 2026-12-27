package de.flutlup.novara.plus;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.block.BlockState;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.util.InputUtil;
import net.minecraft.entity.Entity;
import net.minecraft.entity.ItemEntity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.mob.Monster;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.BlockItem;
import net.minecraft.item.ItemStack;
import net.minecraft.registry.Registries;
import net.minecraft.registry.tag.BlockTags;
import net.minecraft.text.Text;
import net.minecraft.util.Hand;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.hit.HitResult;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Box;
import net.minecraft.util.math.Direction;
import net.minecraft.util.math.MathHelper;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.RaycastContext;

/** GPWorld fuer Minecraft 1.21.4 (Yarn). */
public final class GPAdapter implements GPWorld {
    public static final GPAdapter I = new GPAdapter();
    private final MinecraftClient mc = MinecraftClient.getInstance();
    private BlockPos miningPos = null;

    private BlockState st(int x, int y, int z) { return mc.world.getBlockState(new BlockPos(x, y, z)); }

    public boolean ready() { return mc.world != null && mc.player != null && mc.interactionManager != null; }
    public boolean allowed() {
        if (mc.isInSingleplayer()) return true;
        var e = mc.getCurrentServerEntry();
        return e != null && e.address != null && (e.address.startsWith("127.0.0.1:") || e.address.startsWith("localhost"));
    }

    public boolean solid(int x, int y, int z) { BlockPos p = new BlockPos(x, y, z); return !mc.world.getBlockState(p).getCollisionShape(mc.world, p).isEmpty(); }
    public boolean passable(int x, int y, int z) { BlockPos p = new BlockPos(x, y, z); BlockState s = mc.world.getBlockState(p); return s.getCollisionShape(mc.world, p).isEmpty() && s.getFluidState().isEmpty(); }
    public boolean liquid(int x, int y, int z) { return !st(x, y, z).getFluidState().isEmpty(); }
    public boolean breakable(int x, int y, int z) {
        BlockPos p = new BlockPos(x, y, z); BlockState s = mc.world.getBlockState(p);
        if (s.isAir() || !s.getFluidState().isEmpty()) return false;
        float h = s.getHardness(mc.world, p);
        return h >= 0 && h < 30;
    }
    public boolean replaceable(int x, int y, int z) { return st(x, y, z).isReplaceable(); }
    public String blockId(int x, int y, int z) { return Registries.BLOCK.getId(st(x, y, z).getBlock()).toString(); }
    public String blockName(int x, int y, int z) { return st(x, y, z).getBlock().getName().getString(); }
    public boolean isLog(int x, int y, int z) { return st(x, y, z).isIn(BlockTags.LOGS); }
    public boolean isOre(int x, int y, int z) { String id = blockId(x, y, z); return id.endsWith("_ore") || id.endsWith("ancient_debris"); }

    public double px() { return mc.player.getX(); }
    public double py() { return mc.player.getY(); }
    public double pz() { return mc.player.getZ(); }
    public double eyeY() { return mc.player.getEyeY(); }
    public boolean onGround() { return mc.player.isOnGround() || mc.player.isTouchingWater(); }

    public void look(double x, double y, double z) {
        double dx = x - mc.player.getX(), dy = y - mc.player.getEyeY(), dz = z - mc.player.getZ();
        double h = Math.sqrt(dx * dx + dz * dz);
        mc.player.setYaw((float) (MathHelper.atan2(dz, dx) * 180 / Math.PI) - 90f);
        mc.player.setPitch((float) -(MathHelper.atan2(dy, h) * 180 / Math.PI));
        mc.player.setHeadYaw(mc.player.getYaw());
    }
    public void move(boolean forward, boolean jump, boolean sprint) {
        mc.options.forwardKey.setPressed(forward);
        mc.options.jumpKey.setPressed(jump);
        mc.options.sprintKey.setPressed(sprint);
    }
    public void release() { move(false, false, false); }

    public boolean mine(int x, int y, int z) {
        BlockPos p = new BlockPos(x, y, z);
        if (mc.world.getBlockState(p).isAir() || passable(x, y, z) && !breakable(x, y, z)) { miningPos = null; return true; }
        if (!p.equals(miningPos)) { bestTool(mc.world.getBlockState(p)); miningPos = p; mc.interactionManager.attackBlock(p, face(p)); }
        mc.interactionManager.updateBlockBreakingProgress(p, face(p));
        mc.player.swingHand(Hand.MAIN_HAND);
        return mc.world.getBlockState(p).isAir();
    }
    public void stopMining() { if (miningPos != null) { mc.interactionManager.cancelBlockBreaking(); miningPos = null; } }

    private Direction face(BlockPos p) {
        Vec3d c = Vec3d.ofCenter(p);
        return Direction.getFacing(mc.player.getX() - c.x, mc.player.getEyeY() - c.y, mc.player.getZ() - c.z);
    }

    private void bestTool(BlockState s) {
        var inv = mc.player.getInventory();
        int best = inv.getSelectedSlot(); float bs = inv.getStack(best).getMiningSpeedMultiplier(s);
        for (int i = 0; i < 9; i++) { float v = inv.getStack(i).getMiningSpeedMultiplier(s); if (v > bs + 0.01f) { bs = v; best = i; } }
        inv.setSelectedSlot(best);
    }

    private boolean buildable(ItemStack s) {
        if (s.isEmpty() || !(s.getItem() instanceof BlockItem bi)) return false;
        BlockState d = bi.getBlock().getDefaultState();
        return d.isSolidBlock(mc.world, BlockPos.ORIGIN) && !d.hasBlockEntity() && bi.getBlock() != net.minecraft.block.Blocks.TNT && !d.isIn(BlockTags.SAND);
    }

    public int buildBlocks() {
        var inv = mc.player.getInventory();
        int bestSlot = -1, best = 0;
        if (buildable(inv.getStack(inv.getSelectedSlot()))) return inv.getStack(inv.getSelectedSlot()).getCount();
        for (int i = 0; i < 9; i++) { ItemStack s = inv.getStack(i); if (buildable(s) && s.getCount() > best) { best = s.getCount(); bestSlot = i; } }
        if (bestSlot >= 0) inv.setSelectedSlot(bestSlot);
        return best;
    }

    public boolean place(int x, int y, int z) {
        BlockPos p = new BlockPos(x, y, z);
        if (!mc.world.getBlockState(p).isReplaceable()) return false;
        if (buildBlocks() <= 0) return false;
        Box pb = mc.player.getBoundingBox();
        if (pb.intersects(new Box(p))) return false;
        for (Direction d : new Direction[]{Direction.DOWN, Direction.NORTH, Direction.SOUTH, Direction.WEST, Direction.EAST, Direction.UP}) {
            BlockPos n = p.offset(d);
            if (!solid(n.getX(), n.getY(), n.getZ())) continue;
            Direction side = d.getOpposite();
            Vec3d hit = Vec3d.ofCenter(n).add(side.getOffsetX() * 0.5, side.getOffsetY() * 0.5, side.getOffsetZ() * 0.5);
            var r = mc.interactionManager.interactBlock(mc.player, Hand.MAIN_HAND, new BlockHitResult(hit, side, n, false));
            if (r.isAccepted()) { mc.player.swingHand(Hand.MAIN_HAND); return true; }
        }
        return false;
    }

    public double reach() { return mc.player.getBlockInteractionRange(); }

    private Ent ent(Entity e) {
        boolean item = e instanceof ItemEntity;
        String name = item ? ((ItemEntity) e).getStack().getName().getString() : e.getName().getString();
        return new Ent(e.getId(), name, e.getX(), e.getY(), e.getZ(), e.getHeight(), e instanceof Monster, e instanceof PlayerEntity, item);
    }
    public List<Ent> entities(double range) {
        List<Ent> out = new ArrayList<>();
        for (Entity e : mc.world.getEntities()) {
            if (e == mc.player || !e.isAlive()) continue;
            if (!(e instanceof LivingEntity) && !(e instanceof ItemEntity)) continue;
            if (e.squaredDistanceTo(mc.player) > range * range) continue;
            out.add(ent(e));
        }
        return out;
    }
    public Ent entity(int id) {
        Entity e = mc.world.getEntityById(id);
        return e == null || !e.isAlive() ? null : ent(e);
    }
    public boolean attackReady() { return mc.player.getAttackCooldownProgress(0.5f) >= 0.92f; }
    public void attack(int id) {
        Entity e = mc.world.getEntityById(id);
        if (e == null) return;
        mc.interactionManager.attackEntity(mc.player, e);
        mc.player.swingHand(Hand.MAIN_HAND);
    }

    public Hit pick(double ox, double oy, double oz, double dx, double dy, double dz, double range) {
        Vec3d a = new Vec3d(ox, oy, oz), b = a.add(dx * range, dy * range, dz * range);
        BlockHitResult bh = mc.world.raycast(new RaycastContext(a, b, RaycastContext.ShapeType.OUTLINE, RaycastContext.FluidHandling.NONE, mc.player));
        double bd = bh.getType() == HitResult.Type.MISS ? Double.MAX_VALUE : bh.getPos().squaredDistanceTo(a);
        Entity best = null; double ed = bd; Vec3d ep = null;
        for (Entity e : mc.world.getEntities()) {
            if (e == mc.player || !(e instanceof LivingEntity) || !e.isAlive()) continue;
            var hit = e.getBoundingBox().expand(0.2).raycast(a, b);
            if (hit.isPresent()) { double d = hit.get().squaredDistanceTo(a); if (d < ed) { ed = d; best = e; ep = hit.get(); } }
        }
        if (best != null) return new Hit(2, 0, 0, 0, best.getId(), best.getName().getString(), ep.x, ep.y, ep.z);
        if (bh.getType() == HitResult.Type.MISS) return Hit.NONE;
        BlockPos p = bh.getBlockPos();
        return new Hit(1, p.getX(), p.getY(), p.getZ(), -1, blockName(p.getX(), p.getY(), p.getZ()), bh.getPos().x, bh.getPos().y, bh.getPos().z);
    }

    public float fov() { return mc.options.getFov().getValue(); }
    public boolean keyDown(int k) { return InputUtil.isKeyPressed(mc.getWindow().getHandle(), k); }
    public void say(String text) { if (mc.player != null) mc.player.sendMessage(Text.literal("§6[Granit+] §f" + text), false); }
    private boolean prevCull = true;
    public void setCulling(boolean on) {
        if (!on) { prevCull = mc.chunkCullingEnabled; mc.chunkCullingEnabled = false; }
        else mc.chunkCullingEnabled = prevCull;
        if (mc.worldRenderer != null) mc.worldRenderer.scheduleTerrainUpdate();
    }
}
