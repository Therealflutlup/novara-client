package de.flutlup.novara.cosmetics;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;

/**
 * Alle Cosmetics, die die Mod darstellen kann. Die IDs muessen mit dem Katalog im Backend uebereinstimmen.
 * Hute und Fluegel bestehen aus farbigen Bloecken (Einheit: Minecraft-Pixel, y negativ = nach oben).
 */
public final class CosmeticRegistry {

    /** Ein farbiger Quader. */
    public record Box(float x1, float y1, float z1, float x2, float y2, float z2, int color, boolean glow) {
        public Box(float x1, float y1, float z1, float x2, float y2, float z2, int color) {
            this(x1, y1, z1, x2, y2, z2, color, false);
        }
    }

    public record Pet(String name, EntityType<?> type, boolean baby, boolean flying, double scale) {
        public Pet(String name, EntityType<?> type, boolean baby, boolean flying) { this(name, type, baby, flying, 1.0); }
    }

    public record Aura(String name, ParticleOptions particle, int every) {}

    public static final Map<String, List<Box>> HATS = new LinkedHashMap<>();
    public static final Map<String, List<Box>> WINGS = new LinkedHashMap<>();
    public static final Map<String, Pet> PETS = new LinkedHashMap<>();
    public static final Map<String, Aura> AURAS = new LinkedHashMap<>();
    public static final Map<String, Aura> TRAILS = new LinkedHashMap<>();
    public static final Map<String, String> NAMES = new LinkedHashMap<>();

    private static final int GOLD = 0xFFF5C542, GOLD_DARK = 0xFFC9971C, RED = 0xFFE23B3B, BLUE = 0xFF3B7BE2;
    private static final int BLACK = 0xFF1B1B22, WHITE = 0xFFF5F5F5;

