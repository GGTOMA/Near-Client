import path from 'node:path';

export function createPaths(dataDir) {
  // Always keep absolute paths: Java and Minecraft are spawned with cwd = instance dir,
  // so a relative runtime path would resolve against the wrong directory.
  dataDir = path.resolve(dataDir);
  const assets = path.join(dataDir, 'assets');
  return {
    dataDir,
    settings: path.join(dataDir, 'settings.json'),
    accounts: path.join(dataDir, 'accounts.json'),
    instancesIndex: path.join(dataDir, 'instances.json'),
    versions: path.join(dataDir, 'versions'),
    libraries: path.join(dataDir, 'libraries'),
    assets,
    assetIndexes: path.join(assets, 'indexes'),
    assetObjects: path.join(assets, 'objects'),
    assetVirtual: path.join(assets, 'virtual'),
    logConfigs: path.join(assets, 'log_configs'),
    instances: path.join(dataDir, 'instances'),
    runtime: path.join(dataDir, 'runtime'),
    runtimeCache: path.join(dataDir, 'runtime', 'cache'),
    cache: path.join(dataDir, 'cache'),
    installers: path.join(dataDir, 'cache', 'installers'),
    meta: path.join(dataDir, 'meta'),
    natives: path.join(dataDir, 'natives'),
    logs: path.join(dataDir, 'logs'),
    java: (major) => path.join(dataDir, 'runtime', 'java-' + major),
    instanceDir: (id) => path.join(dataDir, 'instances', id),
    versionDir: (id) => path.join(dataDir, 'versions', id),
    versionJson: (id) => path.join(dataDir, 'versions', id, id + '.json'),
    versionJar: (id) => path.join(dataDir, 'versions', id, id + '.jar'),
    nativesDir: (id) => path.join(dataDir, 'natives', id)
  };
}
