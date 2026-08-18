# HYVORA — Real-Time Groundwater Intelligence & Decision Support

**DEMO / SIMULATED DATA — NOT OFFICIAL GOVERNMENT DATA.**
HYVORA is a decision-support prototype layered over existing groundwater monitoring infrastructure.
It does not replace DWLR infrastructure, WIMS, India-WRIS, or IN-GRES.

---

## What HYVORA is

A thin, fully-wired end-to-end prototype built as a decision-support / analytics
layer over the DWLR telemetry stack. It demonstrates:

- Real-time station monitoring with status classification (NORMAL / WATCH / CRITICAL)
- GIS map with colour-coded markers
- Groundwater trend + 30-day forecast (lag-feature linear baseline, honest MAE/RMSE)
- Recharge estimation (rainfall-response proxy)
- Anomaly detection (rolling z-score, |z| ≥ 2.5)
- Explainable alerts (rule-based evidence text)
- What-If scenario simulator
- Decision support prioritised action list
- **CSV export / report download** (new — see Section 4)

---

## 1. Architecture

```
Synthetic DWLR readings (generate_demo_data)
          ↓
  SQLite (dev) / PostgreSQL (prod)
          ↓
  Django REST Framework — hyvora app (Backend/)
          ↓
  Expo Router app — React Native + TypeScript (App/)
          ↓
  Overview · Stations · Map · Decision Support tabs
                  ↓
        Station Detail — Trend+Forecast chart
                       — Recharge card
                       — Anomaly log
                       — Why-flagged explainer
                       — What-If simulator
                       — ⬇ Download Station Report (CSV)
```

---

## 2. Setup — Backend

### Requirements

- Python 3.10+
- Packages: `Django>=4.2`, `djangorestframework`, `django-cors-headers`, `numpy`

```bash
cd HYVORA/Backend

# Install dependencies
pip install -r requirements.txt

# Create DB tables
python manage.py migrate

# Seed 18 demo stations, 180 days of readings, anomalies, alerts
python manage.py generate_demo_data

# Start server (accessible from LAN — required for Expo Go on phone)
python manage.py runserver 0.0.0.0:8000
```

### ⚠️ Before starting the server — check your LAN IP

```bash
# Windows
ipconfig | findstr IPv4

# macOS / Linux
ifconfig | grep "inet "
```

Update `App/constants/hyvora.ts` → `API_BASE_URL` to your machine's actual LAN IP
(e.g., `http://192.168.1.42:8000/api/hyvora`).

**Why not `localhost`?**
When you scan the Expo QR code on a phone, the phone is a separate device.
From the phone's perspective, `localhost` points to the phone itself — not your laptop.
You MUST use the LAN IP (e.g., `10.x.x.x` or `192.168.x.x`).

---

## 3. Setup — Frontend

```bash
cd HYVORA/App
npm install
npx expo start
```

Scan the QR code with Expo Go (Android) or the Camera app (iOS).

---

## 4. API Reference

### Existing endpoints (all working)

| Method | Endpoint | Notes |
|--------|----------|-------|
| GET | `/api/hyvora/stations/` | filters: `?state=`, `?district=`, `?status=` |
| GET | `/api/hyvora/stations/{id}/` | |
| GET | `/api/hyvora/stations/{id}/trend/?days=90` | |
| GET | `/api/hyvora/stations/{id}/forecast/?horizon_days=30` | lag-feature linear baseline, honest MAE/RMSE |
| GET | `/api/hyvora/stations/{id}/recharge/` | latest RechargeEstimate |
| GET | `/api/hyvora/stations/{id}/explain/` | rule-based explainability |
| GET | `/api/hyvora/anomalies/?station_id=` | |
| GET | `/api/hyvora/alerts/` | unresolved only |
| GET | `/api/hyvora/analytics/summary/` | dashboard KPIs |
| POST | `/api/hyvora/validate/` | validation pipeline over stored readings |
| POST | `/api/hyvora/what-if/` | body: `station_id`, `extraction_reduction_pct`, `recharge_increase_pct`, `rainfall_change_pct` |
| GET | `/api/hyvora/decision-support/` | prioritised WATCH/CRITICAL list |
| GET | `/api/hyvora/resource-evaluation/` | per-station status + recharge |

### Reports (CSV) — new

| Method | Endpoint | Notes |
|--------|----------|-------|
| GET | `/api/hyvora/reports/station/{id}/?format=csv` | Station summary, trend, recharge, anomalies, forecast, last what-if scenario |
| GET | `/api/hyvora/reports/decision-support/?format=csv` | All WATCH/CRITICAL stations with evidence and recommended action |

Every report includes a `DEMO / SIMULATED DATA — NOT OFFICIAL GOVERNMENT DATA` disclaimer header.

---

## 5. Demo Flow (full 5-minute walkthrough)

