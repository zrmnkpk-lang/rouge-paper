import {readFile,writeFile} from 'node:fs/promises';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';

const root=dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url);
const roots=[root,resolve(root,'../../alien-explore/开发工程')];
const three=resolve(dirname(require.resolve('three',{paths:roots})),'..');
// Embed the Blender export so the test arena also works when opened as a local file.
const {rolldown}=await import(pathToFileURL(require.resolve('rolldown',{paths:roots})));
const bundle=await rolldown({
 input:join(root,'src/arena.mjs'),
 resolve:{alias:{'three/addons':join(three,'examples/jsm'),'three':join(three,'build/three.module.js')}},
 plugins:[{name:'embedded-assets',async load(id){if(/\.(glb|webp)$/.test(id))return 'export default '+JSON.stringify((await readFile(id)).toString('base64'));}}]
});
try{
 const {output}=await bundle.generate({format:'iife',minify:true,comments:false});
 const file=join(root,'free-aim-spells.html'),page=await readFile(file,'utf8');
 const start=page.indexOf('<script>'),end=page.lastIndexOf('</script>');
 if(start<0||end<=start)throw Error('Missing inline bundle');
 const license=await readFile(join(three,'LICENSE'),'utf8');
 await writeFile(file,page.slice(0,start)+'<script>/*\n'+license+'\n*/\n'+output[0].code.replace(/<\/script/gi,'<\\/script')+page.slice(end));
}finally{await bundle.close();}
