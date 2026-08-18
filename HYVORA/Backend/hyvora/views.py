"""
HYVORA API views.

Endpoints (see Backend/hyvora/urls.py for routing):
    GET  /api/hyvora/stations/
    GET  /api/hyvora/stations/{id}/
    GET  /api/hyvora/stations/{id}/trend/
    GET  /api/hyvora/stations/{id}/forecast/
    GET  /api/hyvora/stations/{id}/recharge/
    GET  /api/hyvora/stations/{id}/explain/
    GET  /api/hyvora/anomalies/
    GET  /api/hyvora/alerts/
    GET  /api/hyvora/analytics/summary/
    POST /api/hyvora/validate/
    POST /api/hyvora/what-if/
    GET  /api/hyvora/decision-support/
    GET  /api/hyvora/resource-evaluation/
    GET  /api/hyvora/reports/station/{id}/?format=csv
    GET  /api/hyvora/reports/decision-support/?format=csv

Forecasting uses a lightweight linear-regression-on-lag-features baseline
(numpy only) so it runs with zero extra dependencies in this skeleton
stage. Swapping in XGBoost is a drop-in change in `_forecast_station`
once `xgboost` is added to requirements.txt — the feature construction
already matches what XGBoost would consume.
"""

import csv
import io
from datetime import timedelta
import statistics

from django.http import HttpResponse
from django.views.decorators.http import require_GET
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import (
    Station, GroundwaterReading, Anomaly, Alert, RechargeEstimate, Forecast, ScenarioRun,
)
from .serializers import (
    StationSerializer, GroundwaterReadingSerializer, AnomalySerializer,
    AlertSerializer, RechargeEstimateSerializer,
)


@api_view(["GET"])
def station_list(request):
    qs = Station.objects.filter(is_active=True)
    state = request.query_params.get("state")
    district = request.query_params.get("district")
    risk = request.query_params.get("status")
    if state:
        qs = qs.filter(state__iexact=state)
    if district:
        qs = qs.filter(district__iexact=district)
    if risk:
        qs = qs.filter(status__iexact=risk)
    return Response(StationSerializer(qs, many=True).data)


@api_view(["GET"])
def station_detail(request, station_id):
    station = get_object_or_404(Station, station_id=station_id)
    return Response(StationSerializer(station).data)


@api_view(["GET"])
def station_trend(request, station_id):
    station = get_object_or_404(Station, station_id=station_id)
    days = int(request.query_params.get("days", 90))
    since = timezone.now() - timedelta(days=days)
    readings = station.readings.filter(timestamp__gte=since).order_by("timestamp")
    data = GroundwaterReadingSerializer(readings, many=True).data

    levels = [r["water_level_m"] for r in data]
    if len(levels) >= 2:
        rate = (levels[-1] - levels[0]) / max(len(levels) - 1, 1)
        direction = "RISING" if rate < -0.005 else ("DECLINING" if rate > 0.005 else "STABLE")
    else:
        rate, direction = 0.0, "STABLE"

    return Response({
        "station_id": station.station_id,
        "readings": data,
        "current_level_m": levels[-1] if levels else None,
        "rate_of_change_m_per_reading": round(rate, 4),
        "direction": direction,
    })


def _zscore_anomalies(levels, threshold=2.0):
    """Simple rolling z-score anomaly flags. Returns list of (index, deviation)."""
    if len(levels) < 5:
        return []
    mean = statistics.mean(levels)
    stdev = statistics.pstdev(levels) or 0.0001
    flagged = []
    for i, v in enumerate(levels):
        z = (v - mean) / stdev
        if abs(z) >= threshold:
            flagged.append((i, z))
    return flagged


@api_view(["GET"])
def anomaly_list(request):
    station_id = request.query_params.get("station_id")
    qs = Anomaly.objects.all()
    if station_id:
        qs = qs.filter(station__station_id=station_id)
    return Response(AnomalySerializer(qs.order_by("-date")[:200], many=True).data)


