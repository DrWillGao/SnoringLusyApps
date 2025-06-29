import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, Text } from 'react-native';
import { Audio, AVPlaybackStatus } from 'expo-av';

// Helper function to safely format a date string to 12-hour time
const formatTimeToLocal = (timeString: string | undefined) => {
  if (!timeString) return 'Time unavailable';
  
  try {
    const date = new Date(timeString);
    // Check if date is valid
    if (isNaN(date.getTime())) {
      console.log('Invalid date from timeString:', timeString);
      return 'Time unavailable';
    }
    
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  } catch (error) {
    console.error('Error formatting time:', error);
    return 'Time unavailable';
  }
};

interface WaveformVisualizerProps {
  audioUri: string;  // URI of the audio file to visualize
  isPlaying: boolean; // Whether audio is currently playing
  compact?: boolean;  // Whether to show compact version
  startTime?: string; // Add startTime prop to override default time display
}

const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({ 
  audioUri, 
  isPlaying,
  compact = true,
  startTime
}) => {
  // State variables for managing audio playback
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);

  // Load the audio file
  useEffect(() => {
    async function loadAudio() {
      try {
        console.log('Loading audio for playback:', audioUri);
        
        // Load the audio file
        const { sound: audioSound } = await Audio.Sound.createAsync(
          { uri: audioUri },
          { shouldPlay: false },
          onPlaybackStatusUpdate
        );
        
        setSound(audioSound);
        
        // Get audio duration
        const status = await audioSound.getStatusAsync();
        if (status.isLoaded && status.durationMillis) {
          const durationMs = status.durationMillis;
          setDuration(durationMs);
          console.log('Audio duration:', durationMs / 1000, 'seconds');
        } else {
          console.error('Could not determine audio duration');
        }
      } catch (error) {
        console.error('Error loading audio:', error);
      }
    }
    
    if (audioUri) {
      loadAudio();
    }
    
    // Cleanup
    return () => {
      if (sound) {
        sound.unloadAsync().catch(error => 
          console.error('Error unloading audio:', error)
        );
      }
    };
  }, [audioUri]);

  // Update position during playback
  const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (status.isLoaded && 'positionMillis' in status && 'durationMillis' in status) {
      // Check if durationMillis is valid to avoid division by zero
      const durationMillis = status.durationMillis || 0;
      if (durationMillis > 0) {
        // Set position value between 0 and 1
        const newPosition = status.positionMillis / durationMillis;
        setPosition(newPosition);
        
        // If playback just finished
        if (status.didJustFinish) {
          progressAnimation.setValue(0);
        }
      }
    }
  };


  
  // Animate the progress bar when isPlaying changes
  useEffect(() => {
    if (isPlaying && sound) {
      sound.getStatusAsync().then(status => {
        if (status.isLoaded && status.durationMillis) {
          const currentPosition = status.positionMillis / status.durationMillis;
          const remainingTime = (1 - currentPosition) * status.durationMillis;
          
          progressAnimation.setValue(currentPosition);
          
          animationRef.current = Animated.timing(progressAnimation, {
            toValue: 1,
            duration: remainingTime,
            useNativeDriver: false,
            easing: Easing.linear
          });
          
          animationRef.current.start();
        }
      }).catch(error => console.error('Error animating progress bar:', error));
    } else {
      if (animationRef.current) {
        animationRef.current.stop();
      }
    }
  }, [isPlaying, sound, progressAnimation]);
  
  // Container height based on compact mode
  const containerHeight = compact ? 24 : 40;
  
  // Render the simple audio progress bar with time display
  return (
    <View style={[styles.container, { height: containerHeight + (compact ? 20 : 30) }]}>
      {/* Time display - added to fix 1:00 AM issue */}
      {!compact && (
        <Text style={styles.timeDisplay}>
          Recording from: {formatTimeToLocal(startTime)}
        </Text>
      )}
      
      <View style={styles.progressBarContainer}>
        {/* Background track */}
        <View style={styles.progressBarBackground} />
        
        {/* Animated progress */}
        <Animated.View 
          style={[
            styles.progressBarFill,
            {
              width: progressAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: ['0%', '100%']
              })
            }
          ]}
        />
        
        {/* Playhead dot */}
        <Animated.View 
          style={[
            styles.playheadDot,
            {
              left: progressAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: ['0%', '100%']
              })
            }
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: 'transparent',
    position: 'relative',
    justifyContent: 'center',
    paddingHorizontal: 0,
    overflow: 'hidden'
  },
  timeDisplay: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 6,
    textAlign: 'center',
    fontWeight: '500'
  },
  progressBarContainer: {
    width: '100%',
    height: 6,
    backgroundColor: 'transparent',
    borderRadius: 3,
    overflow: 'hidden',
    position: 'relative'
  },
  progressBarBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    backgroundColor: '#9ca3af',
    opacity: 0.5,
    borderRadius: 3
  },
  progressBarFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    backgroundColor: '#3b82f6',
    borderRadius: 3
  },
  playheadDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#3b82f6',
    position: 'absolute',
    top: -3, // Center vertically on the progress bar
    marginLeft: -6, // Center horizontally
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3, // For Android shadow
    borderWidth: 2,
    borderColor: 'white'
  }
});



export default WaveformVisualizer;
