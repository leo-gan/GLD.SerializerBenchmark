import { defineConfig } from 'vite';
import {
  createReadStream,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import { resolve, join, sep } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const LOGS_ROOT = resolve(__dirname, '../logs');

/** Remove prior hashed assets so docs/dashboard/assets does not accumulate orphans. */
function cleanDashboardAssets() {
  return {
    name: 'clean-dashboard-assets',
    buildStart() {
      const assetsDir = resolve(__dirname, '../docs/dashboard/assets');
      if (!existsSync(assetsDir)) return;
      for (const f of readdirSync(assetsDir)) {
        try {
          unlinkSync(join(assetsDir, f));
        } catch (_) {
          /* ignore */
        }
      }
    },
  };
}

/** Serve ../logs under /logs during local dev/preview without bundling logs into public/. */
function serveRepoLogs() {
  const middleware = (req, res, next) => {
    const rawUrl = req.url || '';
    if (!rawUrl.startsWith('/logs/')) return next();
    const rel = decodeURIComponent(rawUrl.slice('/logs/'.length).split('?')[0]);
    const target = resolve(LOGS_ROOT, rel);
    if (target !== LOGS_ROOT && !target.startsWith(LOGS_ROOT + sep)) {
      res.statusCode = 403;
      res.end();
      return;
    }
    try {
      const st = statSync(target);
      if (!st.isFile()) return next();
      const ct = target.endsWith('.json')
        ? 'application/json; charset=utf-8'
        : target.endsWith('.csv')
          ? 'text/csv; charset=utf-8'
          : 'text/plain; charset=utf-8';
      res.setHeader('Content-Type', ct);
      res.setHeader('Content-Length', st.size);
      if (req.method === 'HEAD') {
        res.statusCode = 200;
        res.end();
        return;
      }
      createReadStream(target).pipe(res);
    } catch (_) {
      next();
    }
  };
  return {
    name: 'serve-repo-logs',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

/** Publish source_url and version only. Origin text lives in serializer-specifics.json. */
function stripPublishedSources() {
  return {
    name: 'strip-published-sources',
    closeBundle() {
      const builtPath = resolve(__dirname, '../docs/dashboard/data/serializer-sources.json');
      if (!existsSync(builtPath)) return;
      try {
        const doc = JSON.parse(readFileSync(builtPath, 'utf8'));
        if (!doc || typeof doc.languages !== 'object') return;
        const slimLanguages = {};
        for (const [lang, entries] of Object.entries(doc.languages)) {
          const slim = {};
          for (const [name, rec] of Object.entries(entries || {})) {
            if (!rec || typeof rec !== 'object') continue;
            const out = {};
            if (rec.source_url) out.source_url = rec.source_url;
            if (rec.version) out.version = rec.version;
            slim[name] = out;
          }
          slimLanguages[lang] = slim;
        }
        writeFileSync(
          builtPath,
          JSON.stringify({ schema_version: doc.schema_version, languages: slimLanguages }),
          'utf8',
        );
      } catch (_) {
        /* ignore */
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [cleanDashboardAssets(), serveRepoLogs(), stripPublishedSources()],
  server: {
    fs: { allow: [resolve(__dirname, '..')] },
  },
  build: {
    outDir: '../docs/dashboard',
    emptyOutDir: false,
  },
});
