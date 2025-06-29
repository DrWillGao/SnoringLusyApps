import Constants from 'expo-constants';

/**
 * App version information and utilities
 */

// Get version details from app.config.js
const version = Constants.expoConfig?.version || '1.0.0';
const buildNumber = Constants.expoConfig?.ios?.buildNumber || '1';

export const VersionInfo = {
  /**
   * App version in format 1.0.0
   */
  version,
  
  /**
   * Build number as a string
   */
  buildNumber,
  
  /**
   * Full version display (version + build)
   */
  fullVersion: `${version} (${buildNumber})`,
  
  /**
   * Returns true if this is a production build
   * You can use this to conditionally enable/disable features
   */
  isProduction: !__DEV__,
  
  /**
   * Returns true if this is a development build
   */
  isDevelopment: __DEV__,
};
