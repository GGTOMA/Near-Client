import os from 'node:os';

export function getOsInfo() {
  const platform = process.platform;
  const name = platform === 'win32' ? 'windows' : platform === 'darwin' ? 'osx' : platform === 'linux' ? 'linux' : platform;
  let arch = 'x64';
  if (process.arch === 'ia32') arch = 'x86';
  else if (process.arch === 'arm64') arch = 'arm64';
  else if (process.arch === 'arm') arch = 'arm';
  return { name, arch, version: os.release(), platform };
}

export function ruleMatches(rule, features, osInfo) {
  if (!rule) return true;
  if (rule.os) {
    if (rule.os.name && rule.os.name !== osInfo.name) return false;
    if (rule.os.arch) {
      if (rule.os.arch === 'x86') {
        if (osInfo.arch !== 'x86') return false;
      } else if (rule.os.arch !== osInfo.arch) {
        return false;
      }
    }
    if (rule.os.version) {
      try {
        if (!new RegExp(rule.os.version).test(osInfo.version)) return false;
      } catch {
        return false;
      }
    }
  }
  if (rule.features) {
    for (const key of Object.keys(rule.features)) {
      const want = !!rule.features[key];
      const have = !!(features && features[key]);
      if (want !== have) return false;
    }
  }
  return true;
}

export function evaluateRules(rules, features, osInfo) {
  if (!rules || !rules.length) return true;
  let allow = false;
  for (const rule of rules) {
    if (ruleMatches(rule, features, osInfo)) allow = rule.action === 'allow';
  }
  return allow;
}

export function parseMavenName(name) {
  let ext = 'jar';
  let base = String(name || '');
  const at = base.indexOf('@');
  if (at >= 0) {
    ext = base.slice(at + 1) || 'jar';
    base = base.slice(0, at);
  }
  const parts = base.split(':');
  const group = parts[0] || '';
  const artifact = parts[1] || '';
  const version = parts[2] || '';
  const classifier = parts[3] || '';
  const dir = group.replace(/\./g, '/') + '/' + artifact + '/' + version + '/';
  const file = artifact + '-' + version + (classifier ? '-' + classifier : '') + '.' + ext;
  return {
    group, artifact, version, classifier, ext,
    path: dir + file,
    key: group + ':' + artifact + (classifier ? ':' + classifier : '')
  };
}

function defaultRepoBase(lib) {
  if (typeof lib.url === 'string' && lib.url) return lib.url.endsWith('/') ? lib.url : lib.url + '/';
  return 'https://libraries.minecraft.net/';
}

export function resolveArtifact(lib) {
  if (!lib || !lib.name) return null;
  const m = parseMavenName(lib.name);
  const dl = lib.downloads && lib.downloads.artifact;
  const hasNatives = !!(lib.natives && Object.keys(lib.natives).length);
  if (dl) {
    const rel = dl.path || m.path;
    const hasUrlProp = Object.prototype.hasOwnProperty.call(dl, 'url');
    const url = hasUrlProp ? (dl.url || '') : (defaultRepoBase(lib) + rel);
    return {
      key: m.key,
      maven: m,
      path: rel,
      url,
      localOnly: url === '',
      sha1: dl.sha1 || null,
      size: dl.size == null ? null : dl.size
    };
  }
  if (!lib.url && hasNatives) {
    return null;
  }
  if (!lib.url && lib.downloads && !lib.downloads.artifact) {
    return null;
  }
  return {
    key: m.key,
    maven: m,
    path: m.path,
    url: defaultRepoBase(lib) + m.path,
    sha1: lib.sha1 || null,
    size: lib.size == null ? null : lib.size
  };
}

export function resolveNativeArtifact(lib, osInfo) {
  if (!lib || !lib.natives) return [];
  const template = lib.natives[osInfo.name];
  if (!template) return [];
  const arch = osInfo.arch === 'x86' ? '32' : '64';
  const classifier = String(template).split('$' + '{arch}').join(arch);
  const m = parseMavenName(lib.name);
  const cls = m.group.replace(/\./g, '/') + '/' + m.artifact + '/' + m.version + '/' + m.artifact + '-' + m.version + '-' + classifier + '.jar';
  const dl = lib.downloads && lib.downloads.classifiers && lib.downloads.classifiers[classifier];
  return [{
    key: m.key + ':' + classifier,
    path: (dl && dl.path) || cls,
    url: (dl && dl.url) || (defaultRepoBase(lib) + cls),
    sha1: dl ? dl.sha1 || null : null,
    size: dl && dl.size != null ? dl.size : null,
    extractExclude: (lib.extract && lib.extract.exclude) || []
  }];
}

export function collectLibraries(versionJson, osInfo, features) {
  const classpath = new Map();
  const natives = [];
  const libs = (versionJson && versionJson.libraries) || [];
  for (const lib of libs) {
    if (!lib) continue;
    if (!evaluateRules(lib.rules, features || {}, osInfo)) continue;
    const art = resolveArtifact(lib);
    if (art) classpath.set(art.key, art);
    for (const nat of resolveNativeArtifact(lib, osInfo)) {
      if (!natives.some((n) => n.key === nat.key)) natives.push(nat);
    }
  }
  return {
    classpath: Array.from(classpath.values()),
    natives
  };
}
