package de.flutlup.novara.module;

public enum Category {
    HUD("HUD"),
    VISUAL("Grafik"),
    PVP("PvP"),
    UTILITY("Werkzeuge"),
    COSMETICS("Cosmetics");

    public final String title;
    Category(String title) { this.title = title; }
}
