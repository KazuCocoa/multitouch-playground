// Test-only probe at the XCTest dispatch boundary.
static void TraceRecord(id record, NSString *kind) {
  NSMutableArray *paths = [NSMutableArray array];
  for (id path in [record valueForKey:@"eventPaths"]) {
    NSMutableArray *samples = [NSMutableArray array];
    for (id event in [path valueForKey:@"pointerEvents"]) {
      CGPoint p = [[event valueForKey:@"coordinate"] CGPointValue];
      [samples addObject:@[[event valueForKey:@"eventType"] ?: @-1, [event valueForKey:@"offset"] ?: @-1, @(p.x), @(p.y)]];
    }
    [paths addObject:samples];
  }
  NSData *data = [NSJSONSerialization dataWithJSONObject:@{@"case":kind,@"paths":paths,@"orientation":[record valueForKey:@"interfaceOrientation"] ?: @-1,@"display":[record valueForKey:@"displayID"] ?: @-1} options:(NSJSONWritingOptions)0 error:nil];
  NSLog(@"MTTRACE %@", [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding]);
}