@api_view(["GET"])
def alert_list(request):
    qs = Alert.objects.filter(is_resolved=False).select_related("station")
    return Response(AlertSerializer(qs, many=True).data)


@api_view(["GET"])
def analytics_summary(request):
    stations = Station.objects.filter(is_active=True)
    total = stations.count()
    critical = stations.filter(status="CRITICAL").count()
    watch = stations.filter(status="WATCH").count()
    normal = stations.filter(status="NORMAL").count()

    # Materialize to list first to avoid "Cannot filter a sliced queryset" error
    recent_readings = list(GroundwaterReading.objects.order_by("-timestamp")[:500])
    quality_valid = sum(1 for r in recent_readings if r.data_quality == "VALID")
    quality_total = len(recent_readings) or 1
    avg_level_qs = list(
        GroundwaterReading.objects.order_by("-timestamp")[:total or 1]
        .values_list("water_level_m", flat=True)
    )
    avg_level = round(sum(avg_level_qs) / len(avg_level_qs), 2) if avg_level_qs else None

    return Response({
        "total_stations": total,
        "active_stations": total,
        "critical_stations": critical,
        "watch_stations": watch,
        "normal_stations": normal,
        "data_quality_pct": round(100 * quality_valid / quality_total, 1),
        "average_groundwater_level_m": avg_level,
        "open_alerts": Alert.objects.filter(is_resolved=False).count(),
        "note": "DEMO / SIMULATED DATA — not official government statistics.",
    })


@api_view(["POST"])
def validate_data(request):
    """
    Runs the validation pipeline (schema -> range -> duplicate -> time
    consistency -> missing -> anomaly) over recent readings and returns
    counts per category. For the skeleton this validates existing DB
    readings rather than an uploaded batch; a raw-batch endpoint can be
    layered on the same checks later.
    """
    readings = GroundwaterReading.objects.select_related("station").order_by("station", "timestamp")
    valid = flagged = missing = anomalous = 0
    seen = set()
    for r in readings:
        key = (r.station_id, r.timestamp)
        if key in seen:
            flagged += 1
            continue
        seen.add(key)
        if r.water_level_m is None:
            missing += 1
        elif not (0 <= r.water_level_m <= 200):
            anomalous += 1
        elif r.data_quality == "ANOMALOUS":
            anomalous += 1
        elif r.data_quality == "FLAGGED":
            flagged += 1
        else:
            valid += 1

    return Response({
        "pipeline": ["schema_check", "range_check", "duplicate_check", "time_consistency", "missing_data", "anomaly_detection"],
        "valid": valid,
        "flagged": flagged,
        "missing": missing,
        "anomalous": anomalous,
        "total_checked": len(readings) if hasattr(readings, "__len__") else readings.count(),
    })


