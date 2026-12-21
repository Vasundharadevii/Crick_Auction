# HammerSold Architecture & Technical Notes

## 1. Real-Time Auction Architecture
- **HTTP + WebSockets over ASGI (Daphne + Django Channels)**:
  - Operators submit validated auction actions over REST (`POST /api/auction/<id>/<action>/`).
  - Each action executes inside `django.db.transaction.atomic()` with `select_for_update()` row locking on `AuctionSession`, `Team`, and `Player`.
  - After committing to the database, `broadcast_auction_state(tournament_id)` serializes the full authoritative snapshot and broadcasts it to Channels group `auction_<tournament_id>`.
  - Every connected **Live LED Display** and **Operator Console** (`ws/auction/<tournament_id>/`) receives the snapshot instantaneously.
  - On page refresh or temporary Wi-Fi drop, `useAuctionSocket` automatically reconnects with exponential backoff and hydrates full persisted state from the backend.

## 2. Dynamic Maximum Bid Calculator (`backend/apps/auction/services/max_bid.py`)
For each team and the currently auctioned player:
1. Checks hard blockers: `players_purchased < max_squad_size`, overseas player cap, and not already highest bidder.
2. Calculates `slots_required_after = max(0, min_squad_size - (players_purchased + 1))`.
3. Evaluates configured `role_requirements` (minimum Batters, Bowlers, All-Rounders, Wicketkeepers):
   - Counts roles already owned plus the current player.
   - Picks the cheapest eligible remaining players from the actual tournament pool (`UPCOMING`, plus `UNSOLD`/`SKIPPED` if re-auction is enabled) to cover every remaining role shortfall.
4. For any remaining required slots beyond role quotas, picks the cheapest unpicked eligible players from the remaining pool.
5. Sums those picked base prices into `min_reserve_required` (emitting a `pool_warning` if the remaining pool is smaller than required slots and falling back to `default_base_price` for the shortfall).
6. Computes `max_bid_allowed = max(0, remaining_purse - min_reserve_required)`.
7. Blocks both `place_bid` and `mark_sold` if the bid exceeds `max_bid_allowed`.

## 3. Undo & Recovery System
- Every auction action creates an immutable `AuctionEvent` record with previous/new state JSON, operator, player, team, and timestamp.
- `undo_last_action` reverses active bids on the current player, or reverses the last `SOLD`/`UNSOLD` transaction (deleting `TeamSquadEntry`, recalculating team financials, and restoring the player back onto the auction block).
