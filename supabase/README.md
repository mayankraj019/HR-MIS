# Supabase Database Migrations & Version Control Practices

**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat)  

---

## 1. Overview & Tooling

Database schema changes in HR MIS are strictly version-controlled using the **Supabase CLI**. All schema definitions, indexes, extensions, triggers, and Row Level Security (RLS) policies live in declarative `.sql` files under `supabase/migrations/`.

---

## 2. Local Development Workflow

### Prerequisites
Install the Supabase CLI:
```bash
# macOS (via Homebrew)
brew install supabase/tap/supabase

# Or via npm
npm install -g supabase
```

### Starting the Local Environment
Docker must be running on your machine:
```bash
# Start local PostgreSQL, GoTrue Auth, Storage, and Studio
supabase start
```
Upon start, Supabase Studio is accessible at `http://localhost:54323`.

### Applying Migrations & Seed Data
```bash
# Reset local DB to clean state and re-run all migrations + seed.sql
supabase db reset
```

---

## 3. Creating New Migrations

Always generate timestamps and descriptive names:
```bash
supabase migration new add_training_management_module
```
This generates `supabase/migrations/<timestamp>_add_training_management_module.sql`.

### Migration Best Practices:
1. **Idempotency**: Use `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and `ADD COLUMN IF NOT EXISTS`.
2. **Row Level Security**: Every new table MUST have `ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;`.
3. **Audit Trail**: Every operational table mutation should record an audit entry in `system_activity_logs`.
4. **Zero Client-Wins**: Do not rely on Last-Write-Wins; enforce server validations and unique constraints for idempotent submissions.

---

## 4. Generating TypeScript Database Types

Keep `src/types/database.ts` in sync with PostgreSQL schema changes:
```bash
# Local schema generation
supabase gen types typescript --local > src/types/database.ts

# Or against remote linked project
supabase gen types typescript --project-id <your-project-ref> > src/types/database.ts
```

---

## 5. Deployment to Staging & Production

```bash
# Link local repo to remote Supabase project
supabase link --project-ref <supabase-project-id>

# Push pending migrations to remote
supabase db push
```
