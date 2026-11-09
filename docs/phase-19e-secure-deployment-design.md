# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19E — Secure Staging Deployment Architecture & Secret Management Design

**Document Reference:** `docs/phase-19e-secure-deployment-design.md`  
**Auditor / Engineering Roles:** DevOps Lead, Application Security Engineer, Database Security Architect  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19E — Staging Authorization and Deployment Readiness  
**Target Environments:** GitHub Actions CI/CD Runner (`staging` Environment), Supabase Cloud (`ap-south-1`)  
**Repository Baseline:** Branch `main`, Commit `c5e4aec` (25 sequential forward-only migrations)

---

## 1. Scope & Objective

This specification details the **Secure Deployment Pipeline Design** enabling authorized BAIF administrators to configure protected staging credentials and execute database migrations without exposing secret keys in logs, repository commits, or chat sessions.

In compliance with **Non-Negotiable Rule 3**:
* Secret names and structural patterns are fully documented herein.
* **Under no circumstances are actual credential values printed, logged, or committed.**
* Remote database migrations are strictly decoupled from developer workstations and executed exclusively within protected, isolated CI/CD runners.

---

## 2. CI/CD Architecture & Secret Environment Isolation

```mermaid
flowchart TD
    subgraph Admin ["Authorized BAIF Administration"]
        AuthMgt["BAIF Leadership Approval"]
        Vault["Secure Secret Injection"]
    end

    subgraph GitHub ["GitHub Enterprise Repository"]
        ProtectedEnv["GitHub Environment: 'staging'"]
        ManualGate["Required Reviewers Gate (IT Lead Sign-off)"]
        Runner["Isolated Ubuntu Runner"]
        Workflow[".github/workflows/staging-deploy.yml"]
    end

    subgraph Cloud ["Supabase Cloud Infrastructure (AWS Mumbai ap-south-1)"]
        Direct5432["PostgreSQL 16 Direct Port 5432"]
        LiveDB[("Target Staging DB (ubkrrwqfidedlvdgmwxj)")]
    end

    AuthMgt -->|Grants Formal Sign-Off| ManualGate
    Vault -->|Injects Secrets (Masked)| ProtectedEnv
    ProtectedEnv --> ManualGate
    ManualGate -->|Authorizes Trigger| Runner
    Workflow --> Runner
    Runner -->|Pre-Execution Identity Probe| Direct5432
    Direct5432 --> LiveDB
    Runner -->|Applies Migrations 10-25 in Transaction Blocks| Direct5432
```

---

## 3. Required Environment Secret Inventory

To execute migrations safely, the authorized administrator must populate the following secrets within the **`staging`** GitHub Environment (`Settings -> Environments -> staging -> Environment Secrets`):

```
+----------------------------------------------------------------------------------------------------+
|                                    REQUIRED ENVIRONMENT SECRETS                                    |
+-------------------------------+-------------------+------------------------------------------------+
| Secret Name                   | Scope / Target    | Purpose & Technical Contract                   |
+-------------------------------+-------------------+------------------------------------------------+
| `STAGING_DATABASE_DIRECT_URL` | Runner Direct DDL | Direct unpooled PostgreSQL connection string   |
|                               | (Port 5432)       | required for DDL statements requiring locks.   |
|                               |                   | Format: `postgresql://postgres.[ref]:[pw]...`   |
+-------------------------------+-------------------+------------------------------------------------+
| `STAGING_SUPABASE_URL`        | Runner REST API   | Canonical HTTPS endpoint for API verification. |
|                               | (HTTPS Port 443)  | Value: `https://ubkrrwqfidedlvdgmwxj.supabase.co` |
+-------------------------------+-------------------+------------------------------------------------+
| `STAGING_SUPABASE_SERVICE_ROLE_KEY`| Admin API    | Privileged Supabase JWT for admin tasks and    |
|                               | (HTTPS Port 443)  | storage bucket provisioning. Bypasses RLS.     |
+-------------------------------+-------------------+------------------------------------------------+
| `STAGING_PROJECT_REF`         | Identity Guard    | Explicit project ref string for pre-execution  |
|                               |                   | guard validation (`ubkrrwqfidedlvdgmwxj`).     |
+-------------------------------+-------------------+------------------------------------------------+
```

---

## 4. Protected Environment Governance & Manual Approval Gate

To eliminate accidental, unauthorized, or rogue deployments, the GitHub Actions `staging` environment must be configured with strict governance rules:

### 4.1 Protection Rules Configuration
1. **Required Reviewers (Manual Approval Gate):**
   - Direct execution is halted automatically.
   - The workflow dispatches an approval notification to the designated approver (BAIF IT Operations Lead).
   - The deployment cannot commence until the approver clicks **Approve and Deploy**.
2. **Branch Restriction:**
   - Deployments are restricted exclusively to protected branch `main`. Pull request branches and developer feature branches cannot access staging secrets.
3. **Environment Secrets Scope:**
   - Secrets are isolated to the `staging` environment. They cannot be queried by standard build or lint workflows.

---

## 5. Automated Identity Probe & Pre-Execution Guard

The deployment runner must execute automated, programmatic identity and environment checks before issuing any SQL commands:

```bash
# Programmatic Pre-Execution Identity Guard (staging-deploy.yml)
- name: Verify Target Identity & Guard Production
  run: |
    # 1. Mask sensitive connection string in GitHub Actions output
    echo "::add-mask::${{ secrets.STAGING_DATABASE_DIRECT_URL }}"
    echo "::add-mask::${{ secrets.STAGING_SUPABASE_SERVICE_ROLE_KEY }}"

    # 2. Extract project ref from direct URL
    PROJECT_REF=$(echo "${{ secrets.STAGING_DATABASE_DIRECT_URL }}" | sed -E 's/.*postgres\.([a-zA-Z0-9]+):.*/\1/')
    
    # 3. Assert project ref exactly matches authorized staging reference
    if [ "$PROJECT_REF" != "ubkrrwqfidedlvdgmwxj" ]; then
      echo "::error::CRITICAL FAILURE: Target project ref '$PROJECT_REF' does not match authorized staging ref 'ubkrrwqfidedlvdgmwxj'!"
      exit 1
    fi

    # 4. Assert host is NOT production
    if [[ "${{ secrets.STAGING_SUPABASE_URL }}" == *"prod"* ]]; then
      echo "::error::CRITICAL FAILURE: Target URL contains 'prod'! Production deployment is strictly blocked!"
      exit 1
    fi

    echo "Target identity verified successfully: Project Ref ubkrrwqfidedlvdgmwxj (Staging)."
```

---

## 6. Safe Logging, Redaction Standards & Failure Handling

### 6.1 Native Secret Masking
* The runner invokes `::add-mask::` on all credentials immediately upon loading environment secrets.
* Any accidental output of the connection string or service role key in stdout or stderr is automatically replaced by `***` in the CI/CD execution log.

### 6.2 Transactional Enclosure & Failure Recovery
* **Transactional Atomicity:** Migrations 10–25 are executed using `psql -v ON_ERROR_STOP=1 --single-transaction` or `supabase db push`.
* **Immediate Stop on Failure:** If any migration statement fails:
  1. The transaction automatically rolls back.
  2. The runner immediately halts execution with exit code 1.
  3. No subsequent migrations are attempted.
  4. The error message is captured, redacted, and logged for engineering review.
* **Strict Forward-Only Policy:** Automated down-migrations are strictly prohibited. Inconsistencies are remediated exclusively via forward-only fix migrations.

