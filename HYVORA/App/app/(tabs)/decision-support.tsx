import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  HyvoraTheme,
  statusColor,
  statusBgColor,
  statusBorderColor,
  apiGet,
  reportUrl,
} from "@/constants/hyvora";

type DecisionItem = {
  station_id: string;
  district: string;
  block: string;
  priority: string;
  risk_status: string;
  evidence: string[];
  trend: string;
  recharge_status: string;
  recommended_action: string;
  label: string;
};

export default function DecisionSupportScreen() {
  const [items, setItems] = useState<DecisionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();

  const load = useCallback(() => {
    apiGet<{ results: DecisionItem[] }>("/decision-support/")
      .then((r) => setItems(r.results))
      .catch(() => setItems([]))
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={HyvoraTheme.colors.accent} size="large" />
        <Text style={styles.loadingText}>Generating Decision Support Matrix...</Text>
      </View>
    );
  }

  const highCount = items.filter((i) => i.priority === "HIGH").length;
  const mediumCount = items.filter((i) => i.priority === "MEDIUM").length;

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
      {/* Executive Header Banner */}
      <View style={styles.headerCard}>
        <View style={styles.headerTop}>
          <View style={styles.badgeWrapper}>
            <Ionicons name="shield-checkmark" size={14} color="#FFFFFF" />
            <Text style={styles.badgeText}>DECISION SUPPORT ENGINE</Text>
          </View>
        </View>

        <Text style={styles.headerTitle}>Prioritized Interventions</Text>
        <Text style={styles.headerSubtitle}>
          Algorithmic identification of stressed aquifers requiring groundwater extraction controls and artificial recharge.
        </Text>

        <View style={styles.summaryStatsRow}>
          <View style={styles.summaryStat}>
            <Text style={[styles.summaryStatVal, { color: "#FCA5A5" }]}>{highCount}</Text>
            <Text style={styles.summaryStatLabel}>High Priority</Text>
          </View>
          <View style={styles.summaryStatDivider} />
          <View style={styles.summaryStat}>
            <Text style={[styles.summaryStatVal, { color: "#FDE68A" }]}>{mediumCount}</Text>
            <Text style={styles.summaryStatLabel}>Medium Priority</Text>
          </View>
          <View style={styles.summaryStatDivider} />
          <View style={styles.summaryStat}>
            <Text style={[styles.summaryStatVal, { color: "#FFFFFF" }]}>{items.length}</Text>
            <Text style={styles.summaryStatLabel}>Total Stressed</Text>
          </View>
        </View>

        {/* CSV Export Action Button */}
        <TouchableOpacity
          style={styles.exportButton}
          onPress={() =>
            Linking.openURL(reportUrl("/reports/decision-support/?format=csv"))
          }
          activeOpacity={0.8}
        >
          <Ionicons name="download-outline" size={16} color="#FFFFFF" />
          <Text style={styles.exportButtonText}>Export Decision Support Report (CSV)</Text>
        </TouchableOpacity>
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="shield-checkmark-outline" size={36} color={HyvoraTheme.colors.normal} />
          <Text style={styles.emptyTitle}>No Critical Action Items</Text>
          <Text style={styles.emptyText}>All monitored stations are operating within normal water balance thresholds.</Text>
        </View>
      ) : null}

      {/* Priority Intervention Cards */}
      <View style={styles.cardsContainer}>
        {items.map((item) => {
          const isHigh = item.priority === "HIGH";

          return (
            <TouchableOpacity
              key={item.station_id}
              style={[styles.card, HyvoraTheme.shadows.sm]}
              onPress={() => router.push(`/station/${item.station_id}`)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.cardAccentStripe,
                  { backgroundColor: isHigh ? HyvoraTheme.colors.critical : HyvoraTheme.colors.watch },
                ]}
              />

              <View style={styles.cardContent}>
                {/* Station Info & Priority Badge */}
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.stationId}>{item.station_id}</Text>
                    <Text style={styles.locationSubtext}>
                      <Ionicons name="location-outline" size={12} color={HyvoraTheme.colors.textSecondary} />{" "}
                      {item.block}, {item.district}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.priorityBadge,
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
                    <Ionicons
                      name={isHigh ? "alert-circle" : "warning"}
                      size={12}
                      color={isHigh ? HyvoraTheme.colors.critical : HyvoraTheme.colors.watch}
                    />
                    <Text
                      style={[
                        styles.priorityBadgeText,
                        { color: isHigh ? HyvoraTheme.colors.critical : HyvoraTheme.colors.watch },
                      ]}
                    >
                      {item.priority} PRIORITY
                    </Text>
                  </View>
                </View>

                {/* Risk Indicators Row */}
                <View style={styles.riskRow}>
                  <View style={styles.riskBadge}>
                    <Text style={styles.riskLabel}>Status:</Text>
                    <Text style={[styles.riskVal, { color: statusColor(item.risk_status) }]}>
                      {item.risk_status}
                    </Text>
                  </View>

                  <View style={styles.riskBadge}>
                    <Text style={styles.riskLabel}>Trend:</Text>
                    <Text
                      style={[
                        styles.riskVal,
                        {
                          color: item.trend.toUpperCase().includes("DECLINING")
                            ? HyvoraTheme.colors.critical
                            : HyvoraTheme.colors.textPrimary,
                        },
                      ]}
                    >
                      {item.trend}
                    </Text>
                  </View>

                  <View style={styles.riskBadge}>
                    <Text style={styles.riskLabel}>Recharge:</Text>
                    <Text
                      style={[
                        styles.riskVal,
                        {
                          color: item.recharge_status === "POOR"
                            ? HyvoraTheme.colors.critical
                            : HyvoraTheme.colors.textPrimary,
                        },
                      ]}
                    >
                      {item.recharge_status}
                    </Text>
                  </View>
                </View>

                {/* Trigger Evidence */}
                <View style={styles.evidenceContainer}>
                  <Text style={styles.evidenceSectionTitle}>Trigger Evidence</Text>
                  {item.evidence && item.evidence.length > 0 ? (
                    item.evidence.map((e, i) => (
                      <View key={i} style={styles.evidenceBullet}>
                        <Ionicons name="chevron-forward" size={12} color={HyvoraTheme.colors.accent} />
                        <Text style={styles.evidenceText}>{e}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.evidenceText}>Composite risk indicators elevated.</Text>
                  )}
                </View>

                {/* Recommended Intervention Box */}
                <View style={styles.actionBox}>
                  <View style={styles.actionHeader}>
                    <Ionicons name="construct-outline" size={14} color={HyvoraTheme.colors.navy} />
                    <Text style={styles.actionHeaderTitle}>Recommended Policy Action</Text>
                  </View>
                  <Text style={styles.actionBody}>{item.recommended_action}</Text>
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.footerNoteText}>
                    {item.label} · Advisory decision support indicator
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={HyvoraTheme.colors.textMuted} />
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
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
  headerCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: HyvoraTheme.colors.navy,
    borderRadius: HyvoraTheme.radius.lg,
    padding: 20,
    ...HyvoraTheme.shadows.md,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  badgeWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: HyvoraTheme.radius.full,
    gap: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#FFFFFF",
    marginTop: 10,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 4,
    lineHeight: 17,
  },
  summaryStatsRow: {
    flexDirection: "row",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: HyvoraTheme.radius.md,
    padding: 12,
    marginTop: 16,
  },
  summaryStat: {
    flex: 1,
    alignItems: "center",
  },
  summaryStatVal: {
    fontSize: 18,
    fontWeight: "800",
  },
  summaryStatLabel: {
    fontSize: 10,
    color: "#CBD5E1",
    marginTop: 2,
    fontWeight: "500",
  },
  summaryStatDivider: {
    width: 1,
    height: "100%",
    backgroundColor: "rgba(255, 255, 255, 0.15)",
  },
  exportButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HyvoraTheme.colors.accent,
    borderRadius: HyvoraTheme.radius.md,
    paddingVertical: 12,
    marginTop: 16,
    gap: 8,
  },
  exportButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  emptyCard: {
    marginHorizontal: 16,
    marginTop: 24,
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    padding: 32,
    alignItems: "center",
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: HyvoraTheme.colors.navy,
  },
  emptyText: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    textAlign: "center",
  },
  cardsContainer: {
    marginHorizontal: 16,
    marginTop: 16,
    gap: 12,
  },
  card: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    overflow: "hidden",
  },
  cardAccentStripe: {
    width: 5,
  },
  cardContent: {
    flex: 1,
    padding: 16,
  },
  cardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  stationId: {
    fontSize: 16,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
  },
  locationSubtext: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    marginTop: 2,
  },
  priorityBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
  },
  priorityBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  riskRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  riskBadge: {
    flexDirection: "row",
    backgroundColor: HyvoraTheme.colors.background,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  riskLabel: {
    fontSize: 11,
    color: HyvoraTheme.colors.textMuted,
    fontWeight: "500",
  },
  riskVal: {
    fontSize: 11,
    fontWeight: "700",
  },
  evidenceContainer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: HyvoraTheme.colors.borderLight,
  },
  evidenceSectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: HyvoraTheme.colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  evidenceBullet: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  evidenceText: {
    fontSize: 12,
    color: HyvoraTheme.colors.textPrimary,
  },
  actionBox: {
    backgroundColor: "#F0FDF4",
    borderRadius: HyvoraTheme.radius.sm,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#DCFCE7",
  },
  actionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actionHeaderTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#166534",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  actionBody: {
    fontSize: 12,
    color: "#14532D",
    marginTop: 4,
    lineHeight: 16,
    fontWeight: "500",
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: HyvoraTheme.colors.borderLight,
  },
  footerNoteText: {
    fontSize: 10,
    color: HyvoraTheme.colors.textMuted,
  },
});
