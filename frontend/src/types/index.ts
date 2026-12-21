export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  organization_name?: string;
  role: "ADMIN" | "ORGANIZER" | "OPERATOR" | "TEAM_REP" | "VIEWER";
  approval_status?: "PENDING" | "APPROVED" | "REJECTED";
  phone: string;
  avatar: string | null;
  is_active: boolean;
  created_at: string;
}

export interface PlayerCategory {
  id: number;
  tournament: number;
  name: string;
  base_price: number;
  min_bid_increment: number | null;
  display_order: number;
  color_code: string;
  description: string;
  player_count?: number;
}

export interface PlayerDisplaySettings {
  show_category: boolean;
  show_base_price: boolean;
  show_serial_number: boolean;
  show_role: boolean;
  show_batting_style: boolean;
  show_bowling_style: boolean;
  show_age: boolean;
  show_city: boolean;
  show_overseas: boolean;
  show_stats: boolean;
}

export interface TournamentSettings {
  id?: number;
  auction_mode: "LIVE_OPERATOR" | "CATEGORY_WISE" | "RANDOM" | "MANUAL";
  team_purse: number;
  squad_size: number;
  min_squad_size: number;
  max_squad_size: number;
  default_base_price: number;
  star_base_price?: number;
  gold_base_price?: number;
  silver_base_price?: number;
  min_bid_increment: number;
  bid_increment_slabs?: Array<{ up_to: number; increment: number }>;
  countdown_seconds: number;
  reset_timer_on_bid: boolean;
  allow_reauction: boolean;
  unsold_rule: "REAUCTION_AT_BASE" | "REAUCTION_HALF_BASE" | "NO_REAUCTION";
  max_overseas_players: number;
  role_requirements: Record<string, number>;
  payment_required_for_approval: boolean;
  display_settings?: PlayerDisplaySettings;
  custom_rules: string;
}

export interface TournamentStats {
  total_teams: number;
  approved_teams: number;
  pending_teams: number;
  total_players: number;
  approved_players: number;
  pending_players: number;
  sold_players: number;
  unsold_players: number;
  upcoming_players: number;
  paid_registrations: number;
  pending_payments: number;
  auction_status: string;
}

export interface HelpContact {
  name: string;
  phone: string;
}

export interface Tournament {
  id: number;
  organization: number | null;
  name: string;
  slug: string;
  season: string;
  description: string;
  logo: string | null;
  banner: string | null;
  venue: string;
  location: string;
  start_date: string | null;
  end_date: string | null;
  auction_date: string | null;
  auction_time: string | null;
  organizer_name: string;
  organizer_email: string;
  organizer_phone: string;
  help_contacts?: HelpContact[];
  creator_name?: string;
  creator_phone?: string;
  currency: string;
  currency_symbol: string;
  registration_fee: number;
  payment_upi_id?: string;
  payment_phone?: string;
  payment_qr_code?: string | null;
  payment_instructions?: string;
  status: "DRAFT" | "REGISTRATION_OPEN" | "AUCTION_READY" | "LIVE" | "COMPLETED";
  approval_status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  team_registration_token: string;
  player_registration_token: string;
  is_demo: boolean;
  settings: TournamentSettings;
  categories: PlayerCategory[];
  stats: TournamentStats;
  created_at: string;
}

export interface Team {
  id: number;
  tournament: number;
  tournament_name?: string;
  currency_symbol?: string;
  registration_code: string;
  name: string;
  short_name: string;
  logo: string | null;
  primary_color: string;
  owner_name: string;
  captain_name: string;
  representative_name: string;
  phone: string;
  email: string;
  city: string;
  additional_details: string;
  registration_status: "PENDING" | "APPROVED" | "REJECTED";
  registered_via: string;
  total_purse: number;
  remaining_purse: number;
  amount_spent: number;
  players_purchased: number;
  remaining_slots: number;
  squad_size_target: number;
  is_demo: boolean;
  squad?: Array<{
    id: number;
    player_code: string;
    full_name: string;
    photo: string | null;
    role: string;
    role_display: string;
    category_tier?: "STAR" | "GOLD" | "SILVER";
    category_tier_display?: string;
    category_name: string;
    base_price: number;
    sold_price: number;
    sold_at: string;
    is_pre_purchased?: boolean;
  }>;
}

