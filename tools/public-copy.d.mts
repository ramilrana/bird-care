export function sortFiles(files: string[], credited: string[]): { goes: string[]; stays: string[]; unknown: string[] }
/** What must not be public in a file. `names` are private words to look for. */
export function problems(name: string, bytes: Buffer, names?: string[]): string[]
/** Those that are not in the public copy yet. */
export function newFiles(to: string, files: string[]): string[]
/** Brings the public folder up to date with just these files. */
export function copyTo(from: string, to: string, files: string[]): void
