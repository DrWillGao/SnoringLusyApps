import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
// Define the Recording interface to match the app's structure
export interface Recording {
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
// Simple hash function implementation
function generateHash(str: string): number {
  let hash = 0;
  if (str.length === 0) return hash;
  
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  
  return Math.abs(hash);
}

/**
 * Service to analyze long recordings and extract short highlights of snoring episodes
 */
export class SnoringHighlightsService {
  private logFilePath = FileSystem.documentDirectory + 'logs/snoring_highlights.log';
  
  constructor() {
    this.ensureLogDirectory();
  }
  
  private async ensureLogDirectory() {
    const logDir = FileSystem.documentDirectory + 'logs/';
    const dirInfo = await FileSystem.getInfoAsync(logDir);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(logDir, { intermediates: true });
    }
  }
  
  private async logError(message: string, error: any) {
    const timestamp = new Date().toISOString();
    const errorMessage = `[${timestamp}] ${message}: ${error?.message || JSON.stringify(error)}`;
    console.error(errorMessage);
    
    try {
      await this.ensureLogDirectory();
      // Read existing content and append to it
      let existingContent = '';
      try {
        existingContent = await FileSystem.readAsStringAsync(this.logFilePath);
      } catch (e) {
        // File might not exist yet, which is fine
      }
      await FileSystem.writeAsStringAsync(this.logFilePath, existingContent + errorMessage + '\n');
    } catch (err) {
      console.error('Failed to write to error log:', err);
    }
  }
  
  /**
   * Extracts 10-second highlights from a long recording based on snoring detection
   * @param longRecordingUri URI of the long recording file
   * @param recordingId Unique ID for the recording session
   * @returns Array of Recording objects representing snoring highlights
   */
  async extractSnoringHighlights(longRecordingUri: string, recordingId: string): Promise<Recording[]> {
    try {
      console.log(`Extracting snoring highlights from recording: ${recordingId}`);
      
      // In a real implementation, we would:
      // 1. Load the long recording and analyze it for snoring segments
      // 2. Extract the top 10 segments with the most severe snoring
      // 3. Create 10-second clips from those segments
      
      // For demo purposes, we'll generate synthetic highlights based on the recording ID
      const highlights: Recording[] = [];
      
      // Number of highlights to extract (up to 10)
      const hash = generateHash(recordingId);
      const numHighlights = 5 + (hash % 6); // 5-10 highlights
      
      // Base date from recording ID (assume it starts with a timestamp)
      const baseTimestamp = parseInt(recordingId.split('-')[0]) || Date.now();
      const baseDate = new Date(baseTimestamp);
      const recordingDate = baseDate.toISOString().split('T')[0]; // YYYY-MM-DD
      
      console.log(`Generating ${numHighlights} synthetic highlights for demo`);
      
      for (let i = 0; i < numHighlights; i++) {
        // Calculate a time offset for this highlight (spread throughout the night)
        const hourOffset = Math.floor((i / numHighlights) * 8); // Spread across 8 hours
        const minuteOffset = Math.floor(Math.random() * 60);
        
        // Create a start time for this highlight
        const startTime = new Date(baseDate);
        startTime.setHours(baseDate.getHours() + hourOffset);
        startTime.setMinutes(baseDate.getMinutes() + minuteOffset);
        
        // Create an end time (10 seconds later)
        const endTime = new Date(startTime);
        endTime.setSeconds(endTime.getSeconds() + 10);
        
        // Generate snoring severity (higher later in the night)
        const progressFactor = i / numHighlights; // 0 to 1 as night progresses
        const randomFactor = 0.5 + (hash % 100) / 100; // Random factor based on hash
        
        // Calculate snoring metrics with higher likelihood of severe snoring later in the night
        const snoringPercentage = 0.1 + progressFactor * 0.5 * randomFactor;
        const snoringMild = Math.random() * (1 - progressFactor) * 10; // More mild early in night
        const snoringModerate = Math.random() * progressFactor * 10; // Increases during night
        const snoringSevere = Math.max(0, 10 - snoringMild - snoringModerate); // Remainder
        
        // Determine severity label
        let severityLabel = "Quiet";
        if (snoringPercentage > 0.4) {
          severityLabel = "Severe Snoring";
        } else if (snoringPercentage > 0.25) {
          severityLabel = "Moderate Snoring";
        } else if (snoringPercentage > 0.1) {
          severityLabel = "Mild Snoring";
        }
        
        // Create a unique ID for this highlight
        const highlightId = `${recordingId}-highlight-${i}`;
        
        // In a real implementation, we'd extract this segment from the long recording
        // For now, we'll just reference the same URI (in production, each would have its own file)
        highlights.push({
          id: highlightId,
          uri: longRecordingUri, // In production: would be a unique URI for each highlight clip
          duration: 10, // 10-second highlight
          date: recordingDate,
          title: `${severityLabel} - ${startTime.toLocaleTimeString()}`,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          timeInBed: (hourOffset * 60) + minuteOffset, // Minutes since start of recording
          snoringTime: 10, // The whole highlight is snoring
          snoringPercentage: snoringPercentage,
          snoringMild: snoringMild,
          snoringModerate: snoringModerate,
          snoringSevere: snoringSevere
        });
      }
      
      // Sort highlights by severity (most severe first)
      return highlights.sort((a, b) => 
        (b.snoringPercentage || 0) - (a.snoringPercentage || 0)
      );
    } catch (error) {
      await this.logError('Failed to extract snoring highlights', error);
      return [];
    }
  }
  
  /**
   * In a real implementation, this method would analyze the full recording
   * and extract actual 10-second clips of snoring episodes
   */
  private async extractAudioSegment(sourceUri: string, startMs: number, durationMs: number): Promise<string> {
    // This is a placeholder. In a real implementation this would:
    // 1. Load the source audio file
    // 2. Extract the segment from startMs to startMs+durationMs
    // 3. Save it as a new file
    // 4. Return the URI of the new file
    
    // For now, we'll just return the original URI
    return sourceUri;
  }
}
