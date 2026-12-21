#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import "_cgo_export.h"

static WKWebView *view;
void dispatchResult(char *source) {
    NSString *script = [NSString stringWithUTF8String:source];
    dispatch_async(dispatch_get_main_queue(), ^{
        [view evaluateJavaScript:script completionHandler:nil];
    });
}

static NSArray *dropped;
@interface FileView : WKWebView
@end
@implementation FileView
- (NSDragOperation)draggingEntered:(id<NSDraggingInfo>)sender {
 return [sender.draggingPasteboard canReadObjectForClasses:@[NSURL.class] options:@{NSPasteboardURLReadingFileURLsOnlyKey:@YES}] ? NSDragOperationCopy : NSDragOperationNone;
}
- (NSDragOperation)draggingUpdated:(id<NSDraggingInfo>)sender { return [self draggingEntered:sender]; }
- (BOOL)prepareForDragOperation:(id<NSDraggingInfo>)sender {return YES;}
- (BOOL)performDragOperation:(id<NSDraggingInfo>)sender {
 NSArray *urls=[sender.draggingPasteboard readObjectsForClasses:@[NSURL.class] options:@{NSPasteboardURLReadingFileURLsOnlyKey:@YES}];
 if (!urls.count) return NO;
 dropped=[[urls valueForKey:@"path"] copy];
 dispatchResult("window.dispatchEvent(new Event('vertex-drop'))");return YES;
}
- (void)willOpenMenu:(NSMenu *)menu withEvent:(NSEvent *)event {
 [menu removeAllItems];
}
- (NSMenu *)menuForEvent:(NSEvent *)event {
 return nil;
}
@end
char *choosePaths(char* kind,char* suggested) {
 __block char *json=NULL;
 dispatch_sync(dispatch_get_main_queue(), ^{
 NSString *mode=[NSString stringWithUTF8String:kind]; NSArray *paths=@[];
 if ([mode isEqual:@"drop"]) {paths=dropped?:@[];dropped=nil;}
 else if ([mode isEqual:@"save"]){
   NSSavePanel *panel=[NSSavePanel savePanel];
   panel.nameFieldStringValue=[[NSString stringWithUTF8String:suggested] lastPathComponent];
   if ([panel runModal]==NSModalResponseOK)paths=@[panel.URL.path];
 }else{
   NSOpenPanel *panel=[NSOpenPanel openPanel];BOOL folder=[mode isEqual:@"folder"];
   panel.canChooseFiles=!folder;panel.canChooseDirectories=folder;panel.allowsMultipleSelection=!folder;
   if ([panel runModal]==NSModalResponseOK)paths=[panel.URLs valueForKey:@"path"];
 }
 NSData *data=[NSJSONSerialization dataWithJSONObject:paths options:0 error:nil];
 json=strdup([[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] UTF8String]);
 });
 return json;
}
@interface VertexHost : NSObject<NSApplicationDelegate,WKScriptMessageHandler,NSWindowDelegate,WKNavigationDelegate,WKUIDelegate>
@end

