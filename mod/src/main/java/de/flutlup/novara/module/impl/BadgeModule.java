package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;

public class BadgeModule extends Module {
    public final BoolSetting nametag = add(new BoolSetting("Über dem Kopf", true));
    public final BoolSetting tablist = add(new BoolSetting("In der Tabliste", true));

    public BadgeModule() {
        super("Novara-Symbol", "Zeigt ✦ bei Spielern, die auch Novara nutzen", Category.COSMETICS);
        setEnabled(true);
    }
}
