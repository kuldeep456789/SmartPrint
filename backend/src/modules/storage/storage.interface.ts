export const STORAGE_ADAPTER = Symbol("STORAGE_ADAPTER");

export interface SignedUploadResult {
  url: string;
  method: "PUT";
  expiresAt: Date;
}

export interface SignedDownloadResult {
  url: string;
  expiresAt: Date;
}

export interface StorageObjectMetadata {
  exists: boolean;
  sizeBytes?: number;
}

export interface StorageAdapter {
  createSignedUploadUrl(params: {
    storageKey: string;
    contentType: string;
    maxBytes: number;
    ttlSeconds: number;
  }): Promise<SignedUploadResult>;

  createSignedDownloadUrl(params: {
    storageKey: string;
    ttlSeconds: number;
  }): Promise<SignedDownloadResult>;

  objectExists(storageKey: string): Promise<StorageObjectMetadata>;

  readObjectBytes(storageKey: string): Promise<Buffer>;

  deleteObject(storageKey: string): Promise<void>;
}
