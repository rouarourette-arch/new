# Nestora API integration reference (B10)

This reference was checked against the current NestJS controllers and DTOs. Base URL is `/api`. Protected routes accept the HttpOnly `nestora_session` cookie or `Authorization: Bearer <JWT>`. Requests are validated with the global whitelist pipe: unknown DTO fields are rejected (`400`). `:id`, `:workspaceId`, and similar path values are identifiers. Workspace scoped APIs also enforce active workspace membership and, where noted, the required permission from that workspace's role.

## Response and error conventions

Responses are not wrapped uniformly: use the exact named property shown in each controller (such as `workspace`, `member`, `request`, `assignments`), or the direct service result where called out. Nest exceptions produce the global error envelope `{ "statusCode": number, "message": string|string[], "error": string }`. Common statuses: `400` invalid DTO/state, `401` missing/invalid authentication, `403` permission denial, `404` hidden or missing resource, `409` conflicting state, and `429` rate limit. Some routes return `201` for POST create; others explicitly return `200`. See controller annotations for status overrides.

## Authentication

| Method / path | Access | Request | Success |
|---|---|---|---|
| `POST /auth/register` | Public | `RegisterDto`, e.g. `{fullName,email,password,confirmPassword?}` | `201 {user,accessToken}` and sets session cookie. Account-only registration; no workspace is created. |
| `POST /auth/login` | Public | `LoginDto {email,password}` | `200 {user,accessToken}` and sets cookie. Replaces the single active session. User has boolean `platformAdmin` and `isPlatformAdmin`. |
| `POST /auth/logout` | Public (cookie/token optional) | Cookie or bearer token | `200 {message}`; invalidates session when valid token supplied. |
| `GET /auth/me` | Authenticated | — | `200 {user}`; current safe user, boolean `platformAdmin` and `isPlatformAdmin`. |
| `POST /auth/forgot-password` | Public | `ForgotPasswordDto {email}` | `200 {message}` generic regardless of account; never returns token. |
| `GET /auth/dev/password-reset-link?email=...` | Development only | email query | `200 {url}` for the local development reset link; returns `404` outside development and is never included in the Forgot Password response. |
| `POST /auth/reset-password/validate` | Public | `{token}` | `200 {valid}`; checks the SHA-256 token hash and expiry without consuming the token. |
| `POST /auth/reset-password` | Public | `ResetPasswordDto {token,password,confirmPassword}` | `200 {message}`; consumes token and invalidates sessions. |
| `PATCH /auth/change-password` | Authenticated | `ChangePasswordDto` (`currentPassword`, `newPassword`, confirmation per DTO) | `200 {message}`; invalidates sessions. |

Login/register rate limits are 20/15 min and 10/hour per IP; forgot/reset limits are 5/15 min (localhost exempted by server configuration). The public forgot page is `/auth/forgot-password`; password reset emails target `${FRONTEND_URL}/mail/:token` (development always uses `http://localhost:3001`). In development, the generated URL is AES-GCM encrypted in a gitignored local file keyed by the persisted SHA-256 token hash, allowing lookup to survive backend restarts and temp-directory cleanup. `GET /auth/dev/password-reset-link?email=...` first finds the active, unexpired database record for that user, then returns only its matching development URL. Without SMTP, local development skips delivery but retains the hashed token. In production, SMTP must be configured, failed deliveries clear the newly created token, and no API returns a raw token. `POST /auth/reset-password/validate` validates without consuming; `POST /auth/reset-password` consumes on successful password change. SMTP env vars: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `FRONTEND_URL`. Real SMTP delivery is **NOT TESTED** until valid provider credentials are configured.

## Users

All routes authenticated. `GET /users/me` returns `{profile}`; `PATCH /users/me` accepts `UpdateProfileDto` and returns `{profile}`. `GET /users/me/settings` returns `{settings}`; `PATCH /users/me/settings` accepts `UpdateSettingsDto` and returns `{settings}`. User services select current user's data only.

## Workspaces and discovery

All routes below require authentication. Workspace create requires no existing workspace membership. Example BUILDING body: `{ "name":"Harbor House", "type":"BUILDING", "address":"10 Oak Street", "city":"Lyon", "numberOfFloors":6 }`; LIVING requires `name` and `type:"LIVING"`, with no fabricated location fields. DTO: `CreateWorkspaceDto`; types are `LIVING`, `BUILDING` (legacy `HOUSEHOLD` input alias accepted). Success `201 {workspace}` includes specialization and creator's active `myMembership`/OWNER data.

