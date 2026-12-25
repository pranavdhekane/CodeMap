import { isLocalMode } from "@/config/mode"

export const IGNORED_DIRS = [
  ".git",
  ".venv",
  "venv",
  "node_modules",
  "__pycache__",
] as const

export const IGNORED_DIRS_LABEL =
  ".git, .venv, venv, node_modules, and __pycache__"

const SKIP_DIRS = new Set<string>(IGNORED_DIRS)
const MAX_PY_FILES = 5000
/** The hosted backend refuses requests above 4.5 MB before they reach our code. */
const MAX_UPLOAD_MB = isLocalMode() ? 50 : 4
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
export const UPLOAD_TOO_LARGE = isLocalMode()
  ? `This is larger than the ${MAX_UPLOAD_MB} MB limit. Enter the folder path instead.`
  : `This is larger than the ${MAX_UPLOAD_MB} MB upload limit. Import a public Git repo, or use the Windows app or CLI.`

export interface FolderFile {
  /** Path starting with the name of the chosen folder. */
  path: string
  file: File
}

/** The Python files of a folder dropped on the page. Unlike the browser's folder picker, a drop
 * opens no system window and asks for no extra confirmation. */
export async function readDroppedFolder(
  root: FileSystemEntry
): Promise<FolderFile[]> {
  const found: FolderFile[] = []
  const queue = [root]
  for (const entry of queue) {
    // Grows while iterating.
    if (entry.isDirectory) {
      if (entry !== root && SKIP_DIRS.has(entry.name)) continue
      const reader = (entry as FileSystemDirectoryEntry).createReader()
      for (;;) {
        // Each call returns at most 100 entries; an empty list means the end.
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject)
        )
        if (batch.length === 0) break
        queue.push(...batch)
      }
    } else if (/\.pyi?$/i.test(entry.name)) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject)
      )
      found.push({ path: entry.fullPath, file })
    }
  }
  if (found.length === 0) {
    throw new Error("This folder has no Python (.py) files in it.")
  }
  return found
}

export interface PackedFolderResult {
  file: File
  folderName: string
  fileCount: number
  totalBytes: number
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function encodeUint16(
  view: DataView,
  offset: number,
  value: number
): void {
  view.setUint16(offset, value, true)
}

function encodeUint32(
  view: DataView,
  offset: number,
  value: number
): void {
  view.setUint32(offset, value, true)
}

/**
 * Filter a browser folder selection to Python sources (skipping virtualenvs,
 * git metadata, node_modules, and __pycache__) and pack them into an
 * uncompressed ZIP archive compatible with POST /api/projects/upload.
 */
export async function buildZipFromFolder(
  files: FolderFile[]
): Promise<PackedFolderResult> {
  if (files.length === 0) {
    throw new Error("No files were selected.")
  }

  let folderName = "local-project"
  const selected: Array<{ path: string; file: File }> = []
  let pyCount = 0
  let totalBytes = 0

  for (const { path, file } of files) {
    const rawRel = path.replace(/\\/g, "/")
    const segments = rawRel.split("/").filter(Boolean)
    if (segments.length === 0) continue

    if (folderName === "local-project" && segments.length > 1) {
      folderName = segments[0]
    }

    if (segments.some((seg) => SKIP_DIRS.has(seg))) {
      continue
    }

    const lower = segments[segments.length - 1].toLowerCase()
    if (!lower.endsWith(".py") && !lower.endsWith(".pyi")) {
      continue
    }

    if (lower.endsWith(".py")) {
      pyCount += 1
      if (pyCount > MAX_PY_FILES) {
        throw new Error(`Project has more than ${MAX_PY_FILES} Python files.`)
      }
    }

    totalBytes += file.size
    if (totalBytes > MAX_UPLOAD_BYTES) {
      throw new Error(UPLOAD_TOO_LARGE)
    }

    selected.push({ path: segments.join("/"), file })
  }

  if (pyCount === 0) {
    throw new Error(
      "Selected folder contains no Python (.py) files outside ignored directories."
    )
  }

  const encoder = new TextEncoder()
  const localChunks: Uint8Array[] = []
  const centralChunks: Uint8Array[] = []
  let offset = 0

  for (const entry of selected) {
    const nameBytes = encoder.encode(entry.path)
    const data = new Uint8Array(await entry.file.arrayBuffer())
    const checksum = crc32(data)

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length)
    const lv = new DataView(localHeader.buffer)
    encodeUint32(lv, 0, 0x04034b50) // local file header signature
    encodeUint16(lv, 4, 20) // version needed
    encodeUint16(lv, 6, 0x0800) // UTF-8 filename flag
    encodeUint16(lv, 8, 0) // STORE (no compression)
    encodeUint16(lv, 10, 0) // mod time
    encodeUint16(lv, 12, 0) // mod date
    encodeUint32(lv, 14, checksum)
    encodeUint32(lv, 18, data.length) // compressed size
    encodeUint32(lv, 22, data.length) // uncompressed size
    encodeUint16(lv, 26, nameBytes.length)
    encodeUint16(lv, 28, 0) // extra length
    localHeader.set(nameBytes, 30)

    localChunks.push(localHeader, data)

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(centralHeader.buffer)
    encodeUint32(cv, 0, 0x02014b50) // central directory signature
    encodeUint16(cv, 4, 20) // version made by
    encodeUint16(cv, 6, 20) // version needed
    encodeUint16(cv, 8, 0x0800) // UTF-8 filename flag
    encodeUint16(cv, 10, 0) // STORE
    encodeUint16(cv, 12, 0) // mod time
    encodeUint16(cv, 14, 0) // mod date
    encodeUint32(cv, 16, checksum)
    encodeUint32(cv, 20, data.length)
    encodeUint32(cv, 24, data.length)
    encodeUint16(cv, 28, nameBytes.length)
    encodeUint16(cv, 30, 0) // extra length
    encodeUint16(cv, 32, 0) // comment length
    encodeUint16(cv, 34, 0) // disk start
    encodeUint16(cv, 36, 0) // internal attrs
    encodeUint32(cv, 38, 0) // external attrs
    encodeUint32(cv, 42, offset)
    centralHeader.set(nameBytes, 46)

    centralChunks.push(centralHeader)
    offset += localHeader.length + data.length
  }

  let centralSize = 0
  for (const chunk of centralChunks) {
    centralSize += chunk.length
  }

  const endRecord = new Uint8Array(22)
  const ev = new DataView(endRecord.buffer)
  encodeUint32(ev, 0, 0x06054b50) // end of central directory signature
  encodeUint16(ev, 4, 0) // disk number
  encodeUint16(ev, 6, 0) // start disk
  encodeUint16(ev, 8, selected.length)
  encodeUint16(ev, 10, selected.length)
  encodeUint32(ev, 12, centralSize)
  encodeUint32(ev, 16, offset)
  encodeUint16(ev, 20, 0) // comment length

  const parts: BlobPart[] = [...localChunks, ...centralChunks, endRecord].map(
    (chunk) => new Uint8Array(chunk)
  )
  const zipBlob = new Blob(parts, { type: "application/zip" })
  const zipFile = new File([zipBlob], `${folderName}.zip`, {
    type: "application/zip",
  })

  return {
    file: zipFile,
    folderName,
    fileCount: selected.length,
    totalBytes,
  }
}
