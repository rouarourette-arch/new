import { BuildingDocumentsService } from './building-documents.service.js';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('BuildingDocumentsService', () => {
  let service: BuildingDocumentsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      buildingDocument: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        delete: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new BuildingDocumentsService(mockPrisma);
  });

  it('registers document metadata and creates audit entry', async () => {
    mockPrisma.buildingDocument.create.mockResolvedValue({
      id: 'doc-1',
      name: 'Internal Regulations 2026',
      fileUrl: 'https://storage.nestora.app/docs/reg.pdf',
      category: 'REGULATION',
      buildingId: 'b-1',
      uploaderId: 'user-1',
    });

    const result = await service.create('b-1', 'user-1', {
      name: 'Internal Regulations 2026',
      fileUrl: 'https://storage.nestora.app/docs/reg.pdf',
      category: 'REGULATION',
    });

    expect(result.id).toBe('doc-1');
    expect(mockPrisma.buildingDocument.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Internal Regulations 2026',
          category: 'REGULATION',
        }),
      }),
    );
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'BUILDING_DOCUMENT_UPLOADED' }),
      }),
    );
  });

  it('filters out confidential documents when user lacks restricted permission', async () => {
    mockPrisma.buildingDocument.findMany.mockResolvedValue([
      { id: 'doc-1', category: 'REGULATION' },
    ]);

    await service.findAll('b-1', false);

    expect(mockPrisma.buildingDocument.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          buildingId: 'b-1',
          category: {
            notIn: ['CONTRACT', 'FINANCIAL_AUDIT', 'LEGAL'],
          },
        }),
      }),
    );
  });

  it('includes confidential documents when user has restricted permission', async () => {
    mockPrisma.buildingDocument.findMany.mockResolvedValue([
      { id: 'doc-1', category: 'REGULATION' },
      { id: 'doc-2', category: 'CONTRACT' },
    ]);

    await service.findAll('b-1', true);

    expect(mockPrisma.buildingDocument.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { buildingId: 'b-1' },
      }),
    );
  });

  it('filters by category query param when provided', async () => {
    mockPrisma.buildingDocument.findMany.mockResolvedValue([
      { id: 'doc-1', category: 'INSURANCE' },
    ]);

    await service.findAll('b-1', false, 'INSURANCE');

    expect(mockPrisma.buildingDocument.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          category: 'INSURANCE',
        }),
      }),
    );
  });

  it('denies access to confidential document if user lacks restricted permission', async () => {
    mockPrisma.buildingDocument.findFirst.mockResolvedValue({
      id: 'doc-secret',
      name: 'Elevator Maintenance Contract',
      category: 'CONTRACT',
    });

    await expect(
      service.findOne('b-1', 'doc-secret', false),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows access to confidential document when user has restricted permission', async () => {
    mockPrisma.buildingDocument.findFirst.mockResolvedValue({
      id: 'doc-secret',
      name: 'Elevator Maintenance Contract',
      category: 'CONTRACT',
    });

    const doc = await service.findOne('b-1', 'doc-secret', true);
    expect(doc.id).toBe('doc-secret');
  });

  it('throws NotFoundException if document does not exist', async () => {
    mockPrisma.buildingDocument.findFirst.mockResolvedValue(null);

    await expect(service.findOne('b-1', 'missing-doc', true)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('deletes document and records audit log', async () => {
    mockPrisma.buildingDocument.findFirst.mockResolvedValue({
      id: 'doc-1',
      buildingId: 'b-1',
    });

    const res = await service.delete('b-1', 'doc-1', 'user-1');

    expect(res.message).toBe('Document deleted successfully');
    expect(mockPrisma.buildingDocument.delete).toHaveBeenCalledWith({
      where: { id: 'doc-1' },
    });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'BUILDING_DOCUMENT_DELETED' }),
      }),
    );
  });
});

