import type { PhotoSafeSignals } from '../types';

const DB_NAME = 'campuslink_photos_db';
const STORE_NAME = 'photos';
const DB_VERSION = 1;

interface StoredPhotoRecord {
  id: string;
  dataUrl: string;
  createdAt: string;
}

function openPhotoDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('INDEXEDDB_UNAVAILABLE'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IDB_OPEN_FAILED'));
  });
}

export async function savePhotoToIndexedDB(id: string, dataUrl: string): Promise<void> {
  try {
    const db = await openPhotoDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredPhotoRecord = {
        id,
        dataUrl,
        createdAt: new Date().toISOString(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IDB_WRITE_FAILED'));
    });
    db.close();
  } catch {
    // Graceful fallback in memory if IndexedDB blocked in restricted sandbox
    memoryFallbackMap.set(id, dataUrl);
  }
}

const memoryFallbackMap = new Map<string, string>();

export async function getPhotoFromIndexedDB(id: string): Promise<string | null> {
  if (memoryFallbackMap.has(id)) {
    return memoryFallbackMap.get(id) ?? null;
  }
  try {
    const db = await openPhotoDB();
    const result = await new Promise<string | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as StoredPhotoRecord | undefined;
        resolve(rec?.dataUrl ?? null);
      };
      req.onerror = () => resolve(null);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearAllPhotosFromIndexedDB(): Promise<void> {
  memoryFallbackMap.clear();
  try {
    const db = await openPhotoDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

function detectExifMarkers(buffer: ArrayBuffer): { hasExif: boolean; devicePresent: boolean } {
  try {
    const bytes = new Uint8Array(buffer.slice(0, 65536));
    let ascii = '';
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i];
      if (c >= 32 && c <= 126) ascii += String.fromCharCode(c);
    }
    const hasExif = ascii.includes('Exif');
    const devicePresent =
      /Apple|iPhone|Samsung|Xiaomi|Redmi|OnePlus|Pixel|Canon|Nikon|Sony|Realme|Vivo|Oppo/i.test(
        ascii
      );
    return { hasExif, devicePresent };
  } catch {
    return { hasExif: false, devicePresent: false };
  }
}

/**
 * Compresses image to max 1000px JPEG ~0.7 via Canvas, which naturally strips all EXIF/GPS metadata.
 * Records safe non-PII capture signals before stripping.
 */
export async function processAndStripPhoto(
  fileOrBlob: File | Blob,
  capturedLiveCamera: boolean
): Promise<{
  dataUrl: string;
  base64: string;
  mimeType: string;
  safeSignals: PhotoSafeSignals;
}> {
  const originalSizeKb = Math.max(1, Math.round(fileOrBlob.size / 1024));
  const buf = await fileOrBlob.arrayBuffer();
  const { hasExif, devicePresent } = detectExifMarkers(buf);

  const objectUrl = URL.createObjectURL(fileOrBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      el.src = objectUrl;
    });

    const maxDim = 1000;
    let w = img.naturalWidth || img.width || 640;
    let h = img.naturalHeight || img.height || 480;
    if (w > maxDim || h > maxDim) {
      if (w >= h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CANVAS_CONTEXT_UNAVAILABLE');
    }
    ctx.drawImage(img, 0, 0, w, h);

    // Re-encoding via canvas strips ALL EXIF including GPS coordinates
    const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    const base64 = dataUrl.split(',')[1] || '';
    const compressedSizeKb = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));

    const captureTime =
      fileOrBlob instanceof File && fileOrBlob.lastModified
        ? new Date(fileOrBlob.lastModified).toISOString()
        : new Date().toISOString();

    return {
      dataUrl,
      base64,
      mimeType: 'image/jpeg',
      safeSignals: {
        hasExif: hasExif || capturedLiveCamera,
        captureTime,
        devicePresent: devicePresent || capturedLiveCamera,
        capturedLiveCamera,
        gpsStripped: true,
        originalSizeKb,
        compressedSizeKb,
      },
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
