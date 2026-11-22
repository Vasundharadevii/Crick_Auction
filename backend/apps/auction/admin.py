from django.contrib import admin
from .models import AuctionSession, Bid, TeamSquadEntry, AuctionEvent

admin.site.register(AuctionSession)
admin.site.register(Bid)
admin.site.register(TeamSquadEntry)
admin.site.register(AuctionEvent)
