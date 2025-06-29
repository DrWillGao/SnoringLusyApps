// Define Recording interface locally to avoid circular imports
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

import { SnoringDetectionService } from './snoringDetectionService';
import * as FileSystem from 'expo-file-system';

/**
 * Service for analyzing audio recordings
 */
export class AudioAnalysisService {
  private snoringDetectionService: SnoringDetectionService;

  constructor() {
    this.snoringDetectionService = new SnoringDetectionService();
  }

  /**
   * Analyze a recording for snoring
   * @param recording The recording to analyze
   * @returns Updated recording with snoring analysis data
   */
  async analyzeSnoringInRecording(recording: Recording): Promise<Recording> {
    try {
      console.log(`Starting snoring analysis for recording ${recording.id}...`);
      
      // Check if the recording URI is valid
      if (!recording.uri) {
        console.error('Cannot analyze recording: missing URI');
        return recording;
      }
      
      // Check if file exists
      const fileInfo = await FileSystem.getInfoAsync(recording.uri);
      if (!fileInfo.exists) {
        console.error(`Recording file does not exist: ${recording.uri}`);
        return recording;
      }
      
      // Run snoring detection on the recording
      const snoringResults = await this.snoringDetectionService.analyzeAudio(recording.uri);
      
      // Calculate snoring time in minutes from percentage and duration
      const snoringTimeMinutes = (snoringResults.snoringPercentage / 100) * (recording.duration / 60);
      
      // Create a copy of the recording with the analysis results
      const updatedRecording: Recording = {
        ...recording,
        snoringTime: Number(snoringTimeMinutes.toFixed(1)),
        snoringPercentage: Number(snoringResults.snoringPercentage.toFixed(1)),
        snoringMild: Number(snoringResults.snoringMild.toFixed(1)),
        snoringModerate: Number(snoringResults.snoringModerate.toFixed(1)),
        snoringSevere: Number(snoringResults.snoringSevere.toFixed(1))
      };
      
      console.log(`Snoring analysis complete for recording ${recording.id}:`);
      console.log(`- Snoring time: ${updatedRecording.snoringTime} minutes`);
      console.log(`- Percentage: ${updatedRecording.snoringPercentage}%`);
      console.log(`- Breakdown: Mild ${updatedRecording.snoringMild}%, Moderate ${updatedRecording.snoringModerate}%, Severe ${updatedRecording.snoringSevere}%`);
      
      return updatedRecording;
    } catch (error) {
      console.error('Error analyzing recording for snoring:', error);
      // Create error log
      this.logError(`Snoring analysis failed for recording ${recording.id}: ${error}`);
      // Return original recording if analysis fails
      return recording;
    }
  }
  
  /**
   * Analyze a batch of recordings for snoring
   * @param recordings The recordings to analyze
   * @returns Updated recordings with snoring analysis data
   */
  async analyzeBatchForSnoring(recordings: Recording[]): Promise<Recording[]> {
    const updatedRecordings: Recording[] = [];
    
    try {
      console.log(`Starting batch snoring analysis for ${recordings.length} recordings...`);
      
      for (const recording of recordings) {
        const updatedRecording = await this.analyzeSnoringInRecording(recording);
        updatedRecordings.push(updatedRecording);
      }
      
      console.log(`Batch snoring analysis complete for ${recordings.length} recordings`);
      return updatedRecordings;
    } catch (error) {
      console.error('Error in batch snoring analysis:', error);
      this.logError(`Batch analysis failed: ${error}`);
      // Return original recordings if batch analysis fails
      return recordings;
    }
  }
  
  /**
   * Log an error to console and filesystem for debugging
   * @param message Error message to log
   */
  private async logError(message: string) {
    const timestamp = new Date().toISOString();
    const logEntry = `${timestamp} - ${message}\n`;
    console.error(`[AudioAnalysisService] ${logEntry}`);
    
    try {
      // Create logs directory if it doesn't exist
      const logDir = `${FileSystem.documentDirectory}logs/`;
      const logDirInfo = await FileSystem.getInfoAsync(logDir);
      
      if (!logDirInfo.exists) {
        await FileSystem.makeDirectoryAsync(logDir);
      }
      
      // Write to log file
      const logFile = `${logDir}audio_analysis_errors.log`;
      
      // Check if file exists first
      const fileExists = await FileSystem.getInfoAsync(logFile);
      if (fileExists.exists) {
        // Read existing content and append the new log
        const existingContent = await FileSystem.readAsStringAsync(logFile);
        await FileSystem.writeAsStringAsync(logFile, existingContent + logEntry);
      } else {
        // Create new file with the log entry
        await FileSystem.writeAsStringAsync(logFile, logEntry);
      }
    } catch (logError) {
      console.error('Failed to write to error log:', logError);
    }
  }
}

// Export a singleton instance
export const audioAnalysisService = new AudioAnalysisService();
