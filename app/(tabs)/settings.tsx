import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
  Bell, 
  Moon, 
  Shield, 
  Trash2, 
  Download, 
  ChevronRight,
  Info,
  Settings as SettingsIcon,
  RefreshCcw
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceStorage } from '../../utils/deviceStorage';

interface SettingItem {
  id: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  type: 'toggle' | 'action' | 'info';
  value?: boolean;
  onPress?: () => void;
  onToggle?: (value: boolean) => void;
}

export default function SettingsScreen() {
  const [settings, setSettings] = useState({
    notifications: true,
    darkMode: true,
    autoBackup: false,
    sensitiveMode: true,
  });

  const handleToggle = (key: keyof typeof settings) => {
    setSettings(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const clearAllData = () => {
    Alert.alert(
      'Clear All Data',
      'This will permanently delete all your recordings and settings. This action cannot be undone.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: async () => {
            try {
              await AsyncStorage.clear();
              Alert.alert('Success', 'All data has been cleared.');
            } catch (error) {
              console.error('Error clearing data:', error);
              Alert.alert('Error', 'Failed to clear data. Please try again.');
            }
          },
        },
      ]
    );
  };

  const resetFreeSessions = async () => {
    Alert.alert(
      'Reset Free Sessions',
      'This will reset your free session count to zero. Use this for testing the paywall. Are you sure?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Reset Sessions',
          style: 'destructive',
          onPress: async () => {
            try {
              await DeviceStorage.resetFreeSessions();
              console.log('Free sessions reset successfully');
              Alert.alert('Success', 'Free sessions have been reset to 0. You can now test the paywall again.');
            } catch (error) {
              console.error('Error resetting free sessions:', error);
              Alert.alert('Error', 'Failed to reset sessions. Please try again.');
            }
          },
        },
      ]
    );
  };

  const exportData = () => {
    Alert.alert(
      'Export Data',
      'Export functionality is coming soon! This will allow you to backup your recordings to cloud storage.',
      [{ text: 'OK' }]
    );
  };

  const showPrivacyInfo = () => {
    Alert.alert(
      'Privacy & Security',
      'All your recordings are stored locally on your device. We do not collect, transmit, or store any of your personal data or recordings on external servers.',
      [{ text: 'OK' }]
    );
  };

  const showAbout = () => {
    Alert.alert(
      'About SnoreTracker',
      'Version 1.0.0\n\nA simple and elegant app to track your sleep patterns and analyse snoring. Built with privacy and simplicity in mind.',
      [{ text: 'OK' }]
    );
  };

  const settingsData: SettingItem[] = [
    {
      id: 'notifications',
      title: 'Notifications',
      subtitle: 'Get reminders to start recording',
      icon: <Bell size={22} color="#3b82f6" />,
      type: 'toggle',
      value: settings.notifications,
      onToggle: () => handleToggle('notifications'),
    },
    {
      id: 'sensitive',
      title: 'Sensitive Recording',
      subtitle: 'Higher sensitivity for quiet snoring',
      icon: <Moon size={22} color="#8b5cf6" />,
      type: 'toggle',
      value: settings.sensitiveMode,
      onToggle: () => handleToggle('sensitiveMode'),
    },
    {
      id: 'backup',
      title: 'Auto Backup',
      subtitle: 'Automatically backup recordings',
      icon: <Download size={22} color="#10b981" />,
      type: 'toggle',
      value: settings.autoBackup,
      onToggle: () => handleToggle('autoBackup'),
    },
    {
      id: 'export',
      title: 'Export Data',
      subtitle: 'Backup your recordings',
      icon: <Download size={22} color="#64748b" />,
      type: 'action',
      onPress: exportData,
    },
    {
      id: 'privacy',
      title: 'Privacy & Security',
      subtitle: 'Learn about data handling',
      icon: <Shield size={22} color="#64748b" />,
      type: 'action',
      onPress: showPrivacyInfo,
    },
    {
      id: 'reset-sessions',
      title: 'Reset Free Sessions',
      subtitle: 'Reset your free session count to zero',
      icon: <RefreshCcw size={22} color="#3b82f6" />,
      type: 'action',
      onPress: resetFreeSessions,
    },
    {
      id: 'clear',
      title: 'Clear All Data',
      subtitle: 'Delete all recordings permanently',
      icon: <Trash2 size={22} color="#ef4444" />,
      type: 'action',
      onPress: clearAllData,
    },
    {
      id: 'about',
      title: 'About',
      subtitle: 'App version and info',
      icon: <Info size={22} color="#64748b" />,
      type: 'action',
      onPress: showAbout,
    },
  ];

  return (
    <LinearGradient
      colors={['#0f172a', '#1e293b', '#334155']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.subtitle}>Customize your experience</Text>
        </View>

        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          {/* App Settings Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>App Settings</Text>
            {settingsData.slice(0, 3).map((item) => (
              <View key={item.id} style={styles.settingItem}>
                <View style={styles.settingLeft}>
                  <View style={styles.iconContainer}>
                    {item.icon}
                  </View>
                  <View style={styles.settingInfo}>
                    <Text style={styles.settingTitle}>{item.title}</Text>
                    {item.subtitle && (
                      <Text style={styles.settingSubtitle}>{item.subtitle}</Text>
                    )}
                  </View>
                </View>
                <View style={styles.settingRight}>
                  {item.type === 'toggle' && (
                    <Switch
                      value={item.value}
                      onValueChange={item.onToggle}
                      trackColor={{ false: '#334155', true: '#3b82f6' }}
                      thumbColor="#ffffff"
                    />
                  )}
                </View>
              </View>
            ))}
          </View>

          {/* Data & Privacy Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data & Privacy</Text>
            {settingsData.slice(3, 6).map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.settingItem}
                onPress={item.onPress}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <View style={styles.iconContainer}>
                    {item.icon}
                  </View>
                  <View style={styles.settingInfo}>
                    <Text style={styles.settingTitle}>{item.title}</Text>
                    {item.subtitle && (
                      <Text style={styles.settingSubtitle}>{item.subtitle}</Text>
                    )}
                  </View>
                </View>
                <View style={styles.settingRight}>
                  <ChevronRight size={20} color="#64748b" />
                </View>
              </TouchableOpacity>
            ))}
          </View>

          {/* About Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About</Text>
            {settingsData.slice(6).map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.settingItem}
                onPress={item.onPress}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <View style={styles.iconContainer}>
                    {item.icon}
                  </View>
                  <View style={styles.settingInfo}>
                    <Text style={styles.settingTitle}>{item.title}</Text>
                    {item.subtitle && (
                      <Text style={styles.settingSubtitle}>{item.subtitle}</Text>
                    )}
                  </View>
                </View>
                <View style={styles.settingRight}>
                  <ChevronRight size={20} color="#64748b" />
                </View>
              </TouchableOpacity>
            ))}
          </View>

          {/* Privacy Notice */}
          <View style={styles.privacyNotice}>
            <Text style={styles.privacyTitle}>🔒 Your Privacy Matters</Text>
            <Text style={styles.privacyText}>
              All recordings are stored locally on your device. We never upload or share your data with third parties.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    alignItems: 'center',
  },
  title: {
    fontSize: 32,
    fontFamily: 'Inter-Bold',
    color: '#ffffff',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#ffffff',
    marginBottom: 16,
    marginLeft: 4,
  },
  settingItem: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#334155',
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  settingInfo: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontFamily: 'Inter-Medium',
    color: '#ffffff',
    marginBottom: 2,
  },
  settingSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
  },
  settingRight: {
    marginLeft: 12,
  },
  privacyNotice: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#3b82f6',
    marginTop: 20,
  },
  privacyTitle: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#3b82f6',
    marginBottom: 8,
  },
  privacyText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
    lineHeight: 20,
  },
});