#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

// This view is the only one with a native message handler. Each web tab gets
// a separate WKWebViewConfiguration and no bridge into the application.
static NSString *const Saved = @"NietzscheSavedSites";
static const CGFloat Toolbar = 98.0;
static BOOL webURL(NSURL *url) {
    NSString *s = url.scheme.lowercaseString;
    return ([s isEqualToString:@"https"] || [s isEqualToString:@"http"]) &&
           url.host.length && !url.user && !url.password;
}

@interface Browser : NSObject <NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler>
@property(strong) NSWindow *window;
@property(strong) WKWebView *panel;
@property(strong) NSURL *start;
@property(strong) NSMutableDictionary<NSNumber *, WKWebView *> *pages;
@property(strong) WKWebView *front;
@property BOOL started;
@property(strong) NSMutableDictionary<NSNumber *,NSString *> *visits;
@property(strong) NSMutableDictionary<NSNumber *,NSString *> *committed;
@property(strong) NSMutableSet<NSString *> *approved;
@property(strong) NSMenu *sites;
@end

@implementation Browser
- (void)add:(NSMenu *)menu title:(NSString *)title key:(NSString *)key action:(NSString *)op {
    NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:title action:@selector(command:) keyEquivalent:key];
    item.target=self;
    item.representedObject=op;
    [menu addItem:item];
}
- (NSMenu *)submenu:(NSString *)name {
    NSMenuItem *holder=[[NSMenuItem alloc] initWithTitle:name action:NULL keyEquivalent:@""];
    [NSApp.mainMenu addItem:holder];
    holder.submenu=[[NSMenu alloc] initWithTitle:name];
    return holder.submenu;
}
- (void)menu {
    NSApp.mainMenu=[[NSMenu alloc] initWithTitle:@"Main"];
    NSMenu *app=[self submenu:@"Nietzsche"];
    [app addItemWithTitle:@"About Nietzsche" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
    [app addItem:[NSMenuItem separatorItem]];
    [app addItemWithTitle:@"Hide Nietzsche" action:@selector(hide:) keyEquivalent:@"h"];
    [app addItemWithTitle:@"Quit Nietzsche" action:@selector(terminate:) keyEquivalent:@"q"];
    NSMenu *file=[self submenu:@"File"];
    [self add:file title:@"New Tab" key:@"t" action:@"new"];
    [self add:file title:@"Close Tab" key:@"w" action:@"close"];
    [self add:file title:@"Reopen Closed Tab" key:@"T" action:@"reopen"];
    NSMenu *edit=[self submenu:@"Edit"];
    [edit addItemWithTitle:@"Undo" action:@selector(undo:) keyEquivalent:@"z"];
    [edit addItemWithTitle:@"Redo" action:@selector(redo:) keyEquivalent:@"Z"];
    [edit addItem:[NSMenuItem separatorItem]];
    [edit addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"];
    [edit addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];
    [edit addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];
    NSMenu *go=[self submenu:@"Go"];
    [self add:go title:@"Open Location" key:@"l" action:@"focus"];
    [self add:go title:@"Back" key:@"[" action:@"back"];
    [self add:go title:@"Forward" key:@"]" action:@"forward"];
    [self add:go title:@"Reload or Stop" key:@"r" action:@"reload"];
    [self add:go title:@"Start Page" key:@"" action:@"home"];
    NSMenu *book=[self submenu:@"Bookmarks"];
    [self add:book title:@"Bookmark This Page" key:@"d" action:@"star"];
    [self add:book title:@"Show Bookmarks" key:@"B" action:@"bookmarks"];
    self.sites=[self submenu:@"Sites"];
    [self rebuildSites];
    NSMenu *win=[self submenu:@"Window"];
    [win addItemWithTitle:@"Minimize" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [self add:win title:@"Next Tab" key:@"}" action:@"next"];
    [self add:win title:@"Previous Tab" key:@"{" action:@"prev"];
    for (int i=1;i<10;i++) {
        NSString *key=[NSString stringWithFormat:@"%d",i];
        [self add:win title:i==9?@"Last Tab":[NSString stringWithFormat:@"Tab %d",i] key:key action:key];
    }
}
- (void)rebuildSites {
    [self.sites removeAllItems];
    [self add:self.sites title:@"Review Allowed Sites" key:@"" action:@"sites"];
    for(NSString *name in [self.approved.allObjects sortedArrayUsingSelector:@selector(compare:)]){
        NSMenuItem *item=[[NSMenuItem alloc] initWithTitle:[@"Forget " stringByAppendingString:name] action:@selector(forgetSite:) keyEquivalent:@""];
        item.representedObject=name;item.target=self;[self.sites addItem:item];
    }
}
- (void)storeSites {
    [[NSUserDefaults standardUserDefaults] setObject:self.approved.allObjects forKey:@"AllowedSites"];
    [self rebuildSites];
}
- (void)forgetSite:(NSMenuItem *)item {
    NSString *name=item.representedObject;
    [self.approved removeObject:name];
    for(NSNumber *key in self.visits.allKeys)if([self.visits[key] isEqualToString:name])[self.visits removeObjectForKey:key];
    [self storeSites];
}
- (void)review {
    NSAlert *a=[NSAlert new];a.messageText=@"Allowed sites";
    NSString *list=[[self.approved.allObjects sortedArrayUsingSelector:@selector(compare:)] componentsJoinedByString:@"\n"];
    a.informativeText=list.length?[list stringByAppendingString:@"\n\nUse Sites → Forget to revoke access."]:@"No saved approvals. The Nietzsche workspace is built in.";
    [a runModal];
}
- (NSInteger)askForSite:(NSString *)site scheme:(NSString *)scheme {
    NSAlert *a=[NSAlert new];a.messageText=@"Open this site?";
    a.informativeText=[NSString stringWithFormat:@"%@\n\n%@Open once allows this visit in this tab. Always allow remembers this exact site on this Mac.",site,[scheme isEqualToString:@"https"]?@"":@"HTTP is unencrypted. "];
    [a addButtonWithTitle:@"Cancel"];[a addButtonWithTitle:@"Open once"];[a addButtonWithTitle:@"Always allow"];
    return [a runModal];
}
- (BOOL)permit:(NSURL *)url inView:(WKWebView *)v {
    if(!webURL(url))return NO;
    NSNumber *idx=[self.pages allKeysForObject:v].firstObject;
    if(!idx)return NO;
    NSString *scheme=url.scheme.lowercaseString;
    NSInteger port=url.port.integerValue;
    BOOL normal=(!url.port||([scheme isEqualToString:@"https"]?port==443:port==80));
    NSString *suffix=normal?@"":[NSString stringWithFormat:@":%ld",(long)port];
    NSString *site=[NSString stringWithFormat:@"%@://%@%@",scheme,url.host.lowercaseString,suffix];
    BOOL own=[site isEqualToString:@"https://nietzscheproductions.github.io"] &&
        ([url.path isEqualToString:@"/Nietzsche-OS"]||[url.path isEqualToString:@"/Nietzsche-OS/"]||[url.path hasPrefix:@"/Nietzsche-OS/browser/"]);
    if(!own&&![self.visits[idx] isEqualToString:site]&&![self.approved containsObject:site]){
        if(self.front!=v)return NO;
        NSInteger answer=[self askForSite:site scheme:scheme];
        if(answer==NSAlertThirdButtonReturn){[self.approved addObject:site];[self storeSites];}
        else if(answer!=NSAlertSecondButtonReturn)return NO;
    }
    self.visits[idx]=own?@"builtin":site;
    return YES;
}
- (void)denied:(WKWebView *)v {
    NSNumber *idx=[self.pages allKeysForObject:v].firstObject;
    if(idx)[self emit:@"denied" tab:idx value:self.committed[idx]?:@""];
}
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    self.pages=[NSMutableDictionary dictionary];
    self.visits=[NSMutableDictionary dictionary];
    self.committed=[NSMutableDictionary dictionary];
    self.approved=[NSMutableSet setWithArray:[[NSUserDefaults standardUserDefaults] stringArrayForKey:@"AllowedSites"]?:@[]];
    [self menu];
    self.window=[[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,1170,760)
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable|NSWindowStyleMaskResizable
        backing:NSBackingStoreBuffered defer:NO];
    self.window.releasedWhenClosed=NO;
    self.window.title=@"Nietzsche Studio";
    self.window.contentMinSize=NSMakeSize(700,460);
    self.window.appearance=[NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
    [self.window center];
    [self.window setFrameAutosaveName:@"NietzscheWindow"];
    WKWebViewConfiguration *cfg=[WKWebViewConfiguration new];
    [cfg.userContentController addScriptMessageHandler:self name:@"nietzsche"];
    self.panel=[[WKWebView alloc] initWithFrame:self.window.contentView.bounds configuration:cfg];
    self.panel.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
    self.panel.navigationDelegate=self;
    [self.window.contentView addSubview:self.panel];
    self.start=[NSBundle.mainBundle URLForResource:@"index" withExtension:@"html"];
    [self loadPanel];
    [self.window makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];
}
- (void)loadPanel {
    NSString *html=[NSString stringWithContentsOfURL:self.start encoding:NSUTF8StringEncoding error:NULL];
    if(!html){NSAlert *a=[NSAlert new];a.messageText=@"The bundled toolbar is missing.";[a runModal];return;}
    [self.panel loadHTMLString:html baseURL:nil];
}
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender { return YES; }
- (void)emit:(NSString *)op tab:(NSNumber *)idx value:(id)value {
    if(!self.started)return;
    NSDictionary *message=@{@"op":op,@"id":idx?:@0,@"value":value?:@""};
    NSData *json=[NSJSONSerialization dataWithJSONObject:message options:0 error:NULL];
    if(!json)return;
    NSString *encoded=[[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding];
    [self.panel evaluateJavaScript:[NSString stringWithFormat:@"window.nativeEvent(%@)",encoded] completionHandler:nil];
}
- (void)command:(NSMenuItem *)item {
    NSString *op=item.representedObject;
    if([op isEqualToString:@"sites"])[self review];
    else if(op.integerValue>0)[self emit:@"tab" tab:nil value:op];
    else if([op isEqualToString:@"next"]||[op isEqualToString:@"prev"])
        [self emit:@"cycle" tab:nil value:[op isEqualToString:@"next"]?@"1":@"-1"];
    else [self emit:op tab:nil value:nil];
}
- (NSArray *)watched { return @[@"URL",@"title",@"loading",@"canGoBack",@"canGoForward"]; }
- (WKWebView *)makePage:(NSNumber *)idx {
    WKWebViewConfiguration *cfg=[WKWebViewConfiguration new];
    cfg.applicationNameForUserAgent=@"NietzscheStudio/0.1";
    cfg.preferences.javaScriptCanOpenWindowsAutomatically=NO;
    WKWebView *view=[[WKWebView alloc] initWithFrame:self.window.contentView.bounds configuration:cfg];
    view.navigationDelegate=self;
    view.UIDelegate=self;
    view.allowsBackForwardNavigationGestures=YES;
    view.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
    self.pages[idx]=view;
    for(NSString *key in [self watched])[view addObserver:self forKeyPath:key options:0 context:NULL];
    return view;
}
- (void)display:(WKWebView *)view {
    if(self.front==view)return;
    [self.front removeFromSuperview];
    self.front=view;
    if(view){
        NSRect bounds=self.window.contentView.bounds;
        bounds.size.height-=Toolbar;
        view.frame=bounds;
        [self.window.contentView addSubview:view];
        [self.window makeFirstResponder:view];
    } else {
        [self.window makeFirstResponder:self.panel];
    }
}
- (void)discard:(NSNumber *)idx {
    WKWebView *v=self.pages[idx];if(!v)return;
    if(self.front==v)[self display:nil];
    for(NSString *key in [self watched])[v removeObserver:self forKeyPath:key];
    v.navigationDelegate=nil;v.UIDelegate=nil;
    [v stopLoading];[self.pages removeObjectForKey:idx];
    [self.visits removeObjectForKey:idx];[self.committed removeObjectForKey:idx];
}
- (void)state:(WKWebView *)v committed:(BOOL)committed error:(NSString *)error {
    NSNumber *idx=[self.pages allKeysForObject:v].firstObject;
    if(!idx)return;
    [self emit:@"state" tab:idx value:@{
        @"title":v.title?:@"", @"url":webURL(v.URL)?v.URL.absoluteString:@"",
        @"loading":@(v.isLoading),@"back":@(v.canGoBack),@"forward":@(v.canGoForward),
        @"committed":@(committed),@"error":error?:@""}];
}
- (void)observeValueForKeyPath:(NSString *)path ofObject:(id)obj change:(NSDictionary *)change context:(void *)context {
    [self state:obj committed:NO error:nil];
}
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)m {
    if(m.webView!=self.panel||!m.frameInfo.isMainFrame||![m.body isKindOfClass:[NSDictionary class]])return;
    NSDictionary *body=m.body;
    NSString *op=body[@"op"], *s=body[@"value"];
    NSNumber *idx=body[@"id"];
    if(![op isKindOfClass:[NSString class]]||![s isKindOfClass:[NSString class]]||![idx isKindOfClass:[NSNumber class]])return;
    NSUserDefaults *prefs=[NSUserDefaults standardUserDefaults];
    if([op isEqualToString:@"ready"]){
        self.started=YES;
        [self emit:@"init" tab:nil value:[prefs stringForKey:Saved]];
        return;
    }
    WKWebView *v=self.pages[idx];
    if([op isEqualToString:@"sites"]){[self review];return;}
    if([op isEqualToString:@"save"]){
        [prefs setObject:s forKey:Saved];
    } else if([op isEqualToString:@"display"])[self display:v];
    else if([op isEqualToString:@"focus"])[self.window makeFirstResponder:self.panel];
    else if([op isEqualToString:@"notice"]){
        NSAlert *alert=[NSAlert new];alert.messageText=s;[alert runModal];
    } else if([op isEqualToString:@"open"]){
        NSURL *url=[NSURL URLWithString:s];
        if(idx.integerValue<=0||!webURL(url))return;
        if(!v)v=[self makePage:idx];
        [self display:v];
        [v loadRequest:[NSURLRequest requestWithURL:url]];
    } else if([op isEqualToString:@"close"])[self discard:idx];
    else if([op isEqualToString:@"back"]&&v.canGoBack)[v goBack];
    else if([op isEqualToString:@"forward"]&&v.canGoForward)[v goForward];
    else if([op isEqualToString:@"reload"])[v reload];
    else if([op isEqualToString:@"stop"])[v stopLoading];
}
- (void)webView:(WKWebView *)v decidePolicyForNavigationAction:(WKNavigationAction *)a
 decisionHandler:(void (^)(WKNavigationActionPolicy))done {
    NSURL *url=a.request.URL;
    if(v==self.panel){
        done([url.absoluteString isEqualToString:@"about:blank"]?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
        return;
    }
    if(!a.targetFrame){
        if(webURL(url)&&a.navigationType==WKNavigationTypeLinkActivated)[self emit:@"open" tab:nil value:url.absoluteString];
        done(WKNavigationActionPolicyCancel);return;
    }
    if(a.targetFrame.isMainFrame){
        if(![self permit:url inView:v]){
            done(WKNavigationActionPolicyCancel);[self denied:v];return;
        }
        done(WKNavigationActionPolicyAllow);return;
    }
    BOOL sub=!a.targetFrame.isMainFrame && ([url.scheme isEqualToString:@"about"]||[url.scheme isEqualToString:@"blob"]||[url.scheme isEqualToString:@"data"]);
    done((webURL(url)||sub)?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
- (WKWebView *)webView:(WKWebView *)v createWebViewWithConfiguration:(WKWebViewConfiguration *)configuration
   forNavigationAction:(WKNavigationAction *)a windowFeatures:(WKWindowFeatures *)features {
    if(webURL(a.request.URL)&&a.navigationType==WKNavigationTypeLinkActivated)
        [self emit:@"open" tab:nil value:a.request.URL.absoluteString];
    return nil;
}
- (void)webView:(WKWebView *)v decidePolicyForNavigationResponse:(WKNavigationResponse *)response decisionHandler:(void (^)(WKNavigationResponsePolicy))done {
    if(v!=self.panel && response.isForMainFrame && ![self permit:response.response.URL inView:v]){
        done(WKNavigationResponsePolicyCancel);[self denied:v];return;
    }
    done(WKNavigationResponsePolicyAllow);
}
- (void)webView:(WKWebView *)v didCommitNavigation:(WKNavigation *)n {
    NSNumber *idx=[self.pages allKeysForObject:v].firstObject;
    if(idx&&webURL(v.URL))self.committed[idx]=v.URL.absoluteString;
    [self state:v committed:YES error:nil];
}
- (void)webView:(WKWebView *)v didFinishNavigation:(WKNavigation *)n { [self state:v committed:YES error:nil]; }
- (void)webView:(WKWebView *)v didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)error {
    if(error.code!=NSURLErrorCancelled)[self state:v committed:NO error:error.localizedDescription];
}
- (void)webView:(WKWebView *)v didFailNavigation:(WKNavigation *)n withError:(NSError *)error {
    [self webView:v didFailProvisionalNavigation:n withError:error];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)v {
    if(v==self.panel){
        self.started=NO;
        for(NSNumber *idx in self.pages.allKeys)[self discard:idx];
        [self loadPanel];
    }else [self state:v committed:NO error:@"The page stopped responding. Reload to try again."];
}
- (void)webView:(WKWebView *)v runOpenPanelWithParameters:(WKOpenPanelParameters *)params initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSArray<NSURL *> *))done {
    if(v!=self.front||!frame.isMainFrame){done(nil);return;}
    NSOpenPanel *panel=[NSOpenPanel openPanel];
    panel.message=[NSString stringWithFormat:@"Select a file to share with %@",v.URL.host];
    panel.allowsMultipleSelection=params.allowsMultipleSelection;
    panel.canChooseDirectories=NO;panel.canChooseFiles=YES;
    done([panel runModal]==NSModalResponseOK?panel.URLs:nil);
}
- (NSAlert *)alert:(WKWebView *)v text:(NSString *)text {
    NSAlert *a=[NSAlert new];a.messageText=v.URL.host?:@"Web page";a.informativeText=text;
    [a addButtonWithTitle:@"OK"];return a;
}
- (void)webView:(WKWebView *)v runJavaScriptAlertPanelWithMessage:(NSString *)text initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(void))done {
    if(v==self.front&&frame.isMainFrame)[[self alert:v text:text] runModal];done();
}
- (void)webView:(WKWebView *)v runJavaScriptConfirmPanelWithMessage:(NSString *)text initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(BOOL))done {
    if(v!=self.front||!frame.isMainFrame){done(NO);return;}
    NSAlert *a=[self alert:v text:text];[a addButtonWithTitle:@"Cancel"];done([a runModal]==NSAlertFirstButtonReturn);
}
- (void)webView:(WKWebView *)v runJavaScriptTextInputPanelWithPrompt:(NSString *)text defaultText:(NSString *)value initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSString *))done {
    if(v!=self.front||!frame.isMainFrame){done(nil);return;}
    NSAlert *a=[self alert:v text:text];[a addButtonWithTitle:@"Cancel"];
    NSTextField *field=[[NSTextField alloc] initWithFrame:NSMakeRect(0,0,320,26)];
    field.stringValue=value?:@"";a.accessoryView=field;[a.window setInitialFirstResponder:field];
    done([a runModal]==NSAlertFirstButtonReturn?field.stringValue:nil);
}
@end

int main(void) {
    @autoreleasepool {
        NSApplication *app=[NSApplication sharedApplication];
        __attribute__((objc_precise_lifetime)) Browser *delegate=[Browser new];
        app.delegate=delegate;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        [app run];
        (void)delegate;
    }
    return 0;
}
