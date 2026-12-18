from django.urls import path

from . import views

urlpatterns = [path("", views.estimer, name="estimer")]
