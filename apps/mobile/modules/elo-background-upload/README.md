# elo-background-upload

A local Expo module (Swift, iOS only) that uploads one file with a background `URLSession` whose identifier is fixed, so the app can find its own upload again after it has been killed or relaunched.

## Status

**Dormant, and NOT verified on a physical device.** The native code is in the binary so that the JavaScript on top of it can ship later by OTA, but nothing calls it: `isBackgroundUploadSupported()` (`apps/mobile/lib/video/upload-capabilities.ts`) still returns `false`, and the only file that imports the wrapper is its own test. Bead `jits-n2im.9` wires it into the upload manager after a device test. Until then, the code has only been compiled (Debug for the simulator, Release for a device, arm64) and launched in the simulator with no JS calling it; suspension, relaunch, wake-up and kill behaviour have not been observed on real hardware.

## Why it exists

Match films upload in the foreground over tus today. The background upload spike (`docs/spikes/2026-10-04-background-upload.md` on branch `spike/background-upload`) does a single background PUT to a Supabase signed upload URL through `expo-file-system`'s legacy `createUploadTask`. That path has one gap only native code can close: `expo-file-system` creates its background session with a random identifier on every launch (`ios/Legacy/NetworkingHelpers.swift`, `URLSessionConfiguration.background(withIdentifier: UUID().uuidString)`), so after a process death it cannot re-attach to the transfer or learn how it ended.

This module uses ONE session with a fixed identifier. iOS hands the same session's tasks and outcomes back to the next process.

## The session

- Identifier: `<bundle id>.bgupload`, which is `com.elorated.mobile.bgupload` in production. It is exposed to JS as the `sessionIdentifier` constant.
- `sessionSendsLaunchEvents = true`, `isDiscretionary = false`, cellular, expensive and constrained networks allowed, no URL cache, no cookies.
- Resource timeout: the iOS default, `timeoutIntervalForResource` of 7 days. This is a session-level setting; a background session has no per-task resource timeout, so the module offers no per-upload timeout option instead of pretending to. A task that cannot reach the network waits up to 7 days before it fails. A Supabase signed upload URL must START within 2 hours, so a task that starts later fails with a 400 or 403, which the JS has to treat as "sign again and retry". Changing the session timeout needs a new build.
- Created lazily. Nothing runs at a normal app launch. The session is built by the first JS call into the module, or when iOS wakes or relaunches the app for this session's events.
- No `Info.plist` key, entitlement, `UIBackgroundModes` entry or `app.json` change is needed: a background `URLSession` requires none.
- Deployment target iOS 15.1, the same as the app.
- Android: there is no native code. The module does not exist there, and the JS wrapper reports it as unavailable.

## Native API (module name `EloBackgroundUpload`)

| Member | What it does |
|---|---|
| `sessionIdentifier` | Constant: the fixed session identifier. |
| `startUpload(id, fileUri, url, options)` | Creates and resumes `uploadTask(with:fromFile:)`. `options` is `{ httpMethod?: "PUT" \| "POST" \| "PATCH", headers?: Record<string, string>, allowsCellularAccess?: boolean, allowsExpensiveNetworkAccess?: boolean, allowsConstrainedNetworkAccess?: boolean }`. The method defaults to `PUT` and the three network flags default to `true` (no restriction); `false` restricts that one upload, because a request can narrow what the permissive session allows. The `id` is stored in the task's `taskDescription`. Resolves once the task exists. |
| `getUploads()` | Re-attach: `[{ id, bytesSent, bytesTotal, state }]` for every task the session holds (`session.getAllTasks`), including tasks started by an earlier process. `state` is `running`, `suspended`, `canceling` or `completed`. |
| `cancelUpload(id)` | Cancels the in-flight task with that id. Resolves `true` when one was found. A cancelled task still produces a completion (`cancelled: true`). |
| `consumeFinishedUploads()` | Returns and clears the stored completion records. Destructive: a crash between this call and JS handling the result loses the records. Kept for simple callers. |
| `peekFinishedUploads()` | Returns the stored completion records WITHOUT clearing them. |
| `acknowledgeFinishedUploads(ids)` | Removes only the stored records with those ids. Resolves the number removed. Use it after `peekFinishedUploads()` once each record has been handled durably. Records are removed by id alone, so the JS must either use a fresh id for every attempt or acknowledge an id before restarting an upload under it; otherwise a newer record for a reused id can be removed unseen. |
| Event `onUploadProgress` | `{ id, bytesSent, bytesTotal }`, at most one per task every 0.5 s, plus the final one. Only while JS is listening. |
| Event `onUploadComplete` | `{ id, httpStatus, error, errorCode, errorDomain, cancelled, cancelReason, responseBody, finishedAt }`. Only while JS is listening. |

