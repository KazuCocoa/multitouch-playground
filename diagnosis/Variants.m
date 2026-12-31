#import <XCTest/XCTest.h>
#import <UIKit/UIKit.h>
#import "Trace.h"
#import "../PrivateHeaders/XCTest/XCPointerEventPath.h"
#import "../PrivateHeaders/XCTest/XCSynthesizedEventRecord.h"
#ifndef XCPointerEventPath_h
@interface XCPointerEventPath : NSObject
@property unsigned long long deviceID;
@property (readonly) NSArray *pointerEvents;
- (void)_addPointerEvent:(id)event;
- (instancetype)initForTouchAtPoint:(CGPoint)p offset:(double)t;
- (void)moveToPoint:(CGPoint)p atOffset:(double)t;
- (void)liftUpAtOffset:(double)t;
@end
@interface XCSynthesizedEventRecord : NSObject
- (instancetype)initWithName:(NSString *)name interfaceOrientation:(NSInteger)o;
- (void)addPointerEventPath:(id)path;
@end
#endif
@interface NSObject (MTDispatch)
- (void)synthesizeEvent:(id)record completion:(void (^)(BOOL,NSError *))completion;
@end

@interface MTDirect : XCTestCase
@end
@implementation MTDirect
- (void)testContacts {
  XCUIApplication *app = [[XCUIApplication alloc] initWithBundleIdentifier:@"lab.touch.Keys"];
  [app launch];
  [NSThread sleepForTimeInterval:1];
  BOOL pad = app.frame.size.width > 600;
  CGFloat y = pad ? 1017 : 720;
  CGFloat x[] = {pad?86:41,pad?456:218,pad?271:130,pad?363:174};
  for (NSString *kind in @[@"merged",@"mergedSort",@"mergedFront",@"mergedAnchor",@"releaseSorted",@"swapSorted",@"swapFront",@"together"]) {
    XCSynthesizedEventRecord *r = [[NSClassFromString(@"XCSynthesizedEventRecord") alloc] initWithName:@"W3C Touch Action" interfaceOrientation:1];
    BOOL control = [kind isEqual:@"together"] || [kind isEqual:@"finalControl"];
    for (int j=0; j<4; j++) {
      int i = [kind isEqual:@"reorder"] ? (j+2)%4 : j;
      if ([kind hasSuffix:@"Sort"] || [kind hasSuffix:@"Sorted"]) {int order[]={0,2,1,3}; i=order[j];}
      if ([kind hasSuffix:@"Front"]) {int order[]={2,0,1,3}; i=order[j];}
      if (i==3 && ([kind hasPrefix:@"merged"] || [kind isEqual:@"releaseSorted"])) continue;
      if (i==2 && [kind isEqual:@"delayedOnly"]) continue;
      double start = i==3 && !control ? ([kind isEqual:@"zeroGap"] ? .4 : .5) : 0;
      double end = i==2 && !control ? .4 : .9;
      if ([kind isEqual:@"stagger"] && i<2) end += .02*(i+1);
      CGPoint pt = CGPointMake(x[i],y);
      XCPointerEventPath *path = [[NSClassFromString(@"XCPointerEventPath") alloc] initForTouchAtPoint:pt offset:start];
      if ([kind isEqual:@"deviceIDs"]) path.deviceID = i+1;
      if ([kind isEqual:@"mergedAnchor"] && i<2) {
        for (NSNumber *t in @[@.399,@.401,@.499,@.501]) [path moveToPoint:pt atOffset:t.doubleValue];
      }
      [path liftUpAtOffset:end];
      if (i==2 && [kind hasPrefix:@"merged"]) {
        XCPointerEventPath *extra = [[NSClassFromString(@"XCPointerEventPath") alloc] initForTouchAtPoint:CGPointMake(x[3],y) offset:.5];
        [extra liftUpAtOffset:.9];
        for (id event in extra.pointerEvents) [path _addPointerEvent:event];
      }
      [r addPointerEventPath:path];
    }
    TraceRecord(r,kind);
    XCTestExpectation *done = [self expectationWithDescription:kind];
    [[XCUIDevice.sharedDevice valueForKey:@"eventSynthesizer"] synthesizeEvent:r completion:^(BOOL success,NSError *error){
      NSLog(@"MTDONE %@ %d %@",kind,success,error);
      [done fulfill];
    }];
    [self waitForExpectationsWithTimeout:5 handler:nil];
    [NSThread sleepForTimeInterval:.45];
  }
}
@end
