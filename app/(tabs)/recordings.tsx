import React, { useState, useEffect, useRef } from 'react';
import Animated, { useSharedValue, withTiming, withRepeat, withSequence, useAnimatedStyle } from 'react-native-reanimated';
import { EventRegister } from 'react-native-event-listeners';
import { 
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Alert,
  Dimensions,
  RefreshControl,
  ActivityIndicator,
  Pressable,
  FlatList
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Audio, InterruptionModeIOS, InterruptionModeAndroid } from 'expo-av';
import { Play, Pause, Trash2, Clock, Calendar, Timer, Bed, Volume2 } from 'lucide-react-native';
import WaveformVisualizer from '../../components/WaveformVisualizer';
import { useRouter, useFocusEffect, useLocalSearchParams } from 'expo-router';
import PaywallOverlay from '../../components/PaywallOverlay';
import { IAPManager, SessionManager, IAP_KEYS } from '../../utils/iapUtils';
import { DeviceStorage } from '../../utils/deviceStorage';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { audioAnalysisService } from '../../services/audio/audioAnalysisService';

interface Recording {
  id: string;
  uri: string;
  duration: number;
  date: string;
  title: string;
  // Added sleep analysis data
  startTime?: string;
  endTime?: string;
  timeInBed?: number; // in minutes
  snoringTime?: number; // in minutes
  snoringPercentage?: number; // percentage of time snoring
  // Added snoring severity breakdown
  snoringMild?: number; // minutes of mild snoring
  snoringModerate?: number; // minutes of moderate snoring
  snoringSevere?: number; // minutes of severe snoring
}

// Helper function to format time in local timezone with proper 12-hour format
const formatTimeToLocal = (timeString: string): string => {
  if (!timeString) return '--:--';
  try {
    const date = new Date(timeString);
    // Explicitly use 12-hour format with AM/PM
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',  // Use 'numeric' for 1-12 format
      minute: '2-digit',
      hour12: true      // Ensure 12-hour format with AM/PM
    });
  } catch (e) {
    console.error('Error formatting time:', e);
    return '--:--';
  }
}

