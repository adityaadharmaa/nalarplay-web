export type AdminTabKey = 'topup' | 'users' | 'developer' | 'games' | 'moderasi' | 'gateway';

export interface AdminProfile {
  id: string;
  username?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  email?: string | null;
  role?: string | null;
  coins?: number | null;
  diamonds?: number | null;
  is_vip?: boolean | null;
  is_banned?: boolean | null;
  created_at?: string | null;
}

export interface AdminTopupTx {
  id: string;
  order_id: string;
  user_id: string;
  package_name?: string | null;
  amount_idr?: number | null;
  coins_amount?: number | null;
  payment_method?: string | null;
  status?: string | null;
  created_at?: string | null;
}

export interface AdminGameItem {
  id: string;
  slug?: string | null;
  title: string;
  category?: string | null;
  description?: string | null;
  cover_url?: string | null;
  status?: string | null;
  is_active?: boolean | null;
  sort_order?: number | null;
  build_url?: string | null;
  developer_name?: string | null;
  engine_type?: string | null;
  orientation?: string | null;
  review_status?: string | null;
  created_at?: string | null;
}

export interface AdminCreatorClip {
  id: string;
  user_id: string;
  platform?: string | null;
  clip_url?: string | null;
  video_url?: string | null;
  views_count?: number | null;
  reward_coins?: number | null;
  status?: string | null;
  created_at?: string | null;
}

export interface AdminCommunityPost {
  id: string;
  user_id: string;
  title?: string | null;
  content?: string | null;
  body?: string | null;
  category?: string | null;
  likes_count?: number | null;
  is_pinned?: boolean | null;
  created_at?: string | null;
}

export interface AdminDeveloperApplication {
  id: string;
  userId?: string;
  user_id?: string;
  studioName?: string;
  studio_name?: string;
  portfolioUrl?: string | null;
  portfolio_url?: string | null;
  gameConcept?: string;
  game_concept?: string;
  contactInfo?: string;
  contact_info?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string | null;
  admin_note?: string | null;
  createdAt?: string;
  created_at?: string;
  reviewedAt?: string | null;
  reviewed_at?: string | null;
  applicantEmail?: string | null;
  applicantName?: string | null;
  applicant?: {
    email?: string | null;
    username?: string | null;
    displayName?: string | null;
    display_name?: string | null;
  } | null;
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => Promise<void> | void;
}
