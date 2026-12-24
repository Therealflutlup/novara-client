package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.SliderSetting;

/** Nach einem Verbindungsabbruch: Knopf "Neu verbinden" und auf Wunsch automatisch neu verbinden. */
public class ReconnectModule extends Module {
    public final BoolSetting auto = add(new BoolSetting("Automatisch", false));
    public final SliderSetting delay = add(new SliderSetting("Sekunden bis Neuverbinden", 2, 30, 5, 1));
    /** Zuletzt betretener Server (nur Mehrspieler). */
    public static volatile String lastAddress;

    public ReconnectModule() {
        super("Neu verbinden", "Knopf zum Neuverbinden nach einem Rauswurf – auf Wunsch automatisch", Category.UTILITY);
        setEnabled(true);
    }
}
