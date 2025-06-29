import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { BlurView } from 'expo-blur';
import { LockOpen } from 'lucide-react-native';

interface PaywallOverlayProps {
  onSubscribe: () => void;
  onRestorePurchases?: () => void;
  isLoading: boolean;
}

const PaywallOverlay: React.FC<PaywallOverlayProps> = ({ onSubscribe, onRestorePurchases, isLoading }) => {
  return (
    <BlurView intensity={60} style={styles.blurContainer}>
      <View style={styles.contentContainer}>
        <LockOpen color="#fff" size={56} style={styles.icon} />
        <Text style={styles.title}>Premium Feature</Text>
        <Text style={styles.description}>
          You've used all your free recordings. Subscribe now to unlock unlimited access to your sleep recordings and detailed snoring analysis.
        </Text>
        <View style={styles.featuresContainer}>
          <Text style={styles.featureItem}>• Unlimited recordings</Text>
          <Text style={styles.featureItem}>• Detailed snoring analysis</Text>
          <Text style={styles.featureItem}>• Advanced sleep metrics</Text>
          <Text style={styles.featureItem}>• Long-term tracking</Text>
        </View>
        <TouchableOpacity 
          style={styles.subscribeButton} 
          onPress={onSubscribe}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Subscribe</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.restoreButton} 
          onPress={onRestorePurchases}
          disabled={isLoading}
        >
          <Text style={styles.restoreButtonText}>Restore Purchases</Text>
        </TouchableOpacity>
        
        <Text style={styles.policyText}>
          Subscription will automatically renew unless canceled. You can manage your subscriptions in your App Store settings.
        </Text>
      </View>
    </BlurView>
  );
};

const styles = StyleSheet.create({
  blurContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  contentContainer: {
    backgroundColor: 'rgba(43, 58, 104, 0.9)',
    borderRadius: 16,
    padding: 24,
    width: '85%',
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  icon: {
    marginBottom: 16,
  },
  title: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  description: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
  },
  featuresContainer: {
    alignSelf: 'stretch',
    marginBottom: 20,
  },
  featureItem: {
    color: '#fff',
    fontSize: 16,
    marginVertical: 4,
  },
  subscribeButton: {
    backgroundColor: '#3b82f6',
    paddingVertical: 14,
    paddingHorizontal: 36,
    borderRadius: 12,
    marginBottom: 16,
    width: '100%',
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  restoreButton: {
    marginTop: 8,
    marginBottom: 16,
  },
  restoreButtonText: {
    color: '#3b82f6',
    fontSize: 16,
    textAlign: 'center',
    fontWeight: '600',
  },
  policyText: {
    color: '#ddd',
    fontSize: 12,
    textAlign: 'center',
  },
});

export default PaywallOverlay;
