import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { WarningCircle } from "phosphor-react-native";
import { Button } from "@/components/ui/AppPrimitives";
import { reportClientError } from "@/core/lib/sentry";
import { colors, spacing, typography } from "@/theme/tokens";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Something unexpected went wrong.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    void reportClientError(error, info.componentStack ?? "React ErrorBoundary");
  }

  reset = () => {
    this.setState({ hasError: false, message: "" });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <WarningCircle size={44} color={colors.red600} weight="duotone" />
          <Text style={typography.h2}>Something went wrong</Text>
          <Text style={styles.msg}>{this.state.message}</Text>
          <Button label="Reload Screen" onPress={this.reset} />
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  msg: {
    ...typography.body,
    color: colors.ink600,
    textAlign: "center",
  },
});
