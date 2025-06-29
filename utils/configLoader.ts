import Constants from 'expo-constants';
import { productionLogger } from '../services/logging/productionLogger';

/**
 * AppConfig interface defining all configuration options
 * This helps TypeScript provide better autocompletion and type checking
 */
export interface AppConfig {
  enableDebugLogs: boolean;
  maxRecordingDuration: number;
  snoringDetection: {
    minThreshold: number;
    moderateThreshold: number;
    severeThreshold: number;
  };
  maxHighlights: number;
}

/**
 * Default configuration values used as fallback
 * if the configuration cannot be loaded from app.config.js
 */
const defaultConfig: AppConfig = {
  enableDebugLogs: false,
  maxRecordingDuration: 28800000, // 8 hours in milliseconds
  snoringDetection: {
    minThreshold: 0.3,
    moderateThreshold: 0.5,
    severeThreshold: 0.7
  },
  maxHighlights: 10
};

/**
 * Loads the application configuration from app.config.js
 * Falls back to default values if configuration cannot be loaded
 */
export function loadAppConfig(): AppConfig {
  try {
    // Try to access the config from Expo Constants
    const configFromConstants = Constants.expoConfig?.extra?.appConfig as AppConfig | undefined;
    
    if (configFromConstants) {
      // Initialize the logger with debug mode from config
      productionLogger.init(configFromConstants.enableDebugLogs);
      productionLogger.info('App config loaded successfully');
      return configFromConstants;
    } else {
      // Log warning and fall back to default config
      console.warn('App config not found in Constants.expoConfig.extra.appConfig. Using default config.');
      productionLogger.init(defaultConfig.enableDebugLogs);
      productionLogger.info('Using default app configuration');
      return defaultConfig;
    }
  } catch (error) {
    // Handle any errors during config loading
    console.error('Error loading app config:', error);
    productionLogger.error('Failed to load app configuration', error);
    productionLogger.init(defaultConfig.enableDebugLogs);
    return defaultConfig;
  }
}

// Export a singleton instance of the config
export const appConfig = loadAppConfig();
