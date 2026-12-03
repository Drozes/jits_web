import ExpoModulesCore
import Foundation

/**
 Owns the one background `URLSession` used for match-film uploads.

 WHY THIS EXISTS. `expo-file-system` names its background session with a new
 random UUID on every launch (`ios/Legacy/NetworkingHelpers.swift`), so after
 the app is killed or relaunched it can never re-attach to its own in-flight
 upload or learn how it ended. This manager uses ONE FIXED identifier, so the
 same session is rebuilt on the next launch and iOS hands back the tasks and
 their outcomes.

 LAUNCH SAFETY. Nothing here runs at a normal app launch. The session is
 created lazily, by the first JS call into the module or by the AppDelegate
 subscriber when iOS wakes the app for this session's events.

 THREADING. Every piece of mutable state except the wake-up completion
 handlers lives on `queue`, a serial queue that is also the session's
 delegate queue, so delegate callbacks and API calls never interleave. The
 completion handlers have their own lock because they are stored from the
 main thread and must be in place before the app delegate call returns.
 */
final class EloBackgroundUploadManager: NSObject, URLSessionDataDelegate {
  static let shared = EloBackgroundUploadManager()

  /// The fixed identifier, derived from the bundle id (`com.elorated.mobile.bgupload` in production).
  static var sessionIdentifier: String {
    return (Bundle.main.bundleIdentifier ?? "com.elorated.mobile") + ".bgupload"
  }

  static let progressEvent = "onUploadProgress"
  static let completeEvent = "onUploadComplete"

  /// At most one progress event per task in this many seconds (about 2 per second).
  private static let progressMinInterval: TimeInterval = 0.5
  /// How much of a response body is kept for the completion record.
  private static let maxResponseBodyBytes = 2048
  /// Longest error text kept in a completion record.
  private static let maxErrorLength = 500

  typealias EventSink = (_ name: String, _ body: [String: Any?]) -> Void

  enum StartError: Error {
    case duplicate
    case fileNotFound
    case fileNotReadable
    case taskCreationFailed(String)
  }

  private let queue = DispatchQueue(label: "com.elorated.bgupload.state")
  private let delegateQueue: OperationQueue

  // State below is only touched on `queue`.
  private var session: URLSession?
  private var startingIds = Set<String>()
  private var lastProgressAt: [Int: TimeInterval] = [:]
  private var responseBodies: [Int: Data] = [:]
  private var eventSink: EventSink?
  private var eventSinkOwner: ObjectIdentifier?

  // Guarded by `handlersLock`.
  private let handlersLock = NSLock()
  private var backgroundCompletionHandlers: [() -> Void] = []

  private override init() {
    let operationQueue = OperationQueue()
    operationQueue.name = "com.elorated.bgupload.delegate"
    operationQueue.maxConcurrentOperationCount = 1
    operationQueue.underlyingQueue = queue
    self.delegateQueue = operationQueue
    super.init()
  }

  // MARK: - Session

  /// Must be called on `queue`.
  private func ensureSession() -> URLSession {
    if let session {
      return session
    }
    let configuration = URLSessionConfiguration.background(withIdentifier: Self.sessionIdentifier)
    configuration.sessionSendsLaunchEvents = true
    configuration.isDiscretionary = false
    configuration.allowsCellularAccess = true
    configuration.allowsExpensiveNetworkAccess = true
    configuration.allowsConstrainedNetworkAccess = true
    configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
    configuration.urlCache = nil
    configuration.httpShouldSetCookies = false
    let created = URLSession(configuration: configuration, delegate: self, delegateQueue: delegateQueue)
    session = created
    return created
  }

  // MARK: - JS-facing API

  func setEventSink(owner: AnyObject, sink: @escaping EventSink) {
    let ownerId = ObjectIdentifier(owner)
    queue.async {
      self.eventSink = sink
      self.eventSinkOwner = ownerId
    }
  }

