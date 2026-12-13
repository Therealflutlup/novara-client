package de.flutlup.hardcoreoff;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.minimessage.MiniMessage;
import org.bukkit.Bukkit;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.NamespacedKey;
import org.bukkit.World;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabCompleter;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerRespawnEvent;
import org.bukkit.event.world.WorldLoadEvent;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Schaltet den Hardcore-Modus aus: Spieler respawnen normal statt im Zuschauermodus zu landen. */
public final class HardcoreOff extends JavaPlugin implements Listener, TabCompleter {

    private static final MiniMessage MM = MiniMessage.miniMessage();
    /** Merkt sich, wer im Hardcore gestorben ist (damit man echte Zuschauer nicht verwechselt). */
    private NamespacedKey diedKey;
    private boolean disable;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        diedKey = new NamespacedKey(this, "hardcore_died");
        disable = getConfig().getBoolean("disable-hardcore", true);
        getServer().getPluginManager().registerEvents(this, this);
        var cmd = getCommand("hardcore");
        if (cmd != null) { cmd.setExecutor(this); cmd.setTabCompleter(this); }
        applyAll();
    }

    // ------------------------------------------------------------------
    // Hardcore-Schalter
    // ------------------------------------------------------------------

    private boolean keep(World w) {
        return getConfig().getStringList("keep-hardcore-in").stream().anyMatch(n -> n.equalsIgnoreCase(w.getName()));
    }

    private void apply(World w) {
        boolean want = !disable || keep(w);
        if (w.isHardcore() != want) {
            w.setHardcore(want);
            getLogger().info("Hardcore in \"" + w.getName() + "\": " + (want ? "an" : "aus"));
        }
    }

    private void applyAll() {
        for (World w : Bukkit.getWorlds()) apply(w);
    }

    @EventHandler
    public void onWorldLoad(WorldLoadEvent e) {
        apply(e.getWorld());
    }

    // ------------------------------------------------------------------
    // Sicherheitsnetz: falls doch jemand in Hardcore stirbt
    // ------------------------------------------------------------------

    @EventHandler(priority = EventPriority.MONITOR)
    public void onDeath(PlayerDeathEvent e) {
        if (e.getPlayer().getWorld().isHardcore()) {
            e.getPlayer().getPersistentDataContainer().set(diedKey, PersistentDataType.BYTE, (byte) 1);
        }
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onRespawn(PlayerRespawnEvent e) {
        Player p = e.getPlayer();
        // Der Server setzt Hardcore-Tote nach dem Respawn auf Zuschauer – einen Tick spaeter korrigieren
        Bukkit.getScheduler().runTask(this, () -> {
            if (!disable || keep(p.getWorld())) return;
            if (p.getGameMode() == GameMode.SPECTATOR && wasHardcoreDeath(p)) revive(p, false);
            else clearDeath(p);
        });
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent e) {
        Player p = e.getPlayer();
        if (!disable || keep(p.getWorld())) return;
        if (getConfig().getBoolean("revive-on-join", true) && p.getGameMode() == GameMode.SPECTATOR && wasHardcoreDeath(p)) {
            Bukkit.getScheduler().runTaskLater(this, () -> revive(p, true), 10L);
        }
    }

    private boolean wasHardcoreDeath(Player p) {
        return p.getPersistentDataContainer().has(diedKey, PersistentDataType.BYTE);
    }

    private void clearDeath(Player p) {
        p.getPersistentDataContainer().remove(diedKey);
    }

    /** Spieler zurueck in den Ueberlebensmodus holen und an seinen Spawnpunkt setzen. */
    private void revive(Player p, boolean teleport) {
        clearDeath(p);
        p.setGameMode(GameMode.SURVIVAL);
        if (teleport) {
            Location to = p.getRespawnLocation();
            if (to == null) to = p.getWorld().getSpawnLocation();
            p.teleport(to);
        }
        p.sendMessage(msg("revived"));
    }

    // ------------------------------------------------------------------
    // Befehl /hardcore
    // ------------------------------------------------------------------

    @Override
    public boolean onCommand(CommandSender s, Command command, String label, String[] args) {
        String sub = args.length == 0 ? "status" : args[0].toLowerCase(Locale.ROOT);
        switch (sub) {
            case "status" -> {
                s.sendMessage(prefix().append(MM.deserialize("Hardcore-Abschaltung ist <" + (disable ? "green>aktiv" : "red>inaktiv") + "</" + (disable ? "green" : "red") + ">")));
                for (World w : Bukkit.getWorlds()) {
                    s.sendMessage(MM.deserialize(" <gray>" + w.getName() + ":</gray> " + (w.isHardcore() ? "<red>Hardcore</red>" : "<green>normal</green>")));
                }
            }
            case "off" -> {
                setDisable(true);
                s.sendMessage(prefix().append(MM.deserialize("<green>Hardcore ist jetzt aus.</green>")));
                Bukkit.getOnlinePlayers().forEach(p -> p.sendMessage(prefix().append(msg("rejoin"))));
            }
            case "on" -> {
                setDisable(false);
                s.sendMessage(prefix().append(MM.deserialize("<red>Hardcore ist wieder an.</red> <gray>Neu verbinden, damit sich die Herzen ändern.</gray>")));
            }
            case "revive" -> {
                if (args.length < 2) { s.sendMessage(prefix().append(MM.deserialize("<red>/hardcore revive <Spieler|all></red>"))); return true; }
                List<Player> targets = new ArrayList<>();
                if (args[1].equalsIgnoreCase("all")) {
                    for (Player p : Bukkit.getOnlinePlayers()) if (p.getGameMode() == GameMode.SPECTATOR) targets.add(p);
                } else {
                    Player p = Bukkit.getPlayerExact(args[1]);
                    if (p == null) { s.sendMessage(prefix().append(MM.deserialize("<red>Spieler ist nicht online.</red>"))); return true; }
                    targets.add(p);
                }
                targets.forEach(p -> revive(p, true));
                s.sendMessage(prefix().append(MM.deserialize("<green>" + targets.size() + " Spieler wiederbelebt.</green>")));
            }
            case "reload" -> {
                reloadConfig();
                disable = getConfig().getBoolean("disable-hardcore", true);
                applyAll();
                s.sendMessage(prefix().append(MM.deserialize("<green>Config neu geladen.</green>")));
            }
            default -> s.sendMessage(prefix().append(MM.deserialize("<gray>/hardcore <status|off|on|revive <Spieler|all>|reload></gray>")));
        }
        return true;
    }

    private void setDisable(boolean value) {
        disable = value;
        getConfig().set("disable-hardcore", value);
        saveConfig();
        applyAll();
    }

    @Override
    public List<String> onTabComplete(CommandSender s, Command c, String alias, String[] args) {
        if (args.length == 1) return filter(List.of("status", "off", "on", "revive", "reload"), args[0]);
        if (args.length == 2 && args[0].equalsIgnoreCase("revive")) {
            List<String> names = new ArrayList<>(List.of("all"));
            Bukkit.getOnlinePlayers().forEach(p -> names.add(p.getName()));
            return filter(names, args[1]);
        }
        return List.of();
    }

    private static List<String> filter(List<String> list, String start) {
        String low = start.toLowerCase(Locale.ROOT);
        return list.stream().filter(x -> x.toLowerCase(Locale.ROOT).startsWith(low)).toList();
    }

    private Component prefix() {
        return MM.deserialize(getConfig().getString("messages.prefix", "<gold>[Hardcore]</gold> "));
    }

    private Component msg(String key) {
        return MM.deserialize(getConfig().getString("messages." + key, key));
    }
}
