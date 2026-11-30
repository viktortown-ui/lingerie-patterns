export const MAX_PDF_BYTES = 16 * 1024 * 1024;
const MAX_LIBRARY_BYTES = 64 * 1024 * 1024;
const MAX_DOCUMENTS = 40;
const FILES = "files";
const INDEX = "index";

export async function inspectPdf(file) {
  if (!file || !/\.pdf$/iu.test(file.name || "") || file.size < 8) {
    throw new Error("invalid-pdf");
  }
  if (file.size > MAX_PDF_BYTES) throw new Error("pdf-too-large");
  const header = new TextDecoder().decode(await file.slice(0, 8).arrayBuffer());
  if (!/^%PDF-[12]\.\d$/u.test(header)) throw new Error("invalid-pdf");
}

function resultOf(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let connection = null;
function openLibrary() {
  if (connection) return connection;
  connection = Promise.resolve().then(() => {
    const request = globalThis.indexedDB.open("lekalo-pdf-library", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(FILES);
      request.result.createObjectStore(INDEX, { keyPath: "id" });
    };
    return resultOf(request);
  }).then((database) => {
    database.onversionchange = () => {
      database.close();
      connection = null;
    };
    return database;
  }).catch((error) => {
    connection = null;
    throw error;
  });
  return connection;
}

export async function listPdfs() {
  const db = await openLibrary();
  const records = await resultOf(db.transaction(INDEX).objectStore(INDEX).getAll());
  return records.sort((a, b) => b.createdAt - a.createdAt);
}

async function writeLibrary(write) {
  const db = await openLibrary();
  const tx = db.transaction([INDEX, FILES], "readwrite");
  return new Promise((resolve, reject) => {
    let failure;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure || tx.error || new Error("storage-failed"));
    const index = tx.objectStore(INDEX);
    const files = tx.objectStore(FILES);
    const request = index.getAll();
    request.onsuccess = () => {
      try {
        write(index, files, request.result);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}

export async function addPdf(file) {
  await inspectPdf(file);
  const record = {
    id: globalThis.crypto.randomUUID(),
    name: file.name.replace(/[\x00-\x1f\x7f\\/]/gu, "_").slice(0, 180).replace(/\.pdf$/iu, "") + ".pdf",
    size: file.size,
    createdAt: Date.now(),
  };
  await writeLibrary((index, files, records) => {
    const usedBytes = records.reduce((sum, item) => sum + item.size, 0);
    if (records.length >= MAX_DOCUMENTS || usedBytes + record.size > MAX_LIBRARY_BYTES) {
      throw new Error("pdf-library-full");
    }
    index.add(record);
    files.add(file.slice(0, file.size, "application/pdf"), record.id);
  });
}

export async function getPdf(id) {
  const db = await openLibrary();
  return resultOf(db.transaction(FILES).objectStore(FILES).get(id));
}

export function removePdf(id) {
  return writeLibrary((index, files) => {
    index.delete(id);
    files.delete(id);
  });
}
