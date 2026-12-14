# KAM Team CEO Dashboard

An executive dashboard for KAM Team covering five leadership pillars (**CGO**, **COO**, **CFO**, **CHRO**, **CTO**) and an **Executive Overview** landing view with Red/Amber/Green thresholds, 8-period historical trends, executive commentary, and period drill-down.

The dashboard is part of the KAM ERP: it is built into **`erp/ceo/`**, shares the ERP login, and opens only for users who hold `ceo.dashboard.view` (the CEO and the five chiefs). Everyone else is refused; client accounts are sent to the portal.

## Sign-in and where each user lands

Opening the site (`/` or `/erp/`) shows the **ERP sign-in page** (`erp/auth/`). After sign-in each user goes straight to their home system:

| User type | Home |
|---|---|
| CEO | CEO dashboard (`erp/ceo/`) |
| CGO, CFO, COO, CHRO, CTO | their own desk (`erp/cgo/`, `erp/cfo/`, …) |
| FIN | CFO desk · HR → CHRO desk · SALES → CGO desk · IT → CTO desk |
| ACCTMGR, PM, QA, QAENG, DIVMGR, STAFF | COO desk |
| CLIENT | client portal (`erp/portal/`) |

People who can open more than one system switch with the **SYSTEMS** menu in each ERP top bar; in the CEO dashboard, **ERP SYSTEMS · LOG OUT** in the sidebar opens the list (`erp/auth/?choose=1`). The routing table is `HOME` in `erp/auth/js/login.js`.

## Building

The root `index.html` and `src/` are the **source**; Apache never serves them as the app (opening the site redirects to the sign-in page via `index.php`).

1. `npm install` (once), then `npm run build` after every change to `src/` or `public/`.
2. The build writes to `erp/ceo/` (it empties that folder first: never edit files there; edit `src/` and `public/` instead). `public/api/` becomes `erp/ceo/api/`; `public/data/mock.json` is the offline sample shown only when PHP is unavailable.
3. On XAMPP: open **http://localhost/KAMTEAM_ERP/**, sign in as a chief, and the dashboard shows **● LIVE**.

## API

`erp/ceo/api/*.php` follow the ERP rules: `const APP_SYSTEM = 'ceo'`, the shared `erp/shared/auth.php`, then `ceo_guard()` (GET only, login required, `ceo.dashboard.view` required). Database settings come from the ERP `config.php` (outside the web root); there is no separate dashboard config. A signed-out visitor is sent to the sign-in page, never shown sample data.

## Database (MySQL 8.0+ / MariaDB 10.4+)

1. **Use the ERP database.** The dashboard has no SQL files of its own. It reads `ERP_num2020`, created by `erp/sql/ERP_num2020_Full_Schema.sql`, which holds every table it needs (`cgo_tb1`, `coo_tb1`, `cfo_tb1`, `chro_tb1`, `cto_tb1`, `targets_tb1`, `commentary_tb1`) and the `vw_ceo_dashboard1` view. Set it up as described in `erp/cto/README.md`; for sample data import the five ERP seeds (`erp/<system>/sql/seed.sql`). The chiefs' ERP systems publish the real KPI rows each month.
   - The old dashboard scripts (`00_schema.sql` to `03_seed.sql`) were retired: they used an outdated `users_tb1` layout and would have added a second, conflicting set of KPI rows.
2. **Create a read-only database user** and map it in the ERP `config.php`: `'db_users' => [..., 'ceo' => ['erp_ceo', '…']]`.
   ```sql
   CREATE USER 'erp_ceo'@'localhost' IDENTIFIED BY '<strong password>';
   GRANT SELECT ON ERP_num2020.vw_ceo_dashboard1 TO 'erp_ceo'@'localhost';
   GRANT SELECT ON ERP_num2020.cgo_tb1  TO 'erp_ceo'@'localhost';
   GRANT SELECT ON ERP_num2020.coo_tb1  TO 'erp_ceo'@'localhost';
   GRANT SELECT ON ERP_num2020.cfo_tb1  TO 'erp_ceo'@'localhost';
   GRANT SELECT ON ERP_num2020.chro_tb1 TO 'erp_ceo'@'localhost';
   GRANT SELECT ON ERP_num2020.cto_tb1  TO 'erp_ceo'@'localhost';
   GRANT SELECT ON ERP_num2020.targets_tb1    TO 'erp_ceo'@'localhost';
   GRANT SELECT ON ERP_num2020.commentary_tb1 TO 'erp_ceo'@'localhost';
   -- the login check (shared/auth.php current_user) and commentary authors:
   GRANT SELECT (Uid1, Uname1, Unamefull1, Utype1, Uemail1, Ustats1, Usess1, Upermission1, Umfa1) ON ERP_num2020.users_tb1 TO 'erp_ceo'@'localhost';
   GRANT SELECT (EMPid1, AccountUid1, Title1, Division1) ON ERP_num2020.chro_employees_tb1 TO 'erp_ceo'@'localhost';
   ```
   No password hashes (`Upass1`) are readable, and nothing is writable. `Umfa1` is needed only for an "is MFA on" check; its value stays encrypted.

## Deploying

Upload the `erp/` folder (including the built `erp/ceo/`) as described in `erp/cto/README.md`. Do not upload `src/`, `node_modules/`, `public/`, the root `index.html`, or any README file.

## Online: Vercel + Supabase (no MySQL)

The same pages and the same PHP files run online. Only the database is different: Supabase (PostgreSQL). XAMPP keeps working as before.

| Part | What it does |
|---|---|
| `vercel.json`, `vercel/build.mjs` | Builds the CEO dashboard and puts only pages, scripts, styles and videos in `online/` (PHP, SQL, guides and sample numbers are never public) |
| `api/index.php`, `api/php.ini` | Passes each `/erp/<system>/api/<name>.php` request to the original file (PHP 8.5, `vercel-php`) |
| `erp/shared/pg.php` | Rewrites the ERP's SQL for PostgreSQL while it runs |
| `erp/shared/pg_session.php` | Keeps sign-ins in `sessions_tb1` (encrypted) |
| `erp/sql/postgres/` | Supabase scripts, in this order: `01_schema.sql`, `02_data_part1` to `part6` (private, not on GitHub), `03_online_support.sql`, `04_custom_package.sql`, `05_ceo_manalese.sql` |

**Vercel → Settings → Environment Variables**

| Name | Value |
|---|---|
| `DATABASE_URL` | Supabase → Connect → Transaction pooler address, with the database password in it |
| `APP_KEY` | The `app_key` of `C:\xampp\erp_private\config.php`. It must be the same key, or encrypted HR and vault fields cannot be read |
| `TEST_SKIP_MFA` | `1` = no authenticator code, for testing only. **Delete it before real client data goes in** |

Online limits: a file upload can be about 4 MB (add a link for larger files). Uploaded files are stored in `filedata_tb1`; files uploaded on XAMPP stay on that PC. New SQL in the ERP must also work through `erp/shared/pg.php`: test it on both databases.
