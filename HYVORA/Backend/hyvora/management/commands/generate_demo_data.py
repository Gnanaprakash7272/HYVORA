"""
Generates realistic synthetic DWLR demo data for HYVORA.

Usage:
    python manage.py generate_demo_data

Creates ~18 stations across 3 districts of a demo state, 180 days of daily
groundwater + rainfall readings each, computes anomalies (z-score), trend-
based status, recharge estimates, and rule-based explainable alerts.

All data is clearly synthetic — see the "DEMO DATA" flag in every API
response and the frontend banner. This is NOT official government data.
"""

import random
import statistics
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from hyvora.models import (
    Station, GroundwaterReading, RainfallReading,
    Anomaly, RechargeEstimate, Alert,
)

DISTRICTS = {
    "Nadia": ["Krishnaganj", "Chapra", "Kalyani"],
    "Murshidabad": ["Berhampore", "Domkal", "Kandi"],
    "Purba Bardhaman": ["Bardhaman I", "Kalna", "Memari"],
}

STATE = "West Bengal"

# (district, block) -> base coordinates for spatial spread
BASE_COORDS = {
    "Krishnaganj": (23.35, 88.63), "Chapra": (23.98, 88.55), "Kalyani": (22.98, 88.44),
    "Berhampore": (24.10, 88.28), "Domkal": (24.10, 88.53), "Kandi": (23.95, 88.03),
    "Bardhaman I": (23.24, 87.86), "Kalna": (23.22, 88.37), "Memari": (23.20, 88.12),
}


