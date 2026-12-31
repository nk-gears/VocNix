export type EventStatus = 'draft' | 'scheduled' | 'live' | 'ended' | 'expired';
export type RoomStatus = 'idle' | 'live' | 'paused' | 'ended';
export type SessionStatus = 'live' | 'paused' | 'stopped';
export type MemberRole = 'owner' | 'admin' | 'translator' | 'viewer';
export type OrgStatus = 'active' | 'inactive' | 'suspended' | 'delinquent';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export type UserRole = 'admin' | 'super_admin';

export interface Profile {
  id: string;
  username: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
  role: UserRole;
  organization_id?: string;
  phone?: string;
  status?: 'active' | 'inactive' | 'suspended' | 'disabled';
  created_at: string;
  updated_at: string;
}

export interface Plan {
  id: string;
  name: string;
  slug: string;
  billing_period?: string;
  max_events: number;
  max_concurrent_rooms: number;
  monthly_minute_quota: number;
  price_cents: number;
  price_inr?: number;
  price_label?: string;
  duration_hours?: number;
  duration_label?: string;
  max_event_duration_minutes?: number;
  max_listeners?: number;
  max_translators?: number;
  max_languages?: number;
  events_per_day_label?: string;
  key_capabilities?: string;
  audience_support_note?: string;
  is_unlimited?: boolean;
  isUnlimited?: boolean;
  additional_duration_rate?: {
    block_minutes: number;
    price_inr: number;
  };
  features?: string[];
  created_at: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan_id?: string;
  plan_slug?: string;
  trial_ends_at?: string;
  status: OrgStatus;
  admin_name?: string;
  admin_email?: string;
  contact_number?: string;
  logo_url?: string;
  admin_user_id?: string;
  is_demo?: boolean;
  isDemo?: boolean;
  use_mono?: boolean;
  useMono?: boolean;
  livekit_config_id?: string | null;
  livekitConfigId?: string | null;
  last_usage_reset_at?: string;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  profile_id: string;
  role: MemberRole;
  created_at: string;
}

export interface Subscription {
  id: string;
  organization_id: string;
  plan_id: string;
  status: 'active' | 'past_due' | 'canceled';
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export interface Event {
  id: string;
  organization_id: string;
  title: string;
  description?: string;
  scheduled_start: string;
  scheduled_end?: string;
  status: EventStatus;
  public_access_token: string;
  is_demo?: boolean;
  isDemo?: boolean;
  use_mono?: boolean;
  useMono?: boolean;
  translator_password?: string;
  translatorPassword?: string;
  livekit_config_id?: string | null;
  livekitConfigId?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventLanguage {
  id: string;
  event_id: string;
  language_code: string;
  language_name: string;
  created_at: string;
}

export interface TranslationRoom {
  id: string;
  event_id: string;
  event_language_id: string;
  livekit_room_name: string;
  secure_room_token: string;
  status: RoomStatus;
  active_listener_count: number;
  created_at: string;
  updated_at: string;
}

export interface Translator {
  id: string;
  organization_id: string;
  full_name: string;
  email: string;
  native_languages: string[];
  status: 'active' | 'inactive';
  created_at: string;
}

export interface TranslatorAssignment {
  id: string;
  translation_room_id: string;
  translator_id: string;
  assigned_at: string;
}

export interface TranslatorSession {
  id: string;
  translation_room_id: string;
  translator_id?: string;
  status: SessionStatus;
  started_at: string;
  last_heartbeat_at?: string;
  paused_at?: string;
  ended_at?: string;
  duration_seconds: number;
  created_at: string;
}

export interface AudienceSession {
  id: string;
  translation_room_id: string;
  session_key: string;
  joined_at: string;
  left_at?: string;
  last_heartbeat_at?: string;
  ip_hash?: string;
  ip_address?: string | null;
  location?: string | null;
  user_agent?: string | null;
  device_type?: string | null;
  device_model?: string | null;
  browser_name?: string | null;
  os_name?: string | null;
  created_at: string;
}

export interface UsageRecord {
  id: string;
  organization_id: string;
  event_id?: string;
  translation_room_id?: string;
  translator_session_id?: string;
  minutes_used: number;
  recorded_at: string;
}

export interface ActivityLog {
  id: string;
  organization_id: string;
  event_type: string;
  description: string;
  metadata: Record<string, any>;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  organization_id: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  created_at: string;
  updated_at: string;
}

export interface RoomAnnouncement {
  id: string;
  room_id: string;
  sender_name?: string;
  language_code?: string;
  message: string;
  created_at: string;
}

export interface LiveKitServerConfig {
  id: string;
  name: string;
  url: string;
  api_key: string;
  api_secret: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface PublicLiveKitServerConfig {
  id: string;
  name: string;
  url: string;
  apiKey: string;
  api_key: string;
  isDefault: boolean;
  is_default: boolean;
  hasSecret: boolean;
  created_at: string;
  updated_at: string;
}

