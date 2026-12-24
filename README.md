# CampusDrive

## 1. Project overview

Dhananjay Yadav · Section A · 2500321530064 · Problem 3 · CSE (AIML)

Private club workspaces with versioned files, measured storage and temporary download links.

## 2. System parameters

[config.js](config.js) defines 15 MB (15,000,000 bytes) per tenant, 10-minute links, 3 versions per name and PDF, PNG, JPG and DOCX uploads. Basic file signatures supplement extension checks. These checks do not validate whole documents or scan for malware.

## 3. Technical architecture

![Proposed deployment](architecture.png)

CampusDrive delivers SaaS to clubs on shared public cloud infrastructure. Planned layers follow.

| Layer | Platform | Model and purpose |
|---|---|---|
| Browser UI | Vercel | PaaS hosts static assets without a managed server of our own |
| REST service | Render | PaaS runs Node.js and supplies the deployed commit |
| Metadata | Supabase Postgres | Managed database (PaaS) keeps durable tenant records |
| Objects | Supabase Storage | Managed storage API (PaaS) holds private file bytes |

Each request authenticates against a stored session digest. Accounts belong to one workspace. The API derives the workspace from the credential and checks the session within that workspace before looking up files. A share grants access to one version until expiry or removal. Owners can distribute the reusable invitation. Members can read, write, share, restore and delete.

An upload calculates SHA-256 and reuses matching bytes only inside the same workspace. Quota counts distinct objects still referenced by any retained version. Restore promotes a version to current. Deletion releases unreferenced space. Revision checks reject stale concurrent writes with 409. Storage and Postgres writes are separate operations. An interrupted write or cleanup can leave unused objects requiring reconciliation.

## 4. Proof of zero cost

Local demo uses no paid services. Planned services are GitHub Free, Vercel Hobby, Render Free and Supabase Free. Verify the selected plans and add the no-card and no-paid-plan confirmation after deployment. Stop if a service asks for a card.

## 5. Scaling to 800 users

800 simultaneous 15 MB uploads could require 12 GB of buffers. The small API instance would likely run out of memory first. Concurrent updates to the same tenant can also conflict because every event rewrites one JSON record. Bound concurrent uploads, reserve quota in a database transaction, upload directly to private storage with short-lived permissions, then verify and finalize. Split activity into append-only rows with pagination. Stateless replicas can share the database behind a load balancer. More replicas cannot expand the storage or egress allowance. The assignment lists 1 GB of free storage, enough for only 66 full tenants.

## 6. Setup and API

Use Node 24. No npm dependencies. Run `npm run demo` and open http://127.0.0.1:3000. Demo mode binds to loopback and loses all state when stopped. Run `npm test` for isolated HTTP checks. Use sample files and a unique test password. Save the workspace ID for login. Joining requires the longer invite code. Signing in replaces the previous session for that account. Sessions expire after 24 hours.

### Cloud setup

1. In a fresh Supabase Free project run [schema.sql](schema.sql) once. Keep the campus bucket private. Use the legacy service_role JWT server-side only.
2. For local cloud testing copy .env.example to .env. Set SUPABASE_URL to the project origin, SUPABASE_SERVICE_ROLE_KEY to the server credential and FRONTEND_URL to http://localhost:3000. Run `npm start`. Only run demo mode for temporary data.
3. Connect the public repository to Render Free as a Node web service. Use `node --version` for build and `npm start` for start. Configure the same secrets and set FRONTEND_URL to the exact Vercel origin without trailing slash. RENDER_GIT_COMMIT should come from the hosting platform. PORT is optional and defaults to 3000.
4. Set base at the top of public/app.js to the Render HTTPS origin without a trailing slash. Publish public/ as a static Vercel project with no build step. Only public/ belongs on the frontend. Verify the production origin and CORS. The backend also serves a same-origin UI when base is empty.
5. Check /health against the public commit. Test cloud persistence after a restart, inspect obsolete object removal and retry a link after ten minutes. Use a dedicated test workspace. Freeze deployments and pushes after submission and keep the app accessible for seven days.

### HTTP interface

Auth endpoints take JSON. Send Authorization with Bearer followed by the returned token for protected endpoints.

| Method and route | Input or result |
|---|---|
| GET /health | Public roll_no, problem and short commit. Local fallback is local |
| POST /api/create | name, user, password → workspace ID and token |
| POST /api/join | code (invite), user, password → ID and token |
| POST /api/login | code (workspace ID), user, password → ID and token |
| POST /api/logout | Invalidate session |
| GET /api/files | Files, history, usage, activity and owner invitation |
| POST /api/files?name=report.pdf | Raw file bytes, returns usage |
| GET /api/tenants/{id}/usage | Used, remaining and quota in bytes |
| GET /api/files/{id}/download | Attachment, optional version query |
| GET /api/files/{id}/preview | PDF or image bytes, optional version query |
| POST /api/files/{id}/restore?version={versionId} | Promote saved version |
| POST /api/files/{id}/share | Public path and expiry in epoch milliseconds, optional version query |
| GET /s/{token} | Public download or 410 for expired or removed link |
| DELETE /api/files/{id} | Delete all versions and invalidate links |

## 7. Important links

[Local demo](http://127.0.0.1:3000) · [Local health](http://127.0.0.1:3000/health) · [Diagram](architecture.png)

[Public GitHub repository](https://github.com/dhananjay09x/cloud-project-Campus-Drive) · [Architecture PNG](https://github.com/dhananjay09x/cloud-project-Campus-Drive/blob/main/architecture.png)

Pending deployment and recording — public app, public health endpoint and demo video.

## 8. Declaration

AI assistance — OpenAI Codex interpreted the brief, generated the application, tests, diagram and documentation, and ran local checks. The student should describe their own contributions and confirm individual work and timing only if accurate.
