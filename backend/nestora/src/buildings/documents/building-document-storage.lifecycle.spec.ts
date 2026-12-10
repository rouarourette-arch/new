import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import request from 'supertest';
import { BuildingDocumentsController } from './building-documents.controller.js';
import { BuildingDocumentsService } from './building-documents.service.js';
import { BuildingDocumentStorageService } from './building-document-storage.service.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';

function bufferResponse(response: any, callback: (error: Error | null, body?: Buffer) => void) {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('Building document private file lifecycle (HTTP + filesystem)', () => {
  const workspaceId = '10000000-0000-4000-8000-000000000002';
  const ownerId = '30000000-0000-4000-8000-000000000001';
  const workspaceRoot = path.join(os.tmpdir(), `nestora-document-lifecycle-${process.pid}-${Date.now()}`);
  const storage = new BuildingDocumentStorageService(workspaceRoot);
  const firstPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'ascii');
  const replacementPdf = Buffer.from('%PDF-1.4\n2 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 2 0 R >>\n%%EOF\n', 'ascii');
  let record: any = null;
  const auditRows: any[] = [];
  const tx = {
    buildingDocument: {
      create: vi.fn(async ({ data }: any) => {
        record = { id: '50000000-0000-4000-8000-000000000001', ...data, uploadedAt: new Date('2026-12-03T00:00:00Z'), archivedAt: null, uploader: { id: ownerId, fullName: 'Building Owner' } };
        return { ...record };
      }),
      update: vi.fn(async ({ data }: any) => {
        record = { ...record, ...data };
        return { ...record };
      }),
    },
    auditLog: {
      create: vi.fn(async ({ data }: any) => {
        const row = { ...data, createdAt: new Date() };
        auditRows.push(row);
        return row;
      }),
    },
  };
  const prisma: any = {
    $transaction: async (operation: (client: any) => Promise<any>) => {
      const previousRecord = record ? { ...record } : null;
      const previousAuditCount = auditRows.length;
      try { return await operation(tx); }
      catch (error) { record = previousRecord; auditRows.length = previousAuditCount; throw error; }
    },
    buildingDocument: {
      findFirst: vi.fn(async ({ where }: any) => record?.id === where.id && record?.buildingId === where.buildingId ? { ...record } : null),
    },
  };
  const documentsService = new BuildingDocumentsService(prisma, storage, { notifyBuildingResidents: vi.fn().mockResolvedValue({ count: 0 }) } as any);
  const roleGuard = {
    canActivate: (context: any) => {
      const req = context.switchToHttp().getRequest();
      const role = String(req.headers['x-test-role'] ?? 'OWNER').toUpperCase();
      req.workspaceRole = role;
      req.workspacePermissions = role === 'OWNER' || role === 'MANAGER'
        ? ['workspace:view', 'documents:manage']
        : ['workspace:view'];
      req.user = { id: ownerId, isPlatformAdmin: false };
      return true;
    },
  };
  let app: any;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [BuildingDocumentsController],
      providers: [{ provide: BuildingDocumentsService, useValue: documentsService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(roleGuard)
      .overrideGuard(WorkspaceGuard).useValue(roleGuard)
      .overrideGuard(PermissionsGuard).useValue(roleGuard)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    fs.rmSync(workspaceRoot, { recursive: true, force: true });
  });

  it('uploads, previews, downloads, replaces and re-reads a private PDF; denies provider access and reports a missing file', async () => {
    const base = `/api/buildings/${workspaceId}/documents`;
    const upload = await request(app.getHttpServer())
      .post(`${base}/upload`)
      .set('x-test-role', 'OWNER')
      .field('name', 'Internal building rules')
      .field('category', 'BUILDING_RULES')
      .field('description', 'Current approved rules')
      .field('documentDate', '2026-11-12')
      .field('accessLevel', 'ALL_RESIDENTS')
      .attach('file', firstPdf, { filename: 'rules.pdf', contentType: 'application/pdf' })
      .expect(201);

    const uploaded = upload.body.document;
    expect(uploaded).toMatchObject({
      id: record.id, fileAvailable: true, fileType: 'PDF', fileSizeBytes: firstPdf.length,
      name: 'Internal building rules', category: 'BUILDING_RULES', description: 'Current approved rules',
      documentDate: '2026-11-12T12:00:00.000Z', accessLevel: 'ALL_RESIDENTS',
    });
    expect(uploaded).not.toHaveProperty('fileUrl');
    expect(record.fileUrl).toMatch(new RegExp(`^/uploads/documents/${workspaceId}/[0-9a-f-]+\\.pdf$`, 'i'));
    const firstPath = storage.resolvePath(workspaceId, record.fileUrl)!;
    expect(fs.existsSync(firstPath)).toBe(true);
    expect(fs.readFileSync(firstPath)).toEqual(firstPdf);
    expect(storage.read(workspaceId, record.fileUrl).contents).toEqual(firstPdf);

    const preview = await request(app.getHttpServer())
      .get(`${base}/${record.id}/download?disposition=inline`)
      .set('x-test-role', 'RESIDENT')
      .buffer(true).parse(bufferResponse);
    expect(preview.status, JSON.stringify(preview.body)).toBe(200);
    expect(preview.headers['content-type']).toContain('application/pdf');
    expect(preview.headers['content-disposition']).toContain('inline');
    expect(preview.body).toEqual(firstPdf);

    const download = await request(app.getHttpServer())
      .get(`${base}/${record.id}/download?disposition=attachment`)
      .set('x-test-role', 'OWNER')
      .buffer(true).parse(bufferResponse).expect(200);
    expect(download.headers['content-disposition']).toContain('attachment');
    expect(download.body).toEqual(firstPdf);

    await request(app.getHttpServer())
      .get(`${base}/${record.id}/download`)
      .set('x-test-role', 'PROVIDER')
      .expect(403);

    const oldReference = record.fileUrl;
    const metadataBefore = {
      name: record.name, category: record.category, description: record.description,
      documentDate: record.documentDate, accessLevel: record.accessLevel, uploadedAt: record.uploadedAt,
    };
    const replacement = await request(app.getHttpServer())
      .post(`${base}/${record.id}/replace`)
      .set('x-test-role', 'OWNER')
      .attach('file', replacementPdf, { filename: 'rules-updated.pdf', contentType: 'application/pdf' })
      .expect(201);

    expect(replacement.body.document.fileAvailable).toBe(true);
    expect(record).toMatchObject(metadataBefore);
    expect(record.fileUrl).not.toBe(oldReference);
    const replacementPath = storage.resolvePath(workspaceId, record.fileUrl)!;
    expect(fs.existsSync(replacementPath)).toBe(true);
    expect(fs.readFileSync(replacementPath)).toEqual(replacementPdf);
    expect(storage.read(workspaceId, record.fileUrl).contents).toEqual(replacementPdf);
    expect(fs.existsSync(firstPath)).toBe(false);
    expect(auditRows.map((row) => row.action)).toContain('BUILDING_DOCUMENT_FILE_REPLACED|PREVIOUS_FILE_AVAILABLE=TRUE;NEW_FILE_TYPE=PDF');

    storage.remove(workspaceId, record.fileUrl);
    const missing = await request(app.getHttpServer())
      .get(`${base}/${record.id}/download`)
      .set('x-test-role', 'OWNER')
      .expect(404);
    expect(String(missing.body.message)).toContain('missing from private storage');
  });
});
