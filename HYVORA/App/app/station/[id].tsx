import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
  Linking,
} from "react-native";
import { useLocalSearchParams, Stack } from "expo-router";
import { LineChart } from "react-native-chart-kit";
import { Ionicons } from "@expo/vector-icons";
import {
  HyvoraTheme,
  statusColor,
  statusBgColor,
  statusBorderColor,
  apiGet,
  apiPost,
  reportUrl,
} from "@/constants/hyvora";

const screenWidth = Dimensions.get("window").width;

type Station = {
  station_id: string;
  name?: string;
  district: string;
  block: string;
  status: string;
  latest_level: number | null;
  trend: string;
  aquifer_type?: string;
};

type TrendResp = {
  readings: { timestamp: string; water_level_m: number }[];
  current_level_m: number | null;
  rate_of_change_m_per_reading: number;
  direction: string;
};

type RechargeResp = {
  estimate: {
    rainfall_total_mm: number;
    level_rise_m: number;
    estimated_recharge_mm: number;
    status: string;
  } | null;
};

type ExplainResp = { reasons: string[]; method: string };

type ForecastResp = {
  forecast: { date: string; predicted_level_m: number }[];
  forecast_trend: string;
  metrics: { mae: number; rmse: number } | null;
};

type Anomaly = {
  id: number;
  date: string;
  observed_value: number;
  severity: string;
  description: string;
};

type WhatIfResp = {
  baseline: { month: number; level_m: number }[];
  scenario: { month: number; level_m: number }[];
  difference_at_horizon_m: number;
  assumptions: string[];
};

const chartConfig = {
  backgroundGradientFrom: "#FFFFFF",
  backgroundGradientTo: "#FFFFFF",
  decimalPlaces: 2,
  color: (opacity = 1) => `rgba(37, 99, 235, ${opacity})`,
  labelColor: () => HyvoraTheme.colors.textSecondary,
  propsForDots: { r: "3", strokeWidth: "1", stroke: "#2563EB" },
  propsForBackgroundLines: {
    strokeDasharray: "4",
    stroke: "#E2E8F0",
  },
};

const Stepper = ({
  label,
  value,
  onChange,
  min,
  max,
  step,
  unit = "%",
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  min: number;
  max: number;
  step: number;
  unit?: string;
}) => (
  <View style={styles.stepperContainer}>
    <View>
      <Text style={styles.stepperLabel}>{label}</Text>
      <Text style={styles.stepperValue}>
        {value > 0 && label.includes("Change") ? `+${value}` : value}
        {unit}
      </Text>
    </View>

    <View style={styles.stepperButtons}>
      <TouchableOpacity
        style={styles.stepperBtn}
        onPress={() => onChange(Math.max(min, value - step))}
        activeOpacity={0.7}
      >
        <Ionicons name="remove" size={16} color={HyvoraTheme.colors.navy} />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.stepperBtn}
        onPress={() => onChange(Math.min(max, value + step))}
        activeOpacity={0.7}
      >
        <Ionicons name="add" size={16} color={HyvoraTheme.colors.navy} />
      </TouchableOpacity>
    </View>
  </View>
);

