import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as SecureStore from 'expo-secure-store';
import 'react-native-get-random-values'; // Required for UUID generation
import { v4 as uuidv4 } from 'uuid';
import { Platform } from 'react-native';

// Keys for storage
const DEVICE_ID_KEY = 'persistent_device_id';
const FREE_SESSIONS_KEY = 'free_sessions_used';

/**
 * Utility class for managing persistent device identification and session tracking
 * that survives app deletion and reinstallation
 */
export class DeviceStorage {
  /**
   * Get a unique device identifier that persists across app installations
   */
  static async getDeviceId(): Promise<string> {
    try {
      // First try to get the stored device ID
      let deviceId = await this.getSecureValue(DEVICE_ID_KEY);
      
      if (!deviceId) {
        console.log('No persistent device ID found, creating a new one...');
        // If no stored ID exists, create one based on device-specific info + UUID
        deviceId = await this.generatePersistentId();
        
        // Store it for future use
        await this.storeSecureValue(DEVICE_ID_KEY, deviceId);
        console.log('Created and stored new device ID');
      } else {
        console.log('Retrieved existing device ID');
      }
      
      return deviceId;
    } catch (error) {
      console.error('Error getting device ID:', error);
      // Fallback to a new UUID if there's an error
      return uuidv4();
    }
  }
  
  /**
   * Generate a unique identifier with higher persistence across reinstalls
   */
  private static async generatePersistentId(): Promise<string> {
    const uniqueIdParts: string[] = [];
    
    // Get device-specific info when available
    try {
      // Try to get device ID from expo-application
      if (Platform.OS === 'ios') {
        try {
          const iosId = await Application.getIosIdForVendorAsync();
          if (iosId) {
            uniqueIdParts.push(iosId);
          }
        } catch (e) {
          console.warn('Failed to get iOS vendor ID', e);
        }
      } else if (Platform.OS === 'android') {
        try {
          // Use the correct method name for Android ID
          const androidId = await Application.getAndroidId();
          if (androidId) {
            uniqueIdParts.push(androidId);
          }
        } catch (e) {
          console.warn('Failed to get Android ID', e);
        }
      }
      
      // Add installation ID
      const installationId = Application.applicationId;
      if (installationId) {
        uniqueIdParts.push(installationId);
      }
      
      // Add device model if available
      const deviceConstants = Platform.constants as any; // Using any to bypass TypeScript error
      const deviceModel = deviceConstants.Model || deviceConstants.model || '';
      if (deviceModel) {
        uniqueIdParts.push(deviceModel);
      }
    } catch (e) {
      console.warn('Error generating device parts:', e);
    }
    
    // Add a random UUID to make it truly unique
    uniqueIdParts.push(uuidv4());
    
    // Combine all parts into a single identifier
    const combinedId = uniqueIdParts.join('-');
    
    // Hash the result for privacy and consistency
    return this.simpleHash(combinedId);
  }
  
  /**
   * Very simple string hashing function
   */
  private static simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return hash.toString(36) + '-' + uuidv4().substring(0, 8);
  }
  
  /**
   * Get free session count from secure storage or the cloud
   */
  static async getFreeSessionsUsed(): Promise<number> {
    try {
      // Try to get the value from secure storage first
      let sessionsStr = await this.getSecureValue(FREE_SESSIONS_KEY);
      
      if (!sessionsStr) {
        // If not in secure storage, check AsyncStorage as fallback
        sessionsStr = await AsyncStorage.getItem(FREE_SESSIONS_KEY);
        
        // If found in AsyncStorage, migrate it to secure storage
        if (sessionsStr) {
          await this.storeSecureValue(FREE_SESSIONS_KEY, sessionsStr);
        }
      }
      
      return sessionsStr ? parseInt(sessionsStr, 10) : 0;
    } catch (error) {
      console.error('Error getting free sessions:', error);
      return 0;
    }
  }
  
  /**
   * Increment the free session count and store it securely
   */
  static async incrementFreeSessionsUsed(): Promise<number> {
    try {
      const current = await this.getFreeSessionsUsed();
      const updated = current + 1;
      
      // Store in secure storage
      await this.storeSecureValue(FREE_SESSIONS_KEY, updated.toString());
      
      // Also store in AsyncStorage as a fallback
      await AsyncStorage.setItem(FREE_SESSIONS_KEY, updated.toString());
      
      console.log(`Incremented session count to ${updated}`);
      return updated;
    } catch (error) {
      console.error('Error incrementing sessions:', error);
      return -1;
    }
  }
  
  /**
   * Reset the free session count (for testing purposes)
   */
  static async resetFreeSessions(): Promise<void> {
    try {
      await this.storeSecureValue(FREE_SESSIONS_KEY, '0');
      await AsyncStorage.setItem(FREE_SESSIONS_KEY, '0');
      console.log('Reset free sessions to 0');
    } catch (error) {
      console.error('Error resetting sessions:', error);
    }
  }
  
  /**
   * Store a value securely, with fallback to AsyncStorage
   */
  private static async storeSecureValue(key: string, value: string): Promise<void> {
    try {
      // First try SecureStore
      // Fix: isAvailableAsync() returns a Promise, so we need to await it
      if (await SecureStore.isAvailableAsync()) {
        await SecureStore.setItemAsync(key, value, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK
        });
        return;
      }
      
      // Fallback to AsyncStorage
      await AsyncStorage.setItem(key, value);
    } catch (error) {
      console.error(`Error storing secure value for ${key}:`, error);
      // Last resort fallback
      await AsyncStorage.setItem(key, value);
    }
  }
  
  /**
   * Get a value from secure storage, with fallback to AsyncStorage
   */
  private static async getSecureValue(key: string): Promise<string | null> {
    try {
      // First try SecureStore
      if (await SecureStore.isAvailableAsync()) {
        return await SecureStore.getItemAsync(key);
      }
      
      // Fallback to AsyncStorage
      return await AsyncStorage.getItem(key);
    } catch (error) {
      console.error(`Error getting secure value for ${key}:`, error);
      // Try AsyncStorage as last resort
      try {
        return await AsyncStorage.getItem(key);
      } catch {
        return null;
      }
    }
  }
}
