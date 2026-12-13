/** The same limits the API enforces (backend/Contracts/AttachmentContracts.cs), checked before uploading. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024
export const MAX_FILES_PER_TICKET = 10
export const ACCEPTED_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.pdf',
  '.txt',
  '.log',
  '.csv',
  '.md',
  '.json',
  '.docx',
  '.xlsx',
  '.zip',
] as const
export const ACCEPTED_SUMMARY = 'Images, PDF, text, CSV, JSON, Word, Excel or ZIP, up to 5 MB each'

/** "812 B", "14 KB", "2.4 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Why a file cannot be attached, or undefined when it can. */
export function fileProblem(file: { name: string; size: number }): string | undefined {
  const dot = file.name.lastIndexOf('.')
  const extension = dot >= 0 ? file.name.slice(dot).toLowerCase() : ''
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(extension)) return 'this file type is not accepted'
  if (file.size === 0) return 'the file is empty'
  if (file.size > MAX_FILE_BYTES) return 'it is larger than 5 MB'
  return undefined
}
