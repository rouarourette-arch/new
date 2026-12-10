import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { BuildingDocumentsService } from './building-documents.service.js';

describe('BuildingDocumentsService', () => {
  let service: BuildingDocumentsService;
  let prisma: any;
  let storage: any;
  let notifications: any;

  beforeEach(() => {
    prisma = {
      $transaction: vi.fn(async (operation: (tx: any) => Promise<any>) => operation(prisma)),
      buildingDocument: {
        create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn(), delete: vi.fn(),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    storage = {
      store: vi.fn(),
      inspect: vi.fn().mockReturnValue({ available: false, fileType: null, sizeBytes: null }),
      read: vi.fn(),
      remove: vi.fn(),
    };
    notifications = { notifyBuildingResidents: vi.fn().mockResolvedValue({ count: 0 }) };
    service = new BuildingDocumentsService(prisma, storage, notifications);
  });

  it('scopes active document listings to the requested workspace and resident visibility', async () => {
    prisma.buildingDocument.findMany.mockResolvedValue([]);
    await service.findAll('demo-residence', { role: 'RESIDENT', permissions: [] });
    expect(prisma.buildingDocument.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        buildingId: 'demo-residence', archivedAt: null,
        category: { notIn: ['LEGAL', 'CONTRACT', 'FINANCIAL_AUDIT'] },
        accessLevel: 'ALL_RESIDENTS',
      }),
    }));
  });

  it('lets owners see restricted categories while hiding owner-only files from managers without that access', async () => {
    prisma.buildingDocument.findMany.mockResolvedValue([]);
    await service.findAll('building-a', { role: 'OWNER', permissions: [] });
    expect(prisma.buildingDocument.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { buildingId: 'building-a', archivedAt: null },
    }));

    await service.findAll('building-a', { role: 'MANAGER', permissions: ['documents:manage'] });
    expect(prisma.buildingDocument.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({ buildingId: 'building-a', accessLevel: 'ALL_RESIDENTS' }),
    }));
  });

  it('prevents reading restricted records even when the record id is known', async () => {
    prisma.buildingDocument.findFirst.mockResolvedValue({
      id: 'private-doc', buildingId: 'building-a', category: 'LEGAL', accessLevel: 'ALL_RESIDENTS',
    });
    await expect(service.findOne('building-a', 'private-doc', { role: 'RESIDENT', permissions: [] }))
      .rejects.toThrow(ForbiddenException);
  });

  it.each([
    ['LEGAL', 'ALL_RESIDENTS'],
    ['BUILDING_RULES', 'OWNERS_ONLY'],
    ['BUILDING_RULES', 'BOARD_ONLY'],
  ])('denies residents %s documents with %s access, even if they have an accidental restricted permission', async (category, accessLevel) => {
    prisma.buildingDocument.findFirst.mockResolvedValue({
      id: 'restricted-doc', buildingId: 'building-a', category, accessLevel,
    });
    await expect(service.findOne('building-a', 'restricted-doc', {
      role: 'RESIDENT', permissions: ['documents:view_restricted'],
    })).rejects.toThrow(ForbiddenException);
  });

  it('limits a resident listing to resident-visible access levels despite a stale restricted permission', async () => {
    prisma.buildingDocument.findMany.mockResolvedValue([]);
    await service.findAll('building-a', { role: 'RESIDENT', permissions: ['documents:view_restricted'] });
    expect(prisma.buildingDocument.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        buildingId: 'building-a',
        category: { notIn: ['LEGAL', 'CONTRACT', 'FINANCIAL_AUDIT'] },
        accessLevel: 'ALL_RESIDENTS',
      }),
    }));
  });

  it('allows managers with the restricted-view permission to read board documents but not owner-only documents', async () => {
    const access = { role: 'MANAGER', permissions: ['documents:view_restricted'] };
    prisma.buildingDocument.findFirst.mockResolvedValueOnce({
      id: 'board-doc', buildingId: 'building-a', category: 'GENERAL', accessLevel: 'BOARD_ONLY',
    });
    await expect(service.findOne('building-a', 'board-doc', access)).resolves.toMatchObject({ id: 'board-doc' });
    prisma.buildingDocument.findFirst.mockResolvedValueOnce({
      id: 'owner-doc', buildingId: 'building-a', category: 'GENERAL', accessLevel: 'OWNERS_ONLY',
    });
    await expect(service.findOne('building-a', 'owner-doc', access)).rejects.toThrow(ForbiddenException);
  });

  it('replaces only the stored file reference and preserves the document metadata', async () => {
    const existing = {
      id: 'doc-replace', buildingId: 'building-a', fileUrl: 'https://example.com/original.pdf',
      name: 'Building internal rules (demo)', category: 'Rules', description: null,
      documentDate: null, accessLevel: 'ALL_RESIDENTS', archivedAt: null,
    };
    const updated = { ...existing, fileUrl: '/uploads/documents/building-a/replacement.pdf' };
    prisma.buildingDocument.findFirst.mockResolvedValue(existing);
    prisma.buildingDocument.update.mockResolvedValue(updated);
    storage.store.mockReturnValue({ storageReference: updated.fileUrl });

    const result = await service.replaceFile('building-a', 'doc-replace', 'manager-1', {
      originalname: 'replacement.pdf', mimetype: 'application/pdf', size: 3, buffer: Buffer.from('pdf'),
    }, { role: 'MANAGER', permissions: ['documents:manage'] });

    expect(prisma.buildingDocument.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'doc-replace' },
      data: { fileUrl: updated.fileUrl },
    }));
    expect(result).toMatchObject({
      id: existing.id, name: existing.name, category: 'BUILDING_RULES',
      description: null, accessLevel: existing.accessLevel,
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'BUILDING_DOCUMENT_FILE_REPLACED|PREVIOUS_FILE_AVAILABLE=FALSE;NEW_FILE_TYPE=PDF',
        entityType: 'BUILDING_DOCUMENT', entityId: 'doc-replace', userId: 'manager-1', workspaceId: 'building-a',
      },
    });
    expect(prisma.auditLog.create.mock.calls[0][0].data).not.toHaveProperty('details');
    expect(notifications.notifyBuildingResidents).toHaveBeenCalledWith(prisma, expect.objectContaining({
      workspaceId: 'building-a', actorId: 'manager-1', entityType: 'DOCUMENT', entityId: 'doc-replace',
      notificationType: 'BUILDING_DOCUMENT_REPLACED',
    }));
  });

  it('cleans up the staged replacement and retains the old document reference when the database transaction fails', async () => {
    const existing = {
      id: 'doc-fail', buildingId: 'building-a', fileUrl: 'https://example.com/original.pdf',
      name: 'Rules', category: 'Rules', accessLevel: 'ALL_RESIDENTS', archivedAt: null,
    };
    prisma.buildingDocument.findFirst.mockResolvedValue(existing);
    prisma.$transaction.mockRejectedValue(new Error('database write failed'));
    storage.store.mockReturnValue({ storageReference: '/uploads/documents/building-a/staged.pdf' });

    await expect(service.replaceFile('building-a', 'doc-fail', 'manager-1', {
      originalname: 'replacement.pdf', mimetype: 'application/pdf', size: 3, buffer: Buffer.from('pdf'),
    }, { role: 'MANAGER', permissions: ['documents:manage'] })).rejects.toThrow('database write failed');
    expect(storage.remove).toHaveBeenCalledWith('building-a', '/uploads/documents/building-a/staged.pdf');
    expect(prisma.buildingDocument.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    expect(notifications.notifyBuildingResidents).not.toHaveBeenCalled();
    expect(existing.fileUrl).toBe('https://example.com/original.pdf');
    expect(notifications.notifyBuildingResidents).not.toHaveBeenCalled();
  });

  it('notifies residents only after a successful upload of a resident-visible file', async () => {
    const uploaded = { id: 'doc-new', buildingId: 'building-a', name: 'Rules', category: 'BUILDING_RULES', accessLevel: 'ALL_RESIDENTS', archivedAt: null, fileUrl: '/uploads/documents/building-a/new.pdf' };
    prisma.buildingDocument.create.mockResolvedValue(uploaded);
    storage.store.mockReturnValue({ storageReference: uploaded.fileUrl });
    await service.uploadFile('building-a', 'owner-1', {
      name: 'Rules', category: 'BUILDING_RULES', accessLevel: 'ALL_RESIDENTS',
    } as any, { originalname: 'rules.pdf', mimetype: 'application/pdf', size: 3, buffer: Buffer.from('pdf') }, { role: 'OWNER', permissions: ['documents:manage'] });
    expect(notifications.notifyBuildingResidents).toHaveBeenCalledWith(prisma, expect.objectContaining({
      entityId: 'doc-new', eventKey: 'uploaded', notificationType: 'BUILDING_DOCUMENT_UPLOADED',
    }));
  });

  it('does not create repeated material-update notifications for unchanged metadata', async () => {
    const existing = { id: 'doc-same', buildingId: 'building-a', name: 'Rules', category: 'BUILDING_RULES', description: null, documentDate: null, accessLevel: 'ALL_RESIDENTS', archivedAt: null };
    prisma.buildingDocument.findFirst.mockResolvedValue(existing);
    prisma.buildingDocument.update.mockResolvedValue(existing);
    await service.update('building-a', 'doc-same', 'owner-1', { name: 'Rules' }, { role: 'OWNER', permissions: ['documents:manage'] });
    expect(notifications.notifyBuildingResidents).not.toHaveBeenCalled();
  });

  it('cleans up the staged replacement and rolls the document update back if audit persistence fails', async () => {
    const existing = {
      id: 'doc-audit-fail', buildingId: 'building-a', fileUrl: 'https://example.com/original.pdf',
      name: 'Rules', category: 'Rules', accessLevel: 'ALL_RESIDENTS', archivedAt: null,
    };
    prisma.buildingDocument.findFirst.mockResolvedValue(existing);
    prisma.buildingDocument.update.mockResolvedValue({ ...existing, fileUrl: '/uploads/documents/building-a/new.pdf' });
    prisma.auditLog.create.mockRejectedValue(new Error('audit insert failed'));
    storage.store.mockReturnValue({ storageReference: '/uploads/documents/building-a/new.pdf' });

    await expect(service.replaceFile('building-a', 'doc-audit-fail', 'manager-1', {
      originalname: 'replacement.pdf', mimetype: 'application/pdf', size: 3, buffer: Buffer.from('pdf'),
    }, { role: 'MANAGER', permissions: ['documents:manage'] })).rejects.toThrow('audit insert failed');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(storage.remove).toHaveBeenCalledWith('building-a', '/uploads/documents/building-a/new.pdf');
    expect(existing.fileUrl).toBe('https://example.com/original.pdf');
  });

  it('does not allow a document id from another workspace to resolve', async () => {
    prisma.buildingDocument.findFirst.mockResolvedValue(null);
    await expect(service.findOne('building-a', 'building-b-doc', { role: 'OWNER', permissions: [] }))
      .rejects.toThrow(NotFoundException);
    expect(prisma.buildingDocument.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'building-b-doc', buildingId: 'building-a' },
    }));
  });

  it('archives and restores documents as separate audited state changes', async () => {
    const active = { id: 'doc-1', buildingId: 'building-a', archivedAt: null, name: 'Rules', category: 'Rules' };
    const archived = { ...active, archivedAt: new Date('2026-12-01T12:00:00Z') };
    prisma.buildingDocument.findFirst.mockResolvedValueOnce(active).mockResolvedValueOnce(archived);
    prisma.buildingDocument.update.mockResolvedValueOnce(archived).mockResolvedValueOnce(active);
    await service.archive('building-a', 'doc-1', 'owner-1');
    await service.restore('building-a', 'doc-1', 'owner-1');
    expect(prisma.buildingDocument.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'doc-1' }, data: { archivedAt: expect.any(Date) },
    });
    expect(prisma.buildingDocument.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'doc-1' }, data: { archivedAt: null },
    });
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(2);
    expect(prisma.auditLog.create.mock.calls.map((call: any[]) => call[0].data.action)).toEqual([
      'BUILDING_DOCUMENT_ARCHIVED|CATEGORY=RULES', 'BUILDING_DOCUMENT_RESTORED|CATEGORY=RULES',
    ]);
  });

  it('maps legacy demo categories to supported repository categories', async () => {
    prisma.buildingDocument.findMany.mockResolvedValue([{
      id: 'demo-rules', buildingId: 'building-a', name: 'Rules', category: 'Rules',
      fileUrl: 'https://example.com/nestora-demo/building-rules.pdf', archivedAt: null,
    }]);
    const [document] = await service.findAll('building-a', { role: 'OWNER', permissions: [] });
    expect(document.category).toBe('BUILDING_RULES');
    expect(document.fileUrl).toBeUndefined();
    expect(document.fileAvailable).toBe(false);
  });
});
