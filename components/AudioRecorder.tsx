import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { Audio } from 'expo-av';
import { Square, Mic } from 'lucide-react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withTiming,
  interpolate,
} from 'react-native-reanimated';

// Import the audio analysis service
import { audioAnalysisService } from '../services/audio/audioAnalysisService';

interface AudioRecorderProps {
  // Function to call when recording is complete
  onRecordingComplete: (recording: Recording) => void;
  // Optional custom styling
  containerStyle?: any;
  // Optional button size
  buttonSize?: number;
  // Whether to show animation
  showAnimation?: boolean;
}

// Use the Recording interface from the audio analysis service
interface Recording {
  id: string;
  uri: string;
  duration: number;
  date: string;
  title: string;
  startTime?: string;
  endTime?: string;
  timeInBed?: number;
  snoringTime?: number;
  snoringPercentage?: number;
  snoringMild?: number;
  snoringModerate?: number;
  snoringSevere?: number;
}

/**
 * A component for recording sleep audio and analyzing it for snoring
 * Uses the Expo Audio API directly for recording, matching the main app
 */
const AudioRecorder: React.FC<AudioRecorderProps> = ({ 
  onRecordingComplete, 
  containerStyle,
  buttonSize = 80,
  showAnimation = true 
}) => {
  // Component state
  const [recording, setRecording] = useState<Audio.Recording>();
  const [isRecording, setIsRecording] = useState(false);
  const [recordingStartTime, setRecordingStartTime] = useState<Date | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  
  // Animation values
  const pulseAnimation = useSharedValue(0);
  const waveAnimation = useSharedValue(0);
  
  // Timer reference
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  
  // Animation and timer effects
  useEffect(() => {
    if (isRecording) {
      if (showAnimation) {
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
      }
      
      // Start timer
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
      
      // Stop recording if component unmounts while recording
      if (isRecording && recording) {
        handleStopRecording();
      }
    };
  }, [isRecording, showAnimation]);
  
  // Animation styles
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
  
  /**
   * Format time as MM:SS
   */
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  /**
   * Start recording with proper initialization
   */
  const handleStartRecording = async () => {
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
  
  /**
   * Stop recording and process the audio file
   */
  const handleStopRecording = async () => {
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
        throw new Error('Failed to stop recording: ' + (stopError as Error).message);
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
        .catch(() => console.log('Directory already exists or created successfully'));
      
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
      
      // Calculate recording duration and create timestamp
      const endTime = new Date();
      let durationSeconds = recordingDuration;
      
      if (recordingStartTime) {
        durationSeconds = Math.floor((endTime.getTime() - recordingStartTime.getTime()) / 1000);
      }
      
      const dateString = endTime.toISOString().split('T')[0]; // YYYY-MM-DD
      
      // Create recording object
      const newRecording: Recording = {
        id: recordingId,
        uri: permanentUri,
        duration: durationSeconds,
        date: dateString,
        title: `Sleep Recording ${dateString}`,
        startTime: recordingStartTime ? recordingStartTime.toISOString() : undefined,
        endTime: endTime.toISOString()
      };
      
      console.log(`Recording saved: ${newRecording.uri}`);
      
      // Reset recording state
      setRecording(undefined);
      setRecordingDuration(0);
      setRecordingStartTime(null);
      
      // Analyze the recording for snoring
      console.log('Analyzing recording for snoring patterns...');
      try {
        const analyzedRecording = await audioAnalysisService.analyzeSnoringInRecording(newRecording);
        console.log('Analysis complete, sending to parent component');
        onRecordingComplete(analyzedRecording);
      } catch (analysisError) {
        console.error('Error analyzing recording:', analysisError);
        // Even if analysis fails, return the basic recording
        onRecordingComplete(newRecording);
    }
  } catch (err) {
    console.error('Failed to start recording:', err);
    Alert.alert('Error', 'Failed to start recording. Please try again.');
  }
};

/**
 * Stop recording and process the audio file
 */
const handleStopRecording = async () => {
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
      throw new Error('Failed to stop recording: ' + (stopError as Error).message);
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
      .catch(() => console.log('Directory already exists or created successfully'));
    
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
    
    // Calculate recording duration and create timestamp
    const endTime = new Date();
    let durationSeconds = recordingDuration;
    
    if (recordingStartTime) {
      durationSeconds = Math.floor((endTime.getTime() - recordingStartTime.getTime()) / 1000);
    }
    
    const dateString = endTime.toISOString().split('T')[0]; // YYYY-MM-DD
    
    // Create recording object
    const newRecording: Recording = {
      id: recordingId,
      uri: permanentUri,
      duration: durationSeconds,
      date: dateString,
      title: `Sleep Recording ${dateString}`,
      startTime: recordingStartTime ? recordingStartTime.toISOString() : undefined,
      endTime: endTime.toISOString()
    };
    
    console.log(`Recording saved: ${newRecording.uri}`);
    
    // Reset recording state
    setRecording(undefined);
    setRecordingDuration(0);
    setRecordingStartTime(null);
    
    // Analyze the recording for snoring
    console.log('Analyzing recording for snoring patterns...');
    try {
      const analyzedRecording = await audioAnalysisService.analyzeSnoringInRecording(newRecording);
      console.log('Analysis complete, sending to parent component');
      onRecordingComplete(analyzedRecording);
    } catch (analysisError) {
      console.error('Error analyzing recording:', analysisError);
      // Even if analysis fails, return the basic recording
      onRecordingComplete(newRecording);
    }
  } catch (error) {
    console.error('Failed to process recording:', error);
    // Reset recording state even if there was an error
    setRecording(undefined);
    setIsRecording(false);
    setRecordingDuration(0);
    setRecordingStartTime(null);
    
    Alert.alert('Recording Error', 'Failed to save the recording properly. Please try again.');
  }
};

return (
  <View style={[styles.container, containerStyle]}>
    {/* Animated recording waves when recording */}
    {isRecording && showAnimation && (
      <>
        <Animated.View style={[styles.waveCircle, waveStyle]} />
        <Animated.View style={[styles.pulseCircle, pulseStyle]} />
      </>
    )}
    
    {/* Recording status and timer */}
    <View style={styles.statusContainer}>
      <Text style={styles.statusText}>
        {isRecording ? 'Recording' : 'Ready'}
      </Text>
      {isRecording && (
        <Text style={styles.timerText}>
          {formatTime(recordingDuration)}
        </Text>
      )}
    </View>
    
    {/* Record/Stop button */}
    <TouchableOpacity
      style={[styles.recordButton, isRecording ? styles.stopButton : {}, { width: buttonSize, height: buttonSize }]}
      onPress={isRecording ? handleStopRecording : handleStartRecording}
    >
      {isRecording ? (
        <Square size={buttonSize * 0.4} color="white" />
      ) : (
        <Mic size={buttonSize * 0.5} color="white" />
      )}
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  container: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  statusContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  statusText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  timerText: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  recordButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FF5252', // Red button for record
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  stopButton: {
    backgroundColor: '#455A64', // Dark blue/gray for stop
  },
  pulseCircle: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255, 82, 82, 0.4)',
    zIndex: 2,
  },
  waveCircle: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 82, 82, 0.2)',
    zIndex: 1,
  },

  infoText: {
    marginTop: 20,
    color: '#666',
    fontSize: 14,
  },
});

export default AudioRecorder;
