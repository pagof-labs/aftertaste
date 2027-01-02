import JSZip from "jszip";
import { webLog, LogLevel } from "../../aftertaste/brew/engine/utils/log.js";

const _getMimeType = (extension) => (extension === ".zip" ? "application/zip" : "text/plain");

async function _getHandle(suggestedFileName, extension) {
  // set some options, like the suggested file name and the file type.
  const options = {
    suggestedName: suggestedFileName,
    types: [
      {
        description: "Aftertaste Save Files",
        accept: {
          [_getMimeType(extension)]: [extension],
        },
      },
    ],
  };

  // prompt the user for the location to save the file.
  const handle = await window.showSaveFilePicker(options);

  return handle;
}

/** Saves to the default download folder, without asking for a location */
export function download(fileName, contents) {
  const url = URL.createObjectURL(new Blob([contents]));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Whether the browser lets the page use the file. It may ask the user, and it needs a recent click */
export async function isAllowed(handle, mode) {
  return (
    (await handle.queryPermission({ mode })) === "granted" || (await handle.requestPermission({ mode })) === "granted"
  );
}

// contents should be a string, a Blob, an ArrayBuffer, or similar text / binary data
export async function writeFile(handle, contents) {
  // creates a writable, used to write data to the file.
  try {
    const writable = await handle.createWritable();

    // write contents to the writable.
    await writable.write(contents);

    // close the writable and save all changes to disk. this will prompt the user for write permission to the file, if it's the first time.
    await writable.close();
  } catch (e) {
    webLog(LogLevel.ERROR, e);
    throw e;
  }
}

/** Returns the handle of the file, for writeFile, or null if it was downloaded */
export async function saveToFile(suggestedFileName, extension, contents, zip = false) {
  if (zip) {
    const zip = new JSZip();
    zip.file(suggestedFileName, contents);
    const zipData = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: {
        level: 9
      }
    });
    contents = zipData;
  }

  // calls the function to let the user pick a location.
  let handle;
  try {
    handle = await _getHandle(suggestedFileName, extension);
  } catch (e) {
    // the user closed the file picker
    if (e.name === "AbortError") throw e;
    // the picker is missing in some browsers, and the others refuse to open it when too much time has passed
    // since the last key or click
    webLog(LogLevel.WARNING, `File picker not available, downloading instead: ${e.message}`);
    download(suggestedFileName, contents);
    return null;
  }
  // save data to this location as many times as you want. first time will ask the user for permission
  await writeFile(handle, contents);
  return handle;
}

/** For the browsers without a file picker which gives access to the file */
function _chooseWithInput() {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.onchange = () => resolve(input.files[0]);
    input.oncancel = () => reject(new DOMException("The user closed the file picker", "AbortError"));
    input.click();
  });
}

/** To be called after the choice of a file, because the file pickers have no filter: see chooseFile */
export function checkExtension({ name }, extension) {
  if (!name.toLowerCase().endsWith(extension)) throw new Error(`"${name}" is not a ${extension} file`);
}

/**
 * Lets the user choose a file. Rejects with an AbortError if the user closes the file picker, and with another error if the
 * file does not have the extension. The picker has no filter, because on macOS it can disable the files which were just saved
 * @returns {Promise<{ file: File, handle: FileSystemFileHandle|null }>} - The handle is for writeFile, in the browsers which
 *   support it
 */
export async function chooseFile(extension) {
  let handle = null;
  if (window.showOpenFilePicker) {
    [handle] = await window.showOpenFilePicker();
  }
  const file = handle ? await handle.getFile() : await _chooseWithInput();
  checkExtension(file, extension);
  return { file, handle };
}
