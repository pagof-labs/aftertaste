// A small wrapper of IndexedDB, for what does not fit in localStorage

const toPromise = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/**
 * @param {string} dbName - A database with only one store
 * @param {string} storeName
 * @returns {(action: (store: IDBObjectStore, toPromise: Function) => any) => Promise<any>} Runs an action in a transaction,
 *   and resolves with its result when the changes are saved
 */
export function createStore(dbName, storeName) {
  return async (action) => {
    const opening = indexedDB.open(dbName, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(storeName);
    const db = await toPromise(opening);
    try {
      const transaction = db.transaction(storeName, "readwrite");
      const completed = new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);
      });
      const [result] = await Promise.all([action(transaction.objectStore(storeName), toPromise), completed]);
      return result;
    } finally {
      db.close();
    }
  };
}
