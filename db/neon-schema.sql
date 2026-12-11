-- =============================================================================
-- GrantFlow AI — Multi-Tenant SaaS Database Schema for Neon (PostgreSQL 16+)
-- =============================================================================
-- Quick Setup after downloading:
--   1. Create a Neon project at https://console.neon.tech
--   2. Copy your pooled or direct connection string into .env as DATABASE_URL
--   3. Apply this schema:
--        psql "$DATABASE_URL" -f db/neon-schema.sql
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$ BEGIN
  CREATE TYPE tenant_plan AS ENUM ('Starter', 'Growth NGO', 'Enterprise Consortium');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE member_role AS ENUM ('Owner', 'Grant Manager', 'Program Director', 'Reviewer');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE member_status AS ENUM ('Active', 'Invited');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE language_code AS ENUM ('en', 'fr');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. Core SaaS Tenants & Users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  plan tenant_plan NOT NULL DEFAULT 'Starter',
  region TEXT NOT NULL DEFAULT 'Global',
  primary_language language_code NOT NULL DEFAULT 'en',
  ai_generations_used INTEGER NOT NULL DEFAULT 0,
  ai_generations_limit INTEGER NOT NULL DEFAULT 50,
  vault_storage_used_mb NUMERIC(10,2) NOT NULL DEFAULT 0,
  vault_storage_limit_mb NUMERIC(10,2) NOT NULL DEFAULT 500,
  seats_limit INTEGER NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  initials TEXT NOT NULL,
  preferred_language language_code NOT NULL DEFAULT 'en',
  password_hash TEXT, -- Populate when connecting BetterAuth / Clerk / Lucia / custom Auth
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  member_name TEXT NOT NULL,
  member_email TEXT NOT NULL,
  initials TEXT NOT NULL,
  role member_role NOT NULL DEFAULT 'Program Director',
  status member_status NOT NULL DEFAULT 'Active',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, member_email)
);

CREATE INDEX IF NOT EXISTS idx_memberships_tenant ON tenant_memberships(tenant_id);

-- -----------------------------------------------------------------------------
-- 2. Tenant-Scoped Organization Profile & Knowledge Vault
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ngo_profiles (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  legal_name TEXT NOT NULL,
  ein TEXT NOT NULL,
  tax_status TEXT NOT NULL,
  uei_number TEXT NOT NULL DEFAULT '',
  founded_year INTEGER NOT NULL DEFAULT 2018,
  operating_budget TEXT NOT NULL DEFAULT '',
  overhead_ratio TEXT NOT NULL DEFAULT '',
  program_director TEXT NOT NULL,
  director_initials TEXT NOT NULL,
  director_role TEXT NOT NULL DEFAULT 'Program Director',
  contact_email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  headquarters_location TEXT NOT NULL DEFAULT '',
  mission_narrative TEXT NOT NULL DEFAULT '',
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS knowledge_vault_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('pdf', 'xlsx', 'slides', 'doc')),
  category TEXT NOT NULL CHECK (category IN ('Past Grant', 'Master Budget', 'Pitch Deck', 'Financial Statement', 'Tax & Legal')),
  size_label TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  summary TEXT,
  storage_key TEXT, -- Optional S3/R2/Vercel Blob reference
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_tenant ON knowledge_vault_documents(tenant_id);

-- -----------------------------------------------------------------------------
-- 3. Tenant-Scoped Grants, Proposals & Portal Submissions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grant_opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  funder TEXT NOT NULL,
  categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  match_score INTEGER NOT NULL DEFAULT 85,
  eligibility_status TEXT NOT NULL DEFAULT 'Eligible',
  eligibility_criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
  deadline TEXT NOT NULL,
  days_left INTEGER NOT NULL DEFAULT 30,
  amount INTEGER NOT NULL DEFAULT 100000,
  duration TEXT NOT NULL DEFAULT '12 Months',
  summary TEXT NOT NULL DEFAULT '',
  rfp_prompt TEXT NOT NULL DEFAULT '',
  portal_url TEXT NOT NULL DEFAULT '',
  saved BOOLEAN NOT NULL DEFAULT FALSE,
  applied BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_grants_tenant ON grant_opportunities(tenant_id);

CREATE TABLE IF NOT EXISTS proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  grant_id UUID REFERENCES grant_opportunities(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  funder_name TEXT NOT NULL,
  requested_amount TEXT NOT NULL,
  duration TEXT NOT NULL,
  confidence_score INTEGER NOT NULL DEFAULT 90,
  word_count INTEGER NOT NULL DEFAULT 0,
  language TEXT NOT NULL DEFAULT 'en',
  executive_summary TEXT NOT NULL,
  project_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  budget JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_budget INTEGER NOT NULL DEFAULT 0,
  critique JSONB,
  status TEXT NOT NULL DEFAULT 'Draft Ready',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proposals_tenant ON proposals(tenant_id);

CREATE TABLE IF NOT EXISTS portal_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  proposal_id UUID REFERENCES proposals(id) ON DELETE SET NULL,
  form_url TEXT NOT NULL,
  portal_name TEXT NOT NULL,
  fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  confirmation_code TEXT,
  submitted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_tenant ON portal_submissions(tenant_id);

-- -----------------------------------------------------------------------------
-- 4. PostgreSQL Row-Level Security (RLS) for Strict Tenant Isolation
-- -----------------------------------------------------------------------------
-- Set session tenant per request inside your Neon transaction:
--   SET LOCAL app.current_tenant_id = '<tenant-uuid>';

CREATE OR REPLACE FUNCTION current_app_tenant_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_tenant_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE ngo_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_vault_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE grant_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_memberships ON tenant_memberships;
CREATE POLICY tenant_isolation_memberships ON tenant_memberships
  USING (tenant_id = current_app_tenant_id())
  WITH CHECK (tenant_id = current_app_tenant_id());

DROP POLICY IF EXISTS tenant_isolation_profiles ON ngo_profiles;
CREATE POLICY tenant_isolation_profiles ON ngo_profiles
  USING (tenant_id = current_app_tenant_id())
  WITH CHECK (tenant_id = current_app_tenant_id());

DROP POLICY IF EXISTS tenant_isolation_vault ON knowledge_vault_documents;
CREATE POLICY tenant_isolation_vault ON knowledge_vault_documents
  USING (tenant_id = current_app_tenant_id())
  WITH CHECK (tenant_id = current_app_tenant_id());

DROP POLICY IF EXISTS tenant_isolation_grants ON grant_opportunities;
CREATE POLICY tenant_isolation_grants ON grant_opportunities
  USING (tenant_id = current_app_tenant_id())
  WITH CHECK (tenant_id = current_app_tenant_id());

DROP POLICY IF EXISTS tenant_isolation_proposals ON proposals;
CREATE POLICY tenant_isolation_proposals ON proposals
  USING (tenant_id = current_app_tenant_id())
  WITH CHECK (tenant_id = current_app_tenant_id());

DROP POLICY IF EXISTS tenant_isolation_submissions ON portal_submissions;
CREATE POLICY tenant_isolation_submissions ON portal_submissions
  USING (tenant_id = current_app_tenant_id())
  WITH CHECK (tenant_id = current_app_tenant_id());
