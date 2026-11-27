import json
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from apps.auction.services.engine import get_full_auction_state


class AuctionConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.tournament_id = int(self.scope["url_route"]["kwargs"]["tournament_id"])
        self.group_name = f"auction_{self.tournament_id}"

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        # Immediately send full persisted state for instant recovery & display sync
        try:
            state = await database_sync_to_async(get_full_auction_state)(self.tournament_id)
            await self.send(text_data=json.dumps({"type": "auction_state", "state": state}))
        except Exception as exc:
            await self.send(text_data=json.dumps({"type": "error", "detail": str(exc)}))

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        if not text_data:
            return
        try:
            payload = json.loads(text_data)
        except json.JSONDecodeError:
            return

        msg_type = payload.get("type")
        if msg_type == "ping":
            await self.send(text_data=json.dumps({"type": "pong"}))
        elif msg_type == "request_state":
            state = await database_sync_to_async(get_full_auction_state)(self.tournament_id)
            await self.send(text_data=json.dumps({"type": "auction_state", "state": state}))
        elif msg_type == "select_team":
            team_id = payload.get("team_id")
            if team_id is not None:
                await self.channel_layer.group_send(
                    self.group_name,
                    {"type": "selected_team_update", "team_id": team_id},
                )

    async def auction_state_update(self, event):
        await self.send(
            text_data=json.dumps({"type": "auction_state", "state": event["state"]})
        )

    async def selected_team_update(self, event):
        await self.send(
            text_data=json.dumps({"type": "selected_team", "team_id": event["team_id"]})
        )
