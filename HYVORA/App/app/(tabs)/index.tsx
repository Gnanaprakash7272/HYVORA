import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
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

type Summary = {
  total_stations: number;
  active_stations: number;
  critical_stations: number;
  watch_stations: number;
  normal_stations: number;
  data_quality_pct: number;
  average_groundwater_level_m: number | null;
  open_alerts: number;
  note: string;
};

type Alert = {
  id: number;
  station_id: string;
  title: string;
  evidence: string;
  severity: string;
  created_at: string;
};

export default function OverviewScreen() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      setError(null);
      const [s, a] = await Promise.all([
        apiGet<Summary>("/analytics/summary/"),
        apiGet<Alert[]>("/alerts/"),
      ]);
      setSummary(s);
      setAlerts(a.slice(0, 5));
    } catch (e: any) {
      setError(e.message ?? "Failed to load HYVORA data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={HyvoraTheme.colors.accent} size="large" />
        <Text style={styles.loadingText}>Syncing DWLR Telemetry...</Text>
      </View>
    );
  }

  const total = summary?.total_stations || 1;
  const normalPct = Math.round(((summary?.normal_stations || 0) / total) * 100);
  const watchPct = Math.round(((summary?.watch_stations || 0) / total) * 100);
  const criticalPct = Math.round(((summary?.critical_stations || 0) / total) * 100);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
          tintColor={HyvoraTheme.colors.accent}
        />
      }
    >
      {/* Hero Header Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.liveBadge}>
            <View style={styles.pulseDot} />
            <Text style={styles.liveBadgeText}>LIVE DWLR TELEMETRY</Text>
          </View>
          <View style={styles.demoBadge}>
            <Text style={styles.demoBadgeText}>SIMULATED PILOT</Text>
          </View>
        </View>

        <Text style={styles.heroTitle}>Groundwater Intelligence</Text>
        <Text style={styles.heroSubtitle}>
          Real-time telemetry, predictive forecasting & automated decision support.
        </Text>

        {/* Quick Action Shortcuts */}
        <View style={styles.shortcutRow}>
          <TouchableOpacity
            style={styles.shortcutButton}
            onPress={() => router.push("/(tabs)/map")}
          >
            <Ionicons name="map" size={14} color="#FFFFFF" />
            <Text style={styles.shortcutText}>Spatial GIS Map</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.shortcutButton, styles.shortcutButtonAlt]}
            onPress={() => router.push("/(tabs)/decision-support")}
          >
            <Ionicons
              name="shield-checkmark"
              size={14}
              color={HyvoraTheme.colors.navy}
            />
            <Text style={styles.shortcutTextAlt}>Intervention Matrix</Text>
          </TouchableOpacity>
        </View>
      </View>

      {error ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={18} color={HyvoraTheme.colors.critical} />
          <Text style={styles.errorText}>
            {error} — Verify backend server is running.
          </Text>
        </View>
      ) : null}

      {/* KPI 2x2 Grid */}
      {summary && (
        <View style={styles.kpiContainer}>
          <View style={styles.kpiRow}>
            <View style={[styles.kpiCard, HyvoraTheme.shadows.sm]}>
              <View style={styles.kpiHeader}>
                <View style={[styles.kpiIconWrapper, { backgroundColor: "#EFF6FF" }]}>
                  <Ionicons name="water" size={18} color={HyvoraTheme.colors.accent} />
                </View>
                <Text style={styles.kpiLabel}>Total Stations</Text>
              </View>
              <Text style={styles.kpiValue}>{summary.total_stations}</Text>
              <Text style={styles.kpiFooter}>
                <Text style={{ color: HyvoraTheme.colors.normal, fontWeight: "700" }}>
                  {summary.active_stations} active
                </Text>{" "}
                telemetry nodes
              </Text>
            </View>

            <View style={[styles.kpiCard, HyvoraTheme.shadows.sm]}>
              <View style={styles.kpiHeader}>
                <View style={[styles.kpiIconWrapper, { backgroundColor: "#FEF2F2" }]}>
                  <Ionicons name="alert-circle" size={18} color={HyvoraTheme.colors.critical} />
                </View>
                <Text style={styles.kpiLabel}>Critical Stations</Text>
              </View>
              <Text style={[styles.kpiValue, { color: HyvoraTheme.colors.critical }]}>
                {summary.critical_stations}
              </Text>
              <Text style={styles.kpiFooter}>
                {summary.critical_stations > 0 ? "Immediate review needed" : "All optimal"}
              </Text>
            </View>
          </View>

          <View style={styles.kpiRow}>
            <View style={[styles.kpiCard, HyvoraTheme.shadows.sm]}>
              <View style={styles.kpiHeader}>
                <View style={[styles.kpiIconWrapper, { backgroundColor: "#ECFDF5" }]}>
                  <Ionicons name="checkmark-circle" size={18} color={HyvoraTheme.colors.normal} />
                </View>
                <Text style={styles.kpiLabel}>Data Quality</Text>
              </View>
              <Text style={[styles.kpiValue, { color: HyvoraTheme.colors.normal }]}>
                {summary.data_quality_pct}%
              </Text>
              <Text style={styles.kpiFooter}>Validated sensor feed</Text>
            </View>

            <View style={[styles.kpiCard, HyvoraTheme.shadows.sm]}>
              <View style={styles.kpiHeader}>
                <View style={[styles.kpiIconWrapper, { backgroundColor: "#FFFBEB" }]}>
                  <Ionicons name="speedometer" size={18} color={HyvoraTheme.colors.watch} />
                </View>
                <Text style={styles.kpiLabel}>Avg Water Depth</Text>
              </View>
              <Text style={styles.kpiValue}>
                {summary.average_groundwater_level_m
                  ? `${summary.average_groundwater_level_m}m`
                  : "—"}
              </Text>
              <Text style={styles.kpiFooter}>Below Ground Level</Text>
            </View>
          </View>
        </View>
      )}

      {/* Distribution Section */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Aquifer Risk Distribution</Text>
          <Text style={styles.sectionSubtitle}>{summary?.total_stations} stations total</Text>
        </View>

        {/* Visual Multi-Segment Bar */}
        <View style={styles.multiBarContainer}>
          <View style={[styles.barSegment, { flex: normalPct || 1, backgroundColor: HyvoraTheme.colors.normal }]} />
          <View style={[styles.barSegment, { flex: watchPct || 1, backgroundColor: HyvoraTheme.colors.watch }]} />
          <View style={[styles.barSegment, { flex: criticalPct || 1, backgroundColor: HyvoraTheme.colors.critical }]} />
        </View>

        <View style={styles.statusChipsRow}>
          <View style={[styles.statusChipCard, { borderColor: HyvoraTheme.colors.normalBorder }]}>
            <View style={[styles.statusIndicatorDot, { backgroundColor: HyvoraTheme.colors.normal }]} />
            <View>
              <Text style={styles.statusChipLabel}>Normal</Text>
              <Text style={styles.statusChipCount}>{summary?.normal_stations ?? 0} ({normalPct}%)</Text>
            </View>
          </View>

          <View style={[styles.statusChipCard, { borderColor: HyvoraTheme.colors.watchBorder }]}>
            <View style={[styles.statusIndicatorDot, { backgroundColor: HyvoraTheme.colors.watch }]} />
            <View>
              <Text style={styles.statusChipLabel}>Watch</Text>
              <Text style={styles.statusChipCount}>{summary?.watch_stations ?? 0} ({watchPct}%)</Text>
            </View>
          </View>

          <View style={[styles.statusChipCard, { borderColor: HyvoraTheme.colors.criticalBorder }]}>
            <View style={[styles.statusIndicatorDot, { backgroundColor: HyvoraTheme.colors.critical }]} />
            <View>
              <Text style={styles.statusChipLabel}>Critical</Text>
              <Text style={styles.statusChipCount}>{summary?.critical_stations ?? 0} ({criticalPct}%)</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Priority Alerts Section */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Ionicons name="notifications" size={18} color={HyvoraTheme.colors.navy} />
            <Text style={styles.sectionTitle}>Active Telemetry Alerts</Text>
          </View>
          <View style={styles.alertBadgeCount}>
            <Text style={styles.alertBadgeCountText}>{alerts.length} New</Text>
          </View>
        </View>

        {alerts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="checkmark-done-circle-outline" size={32} color={HyvoraTheme.colors.normal} />
            <Text style={styles.emptyText}>All sensor readings within calibrated threshold bounds.</Text>
          </View>
        ) : null}

        {alerts.map((a) => {
          const isHigh = a.severity === "HIGH" || a.severity === "CRITICAL";
          return (
            <TouchableOpacity
              key={a.id}
              style={[styles.alertCard, HyvoraTheme.shadows.sm]}
              onPress={() => router.push(`/station/${a.station_id}`)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.alertLeftStripe,
                  { backgroundColor: isHigh ? HyvoraTheme.colors.critical : HyvoraTheme.colors.watch },
                ]}
              />
              <View style={styles.alertContent}>
                <View style={styles.alertTopLine}>
                  <Text style={styles.alertStationId}>{a.station_id}</Text>
                  <View
                    style={[
                      styles.severityBadge,
                      {
                        backgroundColor: isHigh
                          ? HyvoraTheme.colors.criticalBg
                          : HyvoraTheme.colors.watchBg,
                        borderColor: isHigh
                          ? HyvoraTheme.colors.criticalBorder
                          : HyvoraTheme.colors.watchBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.severityBadgeText,
                        { color: isHigh ? HyvoraTheme.colors.critical : HyvoraTheme.colors.watch },
                      ]}
                    >
                      {a.severity}
                    </Text>
                  </View>
                </View>

                <Text style={styles.alertTitle}>{a.title}</Text>
                <Text style={styles.alertEvidence}>{a.evidence}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Mandatory Prototype Disclaimer Footer */}
      <View style={styles.footerContainer}>
        <Ionicons name="information-circle-outline" size={14} color={HyvoraTheme.colors.textMuted} />
        <Text style={styles.footerText}>
          {summary?.note || "DEMO / SIMULATED DATA — Not official government statistics."}
        </Text>
      </View>
    </ScrollView>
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
  heroCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: HyvoraTheme.colors.navy,
    borderRadius: HyvoraTheme.radius.lg,
    padding: 20,
    ...HyvoraTheme.shadows.md,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: HyvoraTheme.radius.full,
    gap: 6,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#34D399",
  },
  liveBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#E2E8F0",
    letterSpacing: 0.8,
  },
  demoBadge: {
    backgroundColor: "rgba(245, 158, 11, 0.2)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  demoBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#FDE68A",
    letterSpacing: 0.5,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#FFFFFF",
    marginTop: 12,
    letterSpacing: 0.2,
  },
  heroSubtitle: {
    fontSize: 13,
    color: "#94A3B8",
    marginTop: 4,
    lineHeight: 18,
  },
  shortcutRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  shortcutButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HyvoraTheme.colors.accent,
    borderRadius: HyvoraTheme.radius.sm,
    paddingVertical: 10,
    gap: 6,
  },
  shortcutButtonAlt: {
    backgroundColor: "#FFFFFF",
  },
  shortcutText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  shortcutTextAlt: {
    fontSize: 12,
    fontWeight: "700",
    color: HyvoraTheme.colors.navy,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    backgroundColor: HyvoraTheme.colors.criticalBg,
    borderRadius: HyvoraTheme.radius.md,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.criticalBorder,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: HyvoraTheme.colors.critical,
    fontWeight: "500",
  },
  kpiContainer: {
    marginHorizontal: 16,
    marginTop: 16,
    gap: 10,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
  },
  kpiHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  kpiIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  kpiLabel: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    fontWeight: "600",
    flex: 1,
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
    marginTop: 10,
  },
  kpiFooter: {
    fontSize: 11,
    color: HyvoraTheme.colors.textMuted,
    marginTop: 2,
  },
  sectionContainer: {
    marginHorizontal: 16,
    marginTop: 24,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
    letterSpacing: 0.2,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    fontWeight: "500",
  },
  multiBarContainer: {
    height: 8,
    flexDirection: "row",
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: HyvoraTheme.colors.borderLight,
    marginBottom: 12,
  },
  barSegment: {
    height: "100%",
  },
  statusChipsRow: {
    flexDirection: "row",
    gap: 8,
  },
  statusChipCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    padding: 10,
    borderWidth: 1,
    gap: 8,
  },
  statusIndicatorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusChipLabel: {
    fontSize: 11,
    color: HyvoraTheme.colors.textSecondary,
    fontWeight: "500",
  },
  statusChipCount: {
    fontSize: 13,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
    marginTop: 1,
  },
  alertBadgeCount: {
    backgroundColor: HyvoraTheme.colors.navySubtle,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  alertBadgeCountText: {
    fontSize: 11,
    fontWeight: "700",
    color: HyvoraTheme.colors.accent,
  },
  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    padding: 24,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    gap: 8,
  },
  emptyText: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    textAlign: "center",
  },
  alertCard: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    overflow: "hidden",
  },
  alertLeftStripe: {
    width: 4,
  },
  alertContent: {
    flex: 1,
    padding: 14,
  },
  alertTopLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  alertStationId: {
    fontSize: 14,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
  },
  severityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  severityBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: HyvoraTheme.colors.textPrimary,
    marginTop: 6,
  },
  alertEvidence: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    marginTop: 3,
    lineHeight: 16,
  },
  footerContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: 16,
    marginTop: 24,
    padding: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.sm,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
  },
  footerText: {
    flex: 1,
    fontSize: 11,
    color: HyvoraTheme.colors.textSecondary,
    lineHeight: 15,
  },
});
