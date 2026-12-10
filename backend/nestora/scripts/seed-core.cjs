const { Client } = require('pg');
const path = require('path');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const PERMISSIONS = [
  // Workspace
  { code: 'workspace:view', description: 'View workspace details' },
  { code: 'workspace:edit', description: 'Edit workspace information and settings' },
  { code: 'workspace:archive', description: 'Archive or suspend workspace' },
  { code: 'workspace:transfer_ownership', description: 'Transfer workspace ownership' },
  // Members
  { code: 'members:view', description: 'View workspace members and directory' },
  { code: 'members:invite', description: 'Invite new members to workspace' },
  { code: 'members:remove', description: 'Remove members from workspace' },
  { code: 'members:update_status', description: 'Update membership status' },
  { code: 'members:review_join_requests', description: 'Review workspace join requests' },
  { code: 'provider_assignments:review', description: 'Review provider assignment requests' },
  // Roles & permissions
  { code: 'roles:view', description: 'View roles and assigned permissions' },
  { code: 'roles:assign', description: 'Assign roles to members' },
  { code: 'roles:customize', description: 'Create and customize workspace roles and permissions' },
  // Financial
  { code: 'expenses:view', description: 'View expenses and financial records' },
  { code: 'expenses:create', description: 'Create expenses' },
  { code: 'expenses:edit_own', description: 'Edit own created expenses' },
  { code: 'expenses:edit_all', description: 'Edit or delete any expense' },
  { code: 'expenses:approve', description: 'Approve expenses or allocations' },
  { code: 'payments:record', description: 'Record payments and settlements' },
  { code: 'reports:export', description: 'View and export financial reports' },
  // Maintenance
  { code: 'maintenance:submit', description: 'Submit maintenance requests' },
  { code: 'maintenance:view', description: 'View maintenance requests' },
  { code: 'maintenance:process', description: 'Review, accept, or reject maintenance requests' },
  { code: 'interventions:read', description: 'View interventions in the workspace' },
  { code: 'interventions:assign', description: 'Assign interventions to service providers' },
  { code: 'interventions:update', description: 'Update intervention progress and completion' },
  { code: 'maintenance:close', description: 'Close resolved maintenance requests' },
  { code: 'living:maintenance:view_assigned', description: 'View household maintenance requests assigned to this provider' },
  { code: 'living:maintenance:update_assigned', description: 'Update status of assigned household maintenance requests' },
  // Content & Governance
  { code: 'announcements:publish', description: 'Create and publish announcements' },
  { code: 'documents:manage', description: 'Upload and organize building documents' },
  { code: 'documents:view_restricted', description: 'View restricted building documents' },
  { code: 'meetings:organize', description: 'Schedule meetings and organize voting polls' },
  { code: 'votes:participate', description: 'Participate in building polls and votes' },
  // Tasks & Chores
  { code: 'tasks:create', description: 'Create household chores and tasks' },
  { code: 'tasks:assign', description: 'Assign tasks to members' },
  { code: 'tasks:update_status', description: 'Update task progress and mark completed' },
  { code: 'tasks:delete', description: 'Delete household tasks' },
  { code: 'shopping:manage', description: 'Manage shared shopping lists and items' },
  { code: 'bills:manage', description: 'Manage recurring household utility bills' },
  { code: 'reminders:manage', description: 'Manage reminders and alerts' },
  { code: 'calendar:manage', description: 'Manage shared household calendar events' },
  { code: 'budgets:manage', description: 'Configure and monitor household budgets' },
  // Administration
  { code: 'admin:view_users', description: 'View platform users' },
  { code: 'admin:manage_workspaces', description: 'Manage platform workspaces' },
  { code: 'admin:configure', description: 'Configure platform parameters' },
  { code: 'admin:moderate', description: 'Platform content moderation and audits' },
];

const DEFAULT_ROLES = [
  {
    name: 'OWNER',
    description: 'Workspace Owner with full administrative control',
    isCustom: false,
    permissions: PERMISSIONS.map(p => p.code).filter(c => !c.startsWith('admin:') && !c.startsWith('living:maintenance:')),
  },
  {
    name: 'MANAGER',
    description: 'Workspace Manager with delegated operational permissions',
    isCustom: false,
    permissions: [
      'workspace:view', 'workspace:edit',
      'members:view', 'members:invite', 'members:update_status',
      'roles:view',
      'expenses:view', 'expenses:create', 'expenses:edit_all', 'expenses:approve', 'payments:record', 'reports:export',
      'maintenance:submit', 'maintenance:view', 'maintenance:process', 'interventions:read', 'interventions:assign', 'maintenance:close',
      'announcements:publish', 'documents:manage', 'meetings:organize', 'votes:participate',
      'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:delete', 'shopping:manage', 'bills:manage', 'reminders:manage', 'calendar:manage', 'budgets:manage'
    ],
  },
  {
    name: 'RESIDENT',
    description: 'Building Resident or Property Owner',
    isCustom: false,
    permissions: [
      'workspace:view', 'members:view',
      'expenses:view', 'payments:record',
      'maintenance:submit', 'maintenance:view', 'interventions:read',
      'documents:manage', 'votes:participate'
    ],
  },
  {
    name: 'ROOMMATE',
    description: 'Household Roommate',
    isCustom: false,
    permissions: [
      'workspace:view', 'members:view',
      'expenses:view', 'expenses:create', 'expenses:edit_own', 'payments:record',
      'tasks:create', 'tasks:update_status', 'shopping:manage',
      'reminders:manage', 'calendar:manage'
    ],
  },
  {
    name: 'PROVIDER',
    description: 'External Service Provider assigned to interventions',
    isCustom: false,
    permissions: [
      'interventions:update'
    ],
  },
];

