import { defineConfig } from 'vite';
import { existsSync, readdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import {workbenchConfig} from './tools/workbench-config.js';

const MIME_TYPES = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function soundCatalog() {
  const id = 'virtual:combat-audio';
  let directory;
  return {
    name: 'combat-audio-catalog',
    configResolved(config) { directory = resolve(config.publicDir, 'audio'); },
    resolveId(source) { if (source === id) return '\0' + id; },
    load(source) {
      if (source !== '\0' + id) return;
      const files = existsSync(directory) ? readdirSync(directory) : [];
      return 'export default ' + JSON.stringify(files.filter(file => /^sfx_[a-z_]+_0[1-4]\.(ogg|mp3)$/.test(file)));
    },
    configureServer(server) {
      const refresh = path => {
        if (resolve(path, '..') !== directory) return;
        const module = server.moduleGraph.getModuleById('\0' + id);
        if (module) server.moduleGraph.invalidateModule(module);
        server.ws.send({type:'full-reload'});
      };
      server.watcher.on('add', refresh).on('unlink', refresh);
    },
  };
}

function collectEmbeddedAssets(publicDir) {
  const embedded = {};
  const addFile = relPath => {
    const full = resolve(publicDir, relPath);
    if (existsSync(full)) embedded[relPath] = readFileSync(full).toString('base64');
  };
  const packsDir = resolve(publicDir, 'assets', 'packs');
  if (existsSync(packsDir)) {
    for (const file of readdirSync(packsDir)) {
      if (file.endsWith('.bin')) addFile('assets/packs/' + file);
    }
  }
  for (const relPath of ['models/hunter.glb', 'models/hunter-bow.glb', 'models/hunter-portrait.webp']) {
    addFile(relPath);
  }
  const audioDir = resolve(publicDir, 'audio');
  if (existsSync(audioDir)) {
    for (const file of readdirSync(audioDir)) {
      if (/^sfx_[a-z_]+_0[1-4]\.(ogg|mp3)$/.test(file)) addFile('audio/' + file);
    }
  }
  return embedded;
}

function inlineCssPublicUrls(css, publicDir) {
  return css.replace(/url\((['"]?)(?:\.\.\/|\/)*(textures\/[^'")]+)\1\)/g, (full, _q, relPath) => {
    const file = resolve(publicDir, relPath);
    if (!existsSync(file)) return full;
    const mime = MIME_TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
    const dataUri = `data:${mime};base64,${readFileSync(file).toString('base64')}`;
    return `url("${dataUri}")`;
  });
}

function singleFileBuild() {
  const embeddedId = 'virtual:embedded-assets';
  let publicDir;
  let isBuild = false;
  let rootDir, outputDir;
  return {
    name: 'single-file-html',
    enforce: 'post',
    config(_config, { command }) {
      if (command !== 'build') return;
      return {
        build: {
          copyPublicDir: false,
          cssCodeSplit: false,
          modulePreload: false,
          chunkSizeWarningLimit: 16000,
          rollupOptions: {
            output: {
              codeSplitting: false,
            },
          },
        },
      };
    },
    configResolved(config) {
      publicDir = config.publicDir;
      rootDir = config.root;
      outputDir = resolve(config.root, config.build.outDir);
      isBuild = config.command === 'build';
    },
    resolveId(source) {
      if (source === embeddedId) return '\0' + embeddedId;
    },
    load(source) {
      if (source !== '\0' + embeddedId) return;
      return 'export default ' + (isBuild ? JSON.stringify(collectEmbeddedAssets(publicDir)) : '{}') + ';';
    },
    generateBundle(_options, bundle) {
      if (!isBuild) return;
      const htmlEntry = Object.values(bundle).find(item => item.type === 'asset' && item.fileName === 'index.html');
      if (!htmlEntry) return;

      const cssKeys = [];
      const cssParts = [];
      const jsKeys = [];
      const jsParts = [];
      for (const [key, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && key.endsWith('.css')) {
          cssKeys.push(key);
          cssParts.push(inlineCssPublicUrls(String(item.source), publicDir));
        } else if (item.type === 'chunk') {
          jsKeys.push(key);
          jsParts.push(item.code.replace(/\b__VITE_PRELOAD__\b/g, 'void 0'));
        }
      }

      let html = String(htmlEntry.source);
      const initialSettings = JSON.stringify(JSON.parse(readFileSync(resolve(publicDir, '../config/workbench.json'), 'utf8'))).replace(/</g, '\\u003c');
      html = html.replace('</head>', () => `<script type="application/json" id="workbench-embedded-config">${initialSettings}</script>\n</head>`);
      html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>\s*/gi, '');
      const styleTag = cssParts.length ? `<style>\n${cssParts.join('\n')}\n</style>` : '';
      let cssReplaced = false;
      html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, () => {
        if (cssReplaced) return '';
        cssReplaced = true;
        return styleTag;
      });
      if (!cssReplaced && styleTag) html = html.replace('</head>', () => `${styleTag}\n</head>`);

      const safeJs = jsParts.join('\n').replace(/<\/script/gi, '<\\/script');
      const scriptTag = `<script type="module">\n${safeJs}\n</script>`;
      let jsReplaced = false;
      html = html.replace(/<script\b[^>]*type=["']module["'][^>]*src=["'][^"']+["'][^>]*><\/script>/gi, () => {
        if (jsReplaced) return '';
        jsReplaced = true;
        return scriptTag;
      });
      if (!jsReplaced && safeJs) html = html.replace('</body>', () => `${scriptTag}\n</body>`);

      htmlEntry.source = html;
      for (const key of [...cssKeys, ...jsKeys]) delete bundle[key];
    },
    writeBundle() {
      if (!isBuild) return;
      const gameFile=resolve(rootDir, '..', '折纸猎魔录.html');
      const builtFile=resolve(outputDir, 'index.html');
      const embedded=/(<script type="application\/json" id="workbench-embedded-config">)([\s\S]*?)(<\/script>)/;
      let html=readFileSync(builtFile,'utf8');
      if (!embedded.test(html)) throw new Error('构建文件缺少内嵌调参配置');
      if (existsSync(gameFile)) {
        const saved=readFileSync(gameFile,'utf8').match(embedded);
        if (!saved) throw new Error('根目录游戏缺少内嵌调参配置，停止覆盖');
        JSON.parse(saved[2]);
        html=html.replace(embedded,()=>saved[0]);
      }
      const temporary=gameFile+'.build-tmp';
      writeFileSync(temporary,html,'utf8');
      renameSync(temporary,gameFile);
    },
  };
}

export default defineConfig({
  plugins: [workbenchConfig(), soundCatalog(), singleFileBuild()],
});