| Method / path | Access | Request / response |
|---|---|---|
| `GET /workspaces` | Authenticated | `200 {workspaces}`; only active accessible memberships, with `type`, specialization, and `myMembership {id,role,status,joinedAt}`. |
| `GET /workspaces/discovery?type=LIVING&search=oak&page=1&limit=20&sort=NEWEST` | Authenticated, membership not required | `200 {workspaces:[{id,name,description,type,allowJoinRequests}],pagination:{page,limit,total,totalPages}}`; filters: `LIVING|BUILDING`; sort `NEWEST|NAME_ASC|NAME_DESC`, max limit 50. |
| `GET /workspaces/:id/public` | Authenticated; discoverable details or authorized platform-admin policy | `200 {workspace:{id,name,description,type,allowJoinRequests}}`; hidden/private IDs yield `404`. No member, finance, or sensitive household/building detail. |
| `GET /workspaces/:id` | Active member or established platform-admin policy | `200 {workspace}`; private workspace detail projection. |
| `GET /workspaces/:id/select` | Active member or established platform-admin policy | `200 {workspace}` including actual membership role and permission context; client must not supply role/permissions. |
| `POST /workspaces` | Authenticated | `CreateWorkspaceDto`; `201 {workspace}`. |
| `PATCH /workspaces/:id` | OWNER or explicit `workspace:edit`; platform admin per policy | `UpdateWorkspaceDto`; `200 {workspace}`. |
| `PATCH /workspaces/:id/status` | OWNER or platform admin | `UpdateWorkspaceStatusDto {status: ACTIVE|ARCHIVED|SUSPENDED}`; `200 {workspace}`. |
| `DELETE /workspaces/:id` | OWNER or platform admin | Archive; `200 {workspace,message}`. |
| `POST /workspaces/:id/transfer-ownership` | Active OWNER or authorized platform admin | `TransferOwnershipDto {targetUserId}`; `200` transfer result. Target must be active member. |

Discovery settings (`isDiscoverable`, `allowJoinRequests`, provider assignment setting) are controlled through workspace update DTO and require workspace management authorization. Discovery does not grant membership. Join requests are separate below.

## Memberships

`/workspaces/:workspaceId/members` routes require authentication, workspace context and permission: `GET` and `GET /:id` require `members:view` and return `{members}` / `{member}`. `PATCH /:id` requires `members:update_status`, accepts `UpdateMembershipDto {status?:ACTIVE|SUSPENDED,roleId?:UUID}`, returns `{member}`. `DELETE /:id` requires `members:remove`; returns the service result. `LEFT` is terminal; owner safeguards apply. Membership list is workspace-scoped.

## Roles and permissions

All routes authenticated. `GET /permissions` returns `{permissions}`. `GET /workspaces/:workspaceId/roles` requires `roles:view`, returns `{roles}`. `GET /workspaces/:workspaceId/invitation-roles` requires `members:invite`, returns `{roles}` specifically assignable via invitation (frontend should use this catalog for invitation role choices). `GET /workspaces/:workspaceId/roles/:id` requires `roles:view`, returns `{role}`. `POST` and `PATCH /workspaces/:workspaceId/roles[/ :id]` require `roles:customize`, accept `CreateCustomRoleDto` / `UpdateCustomRoleDto`, return `{role}` (`201` create, `200` update). `DELETE /workspaces/:workspaceId/roles/:id` requires `roles:customize` and returns service result. Permission IDs/codes must come from `/permissions` and DTO validation.

## Join requests

Authenticated routes; submission requires a currently discoverable eligible workspace with requests enabled, but creates no membership. `POST /workspaces/:workspaceId/join-requests` has no body and returns `{request}`. `GET /join-requests` lists caller's requests; `GET /join-requests/:id` returns `{request}`; `POST /join-requests/:id/cancel` returns `{request}`. Workspace review: `GET /workspaces/:workspaceId/join-requests`; `POST .../:id/approve`; `POST .../:id/reject` with optional `RejectJoinRequestDto {reason?}`. Review requires OWNER or explicit review permission; approve returns the request and creates an active membership, reject/cancel do not. Statuses include pending, approved, rejected, cancelled (see Prisma enum for exact casing). Dashboard access still requires active membership.

## Invitations