async function seed() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  console.log('Connected to PostgreSQL for core seeding...');

  try {
    await client.query('BEGIN');

    // 1. Seed Permissions
    console.log('Seeding ' + PERMISSIONS.length + ' permissions...');
    const permissionMap = new Map();
    for (const p of PERMISSIONS) {
      const res = await client.query(
        `INSERT INTO "permissions" (id, code, description)
         VALUES ($1, $2, $3)
         ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description
         RETURNING id, code;`,
        [crypto.randomUUID(), p.code, p.description]
      );
      permissionMap.set(res.rows[0].code, res.rows[0].id);
    }
    console.log('Permissions seeded successfully.');

    // 2. Seed Default Roles & Role-Permission mappings
    console.log('Seeding ' + DEFAULT_ROLES.length + ' default roles...');
    for (const role of DEFAULT_ROLES) {
      let roleRes = await client.query(
        `SELECT id FROM "roles" WHERE "workspaceId" IS NULL AND name = $1;`,
        [role.name]
      );

      let roleId;
      if (roleRes.rows.length === 0) {
        const insertRes = await client.query(
          `INSERT INTO "roles" (id, name, description, "isCustom", "workspaceId")
           VALUES ($1, $2, $3, $4, NULL)
           RETURNING id;`,
          [crypto.randomUUID(), role.name, role.description, role.isCustom]
        );
        roleId = insertRes.rows[0].id;
      } else {
        roleId = roleRes.rows[0].id;
      }

      // Link permissions in _PermissionToRole
      for (const permCode of role.permissions) {
        const permId = permissionMap.get(permCode);
        if (permId) {
          await client.query(
            `INSERT INTO "_PermissionToRole" ("A", "B")
             VALUES ($1, $2)
             ON CONFLICT DO NOTHING;`,
            [permId, roleId]
          );
        }
      }
    }
    const providerRole = DEFAULT_ROLES.find(role => role.name === 'PROVIDER');
    const providerPermissionIds = providerRole.permissions.map(code => permissionMap.get(code)).filter(Boolean);
    await client.query(
      `DELETE FROM "_PermissionToRole"
       WHERE "B" = (SELECT id FROM roles WHERE "workspaceId" IS NULL AND name = 'PROVIDER')
       AND NOT ("A" = ANY($1::uuid[]))`,
      [providerPermissionIds],
    );
    await client.query(
      `DELETE FROM "_PermissionToRole"
       WHERE "B" = (SELECT id FROM roles WHERE "workspaceId" IS NULL AND name = 'OWNER')
       AND "A" IN (SELECT id FROM permissions WHERE code LIKE 'living:maintenance:%')`,
    );
    console.log('Default roles and permissions linked.');

    // 3. Seed Default Platform Admin User
    const adminEmail = 'admin@nestora.app';
    const existingAdmin = await client.query(
      `SELECT id FROM "users" WHERE email = $1;`,
      [adminEmail]
    );

    let adminUserId;
    if (existingAdmin.rows.length === 0) {
      const passwordHash = await bcrypt.hash('Admin1234!', 12);
      adminUserId = crypto.randomUUID();
      await client.query(
        `INSERT INTO "users" (id, "fullName", email, "passwordHash", phone, "isActive")
         VALUES ($1, $2, $3, $4, $5, true);`,
        [adminUserId, 'Nestora Super Administrator', adminEmail, passwordHash, '+21600000000']
      );

      // Account settings
      await client.query(
        `INSERT INTO "account_settings" (id, language, theme, "emailNotifications", "pushNotifications", "userId")
         VALUES ($1, 'en', 'system', true, true, $2);`,
        [crypto.randomUUID(), adminUserId]
      );

      // Platform admin entry
      await client.query(
        `INSERT INTO "platform_admins" (id, "adminLevel", "userId")
         VALUES ($1, 'SUPERADMIN', $2);`,
        [crypto.randomUUID(), adminUserId]
      );
      console.log('Default platform admin created (admin@nestora.app / Admin1234!).');
    } else {
      adminUserId = existingAdmin.rows[0].id;
      console.log('Platform admin already exists.');
    }

    await client.query('COMMIT');
    console.log('Core seed completed successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Core seed failed, rolled back:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

seed();

