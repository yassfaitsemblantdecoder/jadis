import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const staticFiles = [
  'style.css', 'atlas.css', 'beta-ui.css', 'app.js', 'matching.js', 'directory.js', 'classes.js',
  'beta.js', 'timeline.js', 'capsules.js', 'pilot-school.js',
];

const url = process.env.JADIS_SUPABASE_URL?.trim();
const publishableKey = process.env.JADIS_SUPABASE_PUBLISHABLE_KEY?.trim();
const directoryAccess = process.env.JADIS_BETA_EXTERNAL_DIRECTORY?.trim();
if (directoryAccess && directoryAccess !== 'true' && directoryAccess !== 'false') {
  throw Error('JADIS_BETA_EXTERNAL_DIRECTORY must be true or false.');
}
const minimalPilot = process.env.JADIS_BETA_MINIMAL_PILOT?.trim();
if (minimalPilot && minimalPilot !== 'true' && minimalPilot !== 'false') {
  throw Error('JADIS_BETA_MINIMAL_PILOT must be true or false.');
}
if (minimalPilot === 'true' && directoryAccess === 'true') {
  throw Error('The minimal pilot cannot use the external directory.');
}
let config = null;

if (url || publishableKey) {
  if (!url || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey ?? '')) {
    throw Error('Set both JADIS_SUPABASE_URL and a Supabase publishable key.');
  }
  const target = new URL(url);
  const local = ['localhost', '127.0.0.1'].includes(target.hostname);
  if ((target.protocol !== 'https:' && !(local && target.protocol === 'http:'))
      || target.username || target.password || target.pathname !== '/' || target.search || target.hash) {
    throw Error('JADIS_SUPABASE_URL must be an HTTPS origin or a local HTTP origin.');
  }
  config = {
    url: target.origin, publishableKey,
    externalDirectory: directoryAccess === 'true', minimalPilot: minimalPilot === 'true',
  };
}

const directoryHosts = ['https://data.education.gouv.fr', 'https://data.enseignementsup-recherche.gouv.fr'];
const pages = [
  { file: 'index.html', script: true, connections: directoryHosts },
  { file: 'beta.html', script: true, connections: [
    ...(config ? [config.url] : []),
    ...(config?.externalDirectory ? directoryHosts : []),
  ] },
  { file: 'conditions.html', script: false, connections: [] },
  { file: 'confidentialite.html', script: false, connections: [] },
];

function securityMeta({ script, connections }) {
  const policy = [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "script-src " + (script ? "'self'" : "'none'"),
    "connect-src " + (script ? ["'self'", ...connections].join(' ') : "'none'"),
  ].join('; ');
  const safePolicy = policy.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  return '\n  <meta http-equiv="Content-Security-Policy" content="' + safePolicy
    + '">\n  <meta name="referrer" content="no-referrer">';
}

const output = resolve(process.argv[2] ?? 'site');
await mkdir(output, { recursive: true });
await Promise.all([
  ...staticFiles.map(file => copyFile(new URL('../' + file, import.meta.url), resolve(output, file))),
  ...pages.map(async page => {
    const source = await readFile(new URL('../' + page.file, import.meta.url), 'utf8');
    if (!source.includes('<head>')) throw Error('Missing document head in ' + page.file);
    await writeFile(resolve(output, page.file), source.replace('<head>', '<head>' + securityMeta(page)));
  }),
]);
await writeFile(resolve(output, 'beta-config.js'), 'export const betaConfig = ' + JSON.stringify(config) + ';\n');
