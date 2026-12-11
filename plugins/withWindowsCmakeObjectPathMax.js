const { withGradleProperties } = require('expo/config-plugins');

const CMAKE_OBJECT_PATH_MAX_KEY = 'expo.android.cmakeObjectPathMax';

/**
 * Expo config plugin that sets `expo.android.cmakeObjectPathMax=0` in Android
 * gradle.properties so ExpoRootProjectPlugin keeps CMake's platform defaults
 * (250 chars on Windows) instead of forcing 1024, preventing Ninja `mkdir`
 * MAX_PATH (260-char) failures when Windows LongPathsEnabled is disabled.
 */
function withWindowsCmakeObjectPathMax(config) {
  return withGradleProperties(config, (modConfig) => {
    const existing = modConfig.modResults.find(
      (item) => item.type === 'property' && item.key === CMAKE_OBJECT_PATH_MAX_KEY
    );

    if (existing) {
      existing.value = '0';
    } else {
      modConfig.modResults.push({
        type: 'property',
        key: CMAKE_OBJECT_PATH_MAX_KEY,
        value: '0',
      });
    }

    return modConfig;
  });
}

module.exports = withWindowsCmakeObjectPathMax;
