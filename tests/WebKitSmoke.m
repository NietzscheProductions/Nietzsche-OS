// Run only inside a disposable macOS CI account.
#define main appmain
#include "../mac/Browser.m"
#undef main

static void waitFor(BOOL (^check)(void), NSString *step) {
    NSDate *end=[NSDate dateWithTimeIntervalSinceNow:35];
    while([end timeIntervalSinceNow]>0){
        if(check()){NSLog(@"OK %@",step);return;}
        [[NSRunLoop currentRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.08]];
    }
    NSLog(@"Failed %@",step);exit(1);
}
static NSString *js(WKWebView *web,NSString *script) {
    __block BOOL finished=NO;
    __block NSString *result=nil;
    [web evaluateJavaScript:script completionHandler:^(id value,NSError *error){
        if(error){NSLog(@"%@",error);exit(1);}
        result=[value description];finished=YES;
    }];
    waitFor(^BOOL{return finished;},script);
    return result;
}
// Exercise the production origin checks with deterministic, noninteractive answers.
@interface TestBrowser: Browser
@property NSInteger answer;
@property NSInteger prompts;
@end
@implementation TestBrowser
- (NSInteger)askForSite:(NSString *)site scheme:(NSString *)scheme {
    self.prompts++;return self.answer;
}
@end
static void verifyPermissions(TestBrowser *b) {
    WKWebView *v=b.front;
    NSURL *origin=[NSURL URLWithString:@"https://research.example/test"];
    NSURL *other=[NSURL URLWithString:@"https://other.example/"];
    NSURL *sub=[NSURL URLWithString:@"https://data.research.example/"];
    NSURL *port=[NSURL URLWithString:@"https://research.example:9999/"];
    b.answer=NSAlertFirstButtonReturn;
    if([b permit:origin inView:v])exit(10);
    b.answer=NSAlertSecondButtonReturn;
    if(![b permit:origin inView:v])exit(11);
    b.answer=NSAlertFirstButtonReturn;
    if(![b permit:[NSURL URLWithString:@"https://research.example/second"] inView:v])exit(12);
    if([b permit:sub inView:v]||[b permit:port inView:v])exit(13);
    b.answer=NSAlertSecondButtonReturn;
    if(![b permit:other inView:v])exit(14);
    b.answer=NSAlertFirstButtonReturn;
    if([b permit:origin inView:v])exit(15);
    b.answer=NSAlertThirdButtonReturn;
    if(![b permit:origin inView:v])exit(16);
    b.answer=NSAlertFirstButtonReturn;
    if(![[[NSUserDefaults standardUserDefaults] stringArrayForKey:@"AllowedSites"] containsObject:@"https://research.example"])exit(17);
    WKWebView *fresh=[b makePage:@8765];
    if(![b permit:origin inView:fresh])exit(18);
    NSMenuItem *forget=[NSMenuItem new];forget.representedObject=@"https://research.example";
    [b forgetSite:forget];
    if([b permit:origin inView:v])exit(19);
    if([b permit:[NSURL URLWithString:@"file:///tmp"] inView:v])exit(20);
    [b discard:@8765];
    NSLog(@"OK approval, origin boundaries, single visit, persistence and revocation");
}
int main(void){
    @autoreleasepool {
        NSApplication *app=[NSApplication sharedApplication];
        TestBrowser *b=[TestBrowser new];
        [[NSUserDefaults standardUserDefaults] setObject:@[@"https://example.com"] forKey:@"AllowedSites"];
        app.delegate=b;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        [NSTimer scheduledTimerWithTimeInterval:2.0 repeats:NO block:^(NSTimer *timer) {
        NSLog(@"State %@, %@, started=%d, loading=%d", b.start,b.panel.URL,b.started,b.panel.loading);
        if (b.panel) NSLog(@"Inspector %@", js(b.panel,@"[document.readyState, typeof window.Sites, typeof window.nativeEvent,typeof window.webkit?.messageHandlers?.nietzsche,document.body?.innerText.slice(0,100)].join(' / ')"));
        waitFor(^BOOL{return b.started;},@"Bundled browser loaded");
        waitFor(^BOOL{return [js(b.panel,@"document.querySelectorAll('.tab').length") isEqualToString:@"1"];},@"First tab");
        waitFor(^BOOL{return b.front && [b.front.URL.host isEqualToString:@"nietzscheproductions.github.io"] && !b.front.loading;},@"Studio route loaded");
        if(![js(b.front,@"!!window.Studio && !!window.Sites && !!document.getElementById('gate')") isEqualToString:@"1"])exit(8);
        verifyPermissions(b);
        js(b.panel,@"document.getElementById('newTab').click()");
        if(![js(b.panel,@"document.querySelectorAll('.tab').length") isEqualToString:@"2"])exit(2);
        js(b.panel,@"document.getElementById('address').value='example.com';document.getElementById('location').requestSubmit()");
        waitFor(^BOOL{return b.front && [b.front.URL.host isEqualToString:@"example.com"] && !b.front.loading;},@"WebKit navigated");
        if(![js(b.front,@"typeof window.webkit?.messageHandlers?.nietzsche") isEqualToString:@"undefined"])exit(3);
        js(b.panel,@"document.getElementById('star').click();document.getElementById('save').click()");
        waitFor(^BOOL{return [[[NSUserDefaults standardUserDefaults] stringForKey:Saved] containsString:@"example.com"];},@"Bookmark saved");
        js(b.panel,@"document.querySelector('.chosen .close').click()");
        waitFor(^BOOL{return b.pages.count==1;},@"Tab closed");
        NSLog(@"NATIVE TEST PASSED");
        exit(0);
        }];
        [app run];
    }
    return 0;
}
