import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { AppModule, ObserveInstrument } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. HTTP Security Headers (Helmet)
  // ─────────────────────────────────────────────────────────────────────────────
  app.use(
    helmet({
      // Allow Swagger UI to load its assets in development
      contentSecurityPolicy:
        process.env.NODE_ENV === 'production'
          ? undefined
          : false,
      // Referrer policy for all environments
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. CORS
  // ─────────────────────────────────────────────────────────────────────────────
  const defaultOrigins = [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:5173',
    'http://localhost:19006',
  ];

  const envOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
    : [];

  const allowedOrigins = [...new Set([...defaultOrigins, ...envOrigins])];
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Allow requests with no origin (e.g. mobile apps, curl, Postman)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS: origin ${origin} not allowed`), false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
allowedHeaders: [
  'Content-Type',
  'Authorization',
  'Cookie',
  'X-Requested-With',
  'X-Workspace-Id',
],    exposedHeaders: ['Set-Cookie'],
    maxAge: 86400,
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. Rate Limiting
  // ─────────────────────────────────────────────────────────────────────────────
  // Skip rate limiting for localhost (automated tests, development)
  const isLocalhost = (req: any) => {
    const ip = req.ip || req.connection?.remoteAddress || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  };

  // Global: 300 requests / 15 min per IP
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      skip: isLocalhost,
      message: { statusCode: 429, message: 'Too many requests, please try again later.' },
    }),
  );

  // Auth endpoints: strict 20 requests / 15 min per IP (brute-force protection)
  app.use(
    '/api/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      standardHeaders: true,
      legacyHeaders: false,
      skip: isLocalhost,
      message: { statusCode: 429, message: 'Too many login attempts, please try again later.' },
    }),
  );
  app.use(
    '/api/auth/register',
    rateLimit({
      windowMs: 60 * 60 * 1000, // 1 hour window for registration
      max: 10,
      standardHeaders: true,
      legacyHeaders: false,
      skip: isLocalhost,
      message: { statusCode: 429, message: 'Too many registration attempts, please try again later.' },
    }),
  );
  app.use(
    '/api/auth/forgot-password',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 5,
      standardHeaders: true,
      legacyHeaders: false,
      skip: isLocalhost,
      message: { statusCode: 429, message: 'Too many password reset requests, please try again later.' },
    }),
  );
  app.use(
    '/api/auth/reset-password',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 5,
      standardHeaders: true,
      legacyHeaders: false,
      skip: isLocalhost,
      message: { statusCode: 429, message: 'Too many password reset attempts, please try again later.' },
    }),
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. Cookie Parser
  // ─────────────────────────────────────────────────────────────────────────────
  app.setGlobalPrefix('api');
  app.use(cookieParser());

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. Global Validation Pipe
  // ─────────────────────────────────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,           // Strip unknown properties
      forbidNonWhitelisted: true, // Reject requests with extra properties
      transform: true,           // Auto-transform primitive types
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 6. Global Exception Filter (production-safe error responses)
  // ─────────────────────────────────────────────────────────────────────────────
  app.useGlobalFilters(new HttpExceptionFilter());

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. Swagger / OpenAPI Documentation
  // ─────────────────────────────────────────────────────────────────────────────
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Nestora API')
    .setDescription(
      `## Nestora Shared Living Platform API

Nestora is a multi-tenant platform for managing shared living arrangements:
- **Nestora Living** – Household expenses, debts, tasks, shopping, bills, budgets, calendar, and reports.
- **Nestora Buildings** – Apartment management, ownership, contributions, building expenses, payments, maintenance, announcements, documents, meetings, and financial reports.

### Authentication
All protected endpoints require a valid JWT. Supply it as:
- **Cookie:** \`nestora_session=<token>\` (HttpOnly, set on login — recommended for Web clients)
- **Bearer Token:** \`Authorization: Bearer <token>\` (recommended for Mobile clients)

### Workspace Isolation
Every resource is scoped to a \`workspaceId\`. Members can only access workspaces they belong to.
The \`WorkspaceGuard\` validates membership on every request.

### RBAC
Permissions are enforced by the \`PermissionsGuard\`. Available permission names follow the pattern \`<resource>:<action>\`
(e.g. \`expenses:create\`, \`tasks:view\`, \`maintenance:review\`).

### Platform Administration
Routes under \`/api/admin/*\` are exclusively accessible to users recorded in the \`PlatformAdmin\` table.
Workspace OWNER/MANAGER roles do NOT grant platform-admin access.
`,
    )
    .setVersion('1.0.0')
    .setContact('Nestora Engineering', '', 'engineering@nestora.app')
    .setLicense('UNLICENSED', '')
    .addServer('http://localhost:3000', 'Local Development')
    .addServer('https://api.nestora.app', 'Production')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter the JWT token obtained from /api/auth/login or /api/auth/register',
      },
      'Bearer',
    )
    .addCookieAuth(
      'nestora_session',
      {
        type: 'apiKey',
        in: 'cookie',
        description: 'HttpOnly session cookie set automatically on login (Web clients)',
      },
      'Cookie',
    )
    .addTag('System', 'Health check and system endpoints')
    .addTag('Authentication', 'User registration, login, logout, and profile')
    .addTag('Users', 'User profile and account settings management')
    .addTag('Workspaces', 'Workspace creation, management, and ownership')
    .addTag('Memberships', 'Workspace member management and role assignments')
    .addTag('Invitations', 'Invitation lifecycle (send, accept, reject, revoke)')
    .addTag('Roles & Permissions', 'Custom role creation and permission management')
    .addTag('Living - Households', 'Household workspace configuration and member overview')
    .addTag('Living - Expenses', 'Shared expense creation with multi-party split engine')
    .addTag('Living - Debts & Settlements', 'Debt tracking and settlement recording')
    .addTag('Living - Tasks & Chores', 'Household task management with multiple assignees')
    .addTag('Living - Shopping Lists', 'Shared shopping list and item management')
    .addTag('Living - Bills & Reminders', 'Recurring bill tracking and reminder scheduling')
    .addTag('Living - Shared Calendar', 'Household shared event calendar')
    .addTag('Living - Budgets', 'Household budget tracking by category')
    .addTag('Living - Reports', 'Household activity and financial reports')
    .addTag('Buildings', 'Building workspace configuration')
    .addTag('Buildings - Apartments', 'Apartment management, ownership, and residency')
    .addTag('Buildings - Contributions', 'Contribution allocation per apartment')
    .addTag('Buildings - Expenses', 'Building-level expense management and allocation')
    .addTag('Buildings - Payments', 'Resident contribution payment recording')
    .addTag('Buildings - Maintenance', 'Maintenance requests and service interventions')
    .addTag('Buildings - Announcements', 'Building-wide announcements and notices')
    .addTag('Buildings - Documents', 'Building document storage and access control')
    .addTag('Buildings - Meetings & Voting', 'General assembly meetings and vote management')
    .addTag('Buildings - Financial Reports', 'Building financial summaries and reports')
    .addTag('Notifications (SC-US11)', 'In-app notification management and preferences')
    .addTag('Audit Logs', 'Workspace audit trail queries')
    .addTag('Platform Administration (SC-US12)', 'Platform-admin user and workspace management')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig, {
    operationIdFactory: (controllerKey, methodKey) => `${controllerKey}_${methodKey}`,
  });

  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'list',
      filter: true,
      showRequestDuration: true,
      tryItOutEnabled: true,
    },
    customSiteTitle: 'Nestora API Documentation',
    customCss: `
      .swagger-ui .topbar { background-color: #1a1a2e; }
      .swagger-ui .topbar .topbar-wrapper img { content: none; }
      .swagger-ui .topbar .topbar-wrapper::before { content: 'Nestora API'; color: white; font-size: 1.4em; font-weight: bold; }
    `,
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 8. Start Server
  // ─────────────────────────────────────────────────────────────────────────────
  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`🚀 Nestora API running on port ${port}`);
  console.log(`📚 Swagger docs available at http://localhost:${port}/api/docs`);
}

void bootstrap();
