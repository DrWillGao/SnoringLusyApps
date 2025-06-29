import { Platform } from 'react-native';
import * as IAP from 'react-native-iap';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceStorage } from './deviceStorage';

// Constants for IAP
export const SUBSCRIPTION_ID = Platform.select({
  ios: 'com.sleeptracker.premium.monthly',
  android: 'com.sleeptracker.premium.monthly',
  default: 'com.sleeptracker.premium.monthly'
});

export const IAP_KEYS = {
  IS_SUBSCRIBED: 'isSubscribed',
  FREE_SESSIONS_USED: 'freeSessionsUsed',
  MAX_FREE_SESSIONS: 3, // User can have 3 free sessions
};

// This is the main class for handling in-app purchases
export class IAPManager {
  private static isConnected: boolean = false;

  // Initialize the connection to app stores
  static async connectToStore(): Promise<boolean> {
    try {
      console.log('Connecting to IAP services...');
      if (!this.isConnected) {
        await IAP.initConnection();
        this.isConnected = true;
        console.log('Successfully connected to IAP services');
      }
      return true;
    } catch (error) {
      console.error('Error connecting to IAP services:', error);
      return false;
    }
  }

  // Clean up connection when app is closed
  static async disconnectFromStore(): Promise<void> {
    try {
      if (this.isConnected) {
        console.log('Ending IAP connection');
        await IAP.endConnection();
        this.isConnected = false;
      }
    } catch (error) {
      console.error('Error ending IAP connection:', error);
    }
  }

  // Get available subscriptions from the store
  static async getSubscriptions(): Promise<IAP.Subscription[]> {
    try {
      console.log('Fetching available subscriptions...');
      const subscriptions = await IAP.getSubscriptions({ skus: [SUBSCRIPTION_ID] });
      console.log(`Found ${subscriptions.length} subscriptions:`, subscriptions);
      return subscriptions;
    } catch (error) {
      console.error('Error fetching subscriptions:', error);
      return [];
    }
  }

  // Start the subscription purchase flow
  static async purchaseSubscription(): Promise<boolean> {
    try {
      console.log('Starting subscription purchase for:', SUBSCRIPTION_ID);
      const result = await IAP.requestSubscription({
        sku: SUBSCRIPTION_ID,
        andDangerouslyFinishTransactionAutomaticallyIOS: false
      });
      console.log('Purchase successful:', result);
      
      // If successful, store that user is subscribed
      await AsyncStorage.setItem(IAP_KEYS.IS_SUBSCRIBED, 'true');
      return true;
    } catch (error: unknown) {
      // Type guard for error object with message property
      if (error && typeof error === 'object' && 'message' in error && 
          typeof error.message === 'string' && error.message !== 'Purchase cancelled') {
        console.error('Error purchasing subscription:', error);
      } else {
        console.log('Purchase was cancelled by user');
      }
      return false;
    }
  }

  // Restore previous purchases
  static async restorePurchases(): Promise<boolean> {
    try {
      console.log('Attempting to restore purchases...');
      const purchases = await IAP.getPurchaseHistory();
      console.log('Purchase history:', purchases);
      
      // Check if any of our subscriptions are in the purchase history and still valid
      const validSubscription = purchases.some(purchase => {
        // Check if this is our subscription product
        if (purchase.productId === SUBSCRIPTION_ID) {
          console.log('Found our subscription product in purchase history');
          
          // For iOS subscriptions with expiration dates
          const expirationDateString = purchase.transactionDate ? purchase.transactionDate : '';
          if (expirationDateString) {
            try {
              // Check if the expiry date is in the future
              const expiryDate = new Date(expirationDateString);
              // Add 1 month to transaction date as a simple subscription period
              expiryDate.setMonth(expiryDate.getMonth() + 1);
              const isValid = expiryDate > new Date();
              console.log(`Subscription expiry date: ${expiryDate}, is valid: ${isValid}`);
              return isValid;
            } catch (parseErr) {
              console.error('Error parsing subscription date:', parseErr);
              return false;
            }
          } else {
            // If no expiration info, assume it's valid (will need to be verified with receipt validation in production)
            console.log('No expiration info for subscription, assuming valid');
            return true;
          }
        }
        return false;
      });
      
      if (validSubscription) {
        await AsyncStorage.setItem(IAP_KEYS.IS_SUBSCRIBED, 'true');
        console.log('Valid subscription found and restored');
        return true;
      }
      
      console.log('No valid subscription found to restore');
      return false;
    } catch (error) {
      console.error('Error restoring purchases:', error);
      return false;
    }
  }
}

// Helper functions to manage free session tracking
export const SessionManager = {
  // Check if user has used all free sessions
  async hasUsedAllFreeSessions(): Promise<boolean> {
    try {
      const isSubscribed = await this.isUserSubscribed();
      if (isSubscribed) return false; // Subscribed users always have access
      
      const sessionsUsed = await this.getSessionsUsed();
      return sessionsUsed >= IAP_KEYS.MAX_FREE_SESSIONS;
    } catch (error) {
      console.error('Error checking free sessions:', error);
      return false; // Default to allowing access on error
    }
  },
  
  // Get the number of sessions used from persistent storage
  async getSessionsUsed(): Promise<number> {
    try {
      // Use the DeviceStorage to get the persistent session count
      const sessionsUsed = await DeviceStorage.getFreeSessionsUsed();
      console.log(`Retrieved sessions used: ${sessionsUsed}`);
      return sessionsUsed;
    } catch (error) {
      console.error('Error getting sessions used:', error);
      return 0;
    }
  },
  
  // Increment the session count in persistent storage
  async incrementSessionCount(): Promise<void> {
    try {
      // Use DeviceStorage to increment and store the count persistently
      const newCount = await DeviceStorage.incrementFreeSessionsUsed();
      console.log(`Incremented session count to: ${newCount}`);
    } catch (error) {
      console.error('Error incrementing session count:', error);
    }
  },
  
  // For debugging/testing - reset the session count
  async resetSessionCount(): Promise<void> {
    try {
      await DeviceStorage.resetFreeSessions();
      console.log('Session count reset to 0');
    } catch (error) {
      console.error('Error resetting session count:', error);
    }
  },
  
  // Check if user is subscribed
  async isUserSubscribed(): Promise<boolean> {
    try {
      const isSubscribed = await AsyncStorage.getItem(IAP_KEYS.IS_SUBSCRIBED);
      return isSubscribed === 'true';
    } catch (error) {
      console.error('Error checking subscription status:', error);
      return false;
    }
  }
};