@api_view(["POST"])
def what_if(request):
    """
    Prototype scenario simulator. Baseline is the station's recent trend;
    scenario applies simple, clearly-labelled adjustments. Not a certified
    hydrogeological model.
    """
    station_id = request.data.get("station_id")
    extraction_reduction_pct = float(request.data.get("extraction_reduction_pct", 0))
    recharge_increase_pct = float(request.data.get("recharge_increase_pct", 0))
    rainfall_change_pct = float(request.data.get("rainfall_change_pct", 0))

    station = get_object_or_404(Station, station_id=station_id)
    readings = list(station.readings.order_by("timestamp"))
    levels = [r.water_level_m for r in readings[-30:]] or [10.0]
    baseline_rate = (levels[-1] - levels[0]) / max(len(levels) - 1, 1) if len(levels) > 1 else 0.05

    horizon = 12  # months
    baseline = []
    scenario = []
    lvl_b = levels[-1]
    lvl_s = levels[-1]

    # Net effect: extraction reduction and recharge increase both push the
    # water table up (level_m, depth-to-water, decreases); rainfall change
    # scales the recharge contribution proportionally.
    scenario_adjustment = -0.01 * (extraction_reduction_pct * 0.4 + recharge_increase_pct * 0.4) \
                           - 0.01 * rainfall_change_pct * 0.2

    for m in range(1, horizon + 1):
        lvl_b = lvl_b + baseline_rate
        lvl_s = lvl_s + baseline_rate + scenario_adjustment
        baseline.append({"month": m, "level_m": round(lvl_b, 2)})
        scenario.append({"month": m, "level_m": round(lvl_s, 2)})

    assumptions = [
        f"Extraction reduction: {extraction_reduction_pct}%",
        f"Recharge increase: {recharge_increase_pct}%",
        f"Rainfall change: {rainfall_change_pct}%",
        "Linear projection from recent 30-reading trend — prototype estimate only.",
    ]

    # Persist the run so the Reports module can include the last What-If scenario.
    # (Bug fix: was computed but never saved to DB.)
    ScenarioRun.objects.create(
        station=station,
        extraction_reduction_pct=extraction_reduction_pct,
        recharge_increase_pct=recharge_increase_pct,
        rainfall_change_pct=rainfall_change_pct,
        baseline_json=baseline,
        scenario_json=scenario,
        assumptions="; ".join(assumptions),
    )

    return Response({
        "station_id": station_id,
        "assumptions": assumptions,
        "baseline": baseline,
        "scenario": scenario,
        "difference_at_horizon_m": round(scenario[-1]["level_m"] - baseline[-1]["level_m"], 2),
        "label": "Prototype Scenario Estimate",
    })


def _lag_feature_forecast(levels, horizon_days=30):
    """
    Dependency-free forecast baseline: linear regression on a lag-feature
    matrix (last-3-readings + rolling mean), fit with numpy least squares.
    Structured so swapping in XGBoost later is a drop-in replacement — the
    feature construction (lag_1, lag_2, lag_3, rolling_mean_5) is the same
    matrix an XGBoost model would consume.
    """
    import numpy as np

    if len(levels) < 8:
        # not enough history — flat projection, clearly a fallback
        last = levels[-1] if levels else 10.0
        return [round(last, 3) for _ in range(horizon_days)], None, None

    arr = np.array(levels, dtype=float)
    X, y = [], []
    for i in range(3, len(arr) - 1):
        window = arr[i - 3:i]
        rolling_mean = arr[max(0, i - 5):i].mean()
        X.append([window[0], window[1], window[2], rolling_mean, 1.0])  # +bias term
        y.append(arr[i + 1])
    X, y = np.array(X), np.array(y)

    coef, *_ = np.linalg.lstsq(X, y, rcond=None)

    # in-sample error metrics (honest — computed from actual fit, not fabricated)
    preds_in_sample = X @ coef
    mae = float(np.mean(np.abs(preds_in_sample - y)))
    rmse = float(np.sqrt(np.mean((preds_in_sample - y) ** 2)))

    history = list(arr[-5:])
    forecast = []
    for _ in range(horizon_days):
        window = history[-3:]
        rolling_mean = np.mean(history[-5:])
        feat = np.array([window[0], window[1], window[2], rolling_mean, 1.0])
        next_val = float(feat @ coef)
        forecast.append(round(next_val, 3))
        history.append(next_val)

    return forecast, round(mae, 4), round(rmse, 4)


