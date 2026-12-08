package de.flutlup.novara.cosmetics;

import net.minecraft.entity.EntityType;
import net.minecraft.particle.ParticleEffect;
import net.minecraft.particle.ParticleTypes;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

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

    public record Aura(String name, ParticleEffect particle, int every) {}

    public static final Map<String, List<Box>> HATS = new LinkedHashMap<>();
    public static final Map<String, List<Box>> WINGS = new LinkedHashMap<>();
    public static final Map<String, Pet> PETS = new LinkedHashMap<>();
    public static final Map<String, Aura> AURAS = new LinkedHashMap<>();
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

        // ---------------- Haustiere ----------------
        pet("dog", new Pet("Hund", EntityType.WOLF, true, false));
        pet("cat", new Pet("Katze", EntityType.CAT, true, false));
        pet("fox", new Pet("Fuchs", EntityType.FOX, true, false));
        pet("parrot", new Pet("Papagei", EntityType.PARROT, false, true));
        pet("axolotl", new Pet("Axolotl", EntityType.AXOLOTL, true, false));
        pet("bee", new Pet("Biene", EntityType.BEE, false, true));
        pet("allay", new Pet("Allay", EntityType.ALLAY, false, true));
        pet("frog", new Pet("Frosch", EntityType.FROG, false, false));
        pet("rabbit", new Pet("Hase", EntityType.RABBIT, true, false));
        pet("panda", new Pet("Panda", EntityType.PANDA, true, false));
        // Exklusiv (nur fuer bestimmte Spieler im Backend freigeschaltet)
        pet("minigolem", new Pet("Mini-Golem", EntityType.IRON_GOLEM, false, false, 0.38));

        // ---------------- Partikel-Auren ----------------
        aura("hearts", new Aura("Herzen", ParticleTypes.HEART, 6));
        aura("notes", new Aura("Noten", ParticleTypes.NOTE, 6));
        aura("flames", new Aura("Flammen", ParticleTypes.FLAME, 2));
        aura("stars", new Aura("Sterne", ParticleTypes.END_ROD, 3));
        aura("snow", new Aura("Schnee", ParticleTypes.SNOWFLAKE, 2));
        aura("magic", new Aura("Magie", ParticleTypes.WITCH, 3));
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

    private CosmeticRegistry() {}
}
