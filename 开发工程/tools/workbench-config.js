import {randomUUID} from 'node:crypto';
import {readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {defaultBookVision, normalizeBookVision} from '../src/core/book-vision.js';

const moduleId='virtual:workbench-defaults';
const endpoint='/__workbench-config';
const localHost=/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const localAddress=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);

export function workbenchConfig(){
  let path;
  const read=()=>normalizeBookVision(JSON.parse(readFileSync(path,'utf8')));
  function write(values){
    const temp=`${path}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temp,JSON.stringify(values,null,2)+'\n',{encoding:'utf8',flag:'wx'});
      renameSync(temp,path);
    } finally{
      rmSync(temp,{force:true});
    }
  }
  function mount(server){
    server.middlewares.use(async (request,response,next)=>{
      if(request.url?.split('?')[0]!==endpoint)return next();
      const send=(code,body)=>{
        response.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
        response.end(JSON.stringify(body));
      };
      if(!localAddress.has(request.socket.remoteAddress)||!localHost.test(request.headers.host??'')){
        return send(403,{error:'参数配置仅可通过本机预览访问。'});
      }
      if(request.method==='GET'){
        try{return send(200,read());}
        catch{return send(500,{error:'无法读取 config/workbench.json。'});}
      }
      if(request.method!=='PATCH')return send(405,{error:'请求方法无效。'});
      const origin=request.headers.origin;
      if(origin&&origin!==`http://${request.headers.host}`&&origin!==`https://${request.headers.host}`){
        return send(403,{error:'请在当前游戏页面保存参数。'});
      }
      if(!/^application\/json(?:;|$)/i.test(request.headers['content-type']??'')){
        return send(415,{error:'配置必须使用 JSON。'});
      }
      let patch;
      try{
        let body='';
        for await(const chunk of request){
          body+=chunk;
          if(body.length>16_384)throw new Error('Configuration too large');
        }
        patch=JSON.parse(body);
        if(!patch||typeof patch!=='object'||Array.isArray(patch)||
          Object.entries(patch).some(([key,value])=>!Object.hasOwn(defaultBookVision,key)||
            typeof value!==typeof defaultBookVision[key]||(typeof value==='number'&&!Number.isFinite(value)))){
          return send(400,{error:'配置中存在无法识别的参数或数值。'});
        }
      }catch{
        return send(400,{error:'无法读取配置请求。'});
      }
      try{
        const values=normalizeBookVision(patch,read());
        write(values);
        send(200,values);
      }catch{
        send(500,{error:'无法写入 config/workbench.json。'});
      }
    });
  }
  return {
    name:'workbench-config',
    configResolved(config){path=resolve(config.root,'config/workbench.json');},
    resolveId(source){if(source===moduleId)return '\0'+moduleId;},
    load(source){if(source==='\0'+moduleId)return 'export default '+JSON.stringify(read());},
    configureServer:mount,
    configurePreviewServer:mount,
  };
}
