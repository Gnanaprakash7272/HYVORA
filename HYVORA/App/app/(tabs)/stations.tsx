import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  HyvoraTheme,
  statusColor,
  statusBgColor,
  statusBorderColor,
  apiGet,
} from "@/constants/hyvora";

type Station = {
  id: number;
  station_id: string;
  name: string;
  district: string;
  block: string;
  status: string;
  latest_level: number | null;
  trend: string;
  aquifer_type?: string;
};

const FILTERS = ["ALL", "CRITICAL", "WATCH", "NORMAL"];

export default function StationsScreen() {
  const [stations, setStations] = useState<Station[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    apiGet<Station[]>("/stations/")
      .then(setStations)
      .catch(() => setStations([]))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    return {
      ALL: stations.length,
      CRITICAL: stations.filter((s) => s.status === "CRITICAL").length,
      WATCH: stations.filter((s) => s.status === "WATCH").length,
      NORMAL: stations.filter((s) => s.status === "NORMAL").length,
    };
  }, [stations]);

  const filtered = useMemo(() => {
    return stations.filter((s) => {
      const matchesFilter = filter === "ALL" || s.status === filter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        s.station_id.toLowerCase().includes(q) ||
        s.district.toLowerCase().includes(q) ||
        s.block.toLowerCase().includes(q) ||
        (s.name && s.name.toLowerCase().includes(q));
      return matchesFilter && matchesQuery;
    });
  }, [stations, query, filter]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={HyvoraTheme.colors.accent} size="large" />
        <Text style={styles.loadingText}>Loading Monitoring Stations...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Search Input Bar */}
      <View style={styles.searchWrapper}>
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={18} color={HyvoraTheme.colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by ID, District, or Block..."
            placeholderTextColor={HyvoraTheme.colors.textMuted}
            value={query}
            onChangeText={setQuery}
            clearButtonMode="while-editing"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery("")}>
              <Ionicons name="close-circle" size={18} color={HyvoraTheme.colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filter Chips Bar */}
      <View style={styles.filterRow}>
        {FILTERS.map((f) => {
          const isActive = filter === f;
          const count = counts[f as keyof typeof counts] || 0;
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
                {f} ({count})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Stations List */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id || item.station_id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const isDeclining = item.trend?.toUpperCase().includes("DECLINING");
          const isRising = item.trend?.toUpperCase().includes("RISING");

          return (
            <TouchableOpacity
              style={[styles.stationCard, HyvoraTheme.shadows.sm]}
              onPress={() => router.push(`/station/${item.station_id}`)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.cardLeftIndicator,
                  { backgroundColor: statusColor(item.status) },
                ]}
              />

              <View style={styles.cardMain}>
                <View style={styles.cardHeaderRow}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={styles.stationId}>{item.station_id}</Text>
                    <View
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor: statusBgColor(item.status),
                          borderColor: statusBorderColor(item.status),
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: statusColor(item.status) },
                        ]}
                      >
                        {item.status}
                      </Text>
                    </View>
                  </View>

                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={HyvoraTheme.colors.textMuted}
                  />
                </View>

                <Text style={styles.locationText}>
                  <Ionicons name="location-outline" size={12} color={HyvoraTheme.colors.textSecondary} />{" "}
                  {item.block}, {item.district}
                </Text>

                <View style={styles.metricsRow}>
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>Water Depth</Text>
                    <Text style={styles.metricValue}>
                      {item.latest_level != null ? `${item.latest_level.toFixed(2)} m` : "—"}
                    </Text>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>90d Trend</Text>
                    <View style={styles.trendRow}>
                      <Ionicons
                        name={isDeclining ? "arrow-down" : isRising ? "arrow-up" : "remove"}
                        size={14}
                        color={isDeclining ? HyvoraTheme.colors.critical : isRising ? HyvoraTheme.colors.normal : HyvoraTheme.colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.trendText,
                          {
                            color: isDeclining
                              ? HyvoraTheme.colors.critical
                              : isRising
                              ? HyvoraTheme.colors.normal
                              : HyvoraTheme.colors.textSecondary,
                          },
                        ]}
                      >
                        {item.trend || "STABLE"}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="search-outline" size={36} color={HyvoraTheme.colors.textMuted} />
            <Text style={styles.emptyTitle}>No Stations Found</Text>
            <Text style={styles.emptySubtitle}>Try adjusting your search query or status filter.</Text>
          </View>
        }
      />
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
  searchWrapper: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: HyvoraTheme.colors.textPrimary,
  },
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: HyvoraTheme.radius.full,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
  },
  filterChipActive: {
    backgroundColor: HyvoraTheme.colors.navy,
    borderColor: "transparent",
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: HyvoraTheme.colors.textSecondary,
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  stationCard: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    overflow: "hidden",
  },
  cardLeftIndicator: {
    width: 5,
  },
  cardMain: {
    flex: 1,
    padding: 14,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stationId: {
    fontSize: 15,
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
    letterSpacing: 0.3,
  },
  locationText: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    marginTop: 4,
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: HyvoraTheme.colors.background,
    borderRadius: HyvoraTheme.radius.sm,
    padding: 10,
    marginTop: 10,
  },
  metricItem: {
    flex: 1,
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: HyvoraTheme.colors.border,
    marginHorizontal: 12,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: HyvoraTheme.colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: "700",
    color: HyvoraTheme.colors.textPrimary,
    marginTop: 2,
  },
  trendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  trendText: {
    fontSize: 12,
    fontWeight: "700",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    padding: 32,
    marginTop: 20,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: HyvoraTheme.colors.navy,
  },
  emptySubtitle: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    textAlign: "center",
  },
});
