import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Archive, Download, Eye, FileText, FolderLock, Loader2, Plus,
  RefreshCw, RotateCcw, Search, Trash2, Upload, AlertCircle, Edit2,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';
import type { BuildingDocument } from '../../types';
import { buildingsService } from '../../services/buildingsService';
import { resolveBuildingDocumentsAccess } from './buildingDocumentsAccess';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const CATEGORY_LABELS: Record<string, string> = {
  LEGAL: 'Legal & Ownership', BUILDING_RULES: 'Building Rules', ASSEMBLY_MINUTES: 'Assembly Minutes',
  CONTRACT: 'Contracts & Agreements', MAINTENANCE: 'Maintenance & Providers',
  FINANCIAL_AUDIT: 'Financial Records', INSURANCE: 'Insurance', GENERAL: 'General',
};
const CATEGORIES = Object.keys(CATEGORY_LABELS);
export const BuildingsDocumentsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    documents, uploadDocument, updateDocument, archiveDocument, restoreDocument, deleteDocument,
    replaceDocumentFile,
    activeWorkspace, refreshBuildingData, isWorkspaceDataLoading, workspaceDataErrors,
  } = useData();
  const workspaceId = activeWorkspace?.id;
  const access = resolveBuildingDocumentsAccess(activeWorkspace?.role, activeWorkspace?.permissions);
  const role = access.role;
  const canManageDocuments = access.canManage;
  const canManageRestricted = access.canManageRestricted;

  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [archivedDocuments, setArchivedDocuments] = useState<BuildingDocument[]>([]);
  const [isLoadingArchived, setIsLoadingArchived] = useState(false);
  const [archiveLoadError, setArchiveLoadError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingDocument, setEditingDocument] = useState<BuildingDocument | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('BUILDING_RULES');
  const [description, setDescription] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [accessLevel, setAccessLevel] = useState<NonNullable<BuildingDocument['accessLevel']>>('ALL_RESIDENTS');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [replacementTarget, setReplacementTarget] = useState<BuildingDocument | null>(null);
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [replacementError, setReplacementError] = useState<string | null>(null);
  const [isReplacingFile, setIsReplacingFile] = useState(false);
  const [viewDocument, setViewDocument] = useState<BuildingDocument | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BuildingDocument | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isArchivingId, setIsArchivingId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const documentLoadError = workspaceDataErrors.find((error) => /documents/i.test(error)) ?? null;
  const activeDocuments = documents.filter((document) => !document.archivedAt);
  const visibleDocuments = useMemo(() => {
    const base = showArchived ? archivedDocuments : activeDocuments;
    const query = searchTerm.trim().toLocaleLowerCase();
    return base.filter((document) => {
      const categoryMatches = selectedCategory === 'ALL' || document.category === selectedCategory;
      const date = document.documentDate || document.uploadDate || '';
      const dateMatches = (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
      const matchesSearch = !query || [document.name, document.category, document.description, document.uploadedBy]
        .some((value) => value?.toLocaleLowerCase().includes(query));
      return categoryMatches && dateMatches && matchesSearch;
    });
  }, [showArchived, archivedDocuments, activeDocuments, selectedCategory, searchTerm, fromDate, toDate]);

  const loadArchivedDocuments = async () => {
    if (!workspaceId || !canManageDocuments) return;
    setIsLoadingArchived(true);
    setArchiveLoadError(null);
    try {
      setArchivedDocuments(await buildingsService.getDocuments(workspaceId, { archived: true }));
    } catch (error) {
      setArchiveLoadError(error instanceof Error ? error.message : 'Archived documents could not be loaded.');
    } finally {
      setIsLoadingArchived(false);
    }
  };

  useEffect(() => {
    setArchivedDocuments([]);
    setArchiveLoadError(null);
    if (showArchived) void loadArchivedDocuments();
    // Workspace changes must not retain records from the previous building.
  }, [workspaceId, showArchived]);

  useEffect(() => {
    setPreviewUrl(null);
    setViewDocument(null);
    setPreviewError(null);
  }, [workspaceId]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const beginCreate = () => {
    setEditingDocument(null);
    setSelectedFile(null);
    setTitle(''); setCategory('BUILDING_RULES'); setDescription(''); setDocumentDate('');
    setAccessLevel('ALL_RESIDENTS'); setFormError(null); setIsFormOpen(true);
  };

  const beginEdit = (document: BuildingDocument) => {
    setEditingDocument(document);
    setSelectedFile(null);
    setTitle(document.name); setCategory(document.category); setDescription(document.description ?? '');
    setDocumentDate(document.documentDate ?? ''); setAccessLevel(document.accessLevel ?? 'ALL_RESIDENTS');
    setFormError(null); setIsFormOpen(true);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'doc', 'docx', 'xls', 'xlsx'].includes(extension ?? '')) {
      setFormError('Choose a PDF, DOC, DOCX, XLS, or XLSX file.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setFormError('File size exceeds the 10 MB limit.');
      event.target.value = '';
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) setTitle(file.name.replace(/\.[^/.]+$/, ''));
  };

  const handleReplacementFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setReplacementError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'doc', 'docx', 'xls', 'xlsx'].includes(extension ?? '')) {
      setReplacementError('Choose a PDF, DOC, DOCX, XLS, or XLSX file.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setReplacementError('File size exceeds the 10 MB limit.');
      event.target.value = '';
      return;
    }
    setReplacementFile(file);
  };

  const saveReplacement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!replacementTarget || !replacementFile) {
      setReplacementError('Select a replacement file first.');
      return;
    }
    setIsReplacingFile(true);
    setReplacementError(null);
    try {
      await replaceDocumentFile(replacementTarget.id, replacementFile);
      setReplacementTarget(null);
      setReplacementFile(null);
    } catch (error) {
      setReplacementError(error instanceof Error ? error.message : 'The replacement file could not be uploaded.');
    } finally {
      setIsReplacingFile(false);
    }
  };

  const saveDocument = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setFormError('Enter a document title.'); return; }
    if (!editingDocument && !selectedFile) { setFormError('Select a document file to upload.'); return; }
    if (['LEGAL', 'CONTRACT', 'FINANCIAL_AUDIT'].includes(category) && !canManageRestricted) {
      setFormError('Only an owner or a member with restricted document access may upload this category.'); return;
    }
    setIsSaving(true); setFormError(null);
    try {
      if (editingDocument) {
        await updateDocument(editingDocument.id, { name: title.trim(), category, description: description.trim() || null, documentDate: documentDate || null, accessLevel });
      } else {
        await uploadDocument({
          name: title.trim(), category, description: description.trim() || null,
          documentDate: documentDate || null, accessLevel, fileAvailable: false, _file: selectedFile ?? undefined,
        });
      }
      setIsFormOpen(false);
      setEditingDocument(null); setSelectedFile(null);
      if (showArchived) await loadArchivedDocuments();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Document changes could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const openDetails = (document: BuildingDocument) => {
    setViewDocument(document); setPreviewError(null);
  };

  const loadPreview = async (document: BuildingDocument) => {
    if (!workspaceId || !document.fileAvailable || document.fileType !== 'PDF') return;
    setIsPreviewLoading(true); setPreviewError(null);
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const blob = await buildingsService.getDocumentFile(workspaceId, document.id, true);
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (error) {
      setPreviewError(error instanceof Error ? error.message : 'Document preview could not be loaded.');
    } finally {
      setIsPreviewLoading(false);
    }
  };

  useEffect(() => {
    const documentId = searchParams.get('documentId');
    if (!documentId) return;
    const target = documents.find((document) => document.id === documentId && !document.archivedAt);
    if (!target) return;
    setViewDocument(target);
    if (target.fileAvailable && target.fileType === 'PDF') void loadPreview(target);
  }, [searchParams, documents]);

  const downloadDocument = async (document: BuildingDocument) => {
    if (!workspaceId || !document.fileAvailable) return;
    setPageError(null);
    try {
      const blob = await buildingsService.getDocumentFile(workspaceId, document.id);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      const ext = document.fileType ? `.${document.fileType.toLowerCase()}` : '';
      anchor.download = `${document.name}${/\.[a-z0-9]{2,5}$/i.test(document.name) ? '' : ext}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Document download failed.');
    }
  };

  const handleArchive = async (document: BuildingDocument) => {
    setIsArchivingId(document.id); setPageError(null);
    try {
      const archived = await archiveDocument(document.id);
      setArchivedDocuments((current) => [archived, ...current.filter((item) => item.id !== archived.id)]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Document could not be archived.');
    } finally { setIsArchivingId(null); }
  };

  const handleRestore = async (document: BuildingDocument) => {
    setRestoringId(document.id); setPageError(null);
    try {
      await restoreDocument(document.id);
      setArchivedDocuments((current) => current.filter((item) => item.id !== document.id));
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Document could not be restored.');
    } finally { setRestoringId(null); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true); setDeleteError(null);
    try {
      await deleteDocument(deleteTarget.id);
      setArchivedDocuments((current) => current.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Document could not be deleted.');
    } finally { setIsDeleting(false); }
  };

  const retryLoad = async () => {
    if (showArchived) await loadArchivedDocuments();
    else await refreshBuildingData();
  };

  const categoriesForTabs = [
    { id: 'ALL', label: 'All categories', count: showArchived ? archivedDocuments.length : activeDocuments.length },
    ...CATEGORIES.map((value) => ({ id: value, label: CATEGORY_LABELS[value] })),
  ];

  if (!access.canRead) {
    return <Card role="alert" className="p-8 text-center text-sm text-rose-700">The document repository is not available to this workspace role.</Card>;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Documents & Legal Repository</h1>
          <p className="mt-0.5 text-sm text-[#78847C] dark:text-[#B1BDB4]">Workspace-scoped building records for {activeWorkspace?.name ?? 'this building'}.</p>
        </div>
        {canManageDocuments && !showArchived && <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={beginCreate}>Upload document</Button>}
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant={showArchived ? 'ghost' : 'primary'} size="sm" onClick={() => setShowArchived(false)}>Active documents</Button>
          {canManageDocuments && <Button variant={showArchived ? 'primary' : 'ghost'} size="sm" onClick={() => setShowArchived(true)}><Archive className="mr-1.5 h-3.5 w-3.5" />Archived</Button>}
        </div>
        <Button variant="outline" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void retryLoad()}>Retry / refresh</Button>
      </div>

      <div className="space-y-3">
        <Tabs activeTab={selectedCategory} onChange={setSelectedCategory} tabs={categoriesForTabs} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input placeholder="Search title, category, description…" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} leftIcon={<Search className="h-4 w-4" />} />
          <Input label="From date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
          <Input label="To date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
        </div>
      </div>

      {pageError && <Card role="alert" className="flex items-center gap-2 border border-rose-200 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" />{pageError}</Card>}
      {documentLoadError && !showArchived && <Card role="alert" className="flex items-center justify-between gap-3 border border-rose-200 text-sm text-rose-700"><span>{documentLoadError}</span><Button size="sm" variant="outline" onClick={() => void refreshBuildingData()}>Retry</Button></Card>}
      {archiveLoadError && showArchived && <Card role="alert" className="flex items-center justify-between gap-3 border border-rose-200 text-sm text-rose-700"><span>{archiveLoadError}</span><Button size="sm" variant="outline" onClick={() => void loadArchivedDocuments()}>Retry</Button></Card>}

      {isWorkspaceDataLoading && !showArchived && <Card className="py-10 text-center text-sm text-[#78847C]">Loading building documents…</Card>}
      {isLoadingArchived && showArchived && <Card className="py-10 text-center text-sm text-[#78847C]">Loading archived documents…</Card>}
      {!documentLoadError && !archiveLoadError && !isWorkspaceDataLoading && !isLoadingArchived && visibleDocuments.length === 0 && <Card className="py-12 text-center">
        <FolderLock className="mx-auto mb-3 h-10 w-10 text-[#B1BDB4]" />
        <p className="text-sm text-[#78847C]">{showArchived ? 'No archived documents match these filters.' : activeDocuments.length ? 'No documents match these filters.' : 'No active documents are available.'}</p>
      </Card>}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {visibleDocuments.map((document) => <Card key={document.id} className="flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3"><div className="rounded-xl bg-[#E7EFE8] p-2.5 text-[#234B3A] dark:bg-[#354A3D] dark:text-[#8FAF9A]"><FileText className="h-6 w-6" /></div><div className="min-w-0"><h2 className="break-words text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{document.name}</h2><p className="mt-0.5 text-xs font-semibold text-[#234B3A] dark:text-[#8FAF9A]">{CATEGORY_LABELS[document.category] ?? document.category}</p></div></div>
              <Badge variant={document.accessLevel === 'ALL_RESIDENTS' ? 'neutral' : 'danger'} size="sm">{document.accessLevel?.replace(/_/g, ' ')}</Badge>
            </div>
            {document.description && <p className="line-clamp-3 text-sm text-[#526057] dark:text-[#C5CEC7]">{document.description}</p>}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">
              <span>{document.fileType ?? 'File type unavailable'}{document.fileSize ? ` · ${document.fileSize}` : ''}</span>
              <span>Filed {document.documentDate || document.uploadDate || 'date unavailable'}</span>
              <span>By {document.uploadedBy || 'member unavailable'}</span>
            </div>
            {showArchived && document.archivedAt && <Badge variant="warning" size="sm">Archived {new Date(document.archivedAt).toLocaleDateString()}</Badge>}
            {!document.fileAvailable && <p className="text-xs text-amber-700 dark:text-amber-300">File unavailable; metadata is retained. Ask management to upload a replacement.</p>}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-[#E3EAE4] pt-3 dark:border-[#354A3D]">
            <Button variant="outline" size="sm" icon={<Eye className="h-3.5 w-3.5" />} onClick={() => openDetails(document)}>Details</Button>
            <Button variant="secondary" size="sm" icon={<Download className="h-3.5 w-3.5" />} disabled={!document.fileAvailable} onClick={() => void downloadDocument(document)}>Download</Button>
            {canManageDocuments && !showArchived && <>
              <Button variant="outline" size="sm" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => { setReplacementTarget(document); setReplacementFile(null); setReplacementError(null); }}>Replace file</Button>
              <Button variant="ghost" size="sm" icon={<Edit2 className="h-3.5 w-3.5" />} onClick={() => beginEdit(document)}>Edit</Button>
              <Button variant="ghost" size="sm" disabled={isArchivingId === document.id} icon={isArchivingId === document.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />} onClick={() => void handleArchive(document)}>Archive</Button>
              <Button variant="ghost" size="sm" className="text-rose-600" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => { setDeleteTarget(document); setDeleteError(null); }}>Delete</Button>
            </>}
            {canManageDocuments && showArchived && <>
              <Button variant="outline" size="sm" disabled={restoringId === document.id} icon={restoringId === document.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} onClick={() => void handleRestore(document)}>Restore</Button>
              <Button variant="ghost" size="sm" className="text-rose-600" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => { setDeleteTarget(document); setDeleteError(null); }}>Delete</Button>
            </>}
          </div>
        </Card>)}
      </div>

      <Modal isOpen={isFormOpen} onClose={() => { if (!isSaving) setIsFormOpen(false); }} title={editingDocument ? 'Edit document details' : 'Upload building document'} description="Files are stored privately and served only after workspace and document access checks.">
        <form className="space-y-4" onSubmit={(event) => void saveDocument(event)}>
          {formError && <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" />{formError}</div>}
          {!editingDocument && <div><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78847C]">Select a file (PDF, DOC, DOCX, XLS, XLSX · max 10 MB)</label><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" onChange={handleFileChange} disabled={isSaving} className="w-full text-xs" />{selectedFile && <p className="mt-1 text-xs text-emerald-700">{selectedFile.name} · {(selectedFile.size / 1024).toFixed(0)} KB</p>}</div>}
          <Input label="Document title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} disabled={isSaving} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select label="Category" value={category} onChange={(event) => setCategory(event.target.value)} disabled={isSaving}>{CATEGORIES.map((value) => <option key={value} value={value}>{CATEGORY_LABELS[value]}</option>)}</Select>
            <Input label="Document date" type="date" value={documentDate} onChange={(event) => setDocumentDate(event.target.value)} disabled={isSaving} />
          </div>
          <Select label="Who can view" value={accessLevel} onChange={(event) => setAccessLevel(event.target.value as NonNullable<BuildingDocument['accessLevel']>)} disabled={isSaving}>
            <option value="ALL_RESIDENTS">All building residents</option>
            {canManageRestricted && <><option value="OWNERS_ONLY">Building owners</option><option value="BOARD_ONLY">Owners and management</option></>}
          </Select>
          <div><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78847C]">Description</label><textarea className="w-full rounded-xl border border-[#E3EAE4] bg-white p-3 text-sm outline-none dark:border-[#354A3D] dark:bg-[#26372E]" rows={3} maxLength={4000} value={description} onChange={(event) => setDescription(event.target.value)} disabled={isSaving} /></div>
          <div className="flex justify-end gap-3"><Button variant="ghost" type="button" disabled={isSaving} onClick={() => setIsFormOpen(false)}>Cancel</Button><Button variant="primary" type="submit" disabled={isSaving} icon={isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}>{isSaving ? 'Saving…' : editingDocument ? 'Save metadata' : 'Upload document'}</Button></div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(replacementTarget)} onClose={() => { if (!isReplacingFile) setReplacementTarget(null); }} title="Replace document file" description="The existing title, category, description, document date, access level, and document history are retained.">
        {replacementTarget && <form className="space-y-4" onSubmit={(event) => void saveReplacement(event)}>
          <p className="text-sm">Replacement for <strong>{replacementTarget.name}</strong></p>
          <div><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78847C]">Replacement file (PDF, DOC, DOCX, XLS, XLSX · max 10 MB)</label><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" onChange={handleReplacementFileChange} disabled={isReplacingFile} className="w-full text-xs" />{replacementFile && <p className="mt-1 text-xs text-emerald-700">{replacementFile.name}</p>}</div>
          {replacementError && <p role="alert" className="text-sm text-rose-700">{replacementError}</p>}
          <div className="flex justify-end gap-3"><Button variant="ghost" type="button" disabled={isReplacingFile} onClick={() => setReplacementTarget(null)}>Cancel</Button><Button variant="primary" type="submit" disabled={isReplacingFile || !replacementFile} icon={isReplacingFile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}>{isReplacingFile ? 'Uploading...' : 'Replace file'}</Button></div>
        </form>}
      </Modal>

      <Modal isOpen={Boolean(deleteTarget)} onClose={() => { if (!isDeleting) setDeleteTarget(null); }} title="Permanently delete document" description="This removes the document record. Use Archive to retain it in the repository history.">
        {deleteTarget && <div className="space-y-4"><p className="text-sm">Delete <strong>{deleteTarget.name}</strong>? This cannot be undone.</p>{deleteError && <p role="alert" className="text-sm text-rose-700">{deleteError}</p>}<div className="flex justify-end gap-3"><Button variant="ghost" disabled={isDeleting} onClick={() => setDeleteTarget(null)}>Cancel</Button><Button variant="danger" disabled={isDeleting} onClick={() => void handleDelete()}>{isDeleting ? 'Deleting…' : 'Delete permanently'}</Button></div></div>}
      </Modal>

      <Modal isOpen={Boolean(viewDocument)} onClose={() => { setViewDocument(null); setPreviewError(null); }} title={viewDocument?.name ?? 'Document details'} description="Workspace document record">
        {viewDocument && <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E3EAE4] bg-[#F3F5F2] p-4 text-sm dark:border-[#354A3D] dark:bg-[#1D2A23] sm:grid-cols-2">
            <div><span className="block text-xs text-[#78847C]">Category</span>{CATEGORY_LABELS[viewDocument.category] ?? viewDocument.category}</div>
            <div><span className="block text-xs text-[#78847C]">Access</span>{viewDocument.accessLevel?.replace(/_/g, ' ')}</div>
            <div><span className="block text-xs text-[#78847C]">Document date</span>{viewDocument.documentDate || viewDocument.uploadDate || 'Unavailable'}</div>
            <div><span className="block text-xs text-[#78847C]">File</span>{viewDocument.fileType ?? 'Unknown'}{viewDocument.fileSize ? ` · ${viewDocument.fileSize}` : ''}</div>
            <div><span className="block text-xs text-[#78847C]">Uploaded by</span>{viewDocument.uploadedBy || 'Unavailable'}</div>
            <div><span className="block text-xs text-[#78847C]">Repository status</span>{viewDocument.archivedAt ? `Archived ${new Date(viewDocument.archivedAt).toLocaleDateString()}` : 'Active'}</div>
          </div>
          {viewDocument.description && <p className="whitespace-pre-wrap text-sm text-[#526057] dark:text-[#C5CEC7]">{viewDocument.description}</p>}
          {!viewDocument.fileAvailable && <p role="status" className="text-sm text-amber-700">The file is unavailable. Metadata remains available; management can upload a replacement.</p>}
          {previewError && <p role="alert" className="text-sm text-rose-700">{previewError}</p>}
          {isPreviewLoading && <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Loading preview…</p>}
          {previewUrl && <iframe title={`PDF preview: ${viewDocument.name}`} src={previewUrl} className="h-[60vh] w-full rounded-lg border border-[#E3EAE4]" />}
          <div className="flex flex-wrap justify-end gap-2">
            {viewDocument.fileType === 'PDF' && viewDocument.fileAvailable && !previewUrl && <Button variant="outline" disabled={isPreviewLoading} icon={<Eye className="h-4 w-4" />} onClick={() => void loadPreview(viewDocument)}>Preview PDF</Button>}
            <Button variant="secondary" disabled={!viewDocument.fileAvailable} icon={<Download className="h-4 w-4" />} onClick={() => void downloadDocument(viewDocument)}>Download</Button>
            <Button variant="ghost" onClick={() => setViewDocument(null)}>Close</Button>
          </div>
        </div>}
      </Modal>
    </div>
  );
};
