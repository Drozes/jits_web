/**
 * Upload reminder push constants (jr_be-1m4s, jits-8pyo), in a leaf module
 * so screens can read them without loading the notification handlers.
 */

/** `data.type` of the "your match video hasn't uploaded" push. */
export const UPLOAD_REMINDER_PUSH_TYPE = "upload_reminder";

/** The query value match detail reads to know it was opened by a reminder tap. */
export const UPLOAD_REMINDER_FROM = "upload_reminder";