  /// Clears the sink only if `owner` still holds it, so a reloaded JS runtime's new module is not silenced by the old one going away.
  func clearEventSink(owner: AnyObject) {
    let ownerId = ObjectIdentifier(owner)
    queue.async {
      if self.eventSinkOwner == ownerId {
        self.eventSink = nil
        self.eventSinkOwner = nil
      }
    }
  }

  func startUpload(
    id: String,
    request: URLRequest,
    fileURL: URL,
    completion: @escaping (Result<Void, StartError>) -> Void
  ) {
    queue.async {
      // A second start for the same id while the first is still looking up
      // the existing tasks would otherwise slip past the check below.
      guard !self.startingIds.contains(id) else {
        completion(.failure(.duplicate))
        return
      }
      self.startingIds.insert(id)
      let session = self.ensureSession()
      session.getAllTasks { tasks in
        self.queue.async {
          self.startingIds.remove(id)
          let inFlight = tasks.contains { task in
            task.taskDescription == id && (task.state == .running || task.state == .suspended)
          }
          guard !inFlight else {
            completion(.failure(.duplicate))
            return
          }
          // The session may have been invalidated while the lookup ran.
          guard self.session === session else {
            completion(.failure(.taskCreationFailed("The upload session was invalidated.")))
            return
          }
          // Checked again here, right before the task is created: the
          // module's own check ran before two queue hops and a task lookup,
          // and the file can be deleted in that window.
          var isDirectory: ObjCBool = false
          guard FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDirectory), !isDirectory.boolValue else {
            completion(.failure(.fileNotFound))
            return
          }
          guard FileManager.default.isReadableFile(atPath: fileURL.path) else {
            completion(.failure(.fileNotReadable))
            return
          }
          // Created through the Objective-C shim, because a background
          // session raises an NSException (which Swift cannot catch) when it
          // cannot use the file. The shim turns that into a thrown error.
          let task: URLSessionUploadTask
          do {
            task = try EloBackgroundUploadTaskFactory.uploadTask(with: session, request: request, fromFile: fileURL)
          } catch {
            completion(.failure(.taskCreationFailed(error.localizedDescription)))
            return
          }
          task.taskDescription = id
          task.resume()
          completion(.success(()))
        }
      }
    }
  }

  /// Re-attach: every task the session still holds, including ones started by an earlier process.
  func getUploads(completion: @escaping ([[String: Any]]) -> Void) {
    queue.async {
      self.ensureSession().getAllTasks { tasks in
        let uploads: [[String: Any]] = tasks.compactMap { task in
          guard let id = task.taskDescription, !id.isEmpty else {
            return nil
          }
          return [
            "id": id,
            "bytesSent": Double(task.countOfBytesSent),
            "bytesTotal": Double(task.countOfBytesExpectedToSend),
            "state": Self.stateName(task.state)
          ]
        }
        completion(uploads)
      }
    }
  }

  /// Cancels every in-flight task with this id. `completion` gets whether one was found.
  func cancelUpload(id: String, completion: @escaping (Bool) -> Void) {
    queue.async {
      self.ensureSession().getAllTasks { tasks in
        let matching = tasks.filter { task in
          task.taskDescription == id && (task.state == .running || task.state == .suspended)
        }
        matching.forEach { $0.cancel() }
        completion(!matching.isEmpty)
      }
    }
  }

  /**
   Returns and clears the stored completion records.

   Building the session first is what makes iOS deliver the outcomes of
   transfers that finished while the app was not running. They arrive as
   delegate calls shortly after the session exists, so the store is read
   after one `getAllTasks` round trip to give them a chance to land. That
   ordering is best effort: a record that arrives later is kept for the next
   call (and is also sent as an event if JS is listening).
   */
  func consumeFinishedUploads(completion: @escaping ([[String: Any]]) -> Void) {
    queue.async {
      self.ensureSession().getAllTasks { _ in
        self.queue.async {
          completion(EloBackgroundUploadStore.takeAll())
        }
      }
    }
  }

  /**
   Returns the stored completion records WITHOUT clearing them. Pair it with
   `acknowledgeFinishedUploads(ids:)` once JS has durably handled a record,
   so a crash between reading and handling loses nothing. Builds the session
   and waits one task lookup first, for the same reason as
   `consumeFinishedUploads`.
   */
  func peekFinishedUploads(completion: @escaping ([[String: Any]]) -> Void) {
    queue.async {
      self.ensureSession().getAllTasks { _ in
        self.queue.async {
          completion(EloBackgroundUploadStore.peekAll())
        }
      }
    }
  }

  /// Removes the stored records with these ids only. `completion` gets how many were removed. Does not create the session.
  func acknowledgeFinishedUploads(ids: [String], completion: @escaping (Int) -> Void) {
    queue.async {
      completion(EloBackgroundUploadStore.remove(ids: Set(ids)))
    }
  }

  // MARK: - System wake-up

  /**
   Called on the main thread by the AppDelegate subscriber when iOS wakes or
   relaunches the app for THIS session. Stores the handler synchronously, so
   it is in place before the delegate call returns, then makes sure the
   session exists so iOS can deliver the pending events to it.
   */
  func handleBackgroundEvents(completionHandler: @escaping () -> Void) {
    handlersLock.lock()
    backgroundCompletionHandlers.append(completionHandler)
    handlersLock.unlock()
    queue.async {
      _ = self.ensureSession()
    }
  }

  private func takeBackgroundCompletionHandlers() -> [() -> Void] {
    handlersLock.lock()
    defer { handlersLock.unlock() }
    let handlers = backgroundCompletionHandlers
    backgroundCompletionHandlers = []
    return handlers
  }

  // MARK: - URLSessionDelegate

  func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
    let handlers = takeBackgroundCompletionHandlers()
    guard !handlers.isEmpty else {
      return
    }
    let identifier = Self.sessionIdentifier
    // UIKit requires the completion handler on the main thread.
    DispatchQueue.main.async {
      handlers.forEach { $0() }
      EloBackgroundUploadAppDelegateSubscriber.releaseSiblingCompletionHandlers(forSessionIdentifier: identifier)
    }
  }

  func urlSession(_ session: URLSession, didBecomeInvalidWithError error: Error?) {
    // This module never invalidates its session. If the system does, forget
    // it so the next call builds a new one instead of using a dead object.
    if self.session === session {
      self.session = nil
    }
  }

  // MARK: - URLSessionTaskDelegate

  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    didSendBodyData bytesSent: Int64,
    totalBytesSent: Int64,
    totalBytesExpectedToSend: Int64
  ) {
    guard let sink = eventSink, let id = task.taskDescription, !id.isEmpty else {
      return
    }
    let now = ProcessInfo.processInfo.systemUptime
    let isFinal = totalBytesExpectedToSend > 0 && totalBytesSent >= totalBytesExpectedToSend
    if !isFinal, let last = lastProgressAt[task.taskIdentifier], now - last < Self.progressMinInterval {
      return
    }
    lastProgressAt[task.taskIdentifier] = now
    sink(Self.progressEvent, [
      "id": id,
      "bytesSent": Double(totalBytesSent),
      "bytesTotal": Double(totalBytesExpectedToSend)
    ])
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    let body = responseBodies.removeValue(forKey: task.taskIdentifier)
    lastProgressAt.removeValue(forKey: task.taskIdentifier)
    guard let id = task.taskDescription, !id.isEmpty else {
      return
    }

    // Only keys with a value are stored: a property list cannot hold a null.
    var record: [String: Any] = [
      "id": id,
      "finishedAt": (Date().timeIntervalSince1970 * 1000).rounded(),
      "cancelled": false
    ]
    if let response = task.response as? HTTPURLResponse {
      record["httpStatus"] = response.statusCode
    }
    if let error {
      let nsError = error as NSError
      record["error"] = String(nsError.localizedDescription.prefix(Self.maxErrorLength))
      record["errorCode"] = nsError.code
      record["errorDomain"] = nsError.domain
      record["cancelled"] = nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled
      // Present when iOS itself cancelled a background task, for example
      // after the user force-quit the app (reason 0). Absent when this
      // module cancelled it, which is how JS tells the two apart.
      if let reason = nsError.userInfo[NSURLErrorBackgroundTaskCancelledReasonKey] as? NSNumber {
        record["cancelReason"] = reason.intValue
      }
    }
    if let body, !body.isEmpty {
      record["responseBody"] = String(decoding: body, as: UTF8.self)
    }

    // Stored first and always, so the outcome survives even when JS is not
    // running or dies before it handles the event.
    EloBackgroundUploadStore.append(record)

    if let sink = eventSink {
      sink(Self.completeEvent, [
        "id": id,
        "finishedAt": record["finishedAt"],
        "cancelled": record["cancelled"],
        "httpStatus": record["httpStatus"],
        "error": record["error"],
        "errorCode": record["errorCode"],
        "errorDomain": record["errorDomain"],
        "cancelReason": record["cancelReason"],
        "responseBody": record["responseBody"]
      ])
    }
  }

  // MARK: - URLSessionDataDelegate

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    // Keep only the start of the response body: enough to read a storage
    // error message, never enough to hold a large payload in memory.
    let existing = responseBodies[dataTask.taskIdentifier] ?? Data()
    let room = Self.maxResponseBodyBytes - existing.count
    guard room > 0 else {
      return
    }
    responseBodies[dataTask.taskIdentifier] = existing + data.prefix(room)
  }

  // MARK: - Helpers

  private static func stateName(_ state: URLSessionTask.State) -> String {
    switch state {
    case .running:
      return "running"
    case .suspended:
      return "suspended"
    case .canceling:
      return "canceling"
    case .completed:
      return "completed"
    @unknown default:
      return "unknown"
    }
  }
}

