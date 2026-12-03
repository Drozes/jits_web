import ExpoModulesCore
import Foundation

/// Options for `startUpload`.
struct EloBackgroundUploadOptions: Record {
  @Field var httpMethod: String = "PUT"
  @Field var headers: [String: String] = [:]
  // Per-upload network limits. All default to true (no restriction), which
  // is the session's own setting. A request can only narrow what the
  // session allows, so false here restricts this one upload.
  @Field var allowsCellularAccess: Bool = true
  @Field var allowsExpensiveNetworkAccess: Bool = true
  @Field var allowsConstrainedNetworkAccess: Bool = true
}

/**
 JS face of the fixed-identifier background upload session.

 DORMANT in the build that introduces it: no JS calls it yet (bead
 jits-n2im.9 wires it in). Defining the module does no work: the session is
 only created by the first function call or by a system wake-up.
 */
public final class EloBackgroundUploadModule: Module {
  private static let allowedMethods: Set<String> = ["PUT", "POST", "PATCH"]
  private static let maxIdLength = 200

  public func definition() -> ModuleDefinition {
    Name("EloBackgroundUpload")

    Constant("sessionIdentifier") {
      EloBackgroundUploadManager.sessionIdentifier
    }

    Events(EloBackgroundUploadManager.progressEvent, EloBackgroundUploadManager.completeEvent)

    OnStartObserving {
      EloBackgroundUploadManager.shared.setEventSink(owner: self) { [weak self] name, body in
        self?.sendEvent(name, body)
      }
    }

    OnStopObserving {
      EloBackgroundUploadManager.shared.clearEventSink(owner: self)
    }

    OnDestroy {
      EloBackgroundUploadManager.shared.clearEventSink(owner: self)
    }

    /**
     Creates and resumes one file-based upload task. Resolves once the task
     exists; the outcome arrives later as `onUploadComplete` and in
     `consumeFinishedUploads()`.
     */
    AsyncFunction("startUpload") { (id: String, fileUri: String, url: String, options: EloBackgroundUploadOptions, promise: Promise) in
      guard !id.isEmpty, id.count <= Self.maxIdLength else {
        promise.reject("ERR_BG_UPLOAD_INVALID_ID", "The upload id must be 1 to \(Self.maxIdLength) characters.")
        return
      }
      guard let target = Self.httpsURL(from: url) else {
        promise.reject("ERR_BG_UPLOAD_INVALID_URL", "The upload URL must be a valid https URL.")
        return
      }
      let method = options.httpMethod.uppercased()
      guard Self.allowedMethods.contains(method) else {
        promise.reject("ERR_BG_UPLOAD_INVALID_METHOD", "The HTTP method must be PUT, POST or PATCH.")
        return
      }
      guard let fileURL = Self.fileURL(from: fileUri) else {
        promise.reject("ERR_BG_UPLOAD_INVALID_FILE_URI", "The file must be a file:// URI or an absolute path.")
        return
      }
      var isDirectory: ObjCBool = false
      guard FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDirectory), !isDirectory.boolValue else {
        promise.reject("ERR_BG_UPLOAD_FILE_NOT_FOUND", "There is no file to upload at the given path.")
        return
      }
      guard FileManager.default.isReadableFile(atPath: fileURL.path) else {
        promise.reject("ERR_BG_UPLOAD_FILE_NOT_READABLE", "The file to upload cannot be read.")
        return
      }

      var request = URLRequest(url: target)
      request.httpMethod = method
      request.allowsCellularAccess = options.allowsCellularAccess
      request.allowsExpensiveNetworkAccess = options.allowsExpensiveNetworkAccess
      request.allowsConstrainedNetworkAccess = options.allowsConstrainedNetworkAccess
      for (name, value) in options.headers where !name.isEmpty {
        request.setValue(value, forHTTPHeaderField: name)
      }

      EloBackgroundUploadManager.shared.startUpload(id: id, request: request, fileURL: fileURL) { result in
        switch result {
        case .success:
          promise.resolve(nil)
        case .failure(.duplicate):
          promise.reject("ERR_BG_UPLOAD_DUPLICATE", "An upload with this id is already in flight.")
        case .failure(.fileNotFound):
          promise.reject("ERR_BG_UPLOAD_FILE_NOT_FOUND", "There is no file to upload at the given path.")
        case .failure(.fileNotReadable):
          promise.reject("ERR_BG_UPLOAD_FILE_NOT_READABLE", "The file to upload cannot be read.")
        case .failure(.taskCreationFailed(let reason)):
          promise.reject("ERR_BG_UPLOAD_START_FAILED", "The upload task could not be created: \(reason)")
        }
      }
    }

    /// Re-attach: `[{ id, bytesSent, bytesTotal, state }]` for every task the session holds.
    AsyncFunction("getUploads") { (promise: Promise) in
      EloBackgroundUploadManager.shared.getUploads { uploads in
        promise.resolve(uploads)
      }
    }

    /// Resolves true when an in-flight upload with this id was found and cancelled.
    AsyncFunction("cancelUpload") { (id: String, promise: Promise) in
      EloBackgroundUploadManager.shared.cancelUpload(id: id) { found in
        promise.resolve(found)
      }
    }

    /// Returns and clears the completion records stored while JS may not have been running.
    AsyncFunction("consumeFinishedUploads") { (promise: Promise) in
      EloBackgroundUploadManager.shared.consumeFinishedUploads { records in
        promise.resolve(records)
      }
    }

    /// Returns the stored completion records without clearing them.
    AsyncFunction("peekFinishedUploads") { (promise: Promise) in
      EloBackgroundUploadManager.shared.peekFinishedUploads { records in
        promise.resolve(records)
      }
    }

    /// Removes the stored records with these ids. Resolves the number removed.
    AsyncFunction("acknowledgeFinishedUploads") { (ids: [String], promise: Promise) in
      EloBackgroundUploadManager.shared.acknowledgeFinishedUploads(ids: ids) { removed in
        promise.resolve(removed)
      }
    }
  }

  private static func httpsURL(from string: String) -> URL? {
    guard let components = URLComponents(string: string),
      components.scheme?.lowercased() == "https",
      let host = components.host, !host.isEmpty,
      let url = components.url else {
      return nil
    }
    return url
  }

  private static func fileURL(from string: String) -> URL? {
    if string.hasPrefix("/") {
      return URL(fileURLWithPath: string)
    }
    guard string.lowercased().hasPrefix("file://") else {
      return nil
    }
    if let url = URL(string: string), url.isFileURL, !url.path.isEmpty {
      return url
    }
    // A file URI with characters that were never percent-encoded (a space,
    // for example) fails `URL(string:)`. Fall back to treating the rest as a
    // plain path.
    let path = String(string.dropFirst("file://".count))
    return path.hasPrefix("/") ? URL(fileURLWithPath: path) : nil
  }
}
