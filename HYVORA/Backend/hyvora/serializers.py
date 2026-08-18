from rest_framework import serializers
from .models import (
    Station, GroundwaterReading, RainfallReading,
    Anomaly, RechargeEstimate, Forecast, Alert, ScenarioRun,
)


class StationSerializer(serializers.ModelSerializer):
    latest_level = serializers.SerializerMethodField()
    trend = serializers.SerializerMethodField()

    class Meta:
        model = Station
        fields = [
            "id", "station_id", "name", "state", "district", "block",
            "latitude", "longitude", "aquifer_type", "status", "is_active",
            "latest_level", "trend",
        ]

    def get_latest_level(self, obj):
        r = obj.readings.order_by("-timestamp").first()
        return r.water_level_m if r else None

    def get_trend(self, obj):
        readings = list(obj.readings.order_by("-timestamp")[:2])
        if len(readings) < 2:
            return "STABLE"
        change = readings[0].water_level_m - readings[1].water_level_m
        # Note: water_level_m is depth-to-water; a *decrease* means the
        # water table rose (RISING), an *increase* means it fell (DECLINING).
        if change < -0.02:
            return "RISING"
        if change > 0.02:
            return "DECLINING"
        return "STABLE"


class GroundwaterReadingSerializer(serializers.ModelSerializer):
    class Meta:
        model = GroundwaterReading
        fields = ["id", "timestamp", "water_level_m", "data_quality"]


class RainfallReadingSerializer(serializers.ModelSerializer):
    class Meta:
        model = RainfallReading
        fields = ["id", "date", "rainfall_mm"]


class AnomalySerializer(serializers.ModelSerializer):
    station_id = serializers.CharField(source="station.station_id", read_only=True)

    class Meta:
        model = Anomaly
        fields = [
            "id", "station_id", "date", "observed_value", "expected_min",
            "expected_max", "deviation", "severity", "method", "description",
        ]


class RechargeEstimateSerializer(serializers.ModelSerializer):
    class Meta:
        model = RechargeEstimate
        fields = [
            "id", "period_start", "period_end", "rainfall_total_mm",
            "level_rise_m", "estimated_recharge_mm", "status",
        ]


class ForecastSerializer(serializers.ModelSerializer):
    class Meta:
        model = Forecast
        fields = ["id", "generated_at", "horizon_days", "forecast_json", "model_name", "mae", "rmse"]


class AlertSerializer(serializers.ModelSerializer):
    station_id = serializers.CharField(source="station.station_id", read_only=True)

    class Meta:
        model = Alert
        fields = ["id", "station_id", "created_at", "title", "evidence", "severity", "is_resolved"]


class ScenarioRunSerializer(serializers.ModelSerializer):
    class Meta:
        model = ScenarioRun
        fields = [
            "id", "station", "created_at", "extraction_reduction_pct",
            "recharge_increase_pct", "rainfall_change_pct",
            "baseline_json", "scenario_json", "assumptions",
        ]
