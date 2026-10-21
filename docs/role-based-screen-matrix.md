# Enterprise HR MIS: Role-Based Screen & Permission Matrix

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status:** Approved Role-Based Access Control (RBAC) Matrix  
**Date:** October 2026  

---

## 1. Permission Code Legend

| Code | Permission Level | Description |
|:---:|:---|:---|
| **`C`** | **Create / Submit** | Can initiate and submit new records. |
| **`R`** | **Read / View** | Can view existing records within authorized geographic/project scope. |
| **`U`** | **Update / Edit** | Can amend drafts or regularize existing records. |
| **`A`** | **Approve / Reject** | Can formally approve, reject, or request revision on submitted items. |
| **`X`** | **Export** | Can export filtered datasets to Excel (XLSX) or PDF. |
| **`—`** | **No Access** | Module is hidden and API endpoint returns 403 Forbidden. |

---

## 2. Complete Screen Permission Matrix across all 7 Roles

| Sr | Page / Module Area | Sub-Module / Screen | Employee / Field Staff | Reporting Manager | HR Officer / Admin | Project Coordinator | Geography Team | Senior Management | System Admin |
|:---:|:---|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **1** | **Profile Entry** | Employee Profile Form | **R** (Own) | **R** (Team) | **C, R, U** | **R** (Project) | **R** (District) | **R** (All) | **C, R, U** |
| **2** | **Attendance** | GPS Check-in / Check-out | **C, R** (Own) | **R** (Team) | **R, U** (Admin) | **R** (Project) | **R** (District) | **R** (All) | **R** |
| **3.1** | **Activities** | Field Visit Form | **C, R, U** (Own)| **R** (Team) | **R** (All) | **R** (Project) | **R** (District) | **R** (All) | **R** |
| **3.2** | **Activities** | Daily Activity Reporting (DAR) | **C, R, U** (Own)| **R** (Team) | **R** (All) | **R** (Project) | **R** (District) | **R** (All) | **R** |
| **3.3** | **Activities** | Tour Plan Form | **C, R** (Own) | **A, R** (Team)| **R** (All) | **R** (Project) | **R** (District) | **R** (All) | **R** |
| **3.4** | **Activities** | Tour Report Form | **C, R** (Own) | **A, R** (Team)| **R** (All) | **R** (Project) | **R** (District) | **R** (All) | **R** |
| **4.1** | **Leave** | Leave Application Form | **C, R** (Own) | **A, R** (Team)| **R, U** (All)| **R** (Project) | **—** | **R** (All) | **R** |
| **4.2** | **Leave** | Balance Regularisation / Cancel | **C, R** (Own) | **A, R** (Team)| **C, R, U, A** | **—** | **—** | **R** (All) | **R** |
| **5.1** | **Training** | Need / Nomination Form | **C, R** (Own) | **C, R, A** | **C, R, U, A**| **R** (Project) | **—** | **R** (All) | **R** |
| **5.2** | **Training** | Participation / Record | **R** (Own) | **R** (Team) | **C, R, U** | **R** (Project) | **—** | **R** (All) | **R** |
| **6.1** | **Performance** | KRA Setting Form | **R** (Own) | **C, R, U, A** | **C, R, U** | **R** (Project) | **—** | **R** (All) | **R** |
| **6.2** | **Performance** | KRA Achievement / Review Form | **C, R** (Own) | **A, R, U** | **R** (All) | **R** (Project) | **—** | **R** (All) | **R** |
| **7.1** | **Work Planning**| Weekly / Monthly Work Plan | **C, R, U** (Own)| **A, R** (Team)| **R** (All) | **R** (Project) | **—** | **R** (All) | **R** |
| **7.2** | **Work Planning**| Task Assignment / Tracking | **R, U** (Own) | **C, R, U, A** | **R** (All) | **C, R, U** | **—** | **R** (All) | **R** |
| **8.1** | **Programme** | Employee–Project Mapping | **R** (Own) | **R** (Team) | **C, R, U** | **C, R, U** | **R** (District) | **R** (All) | **C, R, U** |
| **8.2** | **Programme** | Beneficiary / SHG / FPO Mapping| **C, R** (Own) | **R** (Team) | **R** (All) | **C, R, U** | **R** (District) | **R** (All) | **C, R, U** |
| **9.1** | **Meetings** | External / Convergence Meeting | **C, R** (Own) | **R** (Team) | **R** (All) | **C, R** | **R** (District) | **R** (All) | **R** |
| **9.2** | **Meetings** | Internal Meeting & Action Points| **C, R, U** (Own)| **C, R, U, A** | **C, R, U** | **C, R, U** | **R** (District) | **R** (All) | **R** |
| **10** | **Employee HR** | Self-Assessment Form | **C, R** (Own) | **R, A** (Team)| **R** (All) | **—** | **—** | **R** (All) | **R** |
| **11** | **HR Documents**| Employee Document Upload | **R** (Own) | **—** | **C, R, U** | **—** | **—** | **—** | **C, R, U** |
| **12** | **Onboarding** | Joining Checklist Form | **R** (Own) | **R** (Team) | **C, R, U, A**| **—** | **—** | **R** (All) | **C, R, U** |
| **13** | **Exit Mgmt** | Resignation / Exit Form | **C, R** (Own) | **R, A** (Team)| **C, R, U, A**| **—** | **—** | **R** (All) | **C, R, U** |
| **14** | **Compliance** | HR MIS Compliance Entry | **R** (Own) | **R** (Team) | **C, R, U** | **R** (Project) | **R** (District) | **R** (All) | **R** |
| **15.1**| **Reports** | Employee-wise Activity Report | **R** (Own) | **R, X** (Team)| **R, X** (All) | **R, X** | **R, X** | **R, X** (All) | **R, X** |
| **15.2**| **Reports** | Attendance & Working Days Report| **R** (Own) | **R, X** (Team)| **R, X** (All) | **R, X** | **R, X** | **R, X** (All) | **R, X** |
| **15.3**| **Reports** | Leave Utilisation Report | **R** (Own) | **R, X** (Team)| **R, X** (All) | **—** | **—** | **R, X** (All) | **R, X** |
| **15.4**| **Reports** | Tour & Field Movement Report | **R** (Own) | **R, X** (Team)| **R, X** (All) | **R, X** | **R, X** | **R, X** (All) | **R, X** |
| **15.5**| **Reports** | Employee Training Report | **R** (Own) | **R, X** (Team)| **R, X** (All) | **R, X** | **—** | **R, X** (All) | **R, X** |
| **15.6**| **Reports** | Performance / KRA Report | **R** (Own) | **R, X** (Team)| **R, X** (All) | **—** | **—** | **R, X** (All) | **R, X** |
| **15.7**| **Reports** | HR MIS Filtered Data Export | **—** | **X** (Team) | **X** (All) | **X** (Project) | **X** (District) | **X** (All) | **X** (All) |
| **16.1**| **User Mgmt** | User Role / Permission Form | **—** | **—** | **R** | **—** | **—** | **R** | **C, R, U, A** |
| **16.2**| **User Mgmt** | System Activity Log (Audit Trail)| **—** | **—** | **R** | **—** | **—** | **—** | **R** |
