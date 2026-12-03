import * as paths from "node:path";
import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { createProjectReader, } from "../../../converters/project-reader.js";
import { assertProjectFilePath, withProjectFileAccess, replaceProjectFilesAtomically, } from "../project/file-transaction.js";
import { readFileStatKey } from "../project/files.js";
import { migrateStoredProject } from "../project/migrations/stored-project-migrator.js";
export class StoredToMemoryConverter {
    reader;
    constructor(onMigrationError) {
        this.reader = createProjectReader({
            paths,
            // DOM TextEncoder cannot consume Node-backed external strings.
            encode: (text) => {
                const bytes = Buffer.from(text, "utf8");
                return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
            },
            access: (path, operation, options) => withProjectFileAccess(path, operation, undefined, options),
            readBytes: (path) => readFile(path),
            readText: (path) => readFile(path, "utf8"),
            version: readFileStatKey,
            assertPath: assertProjectFilePath,
            publish: replaceProjectFilesAtomically,
            migrate: migrateStoredProject,
        }, onMigrationError);
    }
    convert(...args) {
        return this.reader.convert(...args);
    }
    readForCopy(...args) {
        return this.reader.readForCopy(...args);
    }
}
export const storedToMemoryConverter = new StoredToMemoryConverter();
