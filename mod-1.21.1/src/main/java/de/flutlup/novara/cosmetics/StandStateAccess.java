package de.flutlup.novara.cosmetics;

import java.util.UUID;

/** Merkt sich im Render-Zustand eines Rüstungsständers, zu welchem Ständer er gehört. */
public interface StandStateAccess {
    UUID novara$standUuid();
    void novara$setStandUuid(UUID id);
}
