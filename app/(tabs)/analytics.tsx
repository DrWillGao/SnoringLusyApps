import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Clock, Moon, TrendingUp, Calendar } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');

interface Recording {
  id: string;
  uri: string;
  duration: number;
  date: string;
  title: string;
}

interface AnalyticsData {
  totalRecordings: number;
  totalSleepTime: number;
  averageSleepDuration: number;
  longestSession: number;
  recentTrend: 'up' | 'down' | 'stable';
  weeklyData: number[];
}

export default function AnalyticsScreen() {
  const [analytics, setAnalytics] = useState<AnalyticsData>({
    totalRecordings: 0,
    totalSleepTime: 0,
    averageSleepDuration: 0,
    longestSession: 0,
    recentTrend: 'stable',
    weeklyData: [0, 0, 0, 0, 0, 0, 0],
  });

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadAnalytics = async () => {
    try {
      const savedRecordings = await AsyncStorage.getItem('recordings');
      if (savedRecordings) {
        const recordings: Recording[] = JSON.parse(savedRecordings);
        calculateAnalytics(recordings);
      }
    } catch (error) {
      console.error('Failed to load analytics', error);
    }
  };

  const calculateAnalytics = (recordings: Recording[]) => {
    if (recordings.length === 0) {
      return;
    }

    const totalSleepTime = recordings.reduce((sum, r) => sum + r.duration, 0);
    const averageSleepDuration = totalSleepTime / recordings.length;
    const longestSession = Math.max(...recordings.map(r => r.duration));

    // Calculate weekly data (last 7 days)
    const weeklyData = Array(7).fill(0);
    const now = new Date();
    
    recordings.forEach(recording => {
      const recordingDate = new Date(recording.date);
      const diffTime = now.getTime() - recordingDate.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays < 7) {
        weeklyData[6 - diffDays] += recording.duration;
      }
    });

    // Calculate trend
    const recentRecordings = recordings.slice(0, 3);
    const olderRecordings = recordings.slice(3, 6);
    
    let recentTrend: 'up' | 'down' | 'stable' = 'stable';
    if (recentRecordings.length > 0 && olderRecordings.length > 0) {
      const recentAvg = recentRecordings.reduce((sum, r) => sum + r.duration, 0) / recentRecordings.length;
      const olderAvg = olderRecordings.reduce((sum, r) => sum + r.duration, 0) / olderRecordings.length;
      
      if (recentAvg > olderAvg * 1.1) {
        recentTrend = 'up';
      } else if (recentAvg < olderAvg * 0.9) {
        recentTrend = 'down';
      }
    }

    setAnalytics({
      totalRecordings: recordings.length,
      totalSleepTime,
      averageSleepDuration,
      longestSession,
      recentTrend,
      weeklyData,
    });
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  const getDayLabel = (index: number) => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const today = new Date().getDay();
    return days[(today - 6 + index + 7) % 7];
  };

  const maxWeeklyValue = Math.max(...analytics.weeklyData, 1);

  return (
    <LinearGradient
      colors={['#0f172a', '#1e293b', '#334155']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Text style={styles.title}>Sleep Analytics</Text>
          <Text style={styles.subtitle}>Track your sleep patterns</Text>
        </View>

        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          {/* Stats Cards */}
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <View style={styles.statIcon}>
                <Calendar size={24} color="#3b82f6" />
              </View>
              <Text style={styles.statValue}>{analytics.totalRecordings}</Text>
              <Text style={styles.statLabel}>Total Sessions</Text>
            </View>

            <View style={styles.statCard}>
              <View style={styles.statIcon}>
                <Clock size={24} color="#10b981" />
              </View>
              <Text style={styles.statValue}>{formatTime(analytics.totalSleepTime)}</Text>
              <Text style={styles.statLabel}>Total Sleep</Text>
            </View>

            <View style={styles.statCard}>
              <View style={styles.statIcon}>
                <Moon size={24} color="#8b5cf6" />
              </View>
              <Text style={styles.statValue}>{formatTime(analytics.averageSleepDuration)}</Text>
              <Text style={styles.statLabel}>Average Session</Text>
            </View>

            <View style={styles.statCard}>
              <View style={styles.statIcon}>
                <TrendingUp size={24} color="#f59e0b" />
              </View>
              <Text style={styles.statValue}>{formatTime(analytics.longestSession)}</Text>
              <Text style={styles.statLabel}>Longest Session</Text>
            </View>
          </View>

          {/* Weekly Chart */}
          <View style={styles.chartContainer}>
            <Text style={styles.chartTitle}>This Week's Sleep</Text>
            <View style={styles.chart}>
              {analytics.weeklyData.map((value, index) => (
                <View key={index} style={styles.chartColumn}>
                  <View style={styles.barContainer}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: `${(value / maxWeeklyValue) * 100}%`,
                          backgroundColor: value > 0 ? '#3b82f6' : '#334155',
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.dayLabel}>{getDayLabel(index)}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Insights */}
          <View style={styles.insightsContainer}>
            <Text style={styles.insightsTitle}>Insights</Text>
            
            <View style={styles.insightCard}>
              <View style={styles.insightHeader}>
                <Text style={styles.insightTitle}>Sleep Trend</Text>
                <View
                  style={[
                    styles.trendIndicator,
                    { backgroundColor: analytics.recentTrend === 'up' ? '#10b981' : analytics.recentTrend === 'down' ? '#ef4444' : '#64748b' }
                  ]}
                />
              </View>
              <Text style={styles.insightText}>
                {analytics.recentTrend === 'up' && 'Your recent sleep sessions are getting longer! Keep up the good work.'}
                {analytics.recentTrend === 'down' && 'Your sleep duration has decreased recently. Consider adjusting your bedtime routine.'}
                {analytics.recentTrend === 'stable' && 'Your sleep patterns are consistent. Great job maintaining a regular schedule!'}
              </Text>
            </View>

            <View style={styles.insightCard}>
              <Text style={styles.insightTitle}>Sleep Quality Tips</Text>
              <Text style={styles.insightText}>
                • Maintain a consistent sleep schedule{'\n'}
                • Keep your bedroom cool and dark{'\n'}
                • Avoid screens 1 hour before bed{'\n'}
                • Regular exercise improves sleep quality
              </Text>
            </View>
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
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 30,
  },
  statCard: {
    width: (width - 50) / 2,
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  statIcon: {
    marginBottom: 12,
  },
  statValue: {
    fontSize: 24,
    fontFamily: 'Inter-Bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
    textAlign: 'center',
  },
  chartContainer: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 30,
    borderWidth: 1,
    borderColor: '#334155',
  },
  chartTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#ffffff',
    marginBottom: 20,
  },
  chart: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 120,
  },
  chartColumn: {
    flex: 1,
    alignItems: 'center',
  },
  barContainer: {
    height: 100,
    width: 20,
    justifyContent: 'flex-end',
    marginBottom: 8,
  },
  bar: {
    width: '100%',
    borderRadius: 2,
    minHeight: 2,
  },
  dayLabel: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#64748b',
  },
  insightsContainer: {
    marginTop: 10,
  },
  insightsTitle: {
    fontSize: 24,
    fontFamily: 'Inter-Bold',
    color: '#ffffff',
    marginBottom: 20,
  },
  insightCard: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  insightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  insightTitle: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#ffffff',
  },
  trendIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  insightText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#94a3b8',
    lineHeight: 20,
  },
});