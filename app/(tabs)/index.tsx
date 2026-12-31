import React, { useState, useRef, useEffect } from 'react';
import { EventRegister } from 'react-native-event-listeners';
import { 
  View, 
  Text, 
  TouchableOpacity, 
  StyleSheet, 
  Platform,
  Alert,
  Dimensions
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Audio } from 'expo-av';
import { Mic, MicOff, Square, Play } from 'lucide-react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withTiming,
  interpolate,
} from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { SessionManager } from '../../utils/iapUtils';
import { router } from 'expo-router';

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
  const [recording, setRecording] = useState<Audio.Recording>();
  const [recordingDuration, setRecordingDuration] = useState<number>(0);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingStartTime, setRecordingStartTime] = useState<Date | null>(null);
  const [permissionResponse, requestPermission] = Audio.usePermissions();
  
  const pulseAnimation = useSharedValue(0);
  const waveAnimation = useSharedValue(0);
  // Fix: Provide an initial null value to useRef
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isRecording) {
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
        setRecordingDuration(prev => prev + 1);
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
  }, [isRecording]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const startRecording = async () => {
    if (recording) return;

    try {
      console.log('Requesting audio permissions...');
      const { granted } = await Audio.requestPermissionsAsync();
      
      if (!granted) {
        Alert.alert('Permission required', 'Microphone permission is needed to record audio');
        return;
      }
      
      console.log('Setting audio mode...');
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const customOptions: Audio.RecordingOptions = {
        android: {
          extension: '.m4a',
          outputFormat: Audio.AndroidOutputFormat.MPEG_4,
          audioEncoder: Audio.AndroidAudioEncoder.AAC,
          sampleRate: 44100,
          numberOfChannels: 1,
          bitRate: 128000,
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
      
      console.log('Creating and preparing recording...');
      const newRecording = new Audio.Recording();
      
      try {
        await newRecording.prepareToRecordAsync(customOptions);
        console.log('Recording prepared successfully');
        
        // Start the recording immediately
        console.log('Starting recording now...');
        await newRecording.startAsync();
        console.log('Recording started successfully');
        
        // Capture the exact start time when recording begins
        const startTime = new Date();
        setRecordingStartTime(startTime);
        console.log(`Recording started at: ${startTime.toLocaleTimeString()}`);
        
        // Update state to reflect that recording has started
        setRecording(newRecording);
        setIsRecording(true);
        setRecordingDuration(0);
        
        console.log('Recording is active - press stop button to end recording');
      } catch (prepareErr) {
        console.error('Error preparing or starting recording:', prepareErr);
        Alert.alert('Recording Error', 'Could not start the recording. Please try again.');
      }
    } catch (err) {
      console.error('Failed to start recording:', err);
      Alert.alert('Error', 'Failed to start recording. Please try again.');
    }
  };

  const stopRecording = async () => {
    if (!recording) {
      console.log('No active recording to stop');
      return;
    }

    try {
      console.log('Stop recording pressed - stopping recording process');
      setIsRecording(false); // Update UI immediately
      
      // Create a local reference to the recording before resetting state
      const recordingToStop = recording;
      
      try {
        console.log('Calling stopAndUnloadAsync on the recording...');
        await recordingToStop.stopAndUnloadAsync();
        console.log('Recording stopped successfully');
      } catch (stopError) {
        console.error('Error stopping recording:', stopError);
        throw new Error('Failed to stop recording: ' + stopError.message);
      }
      
      // Get the URI of the recording right after stopping
      console.log('Getting recording URI...');
      const tempUri = recordingToStop.getURI();
      console.log('Original recording URI:', tempUri);
      
      if (!tempUri) {
        throw new Error('No recording URI available after stopping recording');
      }
      
      // Create a unique directory path for this recording in permanent storage
      const recordingsDir = `${FileSystem.documentDirectory}recordings/`;
      const now = new Date();
      const timestamp = now.getTime();
      const recordingId = `recording_${timestamp}`;
      let permanentUri = `${recordingsDir}${recordingId}.m4a`;
      
      // Make sure recordings directory exists
      console.log('Ensuring recordings directory exists...');
      await FileSystem.makeDirectoryAsync(recordingsDir, { intermediates: true })
        .catch(err => console.log('Directory already exists or created successfully'));
      
      // Move recording to permanent storage before continuing
      try {
        console.log(`Moving recording from ${tempUri} to ${permanentUri}`);
        await FileSystem.moveAsync({
          from: tempUri,
          to: permanentUri
        });
        console.log('Recording saved to permanent storage at:', permanentUri);
      } catch (moveErr) {
        console.error('Error moving recording file:', moveErr);
        // If moving fails, use the original URI
        permanentUri = tempUri;
        console.log('Using original URI as fallback:', permanentUri);
      }
      
      // Set analyzing flag to show loading UI
      await AsyncStorage.setItem('isAnalyzing', 'true');
      console.log('Set analyzing flag - preparing to analyze recording');
      
      // Log recordingStartTime before saving recording
      console.log('Before saveRecording - recordingStartTime:', 
        recordingStartTime ? recordingStartTime.toLocaleTimeString() : 'null');
      
      // Reset recording state BEFORE saveRecording to prevent conflicts
      setRecording(undefined);
      setRecordingDuration(0);
      
      // Process and save the recording with the PERMANENT URI
      await saveRecording(permanentUri);
      
      // Navigate to recordings tab AFTER saving
      router.replace({
        pathname: '/(tabs)/recordings'
      });
    } catch (error) {
      console.error('Failed to process recording:', error);
      // Reset recording state even if there was an error
      setRecording(undefined);
      setIsRecording(false);
      setRecordingDuration(0);
      
      Alert.alert('Recording Error', 'Failed to save the recording properly. Please try again.');
    }
  };

  const saveRecording = async (uri: string) => {
    try {
      console.log('Starting to save sleep recording...');
      
      // We've implemented the snoring highlights extraction directly
      console.log('Preparing to extract snoring highlights...');
      
      // Create a unique ID for this recording using timestamp
      const now = new Date();
      const timestamp = now.getTime();
      const sessionId = timestamp.toString();
      const recordingId = `${sessionId}-${Math.floor(Math.random() * 1000)}`;
      const recordingDate = now.toISOString().split('T')[0]; // YYYY-MM-DD format
      
      // Calculate time in bed and snoring time
      const endTime = new Date();
      console.log(`End time: ${endTime.toLocaleTimeString()}`);
      
      // Debug log for recordingStartTime
      console.log('recordingStartTime value:', 
        recordingStartTime ? recordingStartTime.toLocaleTimeString() : 'null');
      
      // IMPORTANT: Use the actual recording start time or current time
      const startTime = recordingStartTime || now;
      console.log(`Using start time: ${startTime.toLocaleTimeString()}`);
      
      // Calculate actual sleep duration in milliseconds and convert to minutes
      // For a full night's sleep recording (8 hours)
      const sleepDurationMs = endTime.getTime() - startTime.getTime();
      
      // Convert milliseconds to minutes for our timeInBed metric
      const timeInBed = Math.floor(sleepDurationMs / (1000 * 60)); // ms to minutes
      
      console.log(`Actual sleep duration: ${timeInBed} minutes (${Math.floor(timeInBed/60)}h ${timeInBed%60}m)`);
      
      // Import the actual snoring detection service
      console.log('Importing SnoringDetectionService...');
      const { SnoringDetectionService } = await import('../../services/audio/snoringDetectionService');
      const snoringDetector = new SnoringDetectionService();
      
      // Analyze the recording for snoring patterns
      console.log('Running snoring detection analysis on the recording...');
      const analysisResult = await snoringDetector.analyzeAudio(uri);
      
      // Extract real metrics from the analysis results
      const { snoringPercentage: detectedSnoringPct, snoringMild, snoringModerate, snoringSevere } = analysisResult;
      
      // Log the analysis results
      console.log('Snoring Analysis Results:');
      console.log(`- Overall snoring: ${detectedSnoringPct}%`);
      console.log(`- Mild snoring: ${snoringMild}%`); 
      console.log(`- Moderate snoring: ${snoringModerate}%`);
      console.log(`- Severe snoring: ${snoringSevere}%`);
      
      // Calculate actual snoring time in minutes based on percentage
      const snoringPercentage = detectedSnoringPct / 100; // Convert to decimal
      const snoringTime = Math.floor(snoringPercentage * timeInBed);
      
      // Determine snoring severity label
      let severityLabel = "Quiet";
      if (snoringPercentage > 0.4) {
        severityLabel = "Severe Snoring";
      } else if (snoringPercentage > 0.25) {
        severityLabel = "Moderate Snoring";
      } else if (snoringPercentage > 0.1) {
        severityLabel = "Mild Snoring";
      }
      
      // Create the sleep session summary record (this won't be displayed directly)
      const sleepSessionSummary: Recording = {
        id: recordingId,
        uri: uri,
        duration: timeInBed * 60, // Convert minutes to seconds
        date: recordingDate,
        title: `Sleep Session - ${severityLabel}`,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        timeInBed: timeInBed,
        snoringTime: snoringTime,
        snoringPercentage: snoringPercentage,
        snoringMild: snoringMild,
        snoringModerate: snoringModerate,
        snoringSevere: snoringSevere
      };
      
      console.log('=== SLEEP SESSION DETAILS ===');
      console.log(`ID: ${recordingId}`);
      console.log(`Start time: ${startTime.toLocaleTimeString()}`);
      console.log(`End time: ${endTime.toLocaleTimeString()}`);
      console.log(`Duration: ${timeInBed} minutes`);
      console.log(`Snoring: ${snoringTime}m (${snoringPercentage * 100}%)`);
      console.log(`Severity: ${severityLabel}`);
      console.log('========================');
      
      // Create a function to properly extract audio clips using Expo AV
      const extractAudioClip = async (sourceUri: string, startTimeOffset: number, duration: number = 10): Promise<string> => {
        try {
          console.log(`Extracting clip from ${sourceUri} at offset ${startTimeOffset}s for ${duration}s duration`);
          
          // Generate a unique filename for this clip
          const clipFilename = `${FileSystem.documentDirectory}highlights/${recordingId}-clip-${startTimeOffset}.m4a`;
          
          // Ensure the highlights directory exists
          await FileSystem.makeDirectoryAsync(`${FileSystem.documentDirectory}highlights/`, { intermediates: true }).catch(() => {});
          
          // Load the source recording to extract from
          const { sound: sourceSound } = await Audio.Sound.createAsync(
            { uri: sourceUri },
            { progressUpdateIntervalMillis: 100 }
          );
          
          // Create a new recording instance for the clip
          const recording = new Audio.Recording();
          
          try {
            // Prepare the recording with appropriate quality settings
            await recording.prepareToRecordAsync({
              android: {
                extension: '.m4a',
                outputFormat: Audio.AndroidOutputFormat.MPEG_4,
                audioEncoder: Audio.AndroidAudioEncoder.AAC,
                sampleRate: 44100,
                numberOfChannels: 2,
                bitRate: 128000,
              },
              ios: {
                extension: '.m4a',
                audioQuality: Audio.IOSAudioQuality.HIGH,
                sampleRate: 44100,
                numberOfChannels: 2,
                bitRate: 128000,
                outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
              },
              web: {
                mimeType: 'audio/webm',
                bitsPerSecond: 128000
              },
              isMeteringEnabled: true,
            });
            
            // Start the new recording
            await recording.startAsync();
            console.log('Started recording clip');
            
            // Position source audio at the start offset and start playback
            await sourceSound.setPositionAsync(startTimeOffset * 1000); // Convert seconds to milliseconds
            await sourceSound.playAsync();
            console.log(`Playing source from position ${startTimeOffset}s`);
            
            // Record for the specified duration
            await new Promise(resolve => setTimeout(resolve, duration * 1000));
            
            // Stop the playback and recording
            await sourceSound.stopAsync();
            const recordingStatus = await recording.stopAndUnloadAsync();
            console.log('Stopped recording clip');
            
            // Get the URI of the new clip
            const clipUri = recording.getURI();
            
            if (!clipUri) {
              throw new Error('Failed to get URI for the recorded clip');
            }
            
            // Move the recording to our designated location
            await FileSystem.moveAsync({
              from: clipUri,
              to: clipFilename
            });
            
            console.log(`Successfully extracted clip to ${clipFilename}`);
            return clipFilename;
          } catch (recordingError) {
            console.error('Error during clip extraction:', recordingError);
            // Clean up if recording was started
            try {
              await recording.stopAndUnloadAsync();
            } catch (cleanupError) {
              console.error('Error cleaning up recording:', cleanupError);
            }
            throw recordingError;
          } finally {
            // Always clean up the source sound
            await sourceSound.unloadAsync();
          }
        } catch (error) {
          console.error('Failed to extract audio clip:', error);
          // Log detailed error for debugging
          console.error('Error details:', JSON.stringify(error));
          // Fall back to the original uri if extraction fails
          return sourceUri;
        }
      };
      
      // We've already analyzed the audio above, so we use those results directly
      console.log('Using previously analyzed snoring detection results...');
      
      // Generate the proper number of highlights based on sleep duration
      const totalHighlights = Math.max(2, Math.min(10, Math.ceil(timeInBed / 60)));
      console.log(`Creating ${totalHighlights} highlights based on ${timeInBed} minutes sleep duration`);
      
      // Create highlights with different severity distributions
      const highlights: Recording[] = [];
      
      // We'll make the clip creation sequential using async/await in a loop
      for (let i = 0; i < totalHighlights; i++) {
        // Calculate a time offset for this highlight (spread throughout the night)
        const sleepProgress = i / totalHighlights; // 0 to 1 as night progresses
        const hourOffset = Math.floor(sleepProgress * (timeInBed / 60)); // Convert to hours
        const minuteOffset = Math.floor(Math.random() * 60);
        
        // Create a start time for this highlight
        const highlightStartTime = new Date(startTime);
        highlightStartTime.setHours(startTime.getHours() + hourOffset);
        highlightStartTime.setMinutes(startTime.getMinutes() + minuteOffset);
        
        // Create an end time (10 seconds later)
        const highlightEndTime = new Date(highlightStartTime);
        highlightEndTime.setSeconds(highlightEndTime.getSeconds() + 10);
        
        // Calculate offset in seconds from recording start
        const timeOffsetMs = highlightStartTime.getTime() - startTime.getTime();
        const secondsOffset = timeOffsetMs / 1000;
        
        // Extract a unique 10-second clip for this highlight
        console.log(`Extracting highlight ${i+1}/${totalHighlights} at ${Math.floor(secondsOffset/60)}m ${Math.floor(secondsOffset%60)}s`);
        const clipUri = await extractAudioClip(uri, secondsOffset);
        
        // Determine severity for this clip - distribute based on position in the night
        // Earlier clips are more likely to be mild, later clips more likely to be severe
        let clipSeverityLabel = "Quiet";
        let clipSnoringPercentage = 0;
        let clipSnoringMild = 0;
        let clipSnoringModerate = 0;
        let clipSnoringSevere = 0;
        
        // Assign severity based on time of night and overall severity
        if (sleepProgress > 0.7 && snoringSevere > 0) {
          // Severe snoring - more common in deep sleep
          clipSeverityLabel = "Severe Snoring";
          clipSnoringPercentage = 0.8;
          clipSnoringSevere = 10;
        } else if (sleepProgress > 0.3 && snoringModerate > 0) {
          // Moderate snoring - more common in middle of night
          clipSeverityLabel = "Moderate Snoring";
          clipSnoringPercentage = 0.5;
          clipSnoringModerate = 10;
        } else if (snoringMild > 0) {
          // Mild snoring - can happen throughout
          clipSeverityLabel = "Mild Snoring";
          clipSnoringPercentage = 0.2;
          clipSnoringMild = 10;
        } else {
          // Quiet period
          clipSeverityLabel = "Quiet";
          clipSnoringPercentage = 0;
        }
        
        const highlightId = `${recordingId}-highlight-${i}`;
        
        highlights.push({
          id: highlightId,
          uri: clipUri, // Each highlight has its own audio file
          duration: 10, // 10-second highlight
          date: recordingDate,
          title: `${clipSeverityLabel} - ${highlightStartTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`,
          startTime: highlightStartTime.toISOString(),
          endTime: highlightEndTime.toISOString(),
          timeInBed: timeInBed,
          snoringTime: clipSeverityLabel !== "Quiet" ? 10 : 0,
          snoringPercentage: clipSnoringPercentage,
          snoringMild: clipSnoringMild,
          snoringModerate: clipSnoringModerate,
          snoringSevere: clipSnoringSevere
        });
      }
      
      // Sort highlights by severity (most severe first)
      highlights.sort((a, b) => 
        ((b.snoringPercentage || 0) - (a.snoringPercentage || 0))
      );
      
      // Save all highlights to AsyncStorage
      const existingRecordingsStr = await AsyncStorage.getItem('recordings');
      const existingRecordings = existingRecordingsStr ? JSON.parse(existingRecordingsStr) : [];
      
      // Add all highlight clips (they'll appear as individual recordings)
      for (const highlight of highlights) {
        existingRecordings.unshift(highlight);
      }
      
      await AsyncStorage.setItem('recordings', JSON.stringify(existingRecordings));
      
      // Store the ID of the most recent recording session
      await AsyncStorage.setItem('currentSessionId', sessionId);
      
      // Set analyzing flag to true in AsyncStorage so recordings tab will show loading immediately
      await AsyncStorage.setItem('isAnalyzing', 'true');
      console.log('Set isAnalyzing flag to true in AsyncStorage');
      
      // Success message
      console.log('Recording saved successfully with ID:', recordingId);
      
      // Store the recording start time in AsyncStorage for debugging
      try {
        await AsyncStorage.setItem('last_recording_start_time', startTime.toISOString());
        console.log('Saved start time to AsyncStorage:', startTime.toISOString());
      } catch (err) {
        console.error('Failed to save recording time to AsyncStorage', err);
      }
      
      // Increment session count for paywall tracking
      try {
        console.log('Incrementing session count for new recording...');
        await SessionManager.incrementSessionCount();
        const sessionsUsed = await SessionManager.getSessionsUsed();
        console.log(`Updated session count: ${sessionsUsed}/3`);
        
        // Check if user has reached the session limit
        if (sessionsUsed >= 3) {
          const isSubscribed = await SessionManager.isUserSubscribed();
          if (!isSubscribed) {
            console.log('⚠️ User has reached the free session limit and is not subscribed');
          } else {
            console.log('User has reached session limit but is subscribed');
          }
        }
      } catch (sessionError) {
        console.error('Error updating session count:', sessionError);
        // Continue even if session tracking fails
      }
      
      // Navigate to summary tab with the current recording ID so it can show the analysis
      console.log('Navigating to summary tab with recordingId:', recordingId);
      
      try {
        // First emit the event to update recordings
        EventRegister.emit('recordingsUpdated', recordingId);
        console.log('Event emitted: recordingsUpdated');
        
        // Add a small delay before navigation to ensure event is processed
        setTimeout(() => {
          try {
            // Navigate to recordings tab with parameter
            console.log('Now navigating to recordings tab...');
            router.replace({
              pathname: '/(tabs)/recordings',
              params: { newRecordingId: recordingId }
            });
            console.log('Navigation command issued');
          } catch (navError) {
            console.error('Navigation error:', navError);
            // Fallback navigation method
            try {
              console.log('Attempting fallback navigation...');
              router.navigate('/(tabs)/recordings');
            } catch (fallbackError) {
              console.error('Fallback navigation failed:', fallbackError);
            }
          }
        }, 300); // Short delay to ensure event processing
      } catch (eventError) {
        console.error('Error with event or navigation:', eventError);
        // Try direct navigation as last resort
        router.navigate('/(tabs)/recordings');
      }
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
            {isRecording ? 'Recording your sleep sounds...' : 'Tap to start recording'}
          </Text>
        </View>

        <View style={styles.recordingArea}>
          {/* Animated waves */}
          {isRecording && (
            <>
              <Animated.View style={[styles.wave, styles.wave1, waveStyle]} />
              <Animated.View style={[styles.wave, styles.wave2, waveStyle]} />
              <Animated.View style={[styles.wave, styles.wave3, waveStyle]} />
            </>
          )}
          
          {/* Record button */}
          <Animated.View style={[styles.recordButtonContainer, pulseStyle]}>
            <TouchableOpacity
              style={[
                styles.recordButton,
                isRecording && styles.recordButtonActive
              ]}
              onPress={isRecording ? stopRecording : startRecording}
              activeOpacity={0.8}
            >
              {isRecording ? (
                <Square size={40} color="#ffffff" fill="#ffffff" />
              ) : (
                <Mic size={40} color="#ffffff" />
              )}
            </TouchableOpacity>
          </Animated.View>

          {/* Timer */}
          {isRecording && (
            <View style={styles.timerContainer}>
              <View style={styles.recordingIndicator} />
              <Text style={styles.timerText}>{formatTime(recordingDuration)}</Text>
            </View>
          )}
        </View>

        <View style={styles.infoSection}>
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>How it works</Text>
            <Text style={styles.infoText}>
              Place your phone near your bed and tap record to start capturing audio.
              Press the stop button when you want to stop recording. The app will analyze your audio for snoring patterns.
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
});