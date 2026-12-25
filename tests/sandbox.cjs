// Small DOM and storage doubles for offline, deterministic regression tests.
const vm = require('node:vm');
const fs = require('node:fs');
class Store {
  constructor(){this.data = new Map()}
  getItem(k){return this.data.get(k) ?? null}
  setItem(k,v){if(this.full)throw Error('Storage quota exceeded');this.data.set(k,String(v))}
  removeItem(k){this.data.delete(k)}
}
function launch(path, localStorage = new Store(), extra = {}){
  const nodes = new Map(), handlers = {}, timers = new Map();
  function node(){
    const n={firstChild:{},lastChild:{},clientWidth:740,clientHeight:580,value:'',textContent:'',innerHTML:'',style:{},dataset:{},classList:{add(){},toggle(){},remove(){}},
      querySelector(){return null},showModal(){this.open=true},close(){this.open=false;this.onclose?.()},focus(){},setAttribute(k,v){this[k]=v},remove(){nodes.delete(this.id)}, append(child){this.appendChild(child)},appendChild(child){if(child.id)nodes.set(child.id,child)}, addEventListener(){},querySelectorAll(){return []},
      insertAdjacentHTML(_,html){this.innerHTML+=html}};
    return n;
  }
  const document={querySelector(){return null},body:node(),head:node(),querySelectorAll(){return []},createElement:node,
    getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)},
    addEventListener(k,f){(handlers[k]??=[]).push(f)}};
  let seq = 0;
  const ctx={document,localStorage,sessionStorage:new Store(),console,URL,Blob,TextEncoder,TextDecoder,btoa,atob,Intl,crypto:require("node:crypto").webcrypto,location:{protocol:'https:'},
    addEventListener:document.addEventListener,handlers,navigator:{onLine:true},
    confirm:()=>true,alert:msg=>{throw Error(msg)},setTimeout(f,t){timers.set(++seq,{f,t});return seq},
    clearTimeout(k){timers.delete(k)},timers,...extra};
  ctx.window=ctx;
  vm.createContext(ctx);
  ctx.run=code=>vm.runInContext(code,ctx);
  ctx.run(fs.readFileSync(require("node:path").join(__dirname,"..","studio.js"),"utf8"));
  for(const [,code] of fs.readFileSync(path,'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g))ctx.run(code);
  return ctx;
}
module.exports={Store,launch};
