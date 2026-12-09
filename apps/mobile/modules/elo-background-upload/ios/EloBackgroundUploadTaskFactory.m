#import "EloBackgroundUploadTaskFactory.h"

NSErrorDomain const EloBackgroundUploadTaskFactoryErrorDomain = @"EloBackgroundUploadTaskFactory";

@implementation EloBackgroundUploadTaskFactory

+ (nullable NSURLSessionUploadTask *)uploadTaskWithSession:(NSURLSession *)session
                                                   request:(NSURLRequest *)request
                                                  fromFile:(NSURL *)fileURL
                                                     error:(NSError * _Nullable * _Nullable)error
{
  NSString *reason = nil;
  @try {
    NSURLSessionUploadTask *task = [session uploadTaskWithRequest:request fromFile:fileURL];
    if (task != nil) {
      return task;
    }
    reason = @"The session returned no upload task.";
  } @catch (NSException *exception) {
    reason = exception.reason ?: exception.name;
  }
  if (error != NULL) {
    *error = [NSError errorWithDomain:EloBackgroundUploadTaskFactoryErrorDomain
                                 code:1
                             userInfo:@{NSLocalizedDescriptionKey: reason ?: @"The upload task could not be created."}];
  }
  return nil;
}

@end
