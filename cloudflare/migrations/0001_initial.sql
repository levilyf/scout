-- Scout Cloudflare D1 initial schema. Applied to the scout-app database.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY NOT NULL,
  auto_share_confirmed_purchases INTEGER NOT NULL DEFAULT 0 CHECK (auto_share_confirmed_purchases IN (0,1)),
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'manual' CHECK (type IN ('cash','bank','wallet','manual')),
  currency TEXT NOT NULL, opening_balance_minor INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance_minor >= 0),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS accounts_user_idx ON accounts(user_id, created_at);
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, account_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense','income','transfer')),
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','ignored')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0), currency TEXT NOT NULL,
  category TEXT, merchant TEXT, description TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','sms','notification','import')),
  occurred_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(id)
);
CREATE INDEX IF NOT EXISTS transactions_user_date_idx ON transactions(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS transactions_account_idx ON transactions(user_id, account_id, occurred_at DESC);
CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0), currency TEXT NOT NULL,
  period TEXT NOT NULL CHECK (period IN ('weekly','monthly','yearly')), category TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS budgets_user_idx ON budgets(user_id, created_at);
CREATE TABLE IF NOT EXISTS friend_requests (
  id TEXT PRIMARY KEY NOT NULL, requester_id TEXT NOT NULL, recipient_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  CHECK (requester_id <> recipient_id), UNIQUE (requester_id, recipient_id)
);
CREATE INDEX IF NOT EXISTS friend_requests_recipient_idx ON friend_requests(recipient_id, status, created_at DESC);
CREATE TABLE IF NOT EXISTS friendships (
  user_low_id TEXT NOT NULL, user_high_id TEXT NOT NULL, created_at TEXT NOT NULL,
  CHECK (user_low_id < user_high_id), PRIMARY KEY (user_low_id, user_high_id)
);
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL,
  CHECK (blocker_id <> blocked_id), PRIMARY KEY (blocker_id, blocked_id)
);
CREATE TABLE IF NOT EXISTS purchase_posts (
  id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL, transaction_id TEXT NOT NULL UNIQUE,
  merchant TEXT NOT NULL, amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL, category TEXT, purchased_at TEXT NOT NULL, created_at TEXT NOT NULL,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id)
);
CREATE INDEX IF NOT EXISTS purchase_posts_owner_idx ON purchase_posts(owner_id, created_at DESC);
CREATE TABLE IF NOT EXISTS post_reactions (
  post_id TEXT NOT NULL, user_id TEXT NOT NULL,
  reaction TEXT NOT NULL CHECK (reaction IN ('like','fire','useful','funny')),
  created_at TEXT NOT NULL, PRIMARY KEY (post_id, user_id),
  FOREIGN KEY (post_id) REFERENCES purchase_posts(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS post_comments (
  id TEXT PRIMARY KEY NOT NULL, post_id TEXT NOT NULL, user_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 500), created_at TEXT NOT NULL,
  FOREIGN KEY (post_id) REFERENCES purchase_posts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS post_comments_post_idx ON post_comments(post_id, created_at);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY NOT NULL, reporter_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('profile','post','comment')),
  target_id TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL
);