| Method / path | Access | Request / response |
|---|---|---|
| `POST /workspaces/:workspaceId/invitations` | `members:invite` | `CreateInvitationDto {email,roleId?}`; `201 {invitation}`. Response includes the raw token once for redirect/link construction. |
| `GET /workspaces/:workspaceId/invitations` | `members:view` | `200 {invitations}`; no token hash or raw token. |
| `DELETE /workspaces/:workspaceId/invitations/:id` | `members:invite` | `200` service result; revokes pending invitation. |
| `POST /workspaces/:workspaceId/invitations/:id/resend` | `members:invite` | `200` service result includes newly rotated raw token once; old token becomes invalid. |
| `GET /invitations/:token` | Public | `200 {invitation}` preview; service hashes supplied token. |
| `POST /invitations/:token/accept` | Authenticated | `200` accepted invitation and membership/workspace context; account email must match invite. |
| `POST /invitations/:token/reject` | Public token possession | `200` service result; rejected/accepted/revoked/expired tokens cannot be reused. |

Frontend must retain the raw token from create/resend response to form the acceptance URL; list results intentionally cannot recreate it. New user registration stays account-only, then invitation acceptance activates membership. Both LIVING and BUILDING use the returned workspace type/data for redirect.

## Provider profiles and assignments

All `/providers` routes require authentication. Profile: `POST /providers/profile`, `GET /providers/profile`, `PATCH /providers/profile`; create/update use `ProviderProfileDto {displayName,companyName?,contactName,phone,serviceCategories,description?}` and return `{profile}`. Discovery `GET /providers/workspaces?type=&search=&page=&limit=` returns paginated eligible workspaces. `POST /providers/workspaces/:workspaceId/assignments` accepts `ProviderAssignmentRequestDto {requestMessage?}` and returns `{assignment}`. Provider's own `GET /providers/assignments`, `GET /providers/assignments/:assignmentId`, `GET .../:assignmentId/select`, `POST .../:assignmentId/cancel`, `GET .../:assignmentId/operations`, and `PATCH .../:assignmentId/operations/:interventionId` expose only their assignment scope. Workspace review routes: `GET /providers/workspaces/:workspaceId/assignments`, `POST .../:assignmentId/approve`, `/reject` (requires `ProviderAssignmentDecisionDto {rejectionReason}`), `/revoke`; OWNER or explicit `provider_assignments:review` may review; OWNER/platform admin policy applies to revocation. Status values: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, `REVOKED`. Provider role is assignment context, not ordinary membership. Operations currently cover **Building interventions only**.

## Living APIs

All `/households/:workspaceId/...` endpoints require authentication and active LIVING workspace membership; permission-guarded handlers require the named permission. Exact route inventory from controllers (body DTO names and response property shapes are defined by the corresponding controller/service):

