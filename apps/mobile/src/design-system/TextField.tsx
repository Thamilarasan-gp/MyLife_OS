import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEME_TOKENS } from '@mylife/shared';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
  isPassword?: boolean;
  leftIcon?: keyof typeof Ionicons.glyphMap;
}

export function TextField({
  label,
  error,
  helperText,
  isPassword = false,
  leftIcon,
  style,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const [hidden, setHidden] = useState(isPassword);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          focused && styles.inputFocused,
          Boolean(error) && styles.inputError,
        ]}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color={focused ? THEME_TOKENS.colors.primary : THEME_TOKENS.colors.inkMuted}
            style={styles.leftIcon}
          />
        ) : null}
        <TextInput
          placeholderTextColor={THEME_TOKENS.colors.inkMuted}
          secureTextEntry={hidden}
          style={[styles.input, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((prev) => !prev)}
            style={styles.toggleBtn}
          >
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={19}
              color={THEME_TOKENS.colors.inkMuted}
            />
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
    fontSize: 13,
    fontWeight: '600',
    color: THEME_TOKENS.colors.inkPrimary,
    letterSpacing: 0.1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME_TOKENS.colors.canvas,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    borderRadius: 13,
    minHeight: 50,
    paddingHorizontal: 13,
  },
  inputFocused: {
    backgroundColor: THEME_TOKENS.colors.surface,
    borderColor: THEME_TOKENS.colors.primary,
    borderWidth: 1.5,
  },
  inputError: {
    borderColor: THEME_TOKENS.colors.danger,
  },
  leftIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: THEME_TOKENS.colors.inkPrimary,
    paddingVertical: 11,
  },
  toggleBtn: {
    paddingLeft: 8,
    paddingVertical: 6,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
    color: THEME_TOKENS.colors.danger,
  },
  helperText: {
    fontSize: 12,
    color: THEME_TOKENS.colors.inkMuted,
  },
});
