import React, { useState } from 'react';
import {
  FolderLock,
  Plus,
  FileText,
  Download,
  Eye,
  Search,
  Shield,
  FileCheck,
  Calendar,
  Trash2,
  Upload,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';
import { BuildingDocument } from '../../types';
import { buildingsService } from '../../services/buildingsService';

export const BuildingsDocumentsPage: React.FC = () => {
  const { documents, uploadDocument, deleteDocument, activeWorkspace, currentUser, refreshBuildingData } = useData();
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<BuildingDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BuildingDocument | null>(null);

  // Form states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentTitle, setDocumentTitle] = useState('');
  const [category, setCategory] = useState<string>('HOA Bylaws');
  const [accessLevel, setAccessLevel] = useState<BuildingDocument['accessLevel']>('ALL_RESIDENTS');

  // Loading and error states
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const isManagerOrOwner =
    currentUser.role === 'WORKSPACE_OWNER' ||
    currentUser.role === 'WORKSPACE_MANAGER' ||
    currentUser.role === 'PLATFORM_ADMIN';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const allowedTypes = [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/msword',
        'application/vnd.ms-excel',
      ];
      if (!allowedTypes.includes(file.type) && !file.name.match(/\.(pdf|docx?|xlsx?)$/i)) {
        setUploadError('Only PDF, DOCX, and XLSX files are allowed.');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setUploadError('File size exceeds the 10 MB limit.');
        return;
      }
      setSelectedFile(file);
      if (!documentTitle) {
        setDocumentTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentTitle && !selectedFile) return;

    setIsUploading(true);
    setUploadError('');

    try {
      const fileName = selectedFile ? selectedFile.name : `${documentTitle}.pdf`;
      const fileSizeMB = selectedFile
        ? `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB`
        : '';
      const ext = fileName.split('.').pop()?.toLowerCase();
      const fileType = ext === 'docx' ? 'DOCX' : ext === 'xlsx' ? 'XLSX' : 'PDF';

      await uploadDocument({
        name: documentTitle || fileName,
        category: category as any,
        fileSize: fileSizeMB,
        fileType: fileType as any,
        uploadedBy: currentUser.name || 'Building Manager',
        accessLevel,
        _file: selectedFile || undefined,
      });

      setIsModalOpen(false);
      setSelectedFile(null);
      setDocumentTitle('');
      setCategory('HOA Bylaws');
      setAccessLevel('ALL_RESIDENTS');
      setUploadError('');

      // Refresh document list from backend
      await refreshBuildingData();
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to upload document. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteDocument(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete document. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownload = (doc: BuildingDocument) => {
    // Use the backend download endpoint for real file access
    const downloadUrl = buildingsService.getDocumentDownloadUrl(activeWorkspace.id, doc.id);
    window.open(downloadUrl, '_blank');
  };

  const filtered = documents.filter((doc) => {
    const matchesCat = selectedCategory === 'ALL' || doc.category === selectedCategory;
    const matchesSearch = doc.name.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Documents & Legal Repository
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            HOA declarations, audited financials, assembly minutes, and insurance binders for {activeWorkspace.name}
          </p>
        </div>
        {isManagerOrOwner && (
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setIsModalOpen(true)}
          >
            Upload Document
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <Tabs
          activeTab={selectedCategory}
          onChange={setSelectedCategory}
          tabs={[
            { id: 'ALL', label: 'All Files', count: documents.length },
            { id: 'HOA Bylaws', label: 'HOA Bylaws' },
            { id: 'Assembly Minutes', label: 'Minutes' },
            { id: 'Insurance Policies', label: 'Insurance' },
            { id: 'Audit & Balance Sheets', label: 'Audit Records' },
          ]}
        />
        <div className="w-full sm:w-64">
          <Input
            placeholder="Search documents..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12">
          <FileText className="w-12 h-12 text-[#B1BDB4] dark:text-[#78847C] mx-auto mb-3" />
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">
            {documents.length === 0 ? 'No documents uploaded yet.' : 'No documents match your search.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((doc) => (
          <Card key={doc.id} className="flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between">
                <div className="p-2.5 rounded-xl bg-[#E7EFE8] dark:bg-[#354A3D] text-[#234B3A] dark:text-[#8FAF9A]">
                  <FileText className="w-6 h-6" />
                </div>
                <Badge variant={doc.accessLevel === 'BOARD_ONLY' ? 'danger' : 'neutral'} size="sm">
                  {doc.accessLevel.replace('_', ' ')}
                </Badge>
              </div>

              <div>
                <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0] break-words">
                  {doc.name}
                </h3>
                <p className="text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-0.5">
                  {doc.category}
                </p>
              </div>

              <div className="flex items-center gap-3 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                {doc.fileSize && <span>{doc.fileSize}</span>}
                {doc.fileSize && <span>•</span>}
                <span>Uploaded {doc.uploadDate}</span>
                <span>•</span>
                <span>By {doc.uploadedBy}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={<Eye className="w-3.5 h-3.5" />}
                onClick={() => setPreviewDoc(doc)}
              >
                Inspect
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                onClick={() => handleDownload(doc)}
              >
                Download
              </Button>
              {isManagerOrOwner && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  title="Delete Document"
                  onClick={() => setDeleteTarget(doc)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Upload Document Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => { if (!isUploading) setIsModalOpen(false); }}
        title="Upload Co-Ownership Document"
        description="Deposit deed, insurance contract, audit balance sheet or assembly transcript"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Select Document File (.pdf, .docx, .xlsx max 10MB)
            </label>
            <div className="border-2 border-dashed border-[#E3EAE4] dark:border-[#354A3D] rounded-xl p-4 text-center hover:bg-black/[0.01] transition-colors">
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.doc,.xls"
                onChange={handleFileChange}
                disabled={isUploading}
                className="w-full text-xs text-[#78847C] dark:text-[#B1BDB4] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#234B3A] file:text-white hover:file:bg-[#1b3b2d] cursor-pointer"
              />
              {selectedFile && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-2">
                  Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(0)} KB)
                </p>
              )}
            </div>
            {uploadError && (
              <div className="flex items-center gap-1.5 mt-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                <p className="text-xs text-rose-600 dark:text-rose-400">{uploadError}</p>
              </div>
            )}
          </div>

          <Input
            label="Document Title"
            placeholder="e.g. 2026 Fiscal Year Operating Audit Report"
            value={documentTitle}
            onChange={(e) => setDocumentTitle(e.target.value)}
            required
            disabled={isUploading}
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Document Classification"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={isUploading}
            >
              <option value="HOA Bylaws">HOA Bylaws & Rules</option>
              <option value="Assembly Minutes">Assembly Minutes</option>
              <option value="Insurance Policies">Insurance Policies</option>
              <option value="Audit & Balance Sheets">Audit & Balance Sheets</option>
              <option value="Service Contracts">Service Contracts</option>
              <option value="Safety Inspections">Safety Inspections</option>
            </Select>

            <Select
              label="Access Restriction"
              value={accessLevel}
              onChange={(e) => setAccessLevel(e.target.value as any)}
              disabled={isUploading}
            >
              <option value="ALL_RESIDENTS">All Verified Residents</option>
              <option value="OWNERS_ONLY">Title Deed Owners Only</option>
              <option value="BOARD_ONLY">Board & Management Only</option>
            </Select>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)} disabled={isUploading}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={(!documentTitle && !selectedFile) || isUploading}
              icon={isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            >
              {isUploading ? 'Uploading...' : 'Upload Document'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Document Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => { if (!isDeleting) setDeleteTarget(null); }}
        title="Delete Document"
        description="Permanently remove file from repository"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Confirm Removal: {deleteTarget.name}</span>
              </div>
              <p>
                Deleting this file will purge it from the co-ownership repository.
              </p>
            </div>

            {deleteError && (
              <div className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                <p className="text-xs text-rose-600 dark:text-rose-400">{deleteError}</p>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={isDeleting}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleDeleteSubmit}
                disabled={isDeleting}
                icon={isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Inspect Document Modal */}
      <Modal
        isOpen={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name || 'Document Details'}
        description="Legal repository filing overview"
      >
        {previewDoc && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-xs">
              <div>
                <p className="text-[#78847C] dark:text-[#B1BDB4]">Classification</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{previewDoc.category}</p>
              </div>
              <div>
                <p className="text-[#78847C] dark:text-[#B1BDB4]">Access Tier</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{previewDoc.accessLevel.replace('_', ' ')}</p>
              </div>
              <div>
                <p className="text-[#78847C] dark:text-[#B1BDB4]">File Specification</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{previewDoc.fileType}{previewDoc.fileSize ? ` • ${previewDoc.fileSize}` : ''}</p>
              </div>
              <div>
                <p className="text-[#78847C] dark:text-[#B1BDB4]">Filing Date</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{previewDoc.uploadDate}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-[#E3EAE4] dark:border-[#354A3D] text-xs text-[#78847C] dark:text-[#B1BDB4] space-y-2">
              <div className="flex items-center gap-2 font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                <FileCheck className="w-4 h-4 text-emerald-600" />
                <span>Verified Co-Ownership Filing</span>
              </div>
              <p>
                Deposited by <strong>{previewDoc.uploadedBy}</strong> into the property archive. Stored in encrypted cloud repository with tamper-evident checksums.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setPreviewDoc(null)}>
                Close
              </Button>
              <Button
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() => handleDownload(previewDoc)}
              >
                Download File
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