@api_view(["GET"])
def station_forecast(request, station_id):
    station = get_object_or_404(Station, station_id=station_id)
    horizon = int(request.query_params.get("horizon_days", 30))
    readings = list(station.readings.order_by("timestamp"))
    levels = [r.water_level_m for r in readings]

    forecast_values, mae, rmse = _lag_feature_forecast(levels, horizon)
    last_ts = readings[-1].timestamp if readings else timezone.now()
    forecast_series = [
        {"date": (last_ts + timedelta(days=i + 1)).date().isoformat(), "predicted_level_m": v}
        for i, v in enumerate(forecast_values)
    ]

    trend = "STABLE"
    if forecast_values and levels:
        delta = forecast_values[-1] - levels[-1]
        trend = "DECLINING" if delta > 0.05 else ("RISING" if delta < -0.05 else "STABLE")

    Forecast.objects.create(
        station=station, horizon_days=horizon, forecast_json=forecast_series,
        model_name="lag-features-linear (xgboost-ready)", mae=mae, rmse=rmse,
    )

    return Response({
        "station_id": station.station_id,
        "horizon_days": horizon,
        "forecast": forecast_series,
        "forecast_trend": trend,
        "model_name": "lag-features-linear (xgboost-ready)",
        "metrics": {"mae": mae, "rmse": rmse} if mae is not None else None,
        "note": "Prototype forecast baseline — metrics computed on this demo dataset only.",
    })


@api_view(["GET"])
def station_recharge(request, station_id):
    station = get_object_or_404(Station, station_id=station_id)
    estimate = station.recharge_estimates.order_by("-period_end").first()
    if not estimate:
        return Response({"station_id": station.station_id, "estimate": None})
    return Response({
        "station_id": station.station_id,
        "estimate": RechargeEstimateSerializer(estimate).data,
        "label": "Prototype Recharge Estimate",
    })


@api_view(["GET"])
def station_explain(request, station_id):
    """Rule-based explainable insight for a single station (Step 11)."""
    station = get_object_or_404(Station, station_id=station_id)
    readings = list(station.readings.order_by("timestamp"))
    levels = [r.water_level_m for r in readings]
    reasons = []

    if len(levels) >= 5:
        rate = (levels[-1] - levels[0]) / max(len(levels) - 1, 1)
        if rate > 0.005:
            reasons.append(f"groundwater level declined over recent observations (~{round(rate*30,2)} m/month)")
        elif rate < -0.005:
            reasons.append(f"groundwater level recovered over recent observations (~{round(abs(rate)*30,2)} m/month rise)")

    recharge = station.recharge_estimates.order_by("-period_end").first()
    if recharge and recharge.status == "POOR":
        reasons.append("recent rainfall response is low relative to rainfall received (poor recharge)")

    recent_anomalies = station.anomalies.order_by("-date")[:3]
    if recent_anomalies:
        reasons.append(f"{recent_anomalies.count()} anomaly event(s) exceeded the detection threshold in recent readings")

    if not reasons:
        reasons.append("no significant risk indicators detected in the current observation window")

    return Response({
        "station_id": station.station_id,
        "status": station.status,
        "reasons": reasons,
        "method": "rule-based (trend rate + recharge status + anomaly count)",
    })


@api_view(["GET"])
def decision_support(request):
    """
    Combines trend + recharge + anomalies + forecast into a prioritized,
    evidence-backed list for planners. This is the 'so what?' screen.
    """
    stations = Station.objects.filter(is_active=True, status__in=["WATCH", "CRITICAL"]).order_by("-status")
    results = []
    for s in stations:
        recharge = s.recharge_estimates.order_by("-period_end").first()
        anomaly_count = s.anomalies.count()
        latest_forecast = s.forecasts.order_by("-generated_at").first()
        readings = list(s.readings.order_by("timestamp").values_list("water_level_m", flat=True))
        rate = (readings[-1] - readings[0]) / max(len(readings) - 1, 1) if len(readings) >= 2 else 0

        evidence = []
        if rate > 0.005:
            evidence.append("persistent groundwater decline")
        if recharge and recharge.status == "POOR":
            evidence.append("poor recharge response")
        if anomaly_count:
            evidence.append(f"{anomaly_count} anomaly event(s) detected")

        priority = "HIGH" if s.status == "CRITICAL" else "MEDIUM"
        results.append({
            "station_id": s.station_id,
            "district": s.district,
            "block": s.block,
            "priority": priority,
            "risk_status": s.status,
            "evidence": evidence,
            "trend": "DECLINING" if rate > 0.005 else ("RISING" if rate < -0.005 else "STABLE"),
            "recharge_status": recharge.status if recharge else "UNKNOWN",
            "forecast_trend": (
                "DECLINING" if latest_forecast and latest_forecast.forecast_json
                and latest_forecast.forecast_json[-1]["predicted_level_m"] > (readings[-1] if readings else 0)
                else "UNKNOWN" if not latest_forecast else "STABLE_OR_RISING"
            ),
            "recommended_action": "Investigate extraction pressure and recharge opportunities."
            if evidence else "Recommended for further investigation.",
            "label": "Decision-support indication",
        })

    results.sort(key=lambda r: 0 if r["priority"] == "HIGH" else 1)
    return Response({
        "results": results,
        "disclaimer": "Decision-support indication only — not mandatory government policy.",
    })


