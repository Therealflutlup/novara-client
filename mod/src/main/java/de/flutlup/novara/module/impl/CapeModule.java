package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;

public class CapeModule extends Module {
    public final BoolSetting others = add(new BoolSetting("Capes anderer anzeigen", true));
    public final BoolSetting elytra = add(new BoolSetting("Auch auf Elytra", true));

    public CapeModule() {
        super("Capes", "Novara-Capes anzeigen (Auswahl unter Cosmetics)", Category.COSMETICS);
        setEnabled(true);
    }
}