1. **Overview tab** → KPIs load from `/analytics/summary/` — total stations, critical count, data quality %, open alerts
2. **Map tab** → 18 colour-coded stations (GREEN=NORMAL, YELLOW=WATCH, RED=CRITICAL), tap marker → callout → tap "full details →"
3. **Station Detail** → trend+forecast combo chart, recharge card, anomaly log, "why flagged" rule-based explainer
4. **What-If simulator** (within Station Detail) → adjust steppers → Run Scenario → baseline vs scenario chart
5. **⬇ Download Station Report (CSV)** button → opens CSV in browser/file manager
6. **Decisions tab** → priority list of WATCH/CRITICAL stations with evidence → tap → station detail
7. **⬇ Export Decision Support (CSV)** button in Decisions tab header → full decision CSV
8. **Stations tab** → search by name / filter by status

---

## 6. Implementation Notes

### Forecasting
Lag-feature linear regression (`numpy.linalg.lstsq`) on last-3-readings + rolling-5-mean.
MAE and RMSE are computed from actual in-sample predictions — never fabricated.
XGBoost is a drop-in swap without changing the API contract.

### Anomaly Detection
Rolling z-score (|z| ≥ 2.5). Deliberately simple and explainable for the prototype stage.
Swappable for Isolation Forest later.

### What-If Scenarios
Linear projection from the station's recent 30-reading trend with a simple net adjustment
for extraction reduction, recharge increase, and rainfall change.
Clearly labelled "Prototype Scenario Estimate" throughout the UI and reports.

### Recharge Estimation
Rainfall-response proxy: `recharge_mm = rainfall_total × 0.15 − level_rise × 10`.
Clearly labelled "Prototype Recharge Estimate — not an official CGWB assessment."

---

## 7. Files Changed / Added (vs original skeleton)

### Backend
| File | Status | Change |
|------|--------|--------|
| `Backend/manage.py` | **NEW** | Standard Django entry point |
| `Backend/config/__init__.py` | **NEW** | Package init |
| `Backend/config/settings.py` | **NEW** | Django settings (SQLite, CORS, IST timezone) |
| `Backend/config/urls.py` | **NEW** | Root URL config |
| `Backend/config/wsgi.py` | **NEW** | WSGI entry point |
| `Backend/requirements.txt` | **NEW** | `Django>=4.2`, `djangorestframework`, `django-cors-headers`, `numpy` |
| `Backend/hyvora/views.py` | **MODIFIED** | Fixed 2 bugs + added 2 CSV report endpoints |
| `Backend/hyvora/urls.py` | **MODIFIED** | Added `/reports/station/{id}/` and `/reports/decision-support/` routes |

### Bugs fixed in `views.py`
1. **`analytics_summary`**: filtered a sliced queryset (Django raises `TypeError`) → materialised to `list()` first
2. **`ScenarioRun` not imported** in `views.py` → added to import
3. **`ScenarioRun` never persisted** in `what_if()` → now saved to DB after each run (critical for Reports to include last scenario)

### Frontend
| File | Status | Change |
|------|--------|--------|
| `App/package.json` | **NEW** | Expo 51, expo-router, react-native-maps, chart-kit, svg |
| `App/app.json` | **NEW** | Expo config with scheme `hyvora` |
| `App/tsconfig.json` | **NEW** | TypeScript config with `@/*` path alias |
| `App/babel.config.js` | **NEW** | Babel with expo preset |
| `App/app/_layout.tsx` | **NEW** | Root Stack layout |
| `App/app/(tabs)/_layout.tsx` | **NEW** | Tab bar (Overview, Stations, Map, Decisions) |
| `App/constants/hyvora.ts` | **MODIFIED** | LAN IP set (`10.225.187.217`), `reportUrl()` helper added |
| `App/app/station/[id].tsx` | **MODIFIED** | "⬇ Download Station Report (CSV)" button |
| `App/app/(tabs)/decision-support.tsx` | **MODIFIED** | "⬇ Export Decision Support (CSV)" button |

---

## 8. Known Limitations

- **LAN IP is hardcoded** — update `API_BASE_URL` in `constants/hyvora.ts` if the network changes
- **Forecast requires a prior call** — the station detail screen calls `/forecast/` on load; the report will include forecast data after that first load
- **No What-If in report until scenario is run** — the report shows "no scenario yet" for stations where the user hasn't tapped "Run Scenario" in the app. This is by design (report uses the last persisted run)
- **SQLite only** — production would need PostgreSQL. Schema is compatible
- **No authentication** — demo only; `CORS_ALLOW_ALL_ORIGINS = True`
- **PDF export** — not implemented (CSV-first per spec; PDF is optional and was explicitly deferred)
- **Batch-upload validation UI** — `/validate/` runs over stored readings (pipeline demo works); file-upload UI not built
- **Role-based views** — not implemented (out of scope for prototype)