export default function StationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [station, setStation] = useState<Station | null>(null);
  const [trend, setTrend] = useState<TrendResp | null>(null);
  const [recharge, setRecharge] = useState<RechargeResp | null>(null);
  const [explain, setExplain] = useState<ExplainResp | null>(null);
  const [forecast, setForecast] = useState<ForecastResp | null>(null);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [loading, setLoading] = useState(true);

  const [extraction, setExtraction] = useState(20);
  const [rechargeInc, setRechargeInc] = useState(15);
  const [rainfall, setRainfall] = useState(0);
  const [whatIf, setWhatIf] = useState<WhatIfResp | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      apiGet<Station>(`/stations/${id}/`),
      apiGet<TrendResp>(`/stations/${id}/trend/?days=90`),
      apiGet<RechargeResp>(`/stations/${id}/recharge/`),
      apiGet<ExplainResp>(`/stations/${id}/explain/`),
      apiGet<ForecastResp>(`/stations/${id}/forecast/?horizon_days=30`),
      apiGet<Anomaly[]>(`/anomalies/?station_id=${id}`),
    ])
      .then(([s, t, r, e, f, a]) => {
        setStation(s);
        setTrend(t);
        setRecharge(r);
        setExplain(e);
        setForecast(f);
        setAnomalies(a.slice(0, 5));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  const runWhatIf = useCallback(async () => {
    setSimLoading(true);
    try {
      const res = await apiPost<WhatIfResp>("/what-if/", {
        station_id: id,
        extraction_reduction_pct: extraction,
        recharge_increase_pct: rechargeInc,
        rainfall_change_pct: rainfall,
      });
      setWhatIf(res);
    } catch (e) {
      // Gracefully maintain state on failure
    } finally {
      setSimLoading(false);
    }
  }, [id, extraction, rechargeInc, rainfall]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={HyvoraTheme.colors.accent} size="large" />
        <Text style={styles.loadingText}>Fetching Station Analytics...</Text>
      </View>
    );
  }

  // Combine trend (last 12 points) + forecast (next 6 points)
  const trendPts = (trend?.readings ?? []).slice(-12).map((r) => r.water_level_m);
  const forecastPts = (forecast?.forecast ?? []).slice(0, 6).map((f) => f.predicted_level_m);
  const combined = [...trendPts, ...forecastPts];
  const labels = [
    ...trendPts.map((_, i) => (i % 4 === 0 ? "Past" : "")),
    ...forecastPts.map((_, i) => (i === 0 ? "Now" : i === 5 ? "+30d" : "")),
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <Stack.Screen
        options={{
          title: station?.station_id ? `Station ${station.station_id}` : "Station Detail",
        }}
      />

      {/* Hero Header Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.stationTitleWrapper}>
            <Text style={styles.stationIdText}>{station?.station_id}</Text>
            <Text style={styles.locationText}>
              {station?.block}, {station?.district}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: statusBgColor(station?.status ?? ""),
                borderColor: statusBorderColor(station?.status ?? ""),
              },
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                { color: statusColor(station?.status ?? "") },
              ]}
            >
              {station?.status}
            </Text>
          </View>
        </View>

        {/* Quick Hero Metrics */}
        <View style={styles.heroMetricsGrid}>
          <View style={styles.heroMetricBox}>
            <Text style={styles.heroMetricLabel}>CURRENT DEPTH</Text>
            <Text style={styles.heroMetricVal}>
              {trend?.current_level_m ? `${trend.current_level_m.toFixed(2)}m` : "—"}
            </Text>
            <Text style={styles.heroMetricSub}>Below Ground Level</Text>
          </View>

          <View style={styles.heroMetricBox}>
            <Text style={styles.heroMetricLabel}>90D TREND</Text>
            <Text
              style={[
                styles.heroMetricVal,
                {
                  color: trend?.direction === "DECLINING"
                    ? HyvoraTheme.colors.critical
                    : trend?.direction === "RISING"
                    ? HyvoraTheme.colors.normal
                    : HyvoraTheme.colors.navy,
                },
              ]}
            >
              {trend?.direction || "STABLE"}
            </Text>
            <Text style={styles.heroMetricSub}>
              {trend?.rate_of_change_m_per_reading != null
                ? `${(trend.rate_of_change_m_per_reading * 30).toFixed(2)}m/mo`
                : "—"}
            </Text>
          </View>
        </View>
      </View>

      {/* 1. Groundwater Trend & 30-Day Forecast */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="trending-up" size={18} color={HyvoraTheme.colors.navy} />
          <Text style={styles.sectionTitle}>Trend & 30-Day Predictive Forecast</Text>
        </View>

        <View style={[styles.card, HyvoraTheme.shadows.sm]}>
          {combined.length > 1 && (
            <LineChart
              data={{
                labels,
                datasets: [
                  {
                    data: combined,
                    color: (opacity = 1) => `rgba(37, 99, 235, ${opacity})`,
                    strokeWidth: 2.5,
                  },
                ],
              }}
              width={screenWidth - 64}
              height={190}
              chartConfig={chartConfig}
              bezier
              withDots={false}
              style={{ borderRadius: 10, marginVertical: 8 }}
            />
          )}

          <View style={styles.chartLegendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: "#2563EB" }]} />
              <Text style={styles.legendText}>Historical (90d) + Linear Baseline (30d)</Text>
            </View>
          </View>

          {forecast?.metrics && (
            <View style={styles.modelAccuracyPill}>
              <Ionicons name="checkmark-circle-outline" size={14} color={HyvoraTheme.colors.accent} />
              <Text style={styles.modelAccuracyText}>
                In-sample Model Fit: MAE {forecast.metrics.mae}m · RMSE {forecast.metrics.rmse}m
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* 2. Recharge Estimation Card */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="rainy-outline" size={18} color={HyvoraTheme.colors.navy} />
          <Text style={styles.sectionTitle}>Monsoon Recharge Estimation</Text>
        </View>

        {recharge?.estimate ? (
          <View style={[styles.card, HyvoraTheme.shadows.sm]}>
            <View style={styles.rechargeStatsGrid}>
              <View style={styles.rechargeStatBox}>
                <Text style={styles.rechargeStatLabel}>Monsoon Rain</Text>
                <Text style={styles.rechargeStatVal}>
                  {recharge.estimate.rainfall_total_mm}mm
                </Text>
              </View>

              <View style={styles.rechargeStatBox}>
                <Text style={styles.rechargeStatLabel}>Water Rise</Text>
                <Text style={styles.rechargeStatVal}>
                  {recharge.estimate.level_rise_m}m
                </Text>
              </View>

              <View style={styles.rechargeStatBox}>
                <Text style={styles.rechargeStatLabel}>Est. Recharge</Text>
                <Text
                  style={[
                    styles.rechargeStatVal,
                    { color: statusColor(recharge.estimate.status) },
                  ]}
                >
                  {recharge.estimate.estimated_recharge_mm}mm
                </Text>
              </View>
            </View>

            <View style={styles.rechargeFooterRow}>
              <Text style={styles.rechargeStatusLabel}>Response Assessment:</Text>
              <View
                style={[
                  styles.statusPillSmall,
                  {
                    backgroundColor: statusBgColor(recharge.estimate.status),
                    borderColor: statusBorderColor(recharge.estimate.status),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillSmallText,
                    { color: statusColor(recharge.estimate.status) },
                  ]}
                >
                  {recharge.estimate.status} RECHARGE
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Recharge estimate not yet computed for this station.</Text>
          </View>
        )}
      </View>

      {/* 3. Explainability Diagnostic */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="help-buoy-outline" size={18} color={HyvoraTheme.colors.navy} />
          <Text style={styles.sectionTitle}>Why is this station flagged?</Text>
        </View>

        <View style={[styles.card, HyvoraTheme.shadows.sm]}>
          {explain?.reasons && explain.reasons.length > 0 ? (
            explain.reasons.map((r, i) => (
              <View key={i} style={styles.explainRow}>
                <Ionicons name="alert-circle" size={16} color={HyvoraTheme.colors.watch} />
                <Text style={styles.explainText}>{r}</Text>
              </View>
            ))
          ) : (
            <View style={styles.explainRow}>
              <Ionicons name="checkmark-circle" size={16} color={HyvoraTheme.colors.normal} />
              <Text style={styles.explainText}>No anomaly triggers. All metrics operating within normal aquifer bounds.</Text>
            </View>
          )}

          <View style={styles.explainMethodRow}>
            <Text style={styles.explainMethodText}>
              Diagnostic Engine: {explain?.method || "Rule-based hydrogeological bounds"}
            </Text>
          </View>
        </View>
      </View>

      {/* 4. Interactive What-If Scenario Simulator */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="calculator-outline" size={18} color={HyvoraTheme.colors.navy} />
          <Text style={styles.sectionTitle}>What-If Scenario Simulator</Text>
        </View>

        <View style={[styles.card, HyvoraTheme.shadows.sm]}>
          <Text style={styles.simulatorDescription}>
            Simulate the impact of policy interventions on future water table depth.
          </Text>

          <Stepper
            label="Extraction Reduction"
            value={extraction}
            onChange={setExtraction}
            min={0}
            max={50}
            step={5}
          />

          <Stepper
            label="Artificial Recharge Increase"
            value={rechargeInc}
            onChange={setRechargeInc}
            min={0}
            max={50}
            step={5}
          />

          <Stepper
            label="Rainfall Variation"
            value={rainfall}
            onChange={setRainfall}
            min={-30}
            max={30}
            step={5}
          />

          <TouchableOpacity
            style={styles.simButton}
            onPress={runWhatIf}
            disabled={simLoading}
            activeOpacity={0.8}
          >
            {simLoading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="play" size={15} color="#FFFFFF" />
                <Text style={styles.simButtonText}>Run Hydrogeological Simulation</Text>
              </>
            )}
          </TouchableOpacity>

          {whatIf && (
            <View style={styles.simulationResultContainer}>
              <View style={styles.simulationHeaderRow}>
                <Text style={styles.simResultTitle}>12-Month Projection</Text>
                <View
                  style={[
                    styles.simDeltaBadge,
                    {
                      backgroundColor:
                        whatIf.difference_at_horizon_m < 0
                          ? HyvoraTheme.colors.normalBg
                          : HyvoraTheme.colors.watchBg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.simDeltaText,
                      {
                        color:
                          whatIf.difference_at_horizon_m < 0
                            ? HyvoraTheme.colors.normal
                            : HyvoraTheme.colors.watch,
                      },
                    ]}
                  >
                    {whatIf.difference_at_horizon_m < 0 ? "Improvement: " : "Change: "}
                    {Math.abs(whatIf.difference_at_horizon_m)}m
                  </Text>
                </View>
              </View>

              <LineChart
                data={{
                  labels: whatIf.baseline.map((b) => `M${b.month}`),
                  datasets: [
                    {
                      data: whatIf.baseline.map((b) => b.level_m),
                      color: () => "#94A3B8",
                      strokeWidth: 2,
                    },
                    {
                      data: whatIf.scenario.map((s) => s.level_m),
                      color: () => "#2563EB",
                      strokeWidth: 2.5,
                    },
                  ],
                  legend: ["Baseline", "Scenario Intervention"],
                }}
                width={screenWidth - 64}
                height={180}
                chartConfig={{
                  ...chartConfig,
                  color: (opacity = 1) => `rgba(37, 99, 235, ${opacity})`,
                }}
                bezier
                withDots={false}
                style={{ borderRadius: 10, marginVertical: 8 }}
              />

              <View style={styles.assumptionBox}>
                {whatIf.assumptions.map((a, i) => (
                  <Text key={i} style={styles.assumptionText}>
                    • {a}
                  </Text>
                ))}
              </View>
            </View>
          )}
        </View>
      </View>

      {/* 5. Reports Download Module */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="document-text-outline" size={18} color={HyvoraTheme.colors.navy} />
          <Text style={styles.sectionTitle}>Automated Station Reports</Text>
        </View>

        <View style={[styles.card, HyvoraTheme.shadows.sm]}>
          <TouchableOpacity
            style={styles.downloadButton}
            onPress={() =>
              Linking.openURL(reportUrl(`/reports/station/${id}/?format=csv`))
            }
            activeOpacity={0.8}
          >
            <Ionicons name="download" size={16} color="#FFFFFF" />
            <Text style={styles.downloadButtonText}>Download Station Report (CSV)</Text>
          </TouchableOpacity>

          <Text style={styles.reportHintText}>
            Export full multi-section telemetry including 90-day time-series, monsoon recharge metrics, anomaly logs, 30-day forecast, and the last What-If simulation.
          </Text>

          <View style={styles.disclaimerBox}>
            <Ionicons name="shield-outline" size={14} color={HyvoraTheme.colors.textMuted} />
            <Text style={styles.disclaimerBoxText}>
              DEMO / SIMULATED DATA — NOT OFFICIAL GOVERNMENT DATA
            </Text>
          </View>
        </View>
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
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    ...HyvoraTheme.shadows.sm,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  stationTitleWrapper: {
    flex: 1,
  },
  stationIdText: {
    fontSize: 22,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
  },
  locationText: {
    fontSize: 13,
    color: HyvoraTheme.colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  heroMetricsGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  heroMetricBox: {
    flex: 1,
    backgroundColor: HyvoraTheme.colors.background,
    borderRadius: HyvoraTheme.radius.sm,
    padding: 12,
  },
  heroMetricLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: HyvoraTheme.colors.textMuted,
    letterSpacing: 0.5,
  },
  heroMetricVal: {
    fontSize: 18,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
    marginTop: 4,
  },
  heroMetricSub: {
    fontSize: 10,
    color: HyvoraTheme.colors.textSecondary,
    marginTop: 2,
  },
  section: {
    marginHorizontal: 16,
    marginTop: 20,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
  },
  chartLegendRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 4,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    color: HyvoraTheme.colors.textSecondary,
    fontWeight: "500",
  },
  modelAccuracyPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HyvoraTheme.colors.accentSubtle,
    borderRadius: HyvoraTheme.radius.sm,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginTop: 12,
    gap: 6,
  },
  modelAccuracyText: {
    fontSize: 11,
    fontWeight: "600",
    color: HyvoraTheme.colors.accent,
  },
  rechargeStatsGrid: {
    flexDirection: "row",
    backgroundColor: HyvoraTheme.colors.background,
    borderRadius: HyvoraTheme.radius.sm,
    padding: 12,
  },
  rechargeStatBox: {
    flex: 1,
    alignItems: "center",
  },
  rechargeStatLabel: {
    fontSize: 11,
    color: HyvoraTheme.colors.textMuted,
    fontWeight: "500",
  },
  rechargeStatVal: {
    fontSize: 15,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
    marginTop: 4,
  },
  rechargeFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: HyvoraTheme.colors.borderLight,
  },
  rechargeStatusLabel: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    fontWeight: "600",
  },
  statusPillSmall: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusPillSmallText: {
    fontSize: 10,
    fontWeight: "800",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: HyvoraTheme.radius.md,
    padding: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
  },
  emptyText: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
  },
  explainRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 8,
  },
  explainText: {
    flex: 1,
    fontSize: 13,
    color: HyvoraTheme.colors.textPrimary,
    lineHeight: 18,
  },
  explainMethodRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: HyvoraTheme.colors.borderLight,
  },
  explainMethodText: {
    fontSize: 11,
    color: HyvoraTheme.colors.textMuted,
  },
  simulatorDescription: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    marginBottom: 14,
    lineHeight: 16,
  },
  stepperContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: HyvoraTheme.colors.background,
    borderRadius: HyvoraTheme.radius.sm,
    padding: 10,
    marginBottom: 8,
  },
  stepperLabel: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    fontWeight: "500",
  },
  stepperValue: {
    fontSize: 14,
    fontWeight: "800",
    color: HyvoraTheme.colors.navy,
    marginTop: 2,
  },
  stepperButtons: {
    flexDirection: "row",
    gap: 6,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: HyvoraTheme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  simButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HyvoraTheme.colors.navy,
    borderRadius: HyvoraTheme.radius.md,
    paddingVertical: 12,
    marginTop: 10,
    gap: 8,
  },
  simButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  simulationResultContainer: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: HyvoraTheme.colors.borderLight,
  },
  simulationHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  simResultTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: HyvoraTheme.colors.navy,
  },
  simDeltaBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  simDeltaText: {
    fontSize: 11,
    fontWeight: "800",
  },
  assumptionBox: {
    backgroundColor: HyvoraTheme.colors.background,
    borderRadius: HyvoraTheme.radius.sm,
    padding: 10,
    marginTop: 8,
  },
  assumptionText: {
    fontSize: 11,
    color: HyvoraTheme.colors.textSecondary,
    lineHeight: 16,
  },
  downloadButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HyvoraTheme.colors.accent,
    borderRadius: HyvoraTheme.radius.md,
    paddingVertical: 13,
    gap: 8,
  },
  downloadButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  reportHintText: {
    fontSize: 12,
    color: HyvoraTheme.colors.textSecondary,
    lineHeight: 16,
    marginTop: 10,
  },
  disclaimerBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HyvoraTheme.colors.background,
    borderRadius: HyvoraTheme.radius.sm,
    padding: 8,
    marginTop: 12,
    gap: 6,
  },
  disclaimerBoxText: {
    fontSize: 10,
    color: HyvoraTheme.colors.textMuted,
    fontWeight: "700",
  },
});
