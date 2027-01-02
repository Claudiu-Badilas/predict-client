import { Injectable, inject, signal } from '@angular/core';
import { LocalStorageService } from './local-storage.service';

const API_BASE_URL_STORAGE_KEY = 'predict-api-base-url';
const LOCAL_DATA_MODE_STORAGE_KEY = 'predict-local-data-mode';

@Injectable({ providedIn: 'root' })
export class ApiConfigService {
  private readonly storage = inject(LocalStorageService);
  private readonly configuredBaseUrl = signal(this.readStoredBaseUrl());
  private readonly localDataMode = signal(this.readLocalDataMode());

  readonly apiBaseUrl = this.configuredBaseUrl.asReadonly();
  readonly useLocalData = this.localDataMode.asReadonly();

  setLocalDataMode(enabled: boolean): void {
    this.storage.setItem(LOCAL_DATA_MODE_STORAGE_KEY, enabled);
    this.localDataMode.set(enabled);
  }

  endpoint(path: string): string | null {
    const baseUrl = this.configuredBaseUrl();
    if (!baseUrl) return null;
    return `${baseUrl}/${path.replace(/^\/+/, '')}`;
  }

  saveApiBaseUrl(value: string): string {
    const normalizedUrl = normalizeApiBaseUrl(value);
    this.storage.setItem(API_BASE_URL_STORAGE_KEY, normalizedUrl);
    this.configuredBaseUrl.set(normalizedUrl);
    return normalizedUrl;
  }

  clearApiBaseUrl(): void {
    this.storage.removeItem(API_BASE_URL_STORAGE_KEY);
    this.configuredBaseUrl.set(null);
  }

  private readStoredBaseUrl(): string | null {
    const storedUrl = this.storage.getItem<string>(API_BASE_URL_STORAGE_KEY);
    if (!storedUrl) return null;

    try {
      return normalizeApiBaseUrl(storedUrl);
    } catch {
      return null;
    }
  }

  private readLocalDataMode(): boolean {
    return this.storage.getItem<boolean>(LOCAL_DATA_MODE_STORAGE_KEY) === true;
  }
}

export function normalizeApiBaseUrl(value: string): string {
  const trimmedValue = value.trim().replace(/\/+$/, '');
  if (!trimmedValue) {
    throw new Error('Enter the Predict API base URL.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmedValue);
  } catch {
    throw new Error('Enter an absolute HTTP or HTTPS URL.');
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('The API URL must use HTTP or HTTPS.');
  }
  if (parsedUrl.username || parsedUrl.password) {
    throw new Error('The API URL must not include credentials.');
  }
  if (parsedUrl.search || parsedUrl.hash) {
    throw new Error('The API URL must not include a query string or fragment.');
  }
  if (!parsedUrl.pathname.replace(/\/+$/, '').endsWith('/api/v1')) {
    throw new Error('The API URL must end with /api/v1.');
  }

  return trimmedValue;
}
