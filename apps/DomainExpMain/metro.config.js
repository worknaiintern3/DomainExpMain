const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const monorepoRootNodeModules = path.resolve(projectRoot, '../../node_modules');
const escapedRootModules = monorepoRootNodeModules.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rootBlockPattern = new RegExp(`^${escapedRootModules}[/\\\\].*`);

const config = getDefaultConfig(projectRoot);
const existingBlockList = config.resolver?.blockList;

// Keep nested node_modules resolution intact inside apps/DomainExpMain while
// blocking fallback into the monorepo root node_modules (React 18 / stale RN).
config.resolver = {
  ...config.resolver,
  blockList: Array.isArray(existingBlockList)
    ? [...existingBlockList, rootBlockPattern]
    : existingBlockList
      ? [existingBlockList, rootBlockPattern]
      : [rootBlockPattern],
  nodeModulesPaths: [path.resolve(projectRoot, 'node_modules')],
};

module.exports = config;
