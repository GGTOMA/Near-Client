// Дополнительные группы самопроверки Near Client:
// каталог готовых сборок, провайдеры модов (Modrinth + CurseForge) и установка модов.
// Запускается из scripts/test-core.mjs: await runCatalogTests({ group, check, eq, rootDir }).
import { runPresetTests } from './tests/catalog-presets.mjs';
import { runNormalizeTests } from './tests/mods-normalize.mjs';
import { runNetworkTests } from './tests/mods-network.mjs';
import { runInstallTests } from './tests/mods-install.mjs';
import { runFixTests } from './tests/fixes.mjs';

export async function runCatalogTests({ group, check, eq, rootDir }) {
  console.log('\n================ Каталог, моды и CurseForge ================');
  await runPresetTests({ group, check, eq });
  await runNormalizeTests({ group, check, eq });
  await runNetworkTests({ group, check, eq });
  await runInstallTests({ group, check, eq, rootDir });
  await runFixTests({ group, check, eq, rootDir });
}