export default function RecordingsScreen() {
  // Function to animate dots in sequence - improved for reliability
  const startDotAnimation = () => {
    console.log('Starting dot animation sequence');
    // Reset all animations first to ensure they run properly
    for (let i = 0; i < 4; i++) {
      dotAnimations[i].value = 0.3;
    }
    
    // Simple but effective animation pattern for each dot
    const animateDot = (index: number) => {
      console.log(`Animating dot ${index}`);
      dotAnimations[index].value = withRepeat(
        withSequence(
          withTiming(1, { duration: 300 }),
          withTiming(0.3, { duration: 300 })
        ),
        -1, // Repeat indefinitely
        false, // Don't reverse
        () => console.log(`Animation loop for dot ${index}`) 
      );
    };
    
    // Start animations with slight delays
    animateDot(0);
    setTimeout(() => animateDot(1), 200);
    setTimeout(() => animateDot(2), 400);
    setTimeout(() => animateDot(3), 600);
  };
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [allRecordings, setAllRecordings] = useState<Recording[]>([]); // Store all recordings
  const [currentSound, setCurrentSound] = useState<Audio.Sound>();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [currentSession, setCurrentSession] = useState<string | null>(null); // Current session ID
  const [sessionIndex, setSessionIndex] = useState<number>(0); // Index for session navigation
  const [uniqueSessions, setUniqueSessions] = useState<string[]>([]);
  const [showPaywall, setShowPaywall] = useState<boolean>(false);
  const [purchaseLoading, setPurchaseLoading] = useState<boolean>(false);
  const [sessionCountUpdated, setSessionCountUpdated] = useState<boolean>(false); // Track if session count was updated
  const [deviceId, setDeviceId] = useState<string>('Loading...');
  const [sessionCount, setSessionCount] = useState<number>(0);
  const [newRecordingId, setNewRecordingId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  
  // Animated values for loading dots with default values
  const dotAnimations = [
    useSharedValue(0.3),
    useSharedValue(0.3),
    useSharedValue(0.3),
    useSharedValue(0.3),
  ];
  const router = useRouter();
  const params = useLocalSearchParams();

  // Initialize IAP connection when the app starts
  useEffect(() => {
    const initializeIAP = async () => {
      try {
        await IAPManager.connectToStore();
        console.log('IAP connection established');
      } catch (error) {
        console.error('Failed to initialize IAP:', error);
      }
    };
    
    initializeIAP();
    
    // Cleanup when component unmounts
    return () => {
      IAPManager.disconnectFromStore();
      if (currentSound) {
        currentSound.unloadAsync();
      }
    };
  }, []);
  
  // Function to check subscription status and session count
  const checkSubscriptionStatus = async () => {
    try {
      // Get device ID for anti-bypass tracking
      const id = await DeviceStorage.getDeviceId();
      setDeviceId(id.substring(0, 8) + '...'); // Only display part of it for privacy
      
      // Check if user is subscribed
      const isSubscribed = await SessionManager.isUserSubscribed();
      console.log('User subscription status:', isSubscribed);
      
      // Get session count from persistent storage
      const sessionsUsed = await DeviceStorage.getFreeSessionsUsed();
      setSessionCount(sessionsUsed);
      console.log(`Sessions used: ${sessionsUsed}/${IAP_KEYS.MAX_FREE_SESSIONS} | Device ID: ${id.substring(0, 8)}...`);
      
      // If subscribed, don't show paywall
      if (isSubscribed) {
        setShowPaywall(false);
        return;
      }
      
      // Show paywall if all free sessions have been used
      setShowPaywall(sessionsUsed >= IAP_KEYS.MAX_FREE_SESSIONS);
    } catch (error) {
      console.error('Error checking subscription status:', error);
    }
  };

  useEffect(() => {
    checkSubscriptionStatus();
  }, [recordings]);

  // Initial load
  useEffect(() => {
    loadRecordings();
    
    // Setup event listener for new recordings
    console.log('Setting up event listener for recordingsUpdated events');
    const eventListener = EventRegister.addEventListener('recordingsUpdated', (recordingId: string) => {
      console.log('Event received: recordingsUpdated with ID:', recordingId);
      setNewRecordingId(recordingId);
      loadRecordings();
    }) as string;
    
    // Clean up event listener
    return () => {
      EventRegister.removeEventListener(eventListener);
      console.log('Removed recordingsUpdated event listener');
    };
  }, []);

  // Check for analyzing state as soon as component mounts
  useEffect(() => {
    const checkAnalyzingState = async () => {
      try {
        const isAnalyzing = await AsyncStorage.getItem('isAnalyzing');
        if (isAnalyzing === 'true') {
          console.log('Found isAnalyzing flag on component mount - showing loading screen immediately');
          setAnalyzing(true);
          // Force a short delay before starting animation to ensure UI is ready
          setTimeout(() => {
            console.log('Starting dot animation after short delay');
            startDotAnimation();
          }, 100);
        }
      } catch (error) {
        console.error('Error checking analyzing state:', error);
      }
    };
    
    checkAnalyzingState();
  }, []);
  
  // Watch for changes to the analyzing state
  useEffect(() => {
    if (analyzing) {
      console.log('Analyzing state is now true - starting animation');
      // Start animation with small delay to ensure UI is ready
      setTimeout(() => startDotAnimation(), 100);
    }
  }, [analyzing]);

  // Automatically refresh when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      console.log('Recordings screen in focus - automatically refreshing data');
      
      // Get any parameters passed to this screen using useLocalSearchParams hook
      const recordingIdParam = params.newRecordingId;
      if (recordingIdParam) {
        console.log('Received newRecordingId parameter:', recordingIdParam);
        setNewRecordingId(typeof recordingIdParam === 'string' ? recordingIdParam : null);
        
        // Show analyzing message when we have a new recording ID parameter
        setAnalyzing(true);
        console.log('Starting analysis for new recording...');
        
        // Start the animation for the loading dots
        startDotAnimation();
      }
      
      loadRecordings();
      return () => {};
    }, [])
  );

  // Function to analyze recordings for snoring
  const analyzeRecordingsForSnoring = async (recordingsToAnalyze: Recording[]): Promise<Recording[]> => {
    try {
      console.log('Starting snoring analysis for recordings...');
      
      // Only analyze recordings that don't already have snoring data
      const recordingsNeedingAnalysis = recordingsToAnalyze.filter(
        rec => rec.snoringPercentage === undefined || rec.snoringMild === undefined
      );
      
      if (recordingsNeedingAnalysis.length === 0) {
        console.log('No recordings need snoring analysis');
        return recordingsToAnalyze;
      }
      
      console.log(`Analyzing ${recordingsNeedingAnalysis.length} recordings for snoring...`);
      
      // Use our audio analysis service to analyze the recordings
      const analyzedRecordings = await audioAnalysisService.analyzeBatchForSnoring(recordingsNeedingAnalysis);
      
      // Merge analyzed recordings with the original list
      const updatedRecordings = [...recordingsToAnalyze];
      analyzedRecordings.forEach(analyzedRec => {
        const index = updatedRecordings.findIndex(r => r.id === analyzedRec.id);
        if (index !== -1) {
          updatedRecordings[index] = analyzedRec;
        }
      });
      
      // Save updated recordings back to storage
      await AsyncStorage.setItem('recordings', JSON.stringify(updatedRecordings));
      console.log('Saved analyzed recordings to storage');
      
      return updatedRecordings;
    } catch (error) {
      console.error('Error analyzing recordings for snoring:', error);
      return recordingsToAnalyze; // Return original recordings if analysis fails
    }
  };

  const loadRecordings = async () => {
    try {
      setRefreshing(true);
      console.log('Loading recordings from storage...');
      const recordingsData = await AsyncStorage.getItem('recordings');
      const parsedRecordings = recordingsData ? JSON.parse(recordingsData) : [];
      
      console.log(`Found ${parsedRecordings.length} recordings in storage`);
      
      if (recordingsData) {
        try {
          const parsedRecordings = JSON.parse(recordingsData);
          
          // Type assertion to ensure parsedRecordings is treated as Recording[]  
          const typedRecordings = parsedRecordings as Recording[];
          
          // Debug recording data to help diagnose issues
          console.log(`Total recordings loaded: ${typedRecordings.length}`);
          typedRecordings.forEach((rec: Recording, i: number) => {
            console.log(`Recording ${i}: ID=${rec.id}`);
            console.log(`  date: ${rec.date}`);
            console.log(`  uri: ${rec.uri}`);
            console.log(`  startTime: ${rec.startTime || 'MISSING'}`);
            console.log(`  formatted startTime: ${rec.startTime ? formatTimeToLocal(rec.startTime) : 'N/A'}`);
          });
          
          // Analyze all recordings for snoring
          const analyzedRecordings = await analyzeRecordingsForSnoring(typedRecordings);
          
          // Calculate the duration of each session
          const sessionDurations = new Map<string, number>();
          analyzedRecordings.forEach((rec: Recording) => {
            if (!sessionDurations.has(rec.date)) {
              // Initialize with the duration of this recording
              sessionDurations.set(rec.date, rec.timeInBed || 0);
            }
          });
          console.log('Session durations:', Object.fromEntries(sessionDurations));
          
          setAllRecordings(analyzedRecordings);
          
          // Group recordings by date (session)
          const uniqueDates = [...new Set(analyzedRecordings.map((rec: Recording) => rec.date))].sort().reverse() as string[];
          setUniqueSessions(uniqueDates);
          
          // Set current session to most recent date
          if (uniqueDates.length > 0) {
            const mostRecent = uniqueDates[0];
            setCurrentSession(mostRecent);
            
            // Filter recordings for selected session
            const sessionRecordings = analyzedRecordings.filter(
              (recording: Recording) => recording.date === mostRecent
            );
            
            // Calculate how many highlights to show based on session duration
            // Short sessions show fewer highlights, longer sessions show more
            const sessionDuration = sessionDurations.get(mostRecent) || 0;
            const maxHighlightsToShow = Math.max(2, Math.min(10, Math.ceil(sessionDuration / 60))); // 1 per hour, min 2, max 10
            
            console.log(`Session ${mostRecent} duration: ${sessionDuration} minutes, showing up to ${maxHighlightsToShow} highlights`);
            
            // Limit the number of highlights shown for this session
            const limitedSessionRecordings = sessionRecordings.slice(0, maxHighlightsToShow);
            setRecordings(limitedSessionRecordings);
            setSessionIndex(0); // Reset to first (most recent) session
          }
        } catch (parseError) {
          console.error('Error parsing recordings JSON:', parseError);
        }
      }
    } catch (error) {
      console.error('Error loading recordings:', error);
    } finally {
      setRefreshing(false);
      // Hide analyzing message once loading is complete
      setAnalyzing(false);
      
      // Clear the analyzing flag in AsyncStorage
      try {
        await AsyncStorage.removeItem('isAnalyzing');
        console.log('Cleared isAnalyzing flag');
      } catch (clearError) {
        console.error('Error clearing isAnalyzing flag:', clearError);
      }
    }
  };

  const handleSubscribe = async () => {
    try {
      setPurchaseLoading(true);
      console.log('Starting subscription purchase process');
      
      // Initialize IAP if not already connected
      await IAPManager.connectToStore();
      
      // Attempt to purchase subscription
      const success = await IAPManager.purchaseSubscription();
      
      if (success) {
        console.log('Purchase successful, removing paywall');
        setShowPaywall(false);
        // Refresh UI
        await loadRecordings();
      } else {
        console.log('Purchase not completed');
      }
    } catch (error) {
      console.error('Error in handleSubscribe:', error);
      Alert.alert('Error', 'An unexpected error occurred. Please try again.');
    } finally {
      setPurchaseLoading(false);
    }
  };

  const handleRestorePurchases = async () => {
    try {
      setPurchaseLoading(true);
      
      // Make sure IAP is connected
      const connected = await IAPManager.connectToStore();
      if (!connected) {
        Alert.alert('Error', 'Could not connect to the store. Please try again.');
        setPurchaseLoading(false);
        return;
      }
      
      // Try to restore previous purchases
      const restored = await IAPManager.restorePurchases();
      
      if (restored) {
        setShowPaywall(false); // Hide paywall if restored successfully
        
        // Update session count display
        const updatedSessions = await DeviceStorage.getFreeSessionsUsed();
        setSessionCount(updatedSessions);
        
        Alert.alert('Success', 'Your subscription has been restored successfully!');
      } else {
        Alert.alert('No Subscription Found', 'We could not find any active subscription to restore.');
      }
    } catch (error) {
      console.error('Error in handleRestorePurchases:', error);
      Alert.alert('Error', 'An error occurred while restoring your purchases. Please try again.');
    } finally {
      setPurchaseLoading(false);
    }
  };

  // Format session date nicely (e.g., "Monday, June 22, 2025")
  const formatSessionDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString(undefined, { 
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch (e) {
      console.error('Error formatting session date:', e);
      return dateString;
    }
  };
  
  // Navigate to the previous (older) session
  const navigateToPreviousSession = () => {
    if (sessionIndex < uniqueSessions.length - 1) {
      const newIndex = sessionIndex + 1;
      setSessionIndex(newIndex);
      const targetSession = uniqueSessions[newIndex];
      setCurrentSession(targetSession);
      
      // Get all recordings for this session
      const sessionRecordings = allRecordings.filter(
        (recording: Recording) => recording.date === targetSession
      );
      
      // Calculate session duration
      const sessionDuration = sessionRecordings[0]?.timeInBed || 0;
      
      // Calculate how many highlights to show based on session duration
      // Show approximately 1 highlight per hour of sleep, minimum 2, maximum 10
      const maxHighlightsToShow = Math.max(2, Math.min(10, Math.ceil(sessionDuration / 60)));
      
      console.log(`Session ${targetSession} duration: ${sessionDuration} minutes, showing up to ${maxHighlightsToShow} highlights`);
      
      // Limit the number of highlights shown
      const limitedSessionRecordings = sessionRecordings.slice(0, maxHighlightsToShow);
      setRecordings(limitedSessionRecordings);
      console.log(`Navigated to session ${formatSessionDate(targetSession)}`);
    }
  };
  
  // Navigate to the next (newer) session
  const navigateToNextSession = () => {
    if (sessionIndex > 0) {
      const newIndex = sessionIndex - 1;
      setSessionIndex(newIndex);
      const targetSession = uniqueSessions[newIndex];
      setCurrentSession(targetSession);
      
      // Get all recordings for this session
      const sessionRecordings = allRecordings.filter(
        (recording: Recording) => recording.date === targetSession
      );
      
      // Calculate session duration
      const sessionDuration = sessionRecordings[0]?.timeInBed || 0;
      
      // Calculate how many highlights to show based on session duration
      // Show approximately 1 highlight per hour of sleep, minimum 2, maximum 10
      const maxHighlightsToShow = Math.max(2, Math.min(10, Math.ceil(sessionDuration / 60)));
      
      console.log(`Session ${targetSession} duration: ${sessionDuration} minutes, showing up to ${maxHighlightsToShow} highlights`);
      
      // Limit the number of highlights shown
      const limitedSessionRecordings = sessionRecordings.slice(0, maxHighlightsToShow);
      setRecordings(limitedSessionRecordings);
      console.log(`Navigated to session ${formatSessionDate(targetSession)}`);
    }
  };
  
  const onRefresh = async () => {
    setRefreshing(true);
    await loadRecordings();
    setRefreshing(false);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatTime12Hour = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const playRecording = async (recording: Recording) => {
    try {
      // Debug the time values in this recording to track down the 1:00 AM issue
      console.log('=========== PLAYING RECORDING DETAILS ===========');
      console.log('Recording ID:', recording.id);
      console.log('Date value:', recording.date);
      console.log('StartTime ISO:', recording.startTime || 'MISSING');
      if (recording.startTime) {
        const startDate = new Date(recording.startTime);
        console.log('StartTime parsed:', startDate.toLocaleTimeString());
        console.log('StartTime formatted:', formatTimeToLocal(recording.startTime));
      }
      console.log('==============================================');

      if (currentSound) {
        await currentSound.unloadAsync();
        setCurrentSound(undefined);
      }

      if (playingId === recording.id) {
        setPlayingId(null);
        return;
      }

      // Configure audio to play through speaker at maximum volume
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
        staysActiveInBackground: true,
        // Use proper enum values for interruption modes
        interruptionModeIOS: InterruptionModeIOS.DoNotMix,
        interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: false, // Use speaker, not earpiece
      });
      
      console.log('Audio mode set to speaker with maximum volume');
      
      // Create sound with higher volume
      const { sound } = await Audio.Sound.createAsync(
        { uri: recording.uri },
        { 
          shouldPlay: true,
          volume: 1.0, // Maximum volume
          rate: 1.0,
          isMuted: false,
          isLooping: false,
        }
      );
      
      // Set an additional volume boost
      await sound.setVolumeAsync(1.0); // Ensure maximum volume
      
      console.log('Playing audio through speaker at maximum volume');
      setCurrentSound(sound);
      setPlayingId(recording.id);

      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          setPlayingId(null);
          setCurrentSound(undefined);
        }
      });
    } catch (error) {
      console.error('Failed to play recording', error);
      Alert.alert('Error', 'Failed to play recording.');
    }
  };

  const deleteRecording = async (recordingId: string) => {
    Alert.alert(
      'Delete Recording',
      'Are you sure you want to delete this recording? This action cannot be undone.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const updatedRecordings = recordings.filter(r => r.id !== recordingId);
              setRecordings(updatedRecordings);
              await AsyncStorage.setItem('recordings', JSON.stringify(updatedRecordings));
              
              if (playingId === recordingId && currentSound) {
                await currentSound.unloadAsync();
                setCurrentSound(undefined);
                setPlayingId(null);
              }
            } catch (error) {
              console.error('Failed to delete recording', error);
              Alert.alert('Error', 'Failed to delete recording.');
            }
          },
        },
      ]
    );
  };

  const handleResetSessions = async () => {
    try {
      await DeviceStorage.resetFreeSessions();
      const updatedSessions = await DeviceStorage.getFreeSessionsUsed();
      setSessionCount(updatedSessions);
      await checkSubscriptionStatus(); // Re-check subscription status
      Alert.alert('Reset Complete', 'Free sessions have been reset to 0 for testing.');
    } catch (error) {
      console.error('Error resetting sessions:', error);
      Alert.alert('Error', 'Failed to reset sessions.');
    }
  };

  return (
    <LinearGradient
      colors={['#0f172a', '#1e293b', '#334155']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Paywall overlay when user has used all free sessions */}
        {showPaywall && (
          <PaywallOverlay 
            onSubscribe={handleSubscribe}
            onRestorePurchases={handleRestorePurchases} 
            isLoading={purchaseLoading} 
          />
        )}
        
        {analyzing ? (
          <View style={styles.analyzingContainer}>
            <ActivityIndicator size="large" color="#4285F4" />
            <Text style={styles.analyzingText}>analysing sleep session</Text>
            
            {/* Progress dots animation */}
            <View style={styles.progressDotsContainer}>
              {[0, 1, 2, 3].map((i) => (
                <Animated.View 
                  key={i}
                  style={[styles.progressDot, 
                    { opacity: dotAnimations[i].value }]}
                />
              ))}
            </View>
            
            <Text style={styles.analyzingInfoText}>
              Detecting snoring patterns and sleep quality...
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.header}>
              <Text style={styles.title}>Sleep Summary</Text>
              
              {/* Debug information - sessions used & device ID */}
          <View style={styles.debugContainer}>
            <Text style={styles.debugText}>
              Sessions: {sessionCount}/{IAP_KEYS.MAX_FREE_SESSIONS} | ID: {deviceId}
            </Text>
            <TouchableOpacity 
              onPress={handleResetSessions}
              style={styles.resetButton}>
              <Text style={styles.resetButtonText}>Reset</Text>
            </TouchableOpacity>
          </View>
            </View>

            <View style={styles.sessionNavigation}>
          <TouchableOpacity 
            style={styles.navigationButton}
            onPress={navigateToPreviousSession}
            disabled={sessionIndex >= uniqueSessions.length - 1}
          >
            <Text style={[styles.navigationButtonText, sessionIndex >= uniqueSessions.length - 1 && styles.disabledText]}>←</Text>
          </TouchableOpacity>
          
          <Text style={styles.sessionDate}>
            {currentSession ? formatSessionDate(currentSession) : 'No sessions'}
          </Text>
          
          <TouchableOpacity 
            style={styles.navigationButton}
            onPress={navigateToNextSession}
            disabled={sessionIndex <= 0}
          >
            <Text style={[styles.navigationButtonText, sessionIndex <= 0 && styles.disabledText]}>→</Text>
          </TouchableOpacity>
        </View>

        {recordings.length > 0 && (
          <View style={styles.summaryContainer}>
            <View style={styles.summaryCardWrapper}>
              {/* Card 1: Started/Stopped Time */}
              <View style={styles.summaryCompactCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.compactIcon}>
                    <Clock color="#ffffff" size={16} />
                  </View>
                  <Text style={styles.cardTitle}>Sleep Hours</Text>
                </View>
                <Text style={styles.cardValue} numberOfLines={1}>
                  {recordings[0].startTime ? 
                    `${formatTimeToLocal(recordings[0].startTime)} - ${formatTimeToLocal(recordings[0].endTime || '')}` : 
                    "--:-- - --:--"}
                </Text>
              </View>
              
              {/* Card 2: Time in Bed */}
              <View style={styles.summaryCompactCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.compactIcon}>
                    <Timer color="#ffffff" size={16} />
                  </View>
                  <Text style={styles.cardTitle}>Duration</Text>
                </View>
                <Text style={styles.cardValue} numberOfLines={1}>
                  {recordings[0].timeInBed ? 
                    `${Math.floor(recordings[0].timeInBed / 60)}h ${recordings[0].timeInBed % 60}m` : 
                    "--h --m"}
                </Text>
              </View>
              
              {/* Card 3: Snoring Time */}
              <View style={styles.summaryCompactCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.compactIcon}>
                    <Volume2 color="#ffffff" size={16} />
                  </View>
                  <Text style={styles.cardTitle}>Snoring %</Text>
                </View>
                <Text style={styles.cardValue} numberOfLines={1}>
                  {recordings[0].snoringTime ? 
                    `${recordings[0].snoringPercentage}%` : 
                    "--%"}                  
                </Text>
              </View>
            </View>
            
            {/* Snoring Severity Breakdown - Separate section below the cards */}
            <View style={styles.severityBreakdownCard}>
              <View style={styles.severityCardHeader}>
                <Text style={styles.severityCardTitle}>Snoring Breakdown</Text>
              </View>
              
              <View style={styles.combinedBarContainer}>
                {recordings[0].snoringTime ? (
                  <>
                    <View 
                      style={[styles.combinedBarSegment, styles.mildBar, {
                        width: `${Math.max(5, ((recordings[0].snoringMild || 0) / recordings[0].snoringTime) * 100)}%`
                      }]} 
                    />
                    <View 
                      style={[styles.combinedBarSegment, styles.moderateBar, {
                        width: `${Math.max(5, ((recordings[0].snoringModerate || 0) / recordings[0].snoringTime) * 100)}%`
                      }]} 
                    />
                    <View 
                      style={[styles.combinedBarSegment, styles.severeBar, {
                        width: `${Math.max(5, ((recordings[0].snoringSevere || 0) / recordings[0].snoringTime) * 100)}%`
                      }]} 
                    />
                  </>
                ) : (
                  <>
                    <View style={[styles.combinedBarSegment, styles.mildBar, {width: '33%'}]} />
                    <View style={[styles.combinedBarSegment, styles.moderateBar, {width: '33%'}]} />
                    <View style={[styles.combinedBarSegment, styles.severeBar, {width: '34%'}]} />
                  </>
                )}
              </View>
                    
              <View style={styles.severityLegendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.mildBar]} />
                  <Text style={styles.severityLabel}>Mild</Text>
                  <Text style={styles.severityValue}>
                    {recordings[0].snoringMild !== undefined ? `${recordings[0].snoringMild}m` : "--"}
                  </Text>
                </View>
                      
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.moderateBar]} />
                  <Text style={styles.severityLabel}>Mod</Text>
                  <Text style={styles.severityValue}>
                    {recordings[0].snoringModerate !== undefined ? `${recordings[0].snoringModerate}m` : "--"}
                  </Text>
                </View>
                      
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.severeBar]} />
                  <Text style={styles.severityLabel}>Severe</Text>
                  <Text style={styles.severityValue}>
                    {recordings[0].snoringSevere !== undefined ? `${recordings[0].snoringSevere}m` : "--"}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#3b82f6"
              colors={['#3b82f6']}
            />
          }
        >
          {recordings.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No recordings yet</Text>
              <Text style={styles.emptyText}>
                Start by recording your first  in the Record tab.
              </Text>
            </View>
          ) : (
            recordings.map((recording) => (
              <View key={recording.id} style={styles.recordingCard}>
                <View style={styles.recordingHeader}>
                  <View style={styles.recordingInfo}>
                    <Text style={styles.recordingTitle}>{recording.title}</Text>
                    <View style={styles.recordingMeta}>
                      <View style={styles.metaItem}>
                        <Calendar size={14} color="#64748b" />
                        <Text style={styles.metaText}>
                          {formatDate(recording.date)}
                        </Text>
                      </View>
                      <View style={styles.metaItem}>
                        <Clock size={14} color="#64748b" />
                        <Text style={styles.metaText}>
                          {recording.startTime ? formatTimeToLocal(recording.startTime) : formatTime12Hour(recording.date)}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={() => deleteRecording(recording.id)}
                  >
                    <Trash2 size={20} color="#ef4444" />
                  </TouchableOpacity>
                </View>

                <View style={styles.recordingControls}>
                  <TouchableOpacity
                    style={[
                      styles.playButton,
                      playingId === recording.id && styles.playButtonActive
                    ]}
                    onPress={() => playRecording(recording)}
                  >
                    {playingId === recording.id ? (
                      <Pause size={24} color="#ffffff" />
                    ) : (
                      <Play size={24} color="#ffffff" />
                    )}
                  </TouchableOpacity>

                  <View style={styles.durationInfo}>
                    <Text style={styles.durationText}>
                      Duration: {formatTime(recording.duration)}
                    </Text>
                    {/* Waveform visualizer with proper time display */}
                    <WaveformVisualizer 
                      audioUri={recording.uri}
                      isPlaying={playingId === recording.id}
                      compact={true}
                      startTime={recording.startTime}
                    />
                  </View>
                </View>
              </View>
            ))
          )}
        </ScrollView>
          </>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  analyzingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 100,
  },
  analyzingText: {
    marginTop: 20,
    fontSize: 24,
    color: '#ffffff',
    fontWeight: '600',
  },
  analyzingInfoText: {
    marginTop: 30,
    fontSize: 14,
    color: '#cccccc',
    textAlign: 'center',
    width: '80%',
  },
  progressDotsContainer: {
    flexDirection: 'row',
    marginTop: 20,
    height: 10,
  },
  progressDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#4285F4',
    marginHorizontal: 5,
  },
  progressDotActive: {
    opacity: 1,
  },
  safeArea: {
    flex: 1,
  },
  debugContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    padding: 5,
    backgroundColor: '#333',
    borderRadius: 4,
  },
  debugText: {
    color: '#fff',
    fontSize: 10,
    flex: 1,
  },
  resetButton: {
    backgroundColor: '#666',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  resetButtonText: {
    color: '#fff',
    fontSize: 10,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
    alignItems: 'center',
  },
  sessionNavigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    width: '100%',
  },
  navigationButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(51, 65, 85, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 15,
  },
  navigationButtonText: {
    fontSize: 20,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  disabledText: {
    color: '#64748b',
    opacity: 0.5,
  },
  sessionDate: {
    fontSize: 16,
    color: '#ffffff',
    fontFamily: 'Inter-SemiBold',
    textAlign: 'center',
    flex: 1,
  },
  summaryContainer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  summaryCardWrapper: {
    backgroundColor: 'rgba(15, 23, 42, 0.3)',
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  summaryCompactCard: {
    padding: 8,
    flex: 1,
    marginHorizontal: 2,
    maxWidth: '33%',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  compactIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(51, 65, 85, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  cardTitle: {
    fontSize: 12,
    color: '#94a3b8',
    fontFamily: 'Inter-Medium',
  },
  cardValue: {
    fontSize: 14,
    color: '#ffffff',
    fontFamily: 'Inter-SemiBold',
    textAlign: 'center',
  },
  severityBreakdownCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.3)',
    borderRadius: 16,
    padding: 12,
    marginTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  severityCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  severityCardTitle: {
    fontSize: 14,
    color: '#ffffff',
    fontFamily: 'Inter-SemiBold',
  },
  summaryCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.3)',
    borderRadius: 16,
    padding: 16,
  },
  summaryItem: {
    flexDirection: 'row',
    marginBottom: 20,
    alignItems: 'center',
  },
  summaryIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(51, 65, 85, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  bedIcon: {
    width: 22,
    height: 6,
    backgroundColor: '#ffffff',
    borderRadius: 3,
  },
  waveIcon: {
    width: 22,
    height: 10,
    justifyContent: 'space-between',
    flexDirection: 'row',
    borderBottomWidth: 2,
    borderBottomColor: '#ffffff',
    borderTopColor: 'transparent',
    borderStyle: 'solid',
    borderTopWidth: 0,
  },
  
  // Severity styles
  severityContainer: {
    marginTop: 10,
    width: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.3)',
    borderRadius: 10,
    padding: 8,
  },
  // Combined bar styles - for the compact UI
  combinedBarContainer: {
    height: 8,
    backgroundColor: 'rgba(51, 65, 85, 0.5)',
    borderRadius: 4,
    width: '100%',
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 8,
  },
  combinedBarSegment: {
    height: '100%',
  },
  // Legend styles
  severityLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 4,
  },
  mildBar: {
    backgroundColor: '#4ade80', // green
  },
  moderateBar: {
    backgroundColor: '#facc15', // yellow
  },
  severeBar: {
    backgroundColor: '#ef4444', // red
  },
  severityLabel: {
    fontSize: 10,
    color: '#94a3b8',
    marginRight: 4,
  },
  severityValue: {
    fontSize: 10,
    color: '#ffffff',
    fontFamily: 'Inter-Medium',
  },
  // Keep for backward compatibility
  severityTitle: {
    fontSize: 14,
    color: '#ffffff',
    fontFamily: 'Inter-SemiBold',
    marginBottom: 10,
  },
  severityRow: {
    width: '100%',
  },
  severityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 6,
  },
  severityBarContainer: {
    height: 8,
    backgroundColor: 'rgba(51, 65, 85, 0.5)',
    borderRadius: 4,
    flex: 1,
    marginRight: 10,
    overflow: 'hidden',
  },
  severityBar: {
    height: '100%',
    borderRadius: 4,
    minWidth: 4,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#94a3b8',
    marginBottom: 2,
    fontFamily: 'Inter-Medium',
  },
  summaryValue: {
    fontSize: 16,
    color: '#ffffff',
    fontFamily: 'Inter-SemiBold',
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
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  emptyTitle: {
    fontSize: 24,
    fontFamily: 'Inter-SemiBold',
    color: '#ffffff',
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 24,
  },
  recordingCard: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  recordingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  recordingInfo: {
    flex: 1,
  },
  recordingTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#ffffff',
    marginBottom: 8,
  },
  recordingMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
    marginBottom: 4,
  },
  metaText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#64748b',
    marginLeft: 6,
  },
  deleteButton: {
    padding: 4,
  },
  recordingControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  playButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  playButtonActive: {
    backgroundColor: '#ef4444',
  },
  durationInfo: {
    flex: 1,
  },
  durationText: {
    fontSize: 14,
    fontFamily: 'Inter-Medium',
    color: '#94a3b8',
    marginBottom: 8,
  },
  progressBar: {
    height: 4,
    backgroundColor: '#334155',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    width: '0%',
    backgroundColor: '#3b82f6',
    borderRadius: 2,
  },
  progressActive: {
    backgroundColor: '#ef4444',
  },
});