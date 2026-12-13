export interface Profile {
  is_banned?: boolean;
  is_vip?: boolean;
  email?: string | null;
  id: string;
  username: string;
  avatar_url: string | null;
  coins: number;
  last_checkin_date: string | null;
  checkin_streak: number;
  created_at: string;
  updated_at: string;
}

export interface GameItem {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  description: string;
  thumbnail_url: string | null;
  category: string;
  status: 'published' | 'coming_soon' | 'maintenance';
  sort_order: number;
  build_url?: string | null;
  orientation?: 'portrait' | 'landscape' | null;
  developer_id?: string | null;
  developer_name?: string | null;
  version?: string | null;
  engine_type?: string | null;
  review_status?: 'approved' | 'pending_review' | 'rejected' | null;
}

export interface CoinTransaction {
  id: string;
  user_id: string;
  amount: number;
  reason: string;
  game_slug: string | null;
  created_at: string;
}

export interface GameSave {
  id: string;
  user_id: string;
  game_slug: string;
  high_score: number;
  save_data: Record<string, unknown>;
  last_active_at: string;
  updated_at: string;
}
