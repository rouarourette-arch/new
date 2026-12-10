import { BadRequestException, Inject, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

const STORAGE_REFERENCE_PREFIX = '/uploads/documents/';
export const BUILDING_DOCUMENT_STORAGE_ROOT = Symbol('BUILDING_DOCUMENT_STORAGE_ROOT');

function findNestoraRoot() {
  for (const origin of [process.cwd(), __dirname]) {
    let current = path.resolve(origin);
    while (true) {
      try {
        const manifest = JSON.parse(fs.readFileSync(path.join(current, 'package.json'), 'utf8'));
        if (manifest.name === 'nestora') return current;
      } catch { /* continue walking */ }
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return path.resolve(process.cwd());
}

@Injectable()
export class BuildingDocumentStorageService {
  private readonly rootDirectory: string;

  constructor(@Optional() @Inject(BUILDING_DOCUMENT_STORAGE_ROOT) rootDirectory?: string) {
    const configured = rootDirectory ?? process.env.DOCUMENT_STORAGE_DIR?.trim();
    this.rootDirectory = configured
      ? path.resolve(findNestoraRoot(), configured)
      : path.join(findNestoraRoot(), 'uploads', 'documents');
  }

  store(buildingId: string, contents: Buffer, extension: string) {
    const workspaceDirectory = this.workspaceDirectory(buildingId);
    const fileName = `${randomUUID()}${extension}`;
    const destination = path.resolve(workspaceDirectory, fileName);
    if (!destination.startsWith(`${workspaceDirectory}${path.sep}`)) {
      throw new BadRequestException('Invalid document storage path');
    }
    try {
      fs.mkdirSync(workspaceDirectory, { recursive: true });
      fs.writeFileSync(destination, contents, { flag: 'wx', mode: 0o600 });
    } catch {
      try { fs.unlinkSync(destination); } catch { /* no partial file remains */ }
      throw new ServiceUnavailableException('Private document storage is not writable; no document was changed.');
    }
    return { storageReference: `${STORAGE_REFERENCE_PREFIX}${buildingId}/${fileName}` };
  }

  resolvePath(buildingId: string, storageReference: string): string | null {
    if (typeof storageReference !== 'string' || !storageReference.startsWith(STORAGE_REFERENCE_PREFIX)) return null;
    const relative = storageReference.slice(STORAGE_REFERENCE_PREFIX.length).replace(/\\/g, '/');
    const parts = relative.split('/');
    if (!relative || parts.some((part) => !part || part === '.' || part === '..')) return null;
    const workspacePrefix = `${buildingId}/`;
    const isWorkspaceScoped = relative.startsWith(workspacePrefix);
    if (!isWorkspaceScoped && parts.length !== 1) return null;
    const root = path.resolve(this.rootDirectory);
    const resolved = isWorkspaceScoped
      ? path.resolve(root, relative)
      : path.resolve(root, buildingId, relative);
    const workspaceRoot = path.resolve(root, buildingId);
    return resolved.startsWith(`${workspaceRoot}${path.sep}`) ? resolved : null;
  }

  inspect(buildingId: string, storageReference: string) {
    const resolved = this.resolvePath(buildingId, storageReference);
    if (!resolved) return { available: false, fileType: null as string | null, sizeBytes: null as number | null };
    try {
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) return { available: false, fileType: null, sizeBytes: null };
      return { available: true, fileType: path.extname(resolved).slice(1).toUpperCase() || null, sizeBytes: stat.size };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return { available: false, fileType: null, sizeBytes: null };
      throw new ServiceUnavailableException('Private document storage cannot be inspected by the backend.');
    }
  }

  read(buildingId: string, storageReference: string) {
    const resolved = this.resolvePath(buildingId, storageReference);
    if (!resolved) throw new NotFoundException('The stored document reference is invalid or unavailable.');
    try {
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) throw new NotFoundException('The stored document file is missing from private storage.');
      return { contents: fs.readFileSync(resolved), fileName: path.basename(resolved) };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        throw new NotFoundException('The stored document file is missing from private storage.');
      }
      throw new ServiceUnavailableException('The stored document exists but is not readable by the backend.');
    }
  }

  remove(buildingId: string, storageReference: string) {
    const resolved = this.resolvePath(buildingId, storageReference);
    if (!resolved) return;
    try {
      fs.unlinkSync(resolved);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') {
        throw new ServiceUnavailableException('The previous document file could not be cleaned up.');
      }
    }
  }

  private workspaceDirectory(buildingId: string) {
    const root = path.resolve(this.rootDirectory);
    const workspaceDirectory = path.resolve(root, buildingId);
    if (!workspaceDirectory.startsWith(`${root}${path.sep}`)) {
      throw new BadRequestException('Invalid document workspace storage path');
    }
    return workspaceDirectory;
  }
}
