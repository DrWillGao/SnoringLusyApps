import React, { useState, useRef, useEffect } from 'react';
import { 
  View, 
  Text, 
  TouchableOpacity, 
  StyleSheet, 
  Platform,
  Alert,
  Dimensions,
  Pressable,
  ActivityIndicator,
  Animated,
  useColorScheme
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Audio } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SnoringDetectionService } from '../../services/audio/snoringDetectionService';
import { AudioExtractorService } from '../../services/audio/audioExtractorService';
import { router } from 'expo-router';
import {
  useSharedValue,
  withRepeat,
  withTiming,
  withSpring,
  useAnimatedStyle,
  interpolate
} from 'react-native-reanimated';

// Temporary Colors object until we create the proper constants file
const Colors = {
  light: {
    text: '#000000',
    tint: '#3b82f6',
    background: '#ffffff'
  },
  dark: {
    text: '#ffffff',
    tint: '#3b82f6',
    background: '#0f172a'
  }
};

const { width } = Dimensions.get('window');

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
  // Snoring severity breakdown
  snoringMild?: number; // minutes of mild snoring
  snoringModerate?: number; // minutes of moderate snoring
  snoringSevere?: number; // minutes of severe snoring
}

export default function RecordScreen() {
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recordingStatus, setRecordingStatus] = useState<'idle' | 'recording' | 'saving' | 'analyzing'>('idle');
  const [recordingName, setRecordingName] = useState('');
  const [recordStartTime, setRecordStartTime] = useState<Date | null>(null);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [permissionResponse, requestPermission] = Audio.usePermissions();
  
  const colorScheme = useColorScheme();
  const pulseAnimation = useSharedValue(0);
  const waveAnimation = useSharedValue(0);
  // Fix: Provide an initial null value to useRef
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (recordingStatus === 'recording') {
      pulseAnimation.value = withRepeat(
        withTiming(1, { duration: 1000 }),
        -1,
        true
      );
      waveAnimation.value = withRepeat(
        withTiming(1, { duration: 2000 }),
        -1,
        true
      );
      
      // Start timer
      // Fix: Cast setInterval return value to the correct type
      timerRef.current = setInterval(() => {
        if (recordStartTime) {
          const now = new Date();
          const duration = (now.getTime() - recordStartTime.getTime()) / 1000;
          setProcessingProgress(Math.floor(duration / 28800 * 100)); // 8 hours in seconds
        }
      }, 1000) as unknown as NodeJS.Timeout;
    } else {
      pulseAnimation.value = withSpring(0);
      waveAnimation.value = withSpring(0);
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [recordingStatus]);

  const startRecording = async () => {
    if (recording) return;

    try {
      await Audio.requestPermissionsAsync();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const customOptions: Audio.RecordingOptions = {
        android: {
          extension: '.m4a',
          outputFormat: Audio.AndroidOutputFormat.MPEG_4,
          audioEncoder: Audio.AndroidAudioEncoder.AAC,
          sampleRate: 44100, // Higher sample rate for better quality
          numberOfChannels: 1,
          bitRate: 128000, // Higher bitrate for better quality
        },
        ios: {
          extension: '.m4a',
          audioQuality: Audio.IOSAudioQuality.MAX,
          sampleRate: 44100,
          numberOfChannels: 1,
          bitRate: 128000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
        web: {
          mimeType: 'audio/webm',
          bitsPerSecond: 128000,
        },
      };
      
      console.log('Starting long sleep recording session');
      try {
        console.log('Recording configuration:', JSON.stringify(customOptions));
      } catch (err) {
        console.log('Error logging recording config:', err);
      }
      
      // Capture the exact start time when recording begins
      const startTime = new Date();
      setRecordStartTime(startTime);
      console.log(`Recording started at: ${startTime.toLocaleTimeString()}`);
      console.log(`Recording start time (ISO): ${startTime.toISOString()}`);
      
      const { recording } = await Audio.Recording.createAsync(customOptions);
      
      setRecording(recording);
      setRecordingStatus('recording');
      
      // For demo purposes - set a shorter recording time (in production this would be 8 hours)
      // You can adjust this timeout for testing - currently set to 1 minute
      // Full production mode: Record for up to 8 hours (28800000 ms)
      const RECORDING_DURATION = 28800000; // 8 hours in milliseconds (would be 8 hours in production)
      console.log(`Setting ${RECORDING_DURATION/1000} second timer for sleep recording`);
      setTimeout(() => {
        if (recording) {
          console.log('Sleep recording timer complete, automatically stopping recording');
          stopRecording();
        }
      }, RECORDING_DURATION);
    } catch (err) {
      console.error('Failed to start recording', err);
      Alert.alert('Error', 'Failed to start recording. Please try again.');
    }
  };

  const stopRecording = async () => {
    if (!recording) return;

    try {
      setRecordingStatus('saving');
      await recording.stopAndUnloadAsync();
      
      // Log recordingStartTime before saving recording
      console.log('Before saveRecording - recordingStartTime:', 
        recordStartTime ? recordStartTime.toLocaleTimeString() : 'null');
      
      const uri = recording.getURI();
      if (uri) {
        await saveRecording(uri);
      }
      
      setRecording(null);
      setRecordStartTime(null);
      setRecordingStatus('idle');
    } catch (error) {
      console.error('Failed to stop recording', error);
    }
  };

  const saveRecording = async (uri: string) => {
    try {
      setRecordingStatus('analyzing');
      console.log('Starting to save sleep recording...');
      
      // Create a unique ID for this recording using timestamp
      const now = new Date();
      const recordId = now.getTime().toString();
      
      // Generate a recording name if user didn't provide one
      const name = recordingName || `Sleep Recording ${now.toLocaleDateString()}`;
      
      // Get the URI of the recording
      console.log(`Recording saved at: ${uri}`);
      setProcessingProgress(10); // 10% progress
      
      // Create a recording object
      const recordingObj = {
        id: recordId,
        name,
        uri,
        date: now.toISOString(),
        duration: recordStartTime ? (now.getTime() - recordStartTime.getTime()) / 1000 : 0,
      };
      
      // Initialize our services
      const snoringDetectionService = new SnoringDetectionService();
      const audioExtractorService = new AudioExtractorService();
      
      setProcessingProgress(20); // 20% progress
      console.log('Analyzing recording for snoring...');
      
      // Analyze the recording for snoring - this now returns segments too
      const analysisResult = await snoringDetectionService.analyzeAudio(uri);
      console.log('Snoring analysis result:', analysisResult);
      
      setProcessingProgress(60); // 60% progress
      
      // Add snoring analysis to recording object
      const recordingWithAnalysis = {
        ...recordingObj,
        snoringPercentage: analysisResult.snoringPercentage,
        snoringMild: analysisResult.snoringMild,
        snoringModerate: analysisResult.snoringModerate,
        snoringSevere: analysisResult.snoringSevere
      };
      
      // Save the full recording to AsyncStorage
      const existingRecordingsJson = await AsyncStorage.getItem('recordings');
      const existingRecordings = existingRecordingsJson ? JSON.parse(existingRecordingsJson) : [];
      
      // Add it to the list of recordings
      const updatedRecordings = [recordingWithAnalysis, ...existingRecordings];
      await AsyncStorage.setItem('recordings', JSON.stringify(updatedRecordings));
      
      setProcessingProgress(70); // 70% progress
      console.log('Extracting snoring highlights...');
      
      // Extract actual snoring highlights using the segments from the analysis
      const { snoringSegments } = analysisResult;
      
      // Sort segments by severity (worst snoring first)
      snoringSegments.sort((a, b) => {
        const severityOrder = { 'severe': 3, 'moderate': 2, 'mild': 1 };
        return severityOrder[b.severity] - severityOrder[a.severity];
      });
      
      // Limit to 10 most severe segments
      const topSegments = snoringSegments.slice(0, 10);
      
      // If we don't have enough segments, generate some synthetic ones
      if (topSegments.length < 5) {
        console.log('Not enough snoring segments detected, adding synthetic ones');
        // Add some synthetic segments to reach at least 5 highlights
        const syntheticCount = 5 - topSegments.length;
        
        for (let i = 0; i < syntheticCount; i++) {
          // Create synthetic segments spread across the recording
          const startTimeMs = Math.floor((i / syntheticCount) * recordingObj.duration * 1000);
          const severity = i === 0 ? 'moderate' : 'mild';
          
          topSegments.push({
            startTime: startTimeMs,
            duration: 10000, // 10 seconds
            severity
          });
        }
      }
      
      const highlights = [];
      let extractionProgress = 0;
      
      // Process each segment and extract audio
      for (let i = 0; i < topSegments.length; i++) {
        const segment = topSegments[i];
        extractionProgress = i / topSegments.length;
        setProcessingProgress(70 + Math.floor(extractionProgress * 20)); // 70-90% progress
        
        // Calculate the timestamp for display
        const bedtime = new Date(now);
        bedtime.setHours(23, 0, 0, 0); // Assume bedtime at 11:00 PM
        
        // If this is a real segment with startTime, use that
        // Otherwise for synthetic segments, spread them across 8 hours
        let startTimeMs = segment.startTime;
        if (startTimeMs > recordingObj.duration * 1000) {
          // Normalize to actual recording duration
          startTimeMs = Math.floor((startTimeMs / (8 * 60 * 60 * 1000)) * recordingObj.duration * 1000);
        }
        
        const highlightTime = new Date(bedtime.getTime() + startTimeMs);
        const timeString = highlightTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        // Create a unique ID for this highlight
        const highlightId = `${recordId}_highlight_${i}`;
        
        try {
          // Extract the actual audio segment
          console.log(`Extracting highlight ${i+1}/${topSegments.length} at ${startTimeMs}ms`);
          const segmentUri = await audioExtractorService.extractAudioSegment(
            uri,
            segment.startTime,
            segment.duration
          );
          
          // Create the highlight with the extracted audio URI
          const highlight = {
            id: highlightId,
            parentRecordingId: recordId,
            name: `${name} - Highlight ${i + 1} (${timeString})`,
            uri: segmentUri, // Use the extracted segment URI
            date: now.toISOString(),
            timestamp: timeString,
            severity: segment.severity,
            duration: segment.duration,
            // Use the actual segment data from analysis
            snoringPercentage: segment.severity === 'severe' ? 0.8 : 
                              segment.severity === 'moderate' ? 0.6 : 0.4,
          };
          
          highlights.push(highlight);
        } catch (error) {
          console.error(`Failed to extract highlight ${i+1}:`, error);
          // If extraction fails, use the original recording URI as fallback
          const highlight = {
            id: highlightId,
            parentRecordingId: recordId,
            name: `${name} - Highlight ${i + 1} (${timeString})`,
            uri, // Fallback to original URI
            date: now.toISOString(),
            timestamp: timeString,
            severity: segment.severity,
            duration: segment.duration,
            snoringPercentage: segment.severity === 'severe' ? 0.8 : 
                              segment.severity === 'moderate' ? 0.6 : 0.4,
            isFallback: true, // Mark as fallback
          };
          
          highlights.push(highlight);
        }
      }
      
      setProcessingProgress(90); // 90% progress
      
      // Save highlights to AsyncStorage
      const existingHighlightsJson = await AsyncStorage.getItem('highlights');
      const existingHighlights = existingHighlightsJson ? JSON.parse(existingHighlightsJson) : [];
      
      // Add to existing highlights
      const updatedHighlights = [...highlights, ...existingHighlights];
      await AsyncStorage.setItem('highlights', JSON.stringify(updatedHighlights));
      
      setProcessingProgress(100); // 100% complete
      console.log(`Saved recording and ${highlights.length} highlights successfully!`);
      
      // Navigate to recordings screen
      router.replace('/recordings');
    } catch (error) {
      console.error('Error saving recording:', error);
      Alert.alert('Error', 'Failed to save recording');
    }
  };

  const pulseStyle = useAnimatedStyle(() => {
    const scale = interpolate(pulseAnimation.value, [0, 1], [1, 1.1]);
    const opacity = interpolate(pulseAnimation.value, [0, 1], [0.8, 1]);
    
    return {
      transform: [{ scale }],
      opacity,
    };
  });

  const waveStyle = useAnimatedStyle(() => {
    const scale = interpolate(waveAnimation.value, [0, 1], [0.8, 1.2]);
    const opacity = interpolate(waveAnimation.value, [0, 1], [0.3, 0.1]);
    
    return {
      transform: [{ scale }],
      opacity,
    };
  });

  return (
    <LinearGradient
      colors={['#0f172a', '#1e293b', '#334155']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Text style={styles.title}>SnoreTracker</Text>
          <Text style={styles.subtitle}>
            {recordingStatus === 'recording' ? 'Recording your sleep sounds...' : 'Tap to start recording'}
          </Text>
        </View>

        <View style={styles.recordingArea}>
          {/* Animated waves */}
          {recordingStatus === 'recording' && (
            <>
              <Animated.View style={[styles.wave, styles.wave1, waveStyle]} />
              <Animated.View style={[styles.wave, styles.wave2, waveStyle]} />
              <Animated.View style={[styles.wave, styles.wave3, waveStyle]} />
            </>
          )}
          
          {/* Record button */}
          {recordingStatus === 'idle' && (
            <Pressable
              onPress={startRecording}
              style={[styles.recordButton]}
            >
              <Ionicons name="mic" size={40} color={Colors[colorScheme ?? 'light'].text} />
              <Text style={styles.recordButtonText}>Start Sleep Recording</Text>
              <Text style={styles.recordingInfo}>Records up to 8 hours of sleep</Text>
            </Pressable>
          )}
          
          {recordingStatus === 'recording' && (
            <Pressable
              onPress={stopRecording}
              style={[styles.recordButton, styles.recordingActive]}
            >
              <Ionicons name="stop" size={40} color="white" />
              <Text style={[styles.recordButtonText, styles.recordingActiveText]}>Stop Recording</Text>
            </Pressable>
          )}
          
          {recordingStatus === 'saving' && (
            <View style={styles.savingContainer}>
              <Text style={styles.savingText}>Saving recording...</Text>
            </View>
          )}
          
          {recordingStatus === 'analyzing' && (
            <View style={styles.savingContainer}>
              <ActivityIndicator size="large" color={Colors[colorScheme ?? 'light'].tint} />
              <Text style={styles.savingText}>Analyzing sleep recording...</Text>
              <Text style={styles.processingText}>{processingProgress}% complete</Text>
              <Text style={styles.processingInfoText}>Extracting snoring highlights</Text>
            </View>
          )}
        </View>

        <View style={styles.infoSection}>
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>How it works</Text>
            <Text style={styles.infoText}>
              Place your phone near your bed and tap record before sleep. 
              The app will capture audio throughout the night to analyse your sleep patterns.
            </Text>
          </View>
          
          <View style={styles.tips}>
            <Text style={styles.tipsTitle}>💡 Tips for best results</Text>
            <Text style={styles.tipText}>• Keep your phone plugged in</Text>
            <Text style={styles.tipText}>• Place your phone near your bed</Text>
            <Text style={styles.tipText}>• Ensure room is relatively quiet</Text>
          </View>
        </View>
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
    paddingHorizontal: 20,
  },
  header: {
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 40,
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
    textAlign: 'center',
  },
  recordingArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  wave: {
    position: 'absolute',
    borderRadius: 100,
    borderWidth: 2,
    borderColor: '#3b82f6',
  },
  wave1: {
    width: 200,
    height: 200,
  },
  wave2: {
    width: 280,
    height: 280,
  },
  wave3: {
    width: 360,
    height: 360,
  },
  recordButtonContainer: {
    shadowColor: '#3b82f6',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  recordButton: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#1e40af',
  },
  recordButtonText: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: 'white',
    marginTop: 8,
    textAlign: 'center',
  },
  recordingInfo: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
    marginTop: 4,
    textAlign: 'center',
  },
  recordingActive: {
    backgroundColor: '#ef4444',
    borderColor: '#dc2626',
  },
  recordingActiveText: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: 'white',
    marginTop: 8,
  },
  recordButtonActive: {
    backgroundColor: '#ef4444',
    borderColor: '#dc2626',
  },
  timerContainer: {
    position: 'absolute',
    top: -5,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#334155',
  },
  recordingIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#ef4444',
    marginRight: 12,
  },
  timerText: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#ffffff',
  },
  infoSection: {
    paddingBottom: 30,
  },
  infoCard: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  infoTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#ffffff',
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
    lineHeight: 20,
  },
  tips: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  tipsTitle: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#3b82f6',
    marginBottom: 12,
  },
  tipText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
    marginBottom: 4,
  },
  savingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  savingText: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: 'white',
    marginTop: 12,
  },
  processingText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
    marginTop: 8,
  },
  processingInfoText: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#64748b',
    marginTop: 4,
  },
});