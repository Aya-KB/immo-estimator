from django.contrib import admin

from .models import Verification


@admin.register(Verification)
class VerificationAdmin(admin.ModelAdmin):
    list_display = ("date", "ville", "type_bien", "surface", "prix", "bas", "haut",
                    "version_modele", "request_id")
    list_filter = ("ville", "type_bien", "version_modele")
    search_fields = ("request_id",)
    readonly_fields = [f.name for f in Verification._meta.fields]
