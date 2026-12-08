import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { THEME_TOKENS } from '@mylife/shared';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
  isPassword?: boolean;
}

export function TextField({
  label,
  error,
  helperText,
  isPassword = false,
  style,
  ...rest
}: TextFieldProps) {
  const [hidden, setHidden] = useState(isPassword);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputRow, Boolean(error) && styles.inputError]}>
        <TextInput
          placeholderTextColor={THEME_TOKENS.colors.inkMuted}
          secureTextEntry={hidden}
          style={[styles.input, style]}
          {...rest}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setHidden((prev) => !prev)}
            style={styles.toggleBtn}
          >
            <Text style={styles.toggleText}>{hidden ? 'Show' : 'Hide'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME_TOKENS.colors.inkPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME_TOKENS.colors.surface,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    borderRadius: THEME_TOKENS.radii.md,
    minHeight: 48,
    paddingHorizontal: THEME_TOKENS.spacing.md,
  },
  inputError: {
    borderColor: THEME_TOKENS.colors.danger,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: THEME_TOKENS.colors.inkPrimary,
    paddingVertical: 10,
  },
  toggleBtn: {
    paddingLeft: 8,
    paddingVertical: 6,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME_TOKENS.colors.primaryText,
  },
  errorText: {
    fontSize: 12,
    color: THEME_TOKENS.colors.danger,
  },
  helperText: {
    fontSize: 12,
    color: THEME_TOKENS.colors.inkSecondary,
  },
});
