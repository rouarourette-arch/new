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
      fileUrl: '/uploads/documents/doc-123.pdf',
      uploader: { fullName: 'Jean Dupont' },
    };

    const doc = buildingsService._mapDocument(raw);
    expect(doc.id).toBe('doc-123');
    expect(doc.name).toBe('Bylaws_2026.pdf');
    expect(doc.fileType).toBe('PDF');
    expect(doc.uploadedBy).toBe('Jean Dupont');
    expect(doc.uploadDate).toBe('2026-11-01');
    expect(doc.accessLevel).toBe('ALL_RESIDENTS');
  });

  it('generates correct backend download URL', () => {
    const url = buildingsService.getDocumentDownloadUrl('ws-abc', 'doc-123');
    expect(url).toContain('/buildings/ws-abc/documents/doc-123/download');
  });

  it('uploads document with FormData when physical file is provided', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      document: {
        id: 'doc-uploaded-1',
        name: 'Report.xlsx',
        category: 'Audit & Balance Sheets',
        uploadedAt: '2026-11-18T10:00:00.000Z',
        fileUrl: '/uploads/documents/170000-Report.xlsx',
        uploader: { fullName: 'Auditor' },
      },
    });

    const file = new File(['sample content'], 'Report.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const result = await buildingsService.uploadDocumentFile('ws-abc', {
      file,
      name: 'Annual Report',
      category: 'Audit & Balance Sheets',
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [endpoint, body] = postSpy.mock.calls[0];
    expect(endpoint).toBe('/buildings/ws-abc/documents/upload');
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get('name')).toBe('Annual Report');
    expect((body as FormData).get('category')).toBe('Audit & Balance Sheets');
    expect(result.id).toBe('doc-uploaded-1');
    expect(result.fileType).toBe('XLSX');
  });

  it('deletes document using correct API endpoint', async () => {
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({});

    await buildingsService.deleteDocument('ws-abc', 'doc-to-delete');

    expect(deleteSpy).toHaveBeenCalledWith('/buildings/ws-abc/documents/doc-to-delete');
  });
});
