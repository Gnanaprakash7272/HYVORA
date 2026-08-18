from django.contrib import admin
from .models import (
    Station, GroundwaterReading, RainfallReading,
    Anomaly, RechargeEstimate, Forecast, Alert, ScenarioRun,
)

admin.site.register(Station)
admin.site.register(GroundwaterReading)
admin.site.register(RainfallReading)
admin.site.register(Anomaly)
admin.site.register(RechargeEstimate)
admin.site.register(Forecast)
admin.site.register(Alert)
admin.site.register(ScenarioRun)
