import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  HyvoraTheme,
  statusColor,
  statusBgColor,
  statusBorderColor,
  apiGet,
} from "@/constants/hyvora";

const { width } = Dimensions.get("window");

type Station = {
  id: number;
  station_id: string;
  district: string;
  block: string;
  latitude: number;
  longitude: number;
  status: string;
  latest_level: number | null;
  trend: string;
};

const FILTERS = ["ALL", "CRITICAL", "WATCH", "NORMAL"];

export default function MapScreen() {
  const [stations, setStations] = useState<Station[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [selected, setSelected] = useState<Station | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    apiGet<Station[]>("/stations/")
      .then((data) => {
        setStations(data);
        if (data.length > 0) {
          const crit = data.find((s) => s.status === "CRITICAL") || data[0];
          setSelected(crit);
        }
      })
      .catch(() => setStations([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={HyvoraTheme.colors.accent} size="large" />
        <Text style={styles.loadingText}>Initializing GIS Telemetry Map...</Text>
      </View>
    );
  }

  const visible = stations.filter((s) => filter === "ALL" || s.status === filter);
  const initialRegion = visible.length
    ? {
        latitude: visible[0].latitude,
        longitude: visible[0].longitude,
        latitudeDelta: 1.4,
        longitudeDelta: 1.4,
      }
    : { latitude: 23.5, longitude: 88.3, latitudeDelta: 2, longitudeDelta: 2 };

  return (
    <View style={styles.container}>
      {/* Floating Filter Chips Bar */}
      <View style={styles.floatingFilterRow}>
        {FILTERS.map((f) => {
          const isActive = filter === f;
          return (
            <TouchableOpacity
              key={f}
              onPress={() => setFilter(f)}
              style={[
                styles.filterChip,
                isActive && styles.filterChipActive,
                isActive && f === "CRITICAL" && { backgroundColor: HyvoraTheme.colors.critical },
                isActive && f === "WATCH" && { backgroundColor: HyvoraTheme.colors.watch },
                isActive && f === "NORMAL" && { backgroundColor: HyvoraTheme.colors.normal },
              ]}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.filterChipText,
                  isActive && styles.filterChipTextActive,
                ]}
              >
                {f}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Map View */}
      <MapView
        style={styles.map}
        initialRegion={initialRegion}
        onPress={() => setSelected(null)}
      >
        {visible.map((s) => {
          const isSelected = selected?.station_id === s.station_id;
          return (
            <Marker
              key={s.id || s.station_id}
              coordinate={{ latitude: s.latitude, longitude: s.longitude }}
              pinColor={statusColor(s.status)}
              onPress={(e) => {
                e.stopPropagation();
                setSelected(s);
              }}
            />
          );
        })}
      </MapView>

      {/* Selected Station Bottom Preview Card */}
      {selected ? (
        <View style={[styles.bottomCard, HyvoraTheme.shadows.lg]}>
          <View style={styles.bottomCardHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View
                style={[
                  styles.dot,
                  { backgroundColor: statusColor(selected.status) },
                ]}
              />
              <Text style={styles.selectedId}>{selected.station_id}</Text>
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: statusBgColor(selected.status),
                    borderColor: statusBorderColor(selected.status),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    { color: statusColor(selected.status) },
                  ]}
                >
                  {selected.status}
                </Text>
              </View>
            </View>

            <TouchableOpacity onPress={() => setSelected(null)}>
              <Ionicons name="close" size={20} color={HyvoraTheme.colors.textMuted} />
            </TouchableOpacity>
          </View>

          <Text style={styles.selectedLocation}>
            <Ionicons name="location-outline" size={12} color={HyvoraTheme.colors.textSecondary} />{" "}
            {selected.block}, {selected.district}
          </Text>

          <View style={styles.previewMetricsRow}>
            <View style={styles.previewMetric}>
              <Text style={styles.previewLabel}>Water Depth</Text>
              <Text style={styles.previewValue}>
                {selected.latest_level != null ? `${selected.latest_level.toFixed(2)} m` : "—"}
              </Text>
            </View>

            <View style={styles.previewDivider} />

            <View style={styles.previewMetric}>
              <Text style={styles.previewLabel}>90d Trend</Text>
              <Text
                style={[
                  styles.previewValue,
                  {
                    color: selected.trend?.toUpperCase().includes("DECLINING")
                      ? HyvoraTheme.colors.critical
                      : selected.trend?.toUpperCase().includes("RISING")
                      ? HyvoraTheme.colors.normal
                      : HyvoraTheme.colors.textPrimary,
                  },
                ]}
              >
                {selected.trend || "STABLE"}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.openDetailButton}
            onPress={() => router.push(`/station/${selected.station_id}`)}
            activeOpacity={0.8}
          >
            <Text style={styles.openDetailText}>Open Deep Station Telemetry</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HyvoraTheme.colors.background,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HyvoraTheme.colors.background,
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: HyvoraTheme.colors.textSecondary,
    fontWeight: "500",
  },
  map: {
    flex: 1,
  },
  floatingFilterRow: {
    position: "absolute",
    top: 16,
    left: 16,
    right: 16,
    zIndex: 10,
    flexDirection: "row",
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: HyvoraTheme.radius.full,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    ...HyvoraTheme.shadows.sm,
  },
  filterChipActive: {
    backgroundColor: HyvoraTheme.colors.navy,
    borderColor: "transparent",
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: HyvoraTheme.colors.textSecondary,
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  bottomCard: {
    position: "absolute",
    bottom: 20,
    left: 16,
    right: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
  },
  bottomCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  selectedId: {
    fontSize: 16,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: "800",
  },
  selectedLocation: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    marginTop: 4,
  },
  previewMetricsRow: {
    flexDirection: "row",
    backgroundColor: HyvoraTheme.colors.background,
    borderRadius: HyvoraTheme.radius.sm,
    padding: 10,
    marginTop: 12,
  },
  previewMetric: {
    flex: 1,
  },
  previewDivider: {
    width: 1,
    height: 24,
    backgroundColor: HyvoraTheme.colors.border,
    marginHorizontal: 12,
  },
  previewLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: HyvoraTheme.colors.textMuted,
    textTransform: "uppercase",
  },
  previewValue: {
    fontSize: 14,
    fontWeight: "700",
    color: HyvoraTheme.colors.textPrimary,
    marginTop: 2,
  },
  openDetailButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HyvoraTheme.colors.accent,
    borderRadius: HyvoraTheme.radius.md,
    paddingVertical: 12,
    marginTop: 14,
    gap: 8,
  },
  openDetailText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