/**
 Completion records kept in `UserDefaults` until JS consumes them.

 Only called on the manager's serial queue, so reads and writes never
 interleave. The list is capped: if JS never drains it, the oldest records
 are dropped instead of growing the defaults file without bound.
 */
enum EloBackgroundUploadStore {
  static let defaultsKey = "com.elorated.bgupload.finishedUploads.v1"
  static let maxRecords = 50

  static func append(_ record: [String: Any]) {
    let defaults = UserDefaults.standard
    var records = (defaults.array(forKey: defaultsKey) as? [[String: Any]]) ?? []
    records.append(record)
    if records.count > maxRecords {
      records.removeFirst(records.count - maxRecords)
    }
    defaults.set(records, forKey: defaultsKey)
  }

  static func peekAll() -> [[String: Any]] {
    return (UserDefaults.standard.array(forKey: defaultsKey) as? [[String: Any]]) ?? []
  }

  /// Removes every record whose id is in `ids` and returns how many were removed.
  static func remove(ids: Set<String>) -> Int {
    guard !ids.isEmpty else {
      return 0
    }
    let defaults = UserDefaults.standard
    let records = peekAll()
    let kept = records.filter { record in
      guard let id = record["id"] as? String else {
        return true
      }
      return !ids.contains(id)
    }
    let removed = records.count - kept.count
    guard removed > 0 else {
      return 0
    }
    if kept.isEmpty {
      defaults.removeObject(forKey: defaultsKey)
    } else {
      defaults.set(kept, forKey: defaultsKey)
    }
    return removed
  }

  static func takeAll() -> [[String: Any]] {
    let defaults = UserDefaults.standard
    let records = (defaults.array(forKey: defaultsKey) as? [[String: Any]]) ?? []
    if !records.isEmpty {
      defaults.removeObject(forKey: defaultsKey)
    }
    return records
  }
}