| Resource | Methods and suffixes | Permission highlights |
|---|---|---|
| Household | `GET /`, `PATCH /`, `GET /members` | edit `workspace:edit`; members `members:view` |
| Expenses | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` | `expenses:view`, `expenses:create`, `expenses:edit_own`, `expenses:edit_all` |
| Debts | `GET /`, `GET /summary`, `GET /settlements`, `GET /:id`, `POST /:id/settlements` | view `expenses:view`; settle `payments:record` |
| Tasks | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `DELETE /:id` | `expenses:view`, `tasks:create`, `tasks:update_status`, `tasks:delete` |
| Shopping lists | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `POST /:listId/items`, `PATCH /:listId/items/:itemId`, `DELETE /:listId/items/:itemId` | `shopping:manage`, `expenses:view` |
| Bills | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` | See `bills.controller.ts` |
| Reminders | same CRUD suffixes as bills | `reminders:manage`, `expenses:view` |
| Calendar events | same CRUD suffixes as bills | `calendar:manage`, `expenses:view` |
| Budgets | same CRUD suffixes as bills | `budgets:manage`, `expenses:view` |
| Rules | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /:id/acknowledge` | See `rules.controller.ts` |
| Onboarding | `GET /`, `POST /`, `PATCH /:id`, `PATCH /:id/toggle`, `DELETE /:id` | See `onboarding.controller.ts` |
| Discussions | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `POST /:id/comments`, `DELETE /:discussionId/comments/:commentId` | `workspace:view` |
| Chat | `GET /conversations`, `POST /conversations`, `GET /conversations/:id`, `POST /conversations/:id/messages`, `PATCH /conversations/:id/read` | `workspace:view` |
| Maintenance | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` | See household-maintenance controller |
| Guests | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id` | See guests controller |
| Facilities | CRUD plus `GET /reservations`, `POST /:id/inspections`, `POST /:id/issues`, reservation create/update/delete | See facilities controller |
| Reports | `GET /spending` | `reports:export` |

Prefix each suffix with `/api/households/:workspaceId/<resource>`. Every body must match that resource's DTO; response properties are controller-specific. This inventory is contract-verified, but not every CRUD route has an E2E case; see verification limitations below.

## Buildings APIs

All `/buildings/:workspaceId/...` endpoints require authentication and active BUILDING membership. Prefix the suffixes below with `/api/buildings/:workspaceId`. Each mutation body is the DTO imported by its controller; success envelope is controller-specific. Routes/permissions:

| Resource | Methods and suffixes | Permission highlights |
|---|---|---|
| Building | `GET /`, `PATCH /` | `workspace:edit` for patch |
| Apartments | `GET /apartments`, `POST /apartments`, `GET /apartments/:id`, `PATCH /apartments/:id`, `DELETE /apartments/:id`, ownership create/update, residency create | `workspace:view` reads, `workspace:edit` writes |
| Expenses | CRUD at `/expenses` and `/:id` | `expenses:create`, `expenses:view`, `expenses:edit_all` |
| Contributions | `GET /contributions`, `/contributions/my-units`, `/contributions/:id` | `expenses:view`, `workspace:view` |
| Payments | `POST /contributions/:contributionId/payments`, `GET /payments`, `/payments/:id`, `DELETE /payments/:id` | `payments:record`, `expenses:view` |
| Maintenance | `/maintenance-requests` create/list/detail/review; `/service-providers` create/list/update/delete; `/interventions` create/list/update | `maintenance:submit/view/process`, `workspace:edit/view`, `interventions:assign/update` |
| Announcements | CRUD at `/announcements` and `/:id` | `announcements:publish`, `workspace:view` |
| Documents | `POST /documents/upload`, `POST /documents`, `GET /documents`, `GET /documents/:id`, `GET /documents/:id/download`, `DELETE /documents/:id` | `documents:manage`, `workspace:view` |
| Meetings/voting | meetings CRUD; `POST /meetings/:meetingId/votes`, `POST /votes/:voteId/respond`, `GET /votes/:voteId/results` | `meetings:organize`, `votes:participate`, `workspace:view` |
| Reports | `GET /reports/financial` | `reports:export` |

Controller route inventory is checked, but every Buildings feature is not individually covered by the current E2E suite. Consult each controller/DTO for exact payload fields and wrapper names before wiring an operation not listed in the E2E coverage.

## Notifications, audit logs, and platform administration

Notifications (`/notifications`, authenticated): `GET /` accepts `QueryNotificationsDto`; `GET /unread-count?workspaceId=`; `GET/PATCH /preferences` (`UpdateNotificationPreferencesDto` for PATCH); `GET /:id`; `PATCH /:id/read`; `POST /read-all?workspaceId=`. Responses are direct service shapes except single item routes `{notification}`. Notifications are stored in-app only; email/push dispatch is not implemented.

Workspace audit log: `GET /workspaces/:workspaceId/audit-logs` requires `workspace:view`. Platform admin: all routes require `PlatformAdminGuard` plus JWT; `GET /admin/stats`, `/admin/users`, `/admin/users/:id`, `/admin/workspaces`, `/admin/audit-logs`, `/admin/roles`; `PATCH /admin/users/:id/status` and `PATCH /admin/workspaces/:id/status`. Platform access is based on a separate PlatformAdmin record, never workspace role. Request DTO and direct/wrapped response shape for each are defined in `admin.controller.ts`.

## Frontend integration dependencies and verification

- Normalize admin identity from either boolean alias `isPlatformAdmin` or `platformAdmin`; login, `/auth/me`, and `/users/me` now agree. Do not treat the database relation as a client permission source.
- Invitation role selectors must call `/workspaces/:workspaceId/invitation-roles`; general role catalog may contain roles that cannot be invited.
- Retain create/resend invitation's one-time raw token to build the invite URL. List/preview cannot recover token hashes.
- The forgot-password page is `/auth/forgot-password`. Email links use `/mail/:token`; validate with `POST /auth/reset-password/validate` `{token}` before showing the reset form, then call `POST /auth/reset-password` with `{token,password,confirmPassword}`.
- Membership detail returns the effective membership role/permissions; workspace selection returns authoritative context. Never persist role assumptions across workspaces.
- Join Request state is retrieved through `/join-requests` (own) or `/workspaces/:workspaceId/join-requests` (review). Provider request state comes from `/providers/assignments` (provider) or `/providers/workspaces/:workspaceId/assignments` (workspace reviewer).
- B10 PostgreSQL E2E run: 12 files / 164 tests passed. B10 unit run: 37 files / 253 tests passed. These suites cover critical integrated flows; they do **not** imply every Living/Buildings CRUD action above has an E2E case. SMTP provider delivery is not tested without credentials.
