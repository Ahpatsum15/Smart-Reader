# Privacy and Security Model

Smart Reader processes PDFs on the user's machine. This describes current controls, not a guarantee of complete security or privacy.

## Credentials and configuration

Provider and Zotero API keys are encrypted with Electron `safeStorage` and are never returned to the renderer. The app refuses to save a newly entered key if the OS credential backend is unavailable or reports the insecure `basic_text` backend. Legacy plaintext keys are migrated where possible and otherwise removed from the config file; environment variables remain an alternative. The app-specific data directory is restricted to the current OS user on POSIX systems.

## Data flow and external requests

Cloud AI requests are disabled by default. Enabling external AI requests is an explicit setting; provider permissions can further block individual providers. A request may transmit the user's prompt, selected text, surrounding page text, locally retrieved passages, recent conversation messages, and a selected image snip to the configured provider. Smart Reader's AI request does not upload the original PDF file. Local-only mode accepts only Ollama or a custom provider URL on a loopback address. Zotero Web API operations also require external-request permission; sync sends the Zotero user ID and API key to Zotero, and note export sends the selected note content. Remote custom endpoints and external providers control their own logging and retention.

## Local data, retention, and deletion

Reading memory, annotations, notes, knowledge-base entries, and study data are stored under Electron's user-data directory. Conversation retention can be set to 7, 30, or 90 days. Document retention removes extracted local indexes and linked Smart Reader data after the configured period; the source PDF is retained. Users can delete saved conversations or delete Smart Reader data for an open PDF. Screenshot deletion removes image payloads from saved conversations and annotations. OCR and Zotero database copies use temporary directories intended to be removed when processing ends.

## File and content boundaries

PDF entry points check extension, file type, signature, size (2 GB maximum), canonical path, and bounded byte ranges before processing. Python helpers are launched with `execFile` argument arrays rather than a shell. Imported text, OCR, retrieved passages, and images are marked as untrusted in AI instructions; this is a prompt-level defense and cannot reliably stop prompt injection. Sensitive error messages are not written to app logs.

## Known limitations

Electron's renderer is context-isolated with Node integration disabled, but the current window is not fully sandboxed. PDF parsers, OCR tools, local model servers, plugins, and the operating system remain part of the trust boundary. Local-only mode cannot prove that a loopback service does not forward data elsewhere. Deletion does not securely erase storage blocks, OS backups, exported files, or provider-side copies. Retention cleanup runs when the app starts and when privacy settings are saved. Review provider terms before sending research content to a cloud service.

## Verification

`npm test` covers credential encryption/redaction behavior with a test backend, provider network permission decisions, PDF signature/size checks, screenshot and conversation retention, prompt-injection framing, Zotero temporary-copy cleanup, and the existing PDF/knowledge-base tests. These tests do not contact cloud providers, validate each provider's retention behavior, exercise every OS keyring, or constitute a penetration test.
