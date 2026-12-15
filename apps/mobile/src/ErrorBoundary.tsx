import React from 'react';
import { ScrollView, Text, View } from 'react-native';

interface State {
  readonly error: Error | null;
}

/** Shows crashes on screen (with the message) instead of silently closing the app. */
export class ErrorBoundary extends React.Component<{ readonly children: React.ReactNode }, State> {
  public state: State = { error: null };

  public static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  public render(): React.ReactNode {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, backgroundColor: '#0b1020', padding: 24, paddingTop: 64 }}>
          <Text style={{ color: '#fff', fontSize: 18, marginBottom: 12 }}>Something went wrong</Text>
          <ScrollView>
            <Text style={{ color: '#ffb4b4', fontSize: 13 }}>{String(this.state.error.stack ?? this.state.error.message)}</Text>
          </ScrollView>
        </View>
      );
    }
    return this.props.children;
  }
}
