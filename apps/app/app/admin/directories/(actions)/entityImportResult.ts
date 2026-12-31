/** What became of every field in an imported file, by its name in the file. */
export type EntityImportResult = {
    success: boolean;
    message: string;
    saved: string[];
    /** The record already had the same value. */
    unchanged: string[];
    /** The record type has no such field. */
    skipped: string[];
    /** Any of these stops the whole import. */
    problems: { name: string; message: string }[];
};

/** A failed import: add the message and what is known about the fields. */
export const failedEntityImport = {
    success: false,
    saved: [],
    unchanged: [],
    skipped: [],
    problems: [],
};
