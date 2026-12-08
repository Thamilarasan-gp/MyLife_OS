const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    (moduleName.startsWith('./') || moduleName.startsWith('../')) &&
    moduleName.endsWith('.js') &&
    !context.originModulePath.includes(`${path.sep}node_modules${path.sep}`)
  ) {
    const exactJsPath = path.resolve(path.dirname(context.originModulePath), moduleName);
    if (!fs.existsSync(exactJsPath)) {
      const stripped = moduleName.slice(0, -3);
      return (upstreamResolveRequest ?? context.resolveRequest)(context, stripped, platform);
    }
  }
  return (upstreamResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
