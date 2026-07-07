// Thin promise wrapper over IndexedDB. Four stores:
//   daycache  — last known DayData per day (instant loads, offline reads)
//   ops       — pending sync operations (value/note writes)
//   memoQueue — recorded memos awaiting upload (blob + metadata)
//   recChunks — audio chunks flushed every few seconds DURING recording,
//               so a crash mid-recording still leaves the audio on disk
const DB_NAME = 'fulfillment-tracker';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDB(): Promise<IDBDatabase> {
	if (dbPromise) return dbPromise;
	dbPromise = new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains('daycache')) db.createObjectStore('daycache');
			if (!db.objectStoreNames.contains('ops')) db.createObjectStore('ops');
			if (!db.objectStoreNames.contains('memoQueue')) db.createObjectStore('memoQueue');
			if (!db.objectStoreNames.contains('recChunks')) db.createObjectStore('recChunks');
			if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
	return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export async function idbGet<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
	const db = await openDB();
	return reqToPromise(db.transaction(store).objectStore(store).get(key));
}

export async function idbPut(store: string, key: IDBValidKey, value: unknown): Promise<void> {
	const db = await openDB();
	await reqToPromise(db.transaction(store, 'readwrite').objectStore(store).put(value, key));
}

export async function idbDelete(store: string, key: IDBValidKey): Promise<void> {
	const db = await openDB();
	await reqToPromise(db.transaction(store, 'readwrite').objectStore(store).delete(key));
}

export async function idbKeys(store: string): Promise<IDBValidKey[]> {
	const db = await openDB();
	return reqToPromise(db.transaction(store).objectStore(store).getAllKeys());
}

export async function idbGetAll<T>(store: string): Promise<T[]> {
	const db = await openDB();
	return reqToPromise(db.transaction(store).objectStore(store).getAll());
}

export async function idbGetAllWithKeys<T>(
	store: string
): Promise<Array<{ key: IDBValidKey; value: T }>> {
	const db = await openDB();
	const [keys, values] = await Promise.all([
		reqToPromise(db.transaction(store).objectStore(store).getAllKeys()),
		reqToPromise(db.transaction(store).objectStore(store).getAll())
	]);
	return keys.map((key, i) => ({ key, value: values[i] as T }));
}