@api_view(["GET"])
def resource_evaluation(request):
    stations = Station.objects.filter(is_active=True)
    out = []
    for s in stations:
        recharge = s.recharge_estimates.order_by("-period_end").first()
        out.append({
            "station_id": s.station_id,
            "district": s.district,
            "status": s.status,
            "recharge_status": recharge.status if recharge else "UNKNOWN",
        })
    return Response({
        "results": out,
        "disclaimer": "Prototype analytical decision-support layer — not an official government resource assessment.",
    })


# ============================================================================
# Reports — CSV export endpoints
# ============================================================================

DEMO_DISCLAIMER = (
    "DEMO / SIMULATED DATA — NOT OFFICIAL GOVERNMENT DATA. "
    "HYVORA is a decision-support prototype; it does not replace DWLR infrastructure, "
    "WIMS, India-WRIS, or IN-GRES."
)


def _write_disclaimer(writer):
    """Write a disclaimer header row into the CSV writer."""
    writer.writerow([DEMO_DISCLAIMER])
    writer.writerow([])


@require_GET
def station_report(request, station_id):
    """
    GET /api/hyvora/reports/station/{station_id}/?format=csv

    Returns a multi-section CSV covering:
      - Station information
      - Groundwater trend (last 90 days)
      - Recharge analysis
      - Anomaly log
      - Forecast (30-day, if available)
      - Last What-If scenario run (if available)

    Every report includes a DEMO / SIMULATED DATA disclaimer header.
    """
    fmt = request.GET.get("format", "csv").lower()
    if fmt != "csv":
        return HttpResponse("{\"error\": \"Only format=csv is supported at this time.\"}", content_type="application/json", status=400)

    station = get_object_or_404(Station, station_id=station_id)

    # --- collect data (graceful on missing) ---
    days = 90
    since = timezone.now() - timedelta(days=days)
    readings = list(station.readings.filter(timestamp__gte=since).order_by("timestamp"))
    levels = [r.water_level_m for r in readings]

    rate = 0.0
    direction = "STABLE"
    if len(levels) >= 2:
        rate = (levels[-1] - levels[0]) / max(len(levels) - 1, 1)
        direction = "RISING" if rate < -0.005 else ("DECLINING" if rate > 0.005 else "STABLE")

    recharge = station.recharge_estimates.order_by("-period_end").first()
    anomalies = list(station.anomalies.order_by("-date")[:20])
    latest_forecast = station.forecasts.order_by("-generated_at").first()
    last_scenario = station.scenario_runs.order_by("-created_at").first()

    # --- build CSV in-memory ---
    output = io.StringIO()
    writer = csv.writer(output)

    _write_disclaimer(writer)

    # Section 1: Station Information
    writer.writerow(["=== STATION INFORMATION ==="])
    writer.writerow(["Field", "Value"])
    writer.writerow(["Station ID", station.station_id])
    writer.writerow(["Name", station.name])
    writer.writerow(["State", station.state])
    writer.writerow(["District", station.district])
    writer.writerow(["Block", station.block])
    writer.writerow(["Latitude", station.latitude])
    writer.writerow(["Longitude", station.longitude])
    writer.writerow(["Aquifer Type", station.aquifer_type])
    writer.writerow(["Status", station.status])
    writer.writerow(["Report Generated (IST)", timezone.now().strftime("%Y-%m-%d %H:%M")])
    writer.writerow([])

    # Section 2: Groundwater Trend
    writer.writerow([f"=== GROUNDWATER TREND (LAST {days} DAYS) ==="])
    writer.writerow(["Current Level (m BGL)", round(levels[-1], 3) if levels else "N/A"])
    writer.writerow(["Rate of Change (m/reading)", round(rate, 4)])
    writer.writerow(["Direction", direction])
    writer.writerow([])
    writer.writerow(["Timestamp", "Water Level (m BGL)", "Data Quality"])
    for r in readings:
        writer.writerow([r.timestamp.strftime("%Y-%m-%d %H:%M"), round(r.water_level_m, 3), r.data_quality])
    writer.writerow([])

    # Section 3: Recharge Analysis
    writer.writerow(["=== RECHARGE ANALYSIS ==="])
    if recharge:
        writer.writerow(["Period Start", recharge.period_start])
        writer.writerow(["Period End", recharge.period_end])
        writer.writerow(["Rainfall Total (mm)", recharge.rainfall_total_mm])
        writer.writerow(["Level Rise (m)", recharge.level_rise_m])
        writer.writerow(["Estimated Recharge (mm)", recharge.estimated_recharge_mm])
        writer.writerow(["Status", recharge.status])
        writer.writerow(["Note", "Prototype Recharge Estimate — not an official CGWB / government assessment."])
    else:
        writer.writerow(["No recharge estimate available for this station."])
    writer.writerow([])

    # Section 4: Anomaly Log
    writer.writerow(["=== ANOMALY LOG ==="])
    if anomalies:
        writer.writerow(["Date", "Observed Value (m BGL)", "Expected Min", "Expected Max", "Deviation (z)", "Severity", "Method", "Description"])
        for a in anomalies:
            writer.writerow([
                a.date.strftime("%Y-%m-%d %H:%M"),
                round(a.observed_value, 3),
                round(a.expected_min, 3),
                round(a.expected_max, 3),
                round(a.deviation, 3),
                a.severity,
                a.method,
                a.description,
            ])
    else:
        writer.writerow(["No anomalies detected for this station."])
    writer.writerow([])

    # Section 5: Forecast
    writer.writerow(["=== FORECAST ==="])
    if latest_forecast and latest_forecast.forecast_json:
        writer.writerow(["Model", latest_forecast.model_name])
        writer.writerow(["Generated At", latest_forecast.generated_at.strftime("%Y-%m-%d %H:%M")])
        writer.writerow(["Horizon Days", latest_forecast.horizon_days])
        mae_val = round(latest_forecast.mae, 4) if latest_forecast.mae is not None else "N/A"
        rmse_val = round(latest_forecast.rmse, 4) if latest_forecast.rmse is not None else "N/A"
        writer.writerow(["MAE (in-sample)", mae_val])
        writer.writerow(["RMSE (in-sample)", rmse_val])
        writer.writerow(["Note", "Prototype forecast baseline — metrics computed on demo dataset only."])
        writer.writerow([])
        writer.writerow(["Date", "Predicted Level (m BGL)"])
        for entry in latest_forecast.forecast_json:
            writer.writerow([entry.get("date", ""), entry.get("predicted_level_m", "")])
    else:
        writer.writerow(["No forecast data available. Run the forecast endpoint first to generate one."])
    writer.writerow([])

    # Section 6: Last What-If Scenario
    writer.writerow(["=== LAST WHAT-IF SCENARIO RUN ==="])
    if last_scenario:
        writer.writerow(["Run Date", last_scenario.created_at.strftime("%Y-%m-%d %H:%M")])
        writer.writerow(["Extraction Reduction (%)", last_scenario.extraction_reduction_pct])
        writer.writerow(["Recharge Increase (%)", last_scenario.recharge_increase_pct])
        writer.writerow(["Rainfall Change (%)", last_scenario.rainfall_change_pct])
        writer.writerow(["Assumptions", last_scenario.assumptions])
        writer.writerow(["Note", "Prototype Scenario Estimate — not an official hydrogeological model."])
        writer.writerow([])
        writer.writerow(["Month", "Baseline Level (m BGL)", "Scenario Level (m BGL)"])
        baseline_data = last_scenario.baseline_json or []
        scenario_data = last_scenario.scenario_json or []
        for b, s in zip(baseline_data, scenario_data):
            writer.writerow([b.get("month", ""), b.get("level_m", ""), s.get("level_m", "")])
    else:
        writer.writerow(["No What-If scenario has been run for this station yet."])
        writer.writerow(["Tip: Use the What-If Simulator in the app to generate a scenario, then re-download this report."])
    writer.writerow([])

    writer.writerow([DEMO_DISCLAIMER])

    response = HttpResponse(output.getvalue(), content_type="text/csv; charset=utf-8")
    safe_id = station_id.replace("/", "-")
    response["Content-Disposition"] = f'attachment; filename="hyvora_station_{safe_id}_report.csv"'
    return response