export interface Player {
  id: number;
  tournament: number;
  registration_code: string;
  player_code: string;
  full_name: string;
  photo: string | null;
  age: number;
  date_of_birth: string | null;
  phone: string;
  email: string;
  city: string;
  tshirt_size?: string;
  jersey_number?: string;
  role: "BATTER" | "BOWLER" | "ALL_ROUNDER" | "WICKETKEEPER" | "WICKETKEEPER_BATTER";
  role_display: string;
  batting_style: string;
  batting_style_display: string;
  bowling_style: string;
  bowling_style_display: string;
  is_overseas: boolean;
  category: number | null;
  category_tier?: "STAR" | "GOLD" | "SILVER";
  category_tier_display?: string;
  category_name: string;
  category_color: string;
  base_price: number;
  experience_years: number;
  matches: number;
  runs: number;
  wickets: number;
  batting_avg: number;
  strike_rate: number;
  economy_rate: number;
  highest_score: string;
  best_bowling: string;
  additional_stats: string;
  registration_status: "PENDING" | "APPROVED" | "REJECTED";
  registered_via: string;
  auction_status: "UPCOMING" | "ON_BLOCK" | "SOLD" | "UNSOLD" | "SKIPPED";
  sold_to_team: number | null;
  sold_to_team_name: string | null;
  sold_to_team_short_name?: string | null;
  sold_to_team_logo: string | null;
  sold_price: number | null;
  sold_at: string | null;
  is_pre_purchased?: boolean;
  auction_order: number;
  payment_status: string;
  payment_id: number | null;
  payment_transaction_id?: string;
  payment_screenshot?: string | null;
  payment_method?: string;
  payment_registration_id?: string;
  registration_fee: number;
  is_demo: boolean;
}

export interface PaymentRecord {
  id: number;
  tournament: number;
  tournament_name: string;
  currency_symbol: string;
  player: number;
  player_name: string;
  player_code: string;
  player_phone: string;
  player_photo?: string | null;
  player_role?: string;
  registration_id: string;
  amount: number;
  currency: string;
  transaction_id: string;
  screenshot?: string | null;
  payment_date: string | null;
  payment_method: "RAZORPAY" | "UPI" | "CASH" | "BANK_TRANSFER" | "CARD" | "MANUAL";
  status: "PENDING" | "PAID" | "FAILED" | "REFUNDED" | "MANUALLY_VERIFIED";
  notes: string;
  verified_by_name: string;
  created_at: string;
}

export interface TeamAuctionState {
  team_id: number;
  team_name: string;
  short_name: string;
  logo: string | null;
  primary_color: string;
  total_purse: number;
  amount_spent: number;
  remaining_purse: number;
  players_purchased: number;
  squad_size: number;
  min_squad_size: number;
  max_squad_size: number;
  remaining_slots: number;
  remaining_slots_to_max: number;
  slots_required_after_current: number;
  current_player_base_price: number;
  min_reserve_required: number;
  max_bid_allowed: number;
  next_required_bid: number;
  can_bid: boolean;
  ineligible_reason: string;
  pool_warning: string | null;
  overseas_count: number;
  role_counts: Record<string, number>;
}

export interface AuctionPlayerSnapshot {
  id: number;
  player_code: string;
  full_name: string;
  photo: string | null;
  age: number;
  city: string;
  role: string;
  role_display: string;
  batting_style: string;
  batting_style_display: string;
  bowling_style: string;
  bowling_style_display: string;
  is_overseas: boolean;
  category_id: number | null;
  category_tier?: "STAR" | "GOLD" | "SILVER";
  category_tier_display?: string;
  category_name: string;
  category_color: string;
  base_price: number;
  experience_years: number;
  matches: number;
  runs: number;
  wickets: number;
  batting_avg: number;
  strike_rate: number;
  economy_rate: number;
  highest_score: string;
  best_bowling: string;
  additional_stats: string;
  auction_status: string;
  sold_price: number | null;
  sold_to_team_id: number | null;
  sold_to_team_name: string | null;
  sold_to_team_logo: string | null;
  auction_order: number;
}

export interface AuctionState {
  server_time: string;
  tournament: {
    id: number;
    name: string;
    slug?: string;
    season: string;
    logo: string | null;
    venue: string;
    location: string;
    currency: string;
    currency_symbol: string;
    status: string;
    approval_status?: "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
    is_demo: boolean;
  };
  settings: TournamentSettings;
  session: {
    id: number;
    status: "NOT_STARTED" | "LIVE" | "PAUSED" | "COMPLETED";
    current_round: number;
    current_bid: number;
    current_bid_increment: number;
    next_bid_amount: number;
    next_increment: number;
    timer_seconds_remaining: number;
    timer_running: boolean;
    timer_started_at: string | null;
    last_action_type: string;
    last_action_payload: Record<string, any>;
    can_undo?: boolean;
    can_redo?: boolean;
    updated_at: string;
  };
  current_player: AuctionPlayerSnapshot | null;
  highest_bidder: TeamAuctionState | null;
  teams: TeamAuctionState[];
  counts: {
    total_players: number;
    sold_count: number;
    unsold_count: number;
    remaining_count: number;
    current_player_index: number;
  };
  recent_sales: AuctionPlayerSnapshot[];
  sold_players_ticker?: Array<{
    id: number;
    player_code: string;
    full_name: string;
    photo: string | null;
    team_id: number | null;
    team_name: string;
    team_short_name: string;
    team_logo: string | null;
    sold_price: number;
    is_pre_purchased: boolean;
  }>;
  upcoming_preview: AuctionPlayerSnapshot[];
  current_player_bids: Array<{
    id: number;
    team_id: number;
    team_name: string;
    team_logo: string | null;
    amount: number;
    increment: number;
    created_at: string;
  }>;
  recent_events: Array<{
    id: number;
    event_type: string;
    note: string;
    player_name: string | null;
    team_name: string | null;
    operator: string;
    created_at: string;
  }>;
}
