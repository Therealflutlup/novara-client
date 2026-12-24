package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;

public class NoHurtCamModule extends Module {
    public NoHurtCamModule() {
        super("Kein Wackeln", "Kamera wackelt nicht mehr, wenn du Schaden bekommst", Category.PVP);
    }
}
