'use strict';
// The private monitor remains a separate, authenticated origin. This OS page
// embeds it directly in the content pane, without a browser or Studio window.
window.MonitorPage=(()=>{
  const monitor='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/';
  const origin=new URL(monitor).origin;
  const permissions="camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'; payment 'none'";
  function mount(area,status,signIn,reload){
    signIn.href=monitor;signIn.target='_blank';signIn.rel='noopener noreferrer';signIn.referrerPolicy='no-referrer';
    function load(){
      if(!area.isConnected)return;
      status.textContent='Private monitor · sign in with ChatGPT if required';
      area.replaceChildren();
      const wrapper=document.createElement('iframe');
      wrapper.className='monitor-frame';wrapper.title='Nietzsche Training Monitor';wrapper.referrerPolicy='no-referrer';
      wrapper.setAttribute('allow',permissions);
      area.append(wrapper);
      const doc=wrapper.contentDocument;
      if(!doc||!wrapper.contentWindow){
        status.textContent='The browser could not initialize the embedded monitor. Use Sign in or reload this page.';
        return;
      }
      const policy=doc.createElement('meta');
      policy.httpEquiv='Content-Security-Policy';
      policy.content="default-src 'none'; base-uri 'none'; form-action 'none'; frame-src "+origin;
      doc.head.append(policy);doc.body.style.margin='0';doc.body.style.background='#0b1524';
      const frame=doc.createElement('iframe');
      frame.title='Private Nietzsche training dashboard';
      frame.setAttribute('sandbox','allow-scripts allow-forms allow-same-origin');
      frame.setAttribute('allow',permissions);
      frame.referrerPolicy='no-referrer';frame.style.cssText='display:block;width:100vw;height:100vh;border:0;background:#0b1524';
      wrapper.contentWindow.addEventListener('message',event=>{
        if(!wrapper.isConnected||event.origin!==origin||event.source!==frame.contentWindow||event.data?.type!=='openai-sites-login-required')return;
        status.textContent='ChatGPT sign-in required. Select Sign in, then reload the monitor here.';
      });
      doc.addEventListener('securitypolicyviolation',event=>{
        if(wrapper.isConnected&&event.effectiveDirective==='frame-src')status.textContent='This monitor requested another site. Use Sign in if authentication is required, then reload here.';
      });
      frame.src=monitor;doc.body.append(frame);
    }
    reload.onclick=load;load();
  }
  return {mount};
})();
