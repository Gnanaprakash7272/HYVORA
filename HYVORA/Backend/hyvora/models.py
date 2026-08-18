"""
HYVORA data models.

This app sits alongside the existing `dwlr` app (kept intact — see
Backend/dwlr/models.py for the original WaterQuality model, which still
powers the legacy /api/water-quality/ endpoint). HYVORA adds the
station-centric schema needed for the full intelligence layer.
"""

from django.db import models


class Station(models.Model):
    STATUS_CHOICES = [
        ("NORMAL", "Normal"),
        ("WATCH", "Watch"),
        ("CRITICAL", "Critical"),
    ]

    station_id = models.CharField(max_length=32, unique=True)  # e.g. "GW-102"
    name = models.CharField(max_length=128, blank=True)
    state = models.CharField(max_length=64)
    district = models.CharField(max_length=64)
    block = models.CharField(max_length=64)
    latitude = models.FloatField()
    longitude = models.FloatField()
    aquifer_type = models.CharField(max_length=64, blank=True, default="Unconfined")
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default="NORMAL")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.station_id} ({self.district})"


class GroundwaterReading(models.Model):
    station = models.ForeignKey(Station, related_name="readings", on_delete=models.CASCADE)
    timestamp = models.DateTimeField(db_index=True)
    water_level_m = models.FloatField(help_text="Depth to water level, metres below ground level")
    data_quality = models.CharField(
        max_length=16,
        choices=[("VALID", "Valid"), ("FLAGGED", "Flagged"), ("MISSING", "Missing"), ("ANOMALOUS", "Anomalous")],
        default="VALID",
    )

    class Meta:
        ordering = ["timestamp"]
        indexes = [models.Index(fields=["station", "timestamp"])]

    def __str__(self):
        return f"{self.station.station_id} @ {self.timestamp}: {self.water_level_m}m"


class RainfallReading(models.Model):
    station = models.ForeignKey(Station, related_name="rainfall", on_delete=models.CASCADE)
    date = models.DateField(db_index=True)
    rainfall_mm = models.FloatField()

    class Meta:
        ordering = ["date"]


class Anomaly(models.Model):
    SEVERITY_CHOICES = [("LOW", "Low"), ("MEDIUM", "Medium"), ("HIGH", "High")]

    station = models.ForeignKey(Station, related_name="anomalies", on_delete=models.CASCADE)
    date = models.DateTimeField()
    observed_value = models.FloatField()
    expected_min = models.FloatField()
    expected_max = models.FloatField()
    deviation = models.FloatField()
    severity = models.CharField(max_length=8, choices=SEVERITY_CHOICES)
    method = models.CharField(max_length=32, default="z-score")
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["-date"]


class RechargeEstimate(models.Model):
    station = models.ForeignKey(Station, related_name="recharge_estimates", on_delete=models.CASCADE)
    period_start = models.DateField()
    period_end = models.DateField()
    rainfall_total_mm = models.FloatField()
    level_rise_m = models.FloatField()
    estimated_recharge_mm = models.FloatField()
    status = models.CharField(
        max_length=16,
        choices=[("GOOD", "Good"), ("MODERATE", "Moderate"), ("POOR", "Poor")],
        default="MODERATE",
    )

    class Meta:
        ordering = ["-period_end"]


class Forecast(models.Model):
    station = models.ForeignKey(Station, related_name="forecasts", on_delete=models.CASCADE)
    generated_at = models.DateTimeField(auto_now_add=True)
    horizon_days = models.IntegerField(default=30)
    forecast_json = models.JSONField(help_text="List of {date, predicted_level_m}")
    model_name = models.CharField(max_length=64, default="xgboost-lag")
    mae = models.FloatField(null=True, blank=True)
    rmse = models.FloatField(null=True, blank=True)


class Alert(models.Model):
    SEVERITY_CHOICES = [("LOW", "Low"), ("MEDIUM", "Medium"), ("HIGH", "High")]

    station = models.ForeignKey(Station, related_name="alerts", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    title = models.CharField(max_length=128)
    evidence = models.TextField(help_text="Rule-based explanation, e.g. bullet list of triggering evidence")
    severity = models.CharField(max_length=8, choices=SEVERITY_CHOICES)
    is_resolved = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]


class ScenarioRun(models.Model):
    """Stores a What-If simulator run for reproducibility / reports."""

    station = models.ForeignKey(Station, related_name="scenario_runs", on_delete=models.CASCADE, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    extraction_reduction_pct = models.FloatField(default=0)
    recharge_increase_pct = models.FloatField(default=0)
    rainfall_change_pct = models.FloatField(default=0)
    baseline_json = models.JSONField()
    scenario_json = models.JSONField()
    assumptions = models.TextField(blank=True)
