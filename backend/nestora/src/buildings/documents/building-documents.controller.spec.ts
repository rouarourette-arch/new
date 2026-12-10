import { ForbiddenException } from '@nestjs/common';
import { BuildingDocumentsController } from './building-documents.controller.js';

describe('BuildingDocumentsController document permissions', () => {
  const service = {
    findAll: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue({ message: 'Document deleted successfully' }),
    replaceFile: vi.fn().mockResolvedValue({ id: 'doc-1' }),
    getFile: vi.fn().mockResolvedValue({
      document: { id: 'doc-1', name: 'Rules.pdf' }, contents: Buffer.from('pdf'), filename: 'rules.pdf',
    }),
  } as any;
  const controller = new BuildingDocumentsController(service);

  beforeEach(() => vi.clearAllMocks());

  it('allows residents to view the list but blocks document management', async () => {
    await controller.findAll('building-a', { id: 'resident' }, undefined, undefined, {
      workspaceRole: 'RESIDENT', workspacePermissions: ['workspace:view'],
    } as any);
    expect(service.findAll).toHaveBeenCalledWith('building-a', expect.objectContaining({ role: 'RESIDENT' }), {
      category: undefined, archived: false,
    });

    await expect(controller.delete('building-a', 'doc-1', 'resident', {
      workspaceRole: 'RESIDENT', workspacePermissions: ['documents:manage'],
    } as any)).rejects.toThrow(ForbiddenException);
    expect(service.delete).not.toHaveBeenCalled();
  });

  it('blocks providers from the repository even if a permission is accidentally present', async () => {
    await expect(controller.findAll('building-a', { id: 'provider' }, undefined, undefined, {
      workspaceRole: 'PROVIDER', workspacePermissions: ['workspace:view', 'documents:manage'],
    } as any)).rejects.toThrow(ForbiddenException);
    expect(service.findAll).not.toHaveBeenCalled();
  });

  it('allows authorized managers to manage documents', async () => {
    await controller.delete('building-a', 'doc-1', 'manager-1', {
      workspaceRole: 'MANAGER', workspacePermissions: ['documents:manage'],
    } as any);
    expect(service.delete).toHaveBeenCalledWith('building-a', 'doc-1', 'manager-1');
  });

  it('allows owners to manage the repository and keeps resident access view-only', async () => {
    await controller.delete('building-a', 'doc-2', 'owner-1', {
      workspaceRole: 'OWNER', workspacePermissions: ['documents:manage'],
    } as any);
    expect(service.delete).toHaveBeenCalledWith('building-a', 'doc-2', 'owner-1');
  });

  it('does not grant managers document management without the existing permission', async () => {
    await expect(controller.delete('building-a', 'doc-3', 'manager-2', {
      workspaceRole: 'MANAGER', workspacePermissions: ['workspace:view'],
    } as any)).rejects.toThrow(ForbiddenException);
    expect(service.delete).not.toHaveBeenCalled();
  });

  it('routes replacement uploads through management authorization and the existing document ID', async () => {
    const result = await controller.replaceFile('building-a', 'doc-1', 'manager-1', {
      originalname: 'replacement.pdf', buffer: Buffer.from('pdf'), size: 3, mimetype: 'application/pdf',
    }, { workspaceRole: 'MANAGER', workspacePermissions: ['documents:manage'] } as any);
    expect(result).toEqual({ document: { id: 'doc-1' } });
    expect(service.replaceFile).toHaveBeenCalledWith(
      'building-a', 'doc-1', 'manager-1', expect.objectContaining({ originalname: 'replacement.pdf' }),
      { role: 'MANAGER', permissions: ['documents:manage'], isPlatformAdmin: false },
    );
  });

  it.each(['RESIDENT', 'PROVIDER'])('blocks %s from replacing a document file', async (workspaceRole) => {
    await expect(controller.replaceFile('building-a', 'doc-1', 'member-1', {
      originalname: 'replacement.pdf', buffer: Buffer.from('pdf'), size: 3, mimetype: 'application/pdf',
    }, { workspaceRole, workspacePermissions: ['documents:manage'] } as any)).rejects.toThrow(ForbiddenException);
    expect(service.replaceFile).not.toHaveBeenCalled();
  });

  it('streams the authorized stored PDF inline for preview', async () => {
    const response = { setHeader: vi.fn(), send: vi.fn().mockReturnValue('streaming') } as any;
    const result = await controller.download('building-a', 'doc-1', 'inline', {
      workspaceRole: 'RESIDENT', workspacePermissions: ['workspace:view'],
    } as any, response);
    expect(service.getFile).toHaveBeenCalledWith('building-a', 'doc-1', {
      role: 'RESIDENT', permissions: ['workspace:view'], isPlatformAdmin: false,
    });
    expect(response.setHeader).toHaveBeenCalledWith('Content-Disposition', 'inline; filename="Rules.pdf"');
    expect(response.send).toHaveBeenCalledWith(Buffer.from('pdf'));
    expect(result).toBe('streaming');
  });
});
