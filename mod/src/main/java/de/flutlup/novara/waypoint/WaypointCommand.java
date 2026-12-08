package de.flutlup.novara.waypoint;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.arguments.StringArgumentType;
import de.flutlup.novara.config.ConfigManager;
import net.fabricmc.fabric.api.client.command.v2.FabricClientCommandSource;
import net.minecraft.client.MinecraftClient;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.math.BlockPos;

import static net.fabricmc.fabric.api.client.command.v2.ClientCommandManager.argument;
import static net.fabricmc.fabric.api.client.command.v2.ClientCommandManager.literal;

public final class WaypointCommand {
    private WaypointCommand() {}

    private static Text prefix(String msg) {
        return Text.literal("[Novara] ").formatted(Formatting.LIGHT_PURPLE).append(Text.literal(msg).formatted(Formatting.WHITE));
    }

    public static void register(CommandDispatcher<FabricClientCommandSource> d) {
        d.register(literal("wp")
                .executes(ctx -> {
                    ctx.getSource().sendFeedback(prefix("/wp add <Name>, /wp del <Name>, /wp list, /wp clear"));
                    return 1;
                })
                .then(literal("add").then(argument("name", StringArgumentType.word()).executes(ctx -> {
                    MinecraftClient mc = MinecraftClient.getInstance();
                    if (mc.player == null) return 0;
                    String name = StringArgumentType.getString(ctx, "name");
                    BlockPos p = mc.player.getBlockPos();
                    WaypointManager.add(name, p.getX(), p.getY(), p.getZ());
                    ConfigManager.save();
                    ctx.getSource().sendFeedback(prefix("Wegpunkt \"" + name + "\" bei " + p.getX() + " " + p.getY() + " " + p.getZ() + " gespeichert."));
                    return 1;
                })))
                .then(literal("del").then(argument("name", StringArgumentType.word()).executes(ctx -> {
                    String name = StringArgumentType.getString(ctx, "name");
                    boolean ok = WaypointManager.remove(name);
                    ConfigManager.save();
                    ctx.getSource().sendFeedback(prefix(ok ? "Wegpunkt \"" + name + "\" gelöscht." : "Kein Wegpunkt mit diesem Namen."));
                    return 1;
                })))
                .then(literal("list").executes(ctx -> {
                    var list = WaypointManager.forCurrentWorld();
                    if (list.isEmpty()) ctx.getSource().sendFeedback(prefix("Keine Wegpunkte in dieser Welt."));
                    for (Waypoint w : list) ctx.getSource().sendFeedback(prefix(w.name + ": " + w.x + " " + w.y + " " + w.z));
                    return 1;
                }))
                .then(literal("clear").executes(ctx -> {
                    int n = WaypointManager.clear();
                    ConfigManager.save();
                    ctx.getSource().sendFeedback(prefix(n + " Wegpunkt(e) gelöscht."));
                    return 1;
                })));
    }
}