`startUpload` rejects with one of these codes:

| Code | Meaning |
|---|---|
| `ERR_BG_UPLOAD_INVALID_ID` | Empty id, or longer than 200 characters. |
| `ERR_BG_UPLOAD_INVALID_URL` | Not a valid `https` URL. |
| `ERR_BG_UPLOAD_INVALID_METHOD` | Not PUT, POST or PATCH. |
| `ERR_BG_UPLOAD_INVALID_FILE_URI` | Not a `file://` URI or an absolute path. |
| `ERR_BG_UPLOAD_FILE_NOT_FOUND` | Nothing at that path, or it is a directory. Checked when the call arrives and again on the state queue immediately before the task is created. |
| `ERR_BG_UPLOAD_FILE_NOT_READABLE` | The file cannot be read. Checked at the same two points. |
| `ERR_BG_UPLOAD_DUPLICATE` | A task with this id is already running or suspended. |
| `ERR_BG_UPLOAD_START_FAILED` | The session was invalidated while the task was being created, or `URLSession` raised an Objective-C exception when creating the task. The message carries the reason. |

Task creation goes through a small Objective-C shim, `EloBackgroundUploadTaskFactory` (`ios/EloBackgroundUploadTaskFactory.h` and `.m`). `uploadTask(with:fromFile:)` on a background session raises an `NSException` when it cannot use the file, and Swift cannot catch one, so without the shim a file deleted in the instant between the last check and the call would terminate the app. The shim catches it and returns an `NSError`, which becomes `ERR_BG_UPLOAD_START_FAILED`.

### Why a cancelled upload was cancelled

A completion with `cancelled: true` has `errorDomain` `NSURLErrorDomain` and `errorCode` `-999`. `cancelReason` says who cancelled it:

| `cancelReason` | Meaning | What JS should do |
|---|---|---|
| `null` | This app cancelled it (`cancelUpload`), or iOS gave no reason. | Nothing: the cancel was asked for. |
| `0` | The user force-quit the app; iOS cancels its background transfers. | Start the upload again. |
| `1` | Background App Refresh is off for the app. | Start again while the app is open. |
| `2` | The system ran short of resources. | Start again. |

The value is `NSURLErrorBackgroundTaskCancelledReasonKey` from the error's `userInfo`. The wrapper exports the three numbers as `NATIVE_BACKGROUND_UPLOAD_CANCEL_REASON`.

### Completions are stored, and delivered at least once

A transfer can finish while JS is not running (the app is suspended, or was terminated and relaunched in the background). Every finished task is therefore written to `UserDefaults` under `com.elorated.bgupload.finishedUploads.v1` before any event is sent: id, HTTP status, error text (500 characters at most), error domain, `NSURLError` code, whether it was cancelled, the cancel reason when iOS gave one, the first 2 KB of the response body, and a finished-at timestamp in milliseconds. The list keeps the 50 most recent records.

Because the record is stored whether or not JS is listening, the same completion can arrive both as an `onUploadComplete` event and from `consumeFinishedUploads()` or `peekFinishedUploads()`. Callers must treat a completion as idempotent, keyed by `id`.

`consumeFinishedUploads()` and `peekFinishedUploads()` build the session if it does not exist yet, which is what makes iOS deliver the outcomes of transfers that ended while the app was not running. Those arrive a moment after the session is created, so the call waits for one `getAllTasks` round trip before reading the store. That ordering is best effort; a record that lands later is returned by the next call.

A stored record omits the keys that have no value (a property list cannot hold a null). The JS wrapper fills them with `null`.

## JS wrapper

`apps/mobile/lib/video/native-background-upload.ts` is the only supported way to call the module. It uses `requireOptionalNativeModule`, so it resolves to "unavailable" on the shipped 1.0 binary, on Android, in Expo Go and in Jest: `isNativeBackgroundUploadAvailable()` returns `false`, `startNativeBackgroundUpload()` rejects with `ERR_BG_UPLOAD_UNAVAILABLE`, the list functions (including `peekFinishedNativeBackgroundUploads()`) return `[]`, `acknowledgeFinishedNativeBackgroundUploads()` resolves `0`, and the listeners return an inert subscription.

## Coexistence with expo-file-system