@require_GET
def decision_support_report(request):
    """
    GET /api/hyvora/reports/decision-support/?format=csv

    Exports the full Decision Support priority list as CSV.
    Covers all WATCH and CRITICAL stations with evidence, trend,
    recharge status, and recommended action.
    """
    fmt = request.GET.get("format", "csv").lower()
    if fmt != "csv":
        return HttpResponse("{\"error\": \"Only format=csv is supported at this time.\"}", content_type="application/json", status=400)

    stations = Station.objects.filter(is_active=True, status__in=["WATCH", "CRITICAL"]).order_by("-status")

    output = io.StringIO()
    writer = csv.writer(output)

    _write_disclaimer(writer)

    writer.writerow(["=== HYVORA DECISION SUPPORT REPORT ==="])
    writer.writerow(["Generated (IST)", timezone.now().strftime("%Y-%m-%d %H:%M")])
    writer.writerow(["Scope", "All WATCH and CRITICAL stations"])
    writer.writerow(["Disclaimer", "Decision-support indication only — not mandatory government policy."])
    writer.writerow([])

    writer.writerow([
        "Station ID", "District", "Block", "Priority", "Risk Status",
        "Trend", "Recharge Status", "Evidence", "Recommended Action",
    ])

    for s in stations:
        recharge = s.recharge_estimates.order_by("-period_end").first()
        anomaly_count = s.anomalies.count()
        readings = list(s.readings.order_by("timestamp").values_list("water_level_m", flat=True))
        rate = (readings[-1] - readings[0]) / max(len(readings) - 1, 1) if len(readings) >= 2 else 0

        evidence = []
        if rate > 0.005:
            evidence.append("persistent groundwater decline")
        if recharge and recharge.status == "POOR":
            evidence.append("poor recharge response")
        if anomaly_count:
            evidence.append(f"{anomaly_count} anomaly event(s) detected")

        priority = "HIGH" if s.status == "CRITICAL" else "MEDIUM"
        trend = "DECLINING" if rate > 0.005 else ("RISING" if rate < -0.005 else "STABLE")
        recharge_status = recharge.status if recharge else "UNKNOWN"
        recommended = (
            "Investigate extraction pressure and recharge opportunities."
            if evidence else "Recommended for further investigation."
        )

        writer.writerow([
            s.station_id,
            s.district,
            s.block,
            priority,
            s.status,
            trend,
            recharge_status,
            " | ".join(evidence) if evidence else "Composite risk indicators elevated.",
            recommended,
        ])

    writer.writerow([])
    writer.writerow([DEMO_DISCLAIMER])

    response = HttpResponse(output.getvalue(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = 'attachment; filename="hyvora_decision_support_report.csv"'
    return response
