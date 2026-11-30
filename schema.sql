-- 乡音 · 方言收藏馆：Function 后端数据库结构（不含任何 DML）。
-- 迁移输入仅使用平台支持的 DDL 子集。

CREATE TABLE app.profiles (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name text NOT NULL,
  role text NOT NULL,
  collection_public boolean NOT NULL,
  collection_ids jsonb NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE app.languages (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  sort_order integer NOT NULL,
  active boolean NOT NULL
);

CREATE TABLE app.regions (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  map_key text NOT NULL,
  sort_order integer NOT NULL
);

CREATE TABLE app.collection_items (
  id uuid PRIMARY KEY,
  title text NOT NULL,
  summary text NOT NULL,
  content_type text NOT NULL,
  media_type text NULL,
  language_id uuid NULL,
  region_id uuid NOT NULL,
  translation_zh text NULL,
  subtitle_segments jsonb NULL,
  culture_context text NULL,
  visual_type text NULL,
  private_audio_key text NOT NULL,
  public_audio_url text NULL,
  private_visual_key text NULL,
  public_visual_url text NULL,
  audio_duration_seconds integer NULL,
  recording_authorized boolean NOT NULL,
  submitter_id uuid NOT NULL,
  submitter_credit_mode text NOT NULL,
  submitter_public_name text NULL,
  status text NOT NULL,
  visibility text NOT NULL,
  featured boolean NOT NULL,
  published_at timestamptz NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE app.review_logs (
  id uuid PRIMARY KEY,
  collection_item_id uuid NOT NULL,
  reviewer_id uuid NOT NULL,
  action text NOT NULL,
  reason text NULL,
  from_status text NOT NULL,
  to_status text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE app.sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz NULL
);

CREATE TABLE app.auth_limiter (
  key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  attempt_count integer NOT NULL
);

CREATE TABLE app.meta (
  key text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE app.seed_state (
  key text PRIMARY KEY,
  value text NOT NULL
);

CREATE INDEX profiles_created_at_idx ON app.profiles (created_at);
CREATE INDEX languages_sort_order_idx ON app.languages (sort_order);
CREATE INDEX regions_sort_order_idx ON app.regions (sort_order);
CREATE INDEX collection_items_status_idx ON app.collection_items (status);
CREATE INDEX collection_items_visibility_idx ON app.collection_items (visibility);
CREATE INDEX collection_items_submitter_idx ON app.collection_items (submitter_id);
CREATE INDEX collection_items_language_idx ON app.collection_items (language_id);
CREATE INDEX collection_items_region_idx ON app.collection_items (region_id);
CREATE INDEX collection_items_created_at_idx ON app.collection_items (created_at);
CREATE INDEX review_logs_item_idx ON app.review_logs (collection_item_id);
CREATE INDEX review_logs_created_at_idx ON app.review_logs (created_at);
CREATE INDEX sessions_user_idx ON app.sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON app.sessions (expires_at);
