// Files are kept in IndexedDB. The text draft contains only stable image keys.
let connection: Promise<IDBDatabase> | undefined;
async function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('comment-next-image-drafts', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
      const tickets = db.objectStoreNames.contains('tickets')
        ? request.transaction!.objectStore('tickets')
        : db.createObjectStore('tickets');
      tickets.createIndex('completedAt', 'completedAt');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
      // Keep recent confirmations for tabs that still have an older copy of the draft.
      const index = db
        .transaction('tickets', 'readwrite')
        .objectStore('tickets')
        .index('completedAt');
      const cursor = index.openCursor(
        IDBKeyRange.upperBound(Date.now() - 7 * 86400000)
      );
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (row) {
          row.delete();
          row.continue();
        }
      };
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function access<T>(
  store: 'files' | 'tickets',
  mode: IDBTransactionMode,
  operation: (table: IDBObjectStore) => IDBRequest<T>
) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = operation(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

export const saveDraftFile = (id: string, file: File) =>
  access('files', 'readwrite', (t) => t.put(file, id));
export const loadDraftFile = (id: string): Promise<File | undefined> =>
  access('files', 'readonly', (t) => t.get(id));
export const removeDraftFile = (id: string) =>
  access('files', 'readwrite', (t) => t.delete(id));
interface Ticket {
  id: string;
  fingerprint: string;
}
export const readTicket = (token: string): Promise<Ticket | undefined> =>
  access('tickets', 'readonly', (t) => t.get(token));
export const insertTicket = (token: string, ticket: Ticket) =>
  access('tickets', 'readwrite', (t) => t.add(ticket, token));
export const completeTicket = (token: string, ticket: Ticket) =>
  access('tickets', 'readwrite', (t) =>
    t.put({ ...ticket, completedAt: Date.now() }, token)
  );
export async function forgetTicket(token: string, id: string) {
  await access('tickets', 'readwrite', (t) => {
    const request = t.get(token);
    request.onsuccess = () => {
      if (request.result?.id === id) t.delete(token);
    };
    return request;
  });
}

export function draftImagePrefix() {
  return window.location.origin + '/__comment_next_local_image__/';
}
export interface DraftImage {
  id: string;
  url?: string;
  uploadId?: string;
  expires?: number;
}
export interface DraftMedia {
  token: string;
  images: DraftImage[];
}
export function newUploadToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
}
