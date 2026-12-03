#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

extern NSErrorDomain const EloBackgroundUploadTaskFactoryErrorDomain;

/**
 Creates the upload task inside an Objective-C `@try` block.

 `-[NSURLSession uploadTaskWithRequest:fromFile:]` on a background session
 raises an `NSException` (for example when the file cannot be read or the
 session has been invalidated). Swift cannot catch an `NSException`, so
 without this shim such a case would terminate the app. Here it becomes an
 `NSError`, which Swift sees as a thrown error.
 */
@interface EloBackgroundUploadTaskFactory : NSObject

+ (nullable NSURLSessionUploadTask *)uploadTaskWithSession:(NSURLSession *)session
                                                   request:(NSURLRequest *)request
                                                  fromFile:(NSURL *)fileURL
                                                     error:(NSError * _Nullable * _Nullable)error;

@end

NS_ASSUME_NONNULL_END