@implementation VertexHost
- (BOOL)openExternalIfAllowed:(NSURL *)url {
    if (!url) return NO;
    NSString *scheme = url.scheme.lowercaseString;
    if ([scheme isEqualToString:@"https"] && url.host.length > 0) {
        [NSWorkspace.sharedWorkspace openURL:url];
        return YES;
    }
    return NO;
}
- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSURL *page=[NSBundle.mainBundle URLForResource:@"index" withExtension:@"html"];
    NSURL *target = action.request.URL;
    if ([target isEqual:page]) {
        decide(WKNavigationActionPolicyAllow);
        return;
    }
    if (action.navigationType == WKNavigationTypeLinkActivated && [self openExternalIfAllowed:target]) {
        decide(WKNavigationActionPolicyCancel);
        return;
    }
    decide(WKNavigationActionPolicyCancel);
}
- (WKWebView *)webView:(WKWebView *)webView createWebViewWithConfiguration:(WKWebViewConfiguration *)configuration forNavigationAction:(WKNavigationAction *)navigationAction windowFeatures:(WKWindowFeatures *)windowFeatures {
    if (!navigationAction.targetFrame) {
        [self openExternalIfAllowed:navigationAction.request.URL];
    }
    return nil;
}
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
    if (!message.frameInfo.mainFrame || ![message.body isKindOfClass:NSString.class]) return;
    if ([message.body isEqual:@"quit"]) [NSApp terminate:nil];
    else vertexCommand((char *)[message.body UTF8String]);
}
- (BOOL)canClose {
    if (!vertexBusy()) return YES;
    NSAlert *alert = [NSAlert new];
    alert.messageText = @"A local operation is running";
    alert.informativeText = @"Minimize to continue, or stop after the current installer reaches a safe point.";
    [alert addButtonWithTitle:@"Keep running minimized"];
    [alert addButtonWithTitle:@"Stop safely"];
    if ([alert runModal] == NSAlertFirstButtonReturn) [view.window miniaturize:nil];
    else {
        vertexCommand("{\"Method\":\"cancel\"}");
        [NSTimer scheduledTimerWithTimeInterval:0.4 repeats:YES block:^(NSTimer *timer) {
            if (!vertexBusy()) { [timer invalidate]; [NSApp terminate:nil]; }
        }];
    }
    return NO;
}
- (BOOL)windowShouldClose:(NSWindow *)win {return [self canClose];}
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)sender {return [self canClose] ? NSTerminateNow : NSTerminateCancel;}
- (void)windowWillClose:(NSNotification *)notification { [NSApp terminate:nil]; }
- (void)applicationDidFinishLaunching:(NSNotification *)notice {
    NSRect work = NSScreen.mainScreen.visibleFrame;
    NSRect bounds = NSMakeRect(0,0,MIN(1120,work.size.width-24),MIN(720,work.size.height-60));
    NSWindow *window = [[NSWindow alloc] initWithContentRect:bounds
      styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskResizable|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable
      backing:NSBackingStoreBuffered defer:NO];
    window.delegate=self;
    window.title=@"Vertex onCloud";
    window.appearance=[NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
    window.backgroundColor=[NSColor colorWithSRGBRed:5.0/255.0 green:7.0/255.0 blue:10.0/255.0 alpha:1.0];
    window.titlebarAppearsTransparent=YES;
    window.minSize=NSMakeSize(MIN(380,bounds.size.width),MIN(420,bounds.size.height));
    [window center];
    WKWebViewConfiguration *config=[[WKWebViewConfiguration alloc] init];
    config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
    [config.userContentController addScriptMessageHandler:self name:@"vertex"];
    view=[[FileView alloc] initWithFrame:bounds configuration:config];
    if (@available(macOS 12.0, *)) view.underPageBackgroundColor=window.backgroundColor;
    view.navigationDelegate=self;view.UIDelegate=self;[view registerForDraggedTypes:@[NSPasteboardTypeFileURL]];
    window.contentView=view;
    NSURL *page=[NSBundle.mainBundle URLForResource:@"index" withExtension:@"html"];
    [view loadFileURL:page allowingReadAccessToURL:page.URLByDeletingLastPathComponent];
    [window makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];
}
@end

void runApp(void) {
    @autoreleasepool {
        NSApplication *app=[NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        VertexHost *delegate=[[VertexHost alloc] init];
        app.delegate=delegate;
        NSMenu *menu=[[NSMenu alloc] init];
        NSMenuItem *item=[menu addItemWithTitle:@"Vertex onCloud" action:nil keyEquivalent:@""];
        NSMenu *sub=[[NSMenu alloc] init];
        [sub addItemWithTitle:@"Hide Vertex onCloud" action:@selector(hide:) keyEquivalent:@"h"];
        [sub addItemWithTitle:@"Close Window" action:@selector(performClose:) keyEquivalent:@"w"];
        [sub addItemWithTitle:@"Quit Vertex onCloud" action:@selector(terminate:) keyEquivalent:@"q"];
        item.submenu=sub;
        NSMenu *edit=[[NSMenu alloc] initWithTitle:@"Edit"];
        NSMenuItem *editItem=[menu addItemWithTitle:@"Edit" action:nil keyEquivalent:@""];
        editItem.submenu=edit;
        [edit addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"];
        [edit addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];
        [edit addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"];
        [edit addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];
        app.mainMenu=menu;
        [app run];
    }
}
