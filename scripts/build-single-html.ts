import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

/**
 * Bundles the complete 《冲冲冲！清理大师》 Three.js + React game into a single,
 * zero-external-dependency HTML file at public/cleaner-master.html (all JS & CSS inlined).
 */
async function main() {
  const root = process.cwd();
  const distDir = path.join(root, 'dist');
  const publicDir = path.join(root, 'public');
  if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

  // Build app JS via esbuild targeting single IIFE bundle
  const result = await build({
    entryPoints: [path.join(root, 'src/main.tsx')],
    bundle: true,
    minify: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    jsx: 'automatic',
    write: false,
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    loader: {
      '.css': 'empty',
      '.mp3': 'dataurl',
    },
  });

  const jsCode = result.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');

  // Grab compiled CSS from Vite's dist/assets if present, else inline fallback base styles
  let cssCode = `
    html,body,#root{width:100%;height:100%;margin:0;padding:0;overflow:hidden;background:#dfd3c2;color:#443123;font-family:"Noto Sans SC","PingFang SC",system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}
  `;
  const assetsDir = path.join(distDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    const cssFile = fs.readdirSync(assetsDir).find((f) => f.endsWith('.css'));
    if (cssFile) {
      cssCode = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8').replace(/<\/style>/gi, '<\\/style>');
    }
  }

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
<title>冲冲冲！清理大师</title>
<meta name="description" content="竖屏 3D 高压水枪清洗波斯地毯解压小游戏，单文件离线可运行版本。" />
<style>${cssCode}</style>
</head>
<body>
<div id="root"></div>
<script>${jsCode}</script>
</body>
</html>`;

  const outPath = path.join(publicDir, 'cleaner-master.html');
  fs.writeFileSync(outPath, html, 'utf8');
  const kb = Math.round(Buffer.byteLength(html, 'utf8') / 1024);
  console.log(`Standalone single-file HTML generated: ${outPath} (${kb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
