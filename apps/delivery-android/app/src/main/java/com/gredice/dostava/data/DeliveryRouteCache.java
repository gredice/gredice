package com.gredice.dostava.data;

/** Encrypted single-snapshot cache boundary used only for short offline recovery. */
public interface DeliveryRouteCache {
    DeliveryRouteSnapshot read(String sessionBinding);

    void write(String sessionBinding, DeliveryRouteSnapshot snapshot);

    void clear();
}
