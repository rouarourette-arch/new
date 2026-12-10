import { buildingsService } from '../services/buildingsService';
import { apiClient } from '../services/apiClient';

describe('Buildings Documents Service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('maps raw document record correctly', () => {
    const raw = {
      id: 'doc-123',
      name: 'Bylaws_2026.pdf',
      category: 'HOA Bylaws',
      uploadedAt: '2026-11-01T10:00:00.000Z',
      fileType: 'PDF', fileSizeBytes: 1024, fileAvailable: true,
      accessLevel: 'ALL_RESIDENTS', description: 'House rules',
      uploader: { fullName: 'Jean Dupont' },
    };

    const doc = buildingsService._mapDocument(raw);
    expect(doc.id).toBe('doc-123');
    expect(doc.name).toBe('Bylaws_2026.pdf');
    expect(doc.fileType).toBe('PDF');
    expect(doc.uploadedBy).toBe('Jean Dupont');
    expect(doc.uploadDate).toBe('2026-11-01');
    expect(doc.accessLevel).toBe('ALL_RESIDENTS');
    expect(doc.description).toBe('House rules');
    expect(doc.fileAvailable).toBe(true);
  });

  it('loads an authenticated private document blob through the API client', async () => {
    const getBlobSpy = vi.spyOn(apiClient, 'getBlob').mockResolvedValue(new Blob(['pdf']));
    await buildingsService.getDocumentFile('ws-abc', 'doc-123', true);
    expect(getBlobSpy).toHaveBeenCalledWith('/buildings/ws-abc/documents/doc-123/download', { disposition: 'inline' });
  });

  it('uploads document with FormData when physical file is provided', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      document: {
        id: 'doc-uploaded-1',
        name: 'Report.xlsx',
        category: 'Audit & Balance Sheets',
        uploadedAt: '2026-11-18T10:00:00.000Z',
        fileType: 'XLSX', fileSizeBytes: 14, fileAvailable: true,
        accessLevel: 'ALL_RESIDENTS',
        uploader: { fullName: 'Auditor' },
      },
    });

    const file = new File(['sample content'], 'Report.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const result = await buildingsService.uploadDocumentFile('ws-abc', {
      file,
      name: 'Annual Report',
      category: 'FINANCIAL_AUDIT',
      accessLevel: 'OWNERS_ONLY',
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [endpoint, body] = postSpy.mock.calls[0];
    expect(endpoint).toBe('/buildings/ws-abc/documents/upload');
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get('name')).toBe('Annual Report');
    expect((body as FormData).get('category')).toBe('FINANCIAL_AUDIT');
    expect((body as FormData).get('accessLevel')).toBe('OWNERS_ONLY');
    expect(result.id).toBe('doc-uploaded-1');
    expect(result.fileType).toBe('XLSX');
  });

  it('replaces a file on the existing record without resubmitting or changing metadata', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      document: {
        id: 'demo-document', name: 'Building internal rules (demo)', category: 'BUILDING_RULES',
        uploadedAt: '2026-11-12T13:00:00.000Z', fileType: 'PDF', fileSizeBytes: 3, fileAvailable: true,
        accessLevel: 'ALL_RESIDENTS', uploader: { fullName: 'Sarra Ben Amor' },
      },
    });
    const file = new File(['pdf'], 'rules.pdf', { type: 'application/pdf' });
    const result = await buildingsService.replaceDocumentFile('demo-residence-id', 'demo-document', file);
    const [endpoint, body] = postSpy.mock.calls[0];
    expect(endpoint).toBe('/buildings/demo-residence-id/documents/demo-document/replace');
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get('file')).toBe(file);
    expect((body as FormData).get('name')).toBeNull();
    expect(result).toMatchObject({ id: 'demo-document', name: 'Building internal rules (demo)', fileAvailable: true });
  });

  it('deletes document using correct API endpoint', async () => {
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({});

    await buildingsService.deleteDocument('ws-abc', 'doc-to-delete');

    expect(deleteSpy).toHaveBeenCalledWith('/buildings/ws-abc/documents/doc-to-delete');
  });
});
