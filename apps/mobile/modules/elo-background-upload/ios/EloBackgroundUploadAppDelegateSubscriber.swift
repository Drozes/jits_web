import ExpoModulesCore
import UIKit

/**
 Receives `application(_:handleEventsForBackgroundURLSession:completionHandler:)`
 for the fixed upload session.

 Does nothing at launch: there is no `subscriberDidRegister` and no work in
 `init`. It only acts when iOS wakes or relaunches the app for a background
 session.

 HOW EXPO FANS THIS CALL OUT, and why this class is written the way it is.
 `ExpoAppDelegateSubscriberManager` (expo-modules-core 3.0.30,
 `ios/AppDelegates/ExpoAppDelegateSubscriberManager.swift`, lines 161 to 188)
 hands EVERY subscriber that implements this method the same wrapper closure
 and calls the real system completion handler only when every one of them
 has called its wrapper exactly once (a countdown from the number of
 subscribers to zero). So:

 - For a session that is NOT ours (expo-file-system's sessions use random
   UUID identifiers) this class calls its wrapper straight away. That is its
   whole share of the countdown, so it can never hold back or swallow another
   module's completion, and it touches nothing else.
 - For OUR session it hands the wrapper to the manager, which calls it on the
   main thread from `urlSessionDidFinishEvents(forBackgroundURLSession:)`.

 The countdown also means the system handler cannot be called twice: the
 wrapper only fires it at exactly zero.
 */
public final class EloBackgroundUploadAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    handleEventsForBackgroundURLSession identifier: String,
    completionHandler: @escaping () -> Void
  ) {
    guard identifier == EloBackgroundUploadManager.sessionIdentifier else {
      completionHandler()
      return
    }
    EloBackgroundUploadManager.shared.handleBackgroundEvents(completionHandler: completionHandler)
  }

  /**
   Releases the wrappers that OTHER subscribers stored for OUR session.

   expo-file-system's `FileSystemBackgroundSessionHandler` stores the wrapper
   for whatever identifier it is given and only calls it when its own session
   reports that identifier, which never happens for ours. The same is true of
   its legacy `EXSessionHandler` singleton behind `EXLegacyAppDelegateWrapper`
   (package `expo`). Left alone, both would keep the countdown above zero and
   the system completion handler for our session would never run.

   Both expose `invokeCompletionHandlerForSessionIdentifier:`, which calls
   and forgets the handler stored under that identifier and does nothing when
   there is none. Calling it with OUR identifier only ever touches entries
   keyed by our identifier, so expo-file-system's own sessions are unaffected.
   Everything is looked up dynamically and guarded with `responds(to:)`, so a
   future SDK that drops either class degrades to "not released" instead of
   failing to compile or crashing.

   Must be called on the main thread: those handlers keep their dictionaries
   unsynchronised and are otherwise only used from the main thread.
   */
  static func releaseSiblingCompletionHandlers(forSessionIdentifier identifier: String) {
    let selector = NSSelectorFromString("invokeCompletionHandlerForSessionIdentifier:")
    var targets: [NSObject] = []

    for subscriber in ExpoAppDelegateSubscriberRepository.subscribers {
      guard let object = subscriber as? NSObject,
        !(object is EloBackgroundUploadAppDelegateSubscriber),
        object.responds(to: selector) else {
        continue
      }
      targets.append(object)
    }

    let singletonsSelector = NSSelectorFromString("singletonModules")
    if let provider = NSClassFromString("EXModuleRegistryProvider") as? NSObject.Type,
      provider.responds(to: singletonsSelector),
      let singletons = provider.perform(singletonsSelector)?.takeUnretainedValue() as? NSSet {
      for case let object as NSObject in singletons where object.responds(to: selector) {
        targets.append(object)
      }
    }

    for target in targets {
      _ = target.perform(selector, with: identifier as NSString)
    }
  }
}
