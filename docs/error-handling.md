# Error handling

Randomander classifies failures so services can preserve useful diagnostic
context, the store can offer safe recovery, and the UI can explain what users
can do next.

## Error classes

`AppError` extends `Error` and provides:

- `type` and `code` for classification
- `metadata` and `sourceId` for diagnostics
- `recoveryHints` for supported recovery actions
- `timestamp`, `operationId`, and `requestId` for correlation
- `toJSON()` for serializable logging and persistence

The subclasses and their default recovery hints are:

| Class | Type | Codes | Default hints |
| --- | --- | --- | --- |
| `NetworkError` | `network` | `timeout`, `http-error`, `connection-failed` | `retry` |
| `ValidationError` | `validation` | `malformed-data`, `schema-mismatch` | `clear-cache-retry` |
| `StorageError` | `storage` | `quota-exceeded`, `write-failed` | `clear-cache`, `export-then-clear` for quota; otherwise `retry` |
| `CacheError` | `cache` | `corrupted`, `repair-failed` | `clear-cache` for corruption; otherwise `retry` |

`RuntimeDataError` extends `ValidationError`. Its metadata includes the source,
invalid field path, and the validator's expectation in `schema`.

## Handling classified errors

Use the error class and code to decide how to respond. Do not show stack traces
or internal metadata to users.

### Network

`fetchJson()` throws a `NetworkError` for classified request failures. It
automatically retries timeouts, connection failures, HTTP 408, and 5xx responses
up to three total attempts, with cancellable backoff. Other 4xx responses,
including 429, are not retried by the HTTP layer.

```ts
import { NetworkError } from '../lib/appError'
import { fetchJson } from '../services/http'

try {
  await fetchJson<unknown>(url)
} catch (error) {
  if (error instanceof NetworkError) {
    console.warn(error.code, error.recoveryHints)
  } else {
    throw error
  }
}
```

### Validation

Runtime decoders throw `RuntimeDataError` with the failing path and expected
shape. When fresh Scryfall data fails validation, the service may use previously
validated cached data and queue a background refresh; without a valid cached
entry, the validation error is surfaced.

```ts
import { RuntimeDataError } from '../lib/runtimeValidation'
import { decodeScryfallCard } from '../lib/scryfall'

try {
  const card = decodeScryfallCard(payload)
} catch (error) {
  if (error instanceof RuntimeDataError) {
    console.warn(error.metadata.fieldPath, error.metadata.schema)
  } else {
    throw error
  }
}
```

### Storage

The low-level storage helpers return a result instead of throwing for normal
storage failures. Writes are classified and logged internally; `kind` gives
callers a safe way to distinguish quota, security, and other failures.

```ts
import { writeStorage } from '../lib/storage'

const result = writeStorage('example:key', value)
if (!result.ok) {
  if (result.kind === 'quota') {
    // Let the UI explain that storage is full and offer supported recovery.
  } else {
    // Surface an appropriate storage failure message.
  }
}
```

Store-level History, Saved, and cache mutations preserve recovery state when a
write fails. A retryable storage operation records its inputs and affected
storage baselines. Before replay, Randomander verifies those baselines and
coordinates the check and write with other app tabs. If data changed, cannot be
verified, or coordination is unavailable, the old operation is not replayed.
The user can review current data and initiate a fresh action.

### Cache

Cache decoding returns a typed result. A corrupted cache state carries a
`CacheError`; a consumer decoder rejecting an individual cached value causes
that value to be discarded and logged.

```ts
import { CacheError } from '../lib/appError'
import { decodeCacheState } from '../lib/cache'

const decoded = decodeCacheState(serializedCache)
if (!decoded.ok && decoded.error instanceof CacheError) {
  console.warn(decoded.error.code, decoded.error.sourceId)
}
```

## Store recovery and persistence

The Pinia store exposes `lastError`, `errorHistory`, and recovery actions:

- `retryLastOperation()` replays a validated operation descriptor when one is
  available.
- `clearCacheAndRetry()` clears response cache before retrying.
- `resetState()` clears response cache and in-memory draw state, then clears the
  active error. It does not clear History or Saved.
- `clearError()` dismisses the active error and its persisted recovery record.

The active error and validated recovery descriptor are written to localStorage;
IndexedDB is used if that write fails. If both backends fail, the error remains
available in memory and the UI warns that it may not survive a reload. Cleanup
failures are also reported because a previously saved error may reappear.

## Logging and correlation

`ErrorLogger` writes structured JSON to the console and keeps the newest 50
entries in memory by default. Entries include the error type, code, message,
source, metadata, stack trace, operation/request identifiers, and breadcrumbs.
The buffer is session-only.

```ts
import { NetworkError } from '../lib/appError'
import { getGlobalErrorLogger } from '../lib/errorLogger'

const logger = getGlobalErrorLogger()
logger.addBreadcrumb('Started card lookup')
const error = new NetworkError('timeout', 'Request timed out')
logger.logError(error, 'card-lookup')
const json = logger.exportLogsAsJson()
```

An operation ID is shared by requests belonging to one user operation. Each
HTTP attempt receives its own request ID, including retries, so related logs can
be correlated without conflating attempts.
