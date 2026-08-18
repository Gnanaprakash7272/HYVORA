from django.urls import path
from . import views

urlpatterns = [
    # Station endpoints
    path("stations/", views.station_list, name="station-list"),
    path("stations/<str:station_id>/", views.station_detail, name="station-detail"),
    path("stations/<str:station_id>/trend/", views.station_trend, name="station-trend"),
    path("stations/<str:station_id>/forecast/", views.station_forecast, name="station-forecast"),
    path("stations/<str:station_id>/recharge/", views.station_recharge, name="station-recharge"),
    path("stations/<str:station_id>/explain/", views.station_explain, name="station-explain"),
    # Aggregates
    path("anomalies/", views.anomaly_list, name="anomaly-list"),
    path("alerts/", views.alert_list, name="alert-list"),
    path("analytics/summary/", views.analytics_summary, name="analytics-summary"),
    # Pipeline / simulation
    path("validate/", views.validate_data, name="validate-data"),
    path("what-if/", views.what_if, name="what-if"),
    # Decision support
    path("decision-support/", views.decision_support, name="decision-support"),
    path("resource-evaluation/", views.resource_evaluation, name="resource-evaluation"),
    # Reports (CSV)
    path("reports/station/<str:station_id>/", views.station_report, name="station-report"),
    path("reports/decision-support/", views.decision_support_report, name="decision-support-report"),
]