class Command(BaseCommand):
    help = "Generate synthetic DWLR demo data for HYVORA"

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=180)
        parser.add_argument("--stations-per-block", type=int, default=2)

    def handle(self, *args, **opts):
        days = opts["days"]
        per_block = opts["stations_per_block"]

        self.stdout.write("Clearing existing HYVORA demo data...")
        Alert.objects.all().delete()
        Anomaly.objects.all().delete()
        RechargeEstimate.objects.all().delete()
        RainfallReading.objects.all().delete()
        GroundwaterReading.objects.all().delete()
        Station.objects.all().delete()

        counter = 1
        stations = []
        for district, blocks in DISTRICTS.items():
            for block in blocks:
                for _ in range(per_block):
                    lat, lng = BASE_COORDS[block]
                    lat += random.uniform(-0.03, 0.03)
                    lng += random.uniform(-0.03, 0.03)
                    sid = f"GW-{100 + counter}"
                    # ~25% of stations are deliberately declining/critical for the demo narrative
                    profile = random.choices(
                        ["stable", "declining", "critical"], weights=[0.55, 0.25, 0.20]
                    )[0]
                    station = Station.objects.create(
                        station_id=sid,
                        name=f"{block} DWLR-{counter}",
                        state=STATE,
                        district=district,
                        block=block,
                        latitude=round(lat, 5),
                        longitude=round(lng, 5),
                        status="NORMAL",
                    )
                    stations.append((station, profile))
                    counter += 1

        self.stdout.write(f"Created {len(stations)} stations. Generating {days} days of readings...")

        now = timezone.now()
        for station, profile in stations:
            base_level = random.uniform(6.0, 14.0)  # metres below ground level
            # monthly linear drift (m/day) depending on profile
            drift = {
                "stable": random.uniform(-0.002, 0.002),
                "declining": random.uniform(0.006, 0.012),
                "critical": random.uniform(0.014, 0.022),
            }[profile]

            levels = []
            for day in range(days, 0, -1):
                ts = now - timedelta(days=day)
                seasonal = 0.6 * (1 if (ts.month in (6, 7, 8, 9)) else -0.3)  # monsoon recharge effect
                noise = random.gauss(0, 0.08)
                level = base_level + drift * (days - day) + seasonal + noise
                level = max(0.5, level)

                quality = "VALID"
                # inject occasional data quality issues
                r = random.random()
                if r < 0.015:
                    quality = "MISSING"
                    continue  # skip creating a reading to simulate a gap
                elif r < 0.03:
                    quality = "FLAGGED"
                    level += random.choice([-1, 1]) * random.uniform(1.5, 3.0)  # spike/drop

                rainfall_mm = max(0, random.gauss(8 if ts.month in (6, 7, 8, 9) else 1, 5))

                GroundwaterReading.objects.create(
                    station=station, timestamp=ts, water_level_m=round(level, 3), data_quality=quality,
                )
                RainfallReading.objects.create(station=station, date=ts.date(), rainfall_mm=round(rainfall_mm, 1))
                levels.append((ts, level, quality))

            # --- Anomaly detection (z-score) ---
            values = [lv for _, lv, _ in levels]
            if len(values) >= 10:
                mean = statistics.mean(values)
                stdev = statistics.pstdev(values) or 0.0001
                for ts, lv, quality in levels:
                    z = (lv - mean) / stdev
                    if abs(z) >= 2.5:
                        severity = "HIGH" if abs(z) >= 3.5 else ("MEDIUM" if abs(z) >= 3 else "LOW")
                        Anomaly.objects.create(
                            station=station, date=ts, observed_value=round(lv, 2),
                            expected_min=round(mean - 2 * stdev, 2), expected_max=round(mean + 2 * stdev, 2),
                            deviation=round(z, 2), severity=severity, method="z-score",
                            description=f"Reading deviates {round(z,2)} standard deviations from station's {days}-day mean.",
                        )

            # --- Recharge estimate (simple rainfall vs level-rise proxy) ---
            monsoon_readings = [lv for ts, lv, _ in levels if ts.month in (6, 7, 8, 9)]
            rain_total = sum(r.rainfall_mm for r in station.rainfall.filter(date__month__in=[6, 7, 8, 9]))
            level_rise = (max(monsoon_readings) - min(monsoon_readings)) if monsoon_readings else 0
            recharge_mm = max(0, rain_total * 0.15 - level_rise * 10)
            recharge_status = "GOOD" if recharge_mm > 80 else ("MODERATE" if recharge_mm > 30 else "POOR")
            RechargeEstimate.objects.create(
                station=station,
                period_start=(now - timedelta(days=days)).date(),
                period_end=now.date(),
                rainfall_total_mm=round(rain_total, 1),
                level_rise_m=round(level_rise, 2),
                estimated_recharge_mm=round(recharge_mm, 1),
                status=recharge_status,
            )

            # --- Station status + explainable alert ---
            rate_m_per_day = drift
            declined_significantly = rate_m_per_day > 0.008
            has_anomaly = station.anomalies.exists()
            low_recharge = recharge_status == "POOR"

            if profile == "critical" and declined_significantly and has_anomaly:
                status = "CRITICAL"
            elif profile in ("declining", "critical") and (declined_significantly or low_recharge):
                status = "WATCH"
            else:
                status = "NORMAL"
            station.status = status
            station.save(update_fields=["status"])

            if status in ("WATCH", "CRITICAL"):
                evidence_points = []
                if declined_significantly:
                    evidence_points.append(
                        f"groundwater level declined at approximately {round(rate_m_per_day*30,2)} m/month over the observation window"
                    )
                if low_recharge:
                    evidence_points.append("recent monsoon recharge response is low relative to rainfall received")
                if has_anomaly:
                    evidence_points.append("one or more anomaly-detection thresholds were exceeded")
                Alert.objects.create(
                    station=station,
                    title=f"Station {station.station_id} flagged {status}",
                    evidence="; ".join(evidence_points) or "Composite risk indicators elevated.",
                    severity="HIGH" if status == "CRITICAL" else "MEDIUM",
                )

        self.stdout.write(self.style.SUCCESS(
            f"Done. {Station.objects.count()} stations, "
            f"{GroundwaterReading.objects.count()} readings, "
            f"{Anomaly.objects.count()} anomalies, "
            f"{Alert.objects.count()} alerts. DEMO DATA — not official government data."
        ))