`expo-file-system` registers `FileSystemBackgroundSessionHandler` as an app delegate subscriber for the same delegate method, `application(_:handleEventsForBackgroundURLSession:completionHandler:)`. This module registers `EloBackgroundUploadAppDelegateSubscriber` for it too. How the two share the call (expo-modules-core 3.0.30, expo 54.0.34, expo-file-system 19.0.22):

1. `ExpoAppDelegate` forwards the call to `ExpoAppDelegateSubscriberManager` (`expo/ios/AppDelegates/ExpoAppDelegate.swift`, lines 165 to 171).
2. The manager gives EVERY subscriber that implements the method the same wrapper closure, and calls the real system completion handler only when the wrapper has been called once per subscriber, a countdown to zero (`expo-modules-core/ios/AppDelegates/ExpoAppDelegateSubscriberManager.swift`, lines 161 to 188).
3. `FileSystemBackgroundSessionHandler` stores the wrapper under the identifier it was given, whatever that identifier is, and calls it only when one of its own sessions reports `urlSessionDidFinishEvents` for that identifier (`expo-file-system/ios/Legacy/FileSystemBackgroundSessionHandler.swift`, lines 10 to 25, and `EXSessionTaskDispatcher.m`, lines 81 to 83).

What this module does with that:

- **A session that is not ours** (expo-file-system's identifiers are random UUIDs, so they never equal `<bundle id>.bgupload`): the subscriber calls its wrapper immediately and does nothing else. That is exactly its one share of the countdown, so it cannot hold back, swallow or double-call the completion for expo-file-system's sessions.
- **Our session**: the wrapper is stored, the session is created if needed, and the wrapper is called on the main thread from `urlSessionDidFinishEvents(forBackgroundURLSession:)`. Then, because the other subscribers stored a wrapper under our identifier that they will never call on their own, the module asks each object that responds to `invokeCompletionHandlerForSessionIdentifier:` to release the entry for OUR identifier. That method calls and forgets the handler stored under the given identifier and does nothing if there is none, so it can only touch entries keyed by our identifier. The lookup is dynamic and guarded with `responds(to:)`.
- The system handler cannot be called twice: the manager's wrapper only fires it when the countdown hits exactly zero.

One thing found while reading the Expo sources, which this module does not cause and cannot fix: the `expo` package also registers `EXLegacyAppDelegateWrapper` as a subscriber (`expo/ios/AppDelegates/EXAppDelegatesLoader.m`, line 19). Its implementation of this method (`EXLegacyAppDelegateWrapper.m`, lines 142 to 169) only calls its wrapper once a legacy singleton (`EXSessionHandler`, `expo-file-system/ios/Legacy/EXSessionTasks/EXSessionHandler.m`) has called back, and nothing in expo-file-system ever asks that singleton to. Read literally, that means the system completion handler for expo-file-system's OWN background sessions is never called in this SDK, with or without this module. For our session, the release step above also covers that singleton, so the countdown can reach zero.

This was checked once in the iOS simulator (Debug build, 2026-12-02) by driving the real `ExpoAppDelegateSubscriberManager` from the debugger with a counting completion handler, with no real transfer involved: after the delegate call for both a foreign identifier and ours, neither system handler had run; after our `urlSessionDidFinishEvents`, ours had run exactly once and the foreign one had not; a second `urlSessionDidFinishEvents` did not run it again; releasing `FileSystemBackgroundSessionHandler` for the foreign identifier (what expo-file-system does when its session finishes) still did not run the foreign handler; it ran only after the legacy `EXSessionHandler` singleton was also released by hand. That confirms both that this module's share for a foreign session is already paid, and the upstream gap described above. It does not replace a device test with a real wake-up.

## Not verified

Compiled in Debug for the iOS simulator and in Release for a device (arm64), and launched in the simulator, where the app delegate fan-out and the exception shim were driven from the debugger (a missing file on a background session does raise `Cannot read file at ...`, and the shim returned it as an error with the app still running). No upload has been sent through the module, and no JS has called it. The stored-record functions (`peekFinishedUploads`, `acknowledgeFinishedUploads`, the 50-record cap) and the per-upload network flags have not been exercised at runtime. Everything that depends on real iOS scheduling is unproven: that the transfer continues while the app is suspended or the phone is locked, that it survives system termination, that `getUploads()` re-attaches after a relaunch, that iOS relaunches the app and the completion is stored when no JS is running, that the system completion handler is actually reached, what a force-quit does, and how a 2 GB single PUT behaves. The device test script is section 7 of the spike document.
