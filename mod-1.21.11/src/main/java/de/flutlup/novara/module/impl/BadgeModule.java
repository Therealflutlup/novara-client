package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;

public class BadgeModule extends Module {
    public final BoolSetting nametag = add(new BoolSetting("Über dem Kopf", true));
    public final BoolSetting tablist = add(new BoolSetting("In der Tabliste", true));

    public BadgeModule() {
        super("Granit-Symbol", "Zeigt ⛏ bei Spielern, die auch Granit nutzen", Category.COSMETICS);
        setEnabled(true);
    }
}