    static {
        // ---------------- Huete & Kopfschmuck ----------------
        hat("crown", "Krone", List.of(
                new Box(-4.5f, -10, -4.5f, 4.5f, -8, 4.5f, GOLD),
                new Box(-4.5f, -12, -4.5f, -3, -10, -3, GOLD_DARK),
                new Box(3, -12, -4.5f, 4.5f, -10, -3, GOLD_DARK),
                new Box(-4.5f, -12, 3, -3, -10, 4.5f, GOLD_DARK),
                new Box(3, -12, 3, 4.5f, -10, 4.5f, GOLD_DARK),
                new Box(-0.75f, -12.5f, -4.6f, 0.75f, -10, -3.5f, GOLD_DARK),
                new Box(-1, -9.6f, -4.7f, 1, -8.4f, -4.4f, RED, true),
                new Box(-4.7f, -9.6f, -1, -4.4f, -8.4f, 1, BLUE, true),
                new Box(4.4f, -9.6f, -1, 4.7f, -8.4f, 1, BLUE, true)));
        hat("tophat", "Zylinder", List.of(
                new Box(-6, -9, -6, 6, -8, 6, BLACK),
                new Box(-4, -16, -4, 4, -9, 4, BLACK),
                new Box(-4.1f, -10.6f, -4.1f, 4.1f, -9.2f, 4.1f, RED)));
        hat("halo", "Heiligenschein", List.of(
                new Box(-5, -11.5f, -5, 5, -11, -4, 0xFFFFF27A, true),
                new Box(-5, -11.5f, 4, 5, -11, 5, 0xFFFFF27A, true),
                new Box(-5, -11.5f, -4, -4, -11, 4, 0xFFFFF27A, true),
                new Box(4, -11.5f, -4, 5, -11, 4, 0xFFFFF27A, true)));
        hat("horns", "Teufelshörner", List.of(
                new Box(-4, -10, -1, -2.5f, -8, 0.5f, 0xFFB01818),
                new Box(-4.5f, -12, -0.75f, -3.25f, -10, 0.25f, 0xFFD42424),
                new Box(-4.75f, -13, -0.5f, -3.75f, -12, 0, 0xFFE84444),
                new Box(2.5f, -10, -1, 4, -8, 0.5f, 0xFFB01818),
                new Box(3.25f, -12, -0.75f, 4.5f, -10, 0.25f, 0xFFD42424),
                new Box(3.75f, -13, -0.5f, 4.75f, -12, 0, 0xFFE84444)));
        hat("partyhat", "Partyhut", List.of(
                new Box(-3, -9, -3, 3, -8, 3, 0xFF8B5CF6),
                new Box(-2.5f, -10, -2.5f, 2.5f, -9, 2.5f, 0xFF22D3EE),
                new Box(-2, -11, -2, 2, -10, 2, 0xFF8B5CF6),
                new Box(-1.5f, -12, -1.5f, 1.5f, -11, 1.5f, 0xFF22D3EE),
                new Box(-1, -13, -1, 1, -12, 1, 0xFF8B5CF6),
                new Box(-0.5f, -14, -0.5f, 0.5f, -13, 0.5f, 0xFF22D3EE),
                new Box(-1, -15.5f, -1, 1, -14, 1, 0xFFFFE066, true)));
        hat("catears", "Katzenohren", List.of(
                new Box(-4, -9.5f, -0.5f, -1.5f, -8, 0.5f, 0xFF2B2B2B),
                new Box(-3.5f, -10.5f, -0.5f, -2, -9.5f, 0.5f, 0xFF2B2B2B),
                new Box(-3.25f, -9.5f, -0.6f, -2.25f, -8.5f, -0.5f, 0xFFF7A8C8),
                new Box(1.5f, -9.5f, -0.5f, 4, -8, 0.5f, 0xFF2B2B2B),
                new Box(2, -10.5f, -0.5f, 3.5f, -9.5f, 0.5f, 0xFF2B2B2B),
                new Box(2.25f, -9.5f, -0.6f, 3.25f, -8.5f, -0.5f, 0xFFF7A8C8)));

        int SANTA = 0xFFD62828, FUR = 0xFFF2F2F2;
        hat("santa", "Weihnachtsmütze", List.of(
                new Box(-4.6f, -9.2f, -4.6f, 4.6f, -7.8f, 4.6f, FUR),
                new Box(-4, -11, -4, 4, -9.2f, 4, SANTA),
                new Box(-3, -12.5f, -3, 3, -11, 3, SANTA),
                new Box(-1.5f, -13.5f, -1, 3, -12.5f, 2, SANTA),
                new Box(2, -14, 0, 4.5f, -13, 2, SANTA),
                new Box(3.6f, -15, 0, 5.6f, -13, 2, FUR)));
        int WIZ = 0xFF2E2A7A, WIZ2 = 0xFF3D3799;
        hat("wizard", "Zauberhut", List.of(
                new Box(-6.5f, -9, -6.5f, 6.5f, -8, 6.5f, WIZ),
                new Box(-4, -11, -4, 4, -9, 4, WIZ2),
                new Box(-3, -13, -3, 3, -11, 3, WIZ2),
                new Box(-2, -15, -1.5f, 2, -13, 2.5f, WIZ2),
                new Box(-1, -17, 0, 1, -15, 2.5f, WIZ2),
                new Box(-0.5f, -18.5f, 1.5f, 0.5f, -17, 3, WIZ2),
                new Box(-4.1f, -10.2f, -4.1f, 4.1f, -9.2f, 4.1f, 0xFFF5C542),
                new Box(-1, -12.5f, -3.2f, 0, -11.5f, -3, 0xFFFFF27A, true),
                new Box(1.5f, -14, -1.7f, 2.2f, -13.3f, -1.5f, 0xFFFFF27A, true)));
        int IRON = 0xFF9AA0A8, IRON_D = 0xFF6E747C, HORN = 0xFFEDE3C8;
        hat("viking", "Wikingerhelm", List.of(
                new Box(-4.6f, -9, -4.6f, 4.6f, -7.5f, 4.6f, IRON_D),
                new Box(-4.3f, -10.5f, -4.3f, 4.3f, -9, 4.3f, IRON),
                new Box(-3, -11.3f, -3, 3, -10.5f, 3, IRON),
                new Box(-0.6f, -8, -4.9f, 0.6f, -4.5f, -4.6f, IRON_D),
                new Box(-6.5f, -10, -0.75f, -4.4f, -8.5f, 0.75f, HORN),
                new Box(-7.5f, -12.5f, -0.6f, -6, -9.5f, 0.6f, HORN),
                new Box(-7.3f, -13.8f, -0.4f, -6.3f, -12.5f, 0.4f, HORN),
                new Box(4.4f, -10, -0.75f, 6.5f, -8.5f, 0.75f, HORN),
                new Box(6, -12.5f, -0.6f, 7.5f, -9.5f, 0.6f, HORN),
                new Box(6.3f, -13.8f, -0.4f, 7.3f, -12.5f, 0.4f, HORN)));
        int HP = 0xFF202028, HP_ACC = 0xFF22D3EE;
        hat("headphones", "Kopfhörer", List.of(
                new Box(-4.8f, -9, -1, 4.8f, -8.2f, 1, HP),
                new Box(-5.3f, -8.2f, -1, -4.5f, -5, 1, HP),
                new Box(4.5f, -8.2f, -1, 5.3f, -5, 1, HP),
                new Box(-6, -5.5f, -2, -4.3f, -1.5f, 2, HP),
                new Box(4.3f, -5.5f, -2, 6, -1.5f, 2, HP),
                new Box(-6.1f, -4.5f, -1, -5.9f, -2.5f, 1, HP_ACC, true),
                new Box(5.9f, -4.5f, -1, 6.1f, -2.5f, 1, HP_ACC, true)));
        int BUN = 0xFFF4F4F4, BUN_IN = 0xFFF7A8C8;
        hat("bunnyears", "Hasenohren", List.of(
                new Box(-3.5f, -14, -0.5f, -1.5f, -8, 0.5f, BUN),
                new Box(-3, -13, -0.6f, -2, -9, -0.5f, BUN_IN),
                new Box(1.5f, -14, -0.5f, 3.5f, -8, 0.5f, BUN),
                new Box(2, -13, -0.6f, 3, -9, -0.5f, BUN_IN)));
        int LEAF = 0xFF3F9A3A;
        hat("flowercrown", "Blumenkranz", List.of(
                new Box(-4.5f, -8.8f, -4.5f, 4.5f, -8, 4.5f, LEAF),
                new Box(-3.5f, -9.6f, -4.8f, -2, -8.4f, -4.3f, 0xFFFF6FA8),
                new Box(-0.75f, -9.6f, -4.8f, 0.75f, -8.4f, -4.3f, 0xFFFFE066),
                new Box(2, -9.6f, -4.8f, 3.5f, -8.4f, -4.3f, 0xFF8EC5FF),
                new Box(-4.8f, -9.6f, -1, -4.3f, -8.4f, 0.5f, 0xFFFF6FA8),
                new Box(4.3f, -9.6f, -1, 4.8f, -8.4f, 0.5f, 0xFFFFE066),
                new Box(-1, -9.6f, 4.3f, 1, -8.4f, 4.8f, 0xFFC084FC)));
        int CAP = 0xFF1F4FA8;
        hat("cap", "Basecap", List.of(
                new Box(-4.4f, -9, -4.4f, 4.4f, -7.6f, 4.4f, CAP),
                new Box(-3.6f, -9.6f, -3.6f, 3.6f, -9, 3.6f, CAP),
                new Box(-4, -7.9f, -8, 4, -7.4f, -4.4f, 0xFF173D82),
                new Box(-0.5f, -9.9f, -0.5f, 0.5f, -9.6f, 0.5f, 0xFFF5F5F5)));
        hat("chefhat", "Kochmütze", List.of(
                new Box(-4.4f, -10, -4.4f, 4.4f, -8, 4.4f, WHITE),
                new Box(-5.2f, -13, -5.2f, 5.2f, -10, 5.2f, WHITE),
                new Box(-4, -14, -4, 4, -13, 4, 0xFFEDEDED)));
        hat("antenna", "Antennen", List.of(
                new Box(-2.5f, -13, -0.4f, -1.7f, -8, 0.4f, 0xFF333340),
                new Box(1.7f, -13, -0.4f, 2.5f, -8, 0.4f, 0xFF333340),
                new Box(-3, -14.5f, -0.9f, -1.2f, -12.7f, 0.9f, 0xFF4ADE80, true),
                new Box(1.2f, -14.5f, -0.9f, 3, -12.7f, 0.9f, 0xFF4ADE80, true)));

        // ---------------- Fluegel (rechter Fluegel, x zeigt nach aussen) ----------------
        wing("angel", "Engelsflügel", feathers(WHITE, 0xFFE3E8F0, 0xFFCFD8E6));
        wing("dragon", "Drachenflügel", List.of(
                new Box(0, -1, 0, 12, 0.5f, 1, 0xFF3A1650),
                new Box(1, 0.5f, 0.2f, 12, 4, 0.8f, 0xFF6B2D8F),
                new Box(2, 4, 0.2f, 11, 7, 0.8f, 0xFF7E3AA6),
                new Box(3, 7, 0.2f, 9, 10, 0.8f, 0xFF8F48BA),
                new Box(11, -2, 0, 12.5f, 10, 1, 0xFF3A1650),
                new Box(6, -1, 0, 7, 8, 1, 0xFF3A1650)));
        wing("fairy", "Feenflügel", List.of(
                new Box(0, -3, 0.3f, 7, 3, 0.7f, 0xA05EEAD4),
                new Box(1, -6, 0.3f, 6, -3, 0.7f, 0x90A78BFA),
                new Box(0, 3, 0.3f, 5, 8, 0.7f, 0x90F0ABFC),
                new Box(0, -0.5f, 0.2f, 7.5f, 0.5f, 0.8f, 0xC0FFFFFF, true)));
        wing("demon", "Dämonenflügel", feathers(0xFF2A0A0A, 0xFF5A1010, 0xFF8A1A1A));

        wing("butterfly", "Schmetterlingsflügel", List.of(
                new Box(0, -6, 0.3f, 8, 1, 0.7f, 0xD0FF8A3D),
                new Box(1, -8, 0.3f, 6, -6, 0.7f, 0xD0FFB067),
                new Box(0, 1, 0.3f, 6, 7, 0.7f, 0xD0FF6A1F),
                new Box(4, -4, 0.25f, 6.5f, -1.5f, 0.75f, 0xFF1B1B22),
                new Box(2, 3, 0.25f, 4, 5, 0.75f, 0xFFFFF27A),
                new Box(7.5f, -6.5f, 0.2f, 8.5f, 1.5f, 0.8f, 0xFF1B1B22)));
        wing("bat", "Fledermausflügel", List.of(
                new Box(0, -1, 0, 13, 0, 1, 0xFF1E1E24),
                new Box(1, 0, 0.2f, 13, 3, 0.8f, 0xFF3A3340),
                new Box(1, 3, 0.2f, 4, 6, 0.8f, 0xFF3A3340),
                new Box(5, 3, 0.2f, 8, 5, 0.8f, 0xFF3A3340),
                new Box(9, 3, 0.2f, 12, 6, 0.8f, 0xFF3A3340),
                new Box(12.5f, -3, 0, 13.5f, 1, 1, 0xFF1E1E24)));
        wing("phoenix", "Phönixflügel", List.of(
                new Box(0, -2, 0, 11, 1, 1, 0xFFFFD23F, true),
                new Box(1, 1, 0.1f, 12, 4, 0.9f, 0xFFFF9F1C, true),
                new Box(2, 4, 0.1f, 11, 7, 0.9f, 0xFFFF6B1A, true),
                new Box(3, 7, 0.1f, 10, 10, 0.9f, 0xFFE63912, true),
                new Box(4, 10, 0.1f, 8, 13, 0.9f, 0xFFB8200C, true),
                new Box(9, -5, 0, 12.5f, -1, 1, 0xFFFFE680, true)));
        wing("ice", "Eisflügel", List.of(
                new Box(0, -2, 0, 11, 1, 1, 0xC0E0F7FF, true),
                new Box(1, 1, 0.1f, 11, 4, 0.9f, 0xA0A5E4FF, true),
                new Box(2, 4, 0.1f, 9, 7, 0.9f, 0x9076CCF2, true),
                new Box(3, 7, 0.1f, 7, 11, 0.9f, 0x804FB3E8, true),
                new Box(9, -5, 0, 11.5f, -1, 1, 0xE0FFFFFF, true)));
        wing("mech", "Mech-Flügel", List.of(
                new Box(0, -1.5f, 0, 10, 0.5f, 1.2f, 0xFF4B5058),
                new Box(9, -3, 0, 11, 9, 1.2f, 0xFF4B5058),
                new Box(1, 0.5f, 0.3f, 9, 2, 0.9f, 0xFF7A808A),
                new Box(2, 3, 0.3f, 9, 4.5f, 0.9f, 0xFF7A808A),
                new Box(3, 5.5f, 0.3f, 9, 7, 0.9f, 0xFF7A808A),
                new Box(1, 2, 0.35f, 9, 2.4f, 0.85f, 0xFF22D3EE, true),
                new Box(2, 4.5f, 0.35f, 9, 4.9f, 0.85f, 0xFF22D3EE, true)));

        // ---------------- Haustiere ----------------
        pet("dog", new Pet("Hund", EntityTypes.WOLF, true, false));
        pet("cat", new Pet("Katze", EntityTypes.CAT, true, false));
        pet("fox", new Pet("Fuchs", EntityTypes.FOX, true, false));
        pet("parrot", new Pet("Papagei", EntityTypes.PARROT, false, true));
        pet("axolotl", new Pet("Axolotl", EntityTypes.AXOLOTL, true, false));
        pet("bee", new Pet("Biene", EntityTypes.BEE, false, true));
        pet("allay", new Pet("Allay", EntityTypes.ALLAY, false, true));
        pet("frog", new Pet("Frosch", EntityTypes.FROG, false, false));
        pet("rabbit", new Pet("Hase", EntityTypes.RABBIT, true, false));
        pet("panda", new Pet("Panda", EntityTypes.PANDA, true, false));
        pet("sheep", new Pet("Schaf", EntityTypes.SHEEP, true, false));
        pet("pig", new Pet("Schwein", EntityTypes.PIG, true, false));
        pet("chicken", new Pet("Küken", EntityTypes.CHICKEN, true, false));
        pet("turtle", new Pet("Schildkröte", EntityTypes.TURTLE, true, false));
        pet("armadillo", new Pet("Gürteltier", EntityTypes.ARMADILLO, true, false));
        pet("sniffer", new Pet("Schnüffler", EntityTypes.SNIFFER, true, false));
        pet("ocelot", new Pet("Ozelot", EntityTypes.OCELOT, true, false));
        pet("mooshroom", new Pet("Pilzkuh", EntityTypes.MOOSHROOM, true, false));
        pet("goat", new Pet("Ziege", EntityTypes.GOAT, true, false));
        pet("camel", new Pet("Kamel", EntityTypes.CAMEL, true, false, 0.6));
        pet("strider", new Pet("Schreiter", EntityTypes.STRIDER, true, false));
        pet("snowgolem", new Pet("Schneemann", EntityTypes.SNOW_GOLEM, false, false, 0.5));
        pet("bat", new Pet("Fledermaus", EntityTypes.BAT, false, true));
        pet("vex", new Pet("Plagegeist", EntityTypes.VEX, false, true));
        // Exklusiv (nur fuer bestimmte Spieler im Backend freigeschaltet)
        pet("minigolem", new Pet("Mini-Golem", EntityTypes.IRON_GOLEM, false, false, 0.38));

        // ---------------- Partikel-Auren ----------------
        aura("hearts", new Aura("Herzen", ParticleTypes.HEART, 6));
        aura("notes", new Aura("Noten", ParticleTypes.NOTE, 6));
        aura("flames", new Aura("Flammen", ParticleTypes.FLAME, 2));
        aura("stars", new Aura("Sterne", ParticleTypes.END_ROD, 3));
        aura("snow", new Aura("Schnee", ParticleTypes.SNOWFLAKE, 2));
        aura("magic", new Aura("Magie", ParticleTypes.WITCH, 3));
        aura("cherry", new Aura("Kirschblüten", ParticleTypes.CHERRY_LEAVES, 3));
        aura("souls", new Aura("Seelenfeuer", ParticleTypes.SOUL_FIRE_FLAME, 2));
        aura("sparks", new Aura("Funken", ParticleTypes.ELECTRIC_SPARK, 2));
        aura("portal", new Aura("Ender", ParticleTypes.PORTAL, 1));
        aura("totem", new Aura("Totem", ParticleTypes.TOTEM_OF_UNDYING, 3));
        aura("glow", new Aura("Glitzer", ParticleTypes.GLOW, 3));
        aura("happy", new Aura("Glück", ParticleTypes.HAPPY_VILLAGER, 4));
        aura("sculk", new Aura("Sculk", ParticleTypes.SCULK_SOUL, 5));

        // ---------------- Spuren (beim Laufen) ----------------
        trail("flame", new Aura("Feuerspur", ParticleTypes.FLAME, 1));
        trail("soul", new Aura("Seelenspur", ParticleTypes.SOUL_FIRE_FLAME, 1));
        trail("snow", new Aura("Schneespur", ParticleTypes.SNOWFLAKE, 1));
        trail("hearts", new Aura("Herzspur", ParticleTypes.HEART, 3));
        trail("stars", new Aura("Sternenspur", ParticleTypes.END_ROD, 1));
        trail("cherry", new Aura("Blütenspur", ParticleTypes.CHERRY_LEAVES, 1));
        trail("notes", new Aura("Notenspur", ParticleTypes.NOTE, 3));
        trail("cloud", new Aura("Wolkenspur", ParticleTypes.CLOUD, 1));
        trail("enchant", new Aura("Zauberspur", ParticleTypes.ENCHANT, 1));
        trail("bubbles", new Aura("Blubberspur", ParticleTypes.BUBBLE_POP, 1));
    }

    private static List<Box> feathers(int a, int b, int c) {
        return List.of(
                new Box(0, -2, 0, 11, 1, 1, a),
                new Box(1, 1, 0.1f, 11, 4, 0.9f, b),
                new Box(2, 4, 0.1f, 10, 7, 0.9f, b),
                new Box(3, 7, 0.1f, 9, 10, 0.9f, c),
                new Box(4, 10, 0.1f, 8, 13, 0.9f, c),
                new Box(9, -4, 0, 12, -1, 1, a));
    }

    private static void hat(String id, String name, List<Box> boxes) { HATS.put(id, boxes); NAMES.put("hat:" + id, name); }
    private static void wing(String id, String name, List<Box> boxes) { WINGS.put(id, boxes); NAMES.put("wings:" + id, name); }
    private static void pet(String id, Pet p) { PETS.put(id, p); NAMES.put("pet:" + id, p.name()); }
    private static void aura(String id, Aura a) { AURAS.put(id, a); NAMES.put("aura:" + id, a.name()); }
    private static void trail(String id, Aura a) { TRAILS.put(id, a); NAMES.put("trail:" + id, a.name()); }

    private CosmeticRegistry() {}
}
