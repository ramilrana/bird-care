/** Path to mark, for every file to keep. The page itself is the empty path. */
export function listFiles(dir: string): Record<string, string>
export function writeWorker(dir: string): void
/** Whether a file may be in the published folder. Models and sounds have to be in the credits. */
export function mayPublish(file: string, credited: string[]): boolean
/** What is in the folder that must not be published. */
export function checkFiles(dir: string, accounts?: boolean): string[]
/** Why this build may not have accounts, or nothing. */
export function accountsProblem(env: Record<string, string | undefined>, maker?: string): string
/** The folder for this build. */
export function outDir(env: Record<string, string | undefined>): string
