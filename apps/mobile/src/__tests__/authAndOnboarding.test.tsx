import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useLocalSearchParams: () => ({ email: 'test@example.com', purpose: 'VERIFY_EMAIL' }),
}));

jest.mock('../services/apiClient', () => {
  const actual = jest.requireActual('../services/apiClient') as Record<string, unknown>;
  return {
    ...actual,
    apiRequest: jest.fn(),
  };
});

import WelcomeScreen from '../../app/(auth)/welcome';
import SignUpScreen from '../../app/(auth)/sign-up';
import OnboardingPrivacyScreen from '../../app/(onboarding)/privacy';
import { apiRequest } from '../services/apiClient';
import { useSessionStore } from '../stores/sessionStore';

describe('Mobile Auth & Onboarding screens (F0.8)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('navigates from Welcome screen to Sign Up and Sign In', () => {
    const { getByTestId, getByText } = render(<WelcomeScreen />);
    expect(getByText('Your Life. One System.')).toBeTruthy();

    fireEvent.press(getByTestId('welcome-get-started'));
    expect(mockPush).toHaveBeenCalledWith('/(auth)/sign-up');

    fireEvent.press(getByTestId('welcome-sign-in'));
    expect(mockPush).toHaveBeenCalledWith('/(auth)/sign-in');
  });

  it('validates weak signup passwords client-side and submits valid signups', async () => {
    const mockedApi = apiRequest as jest.MockedFunction<typeof apiRequest>;
    mockedApi.mockResolvedValueOnce({
      accessToken: 'acc-1',
      refreshToken: 'ref-1',
      expiresInSeconds: 900,
      user: {
        id: '507f1f77bcf86cd799439011',
        email: 'arjun@example.com',
        fullName: 'Arjun Kumar',
        ianaTimezone: 'Asia/Kolkata',
        currency: 'INR',
        emailVerified: false,
        onboardingCompleted: false,
      },
    });

    const { getByTestId } = render(<SignUpScreen />);
    fireEvent.changeText(getByTestId('signup-name'), 'Arjun Kumar');
    fireEvent.changeText(getByTestId('signup-email'), 'arjun@example.com');
    fireEvent.changeText(getByTestId('signup-password'), 'weak');
    fireEvent.press(getByTestId('signup-submit'));

    expect(getByTestId('signup-error')).toBeTruthy();
    expect(mockedApi).not.toHaveBeenCalled();

    fireEvent.changeText(getByTestId('signup-password'), 'StrongPass1');
    fireEvent.press(getByTestId('signup-submit'));

    await waitFor(() => {
      expect(mockedApi).toHaveBeenCalledWith(
        '/auth/signup',
        expect.objectContaining({ method: 'POST', auth: false }),
      );
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/(auth)/verify-otp',
        params: { email: 'arjun@example.com', purpose: 'VERIFY_EMAIL' },
      });
    });
  });

  it('enforces opt-in false defaults for Finance/Health AI and completes onboarding', async () => {
    useSessionStore.getState().setUser({
      id: '507f1f77bcf86cd799439011',
      email: 'arjun@example.com',
      fullName: 'Arjun Kumar',
      ianaTimezone: 'Asia/Kolkata',
      currency: 'INR',
      emailVerified: true,
      onboardingCompleted: false,
    });

    const mockedApi = apiRequest as jest.MockedFunction<typeof apiRequest>;
    mockedApi.mockResolvedValue({ updated: true });

    const { getByTestId } = render(<OnboardingPrivacyScreen />);
    expect(getByTestId('toggle-ai-email').props.value).toBe(true);
    expect(getByTestId('toggle-ai-finance').props.value).toBe(false);
    expect(getByTestId('toggle-ai-health').props.value).toBe(false);

    fireEvent.press(getByTestId('onboarding-finish'));

    await waitFor(() => {
      expect(mockedApi).toHaveBeenCalledWith('/onboarding/privacy', {
        method: 'PUT',
        body: {
          aiAllowEmail: true,
          aiAllowFinance: false,
          aiAllowHealth: false,
          aiTone: 'COACHING',
        },
      });
      expect(mockedApi).toHaveBeenCalledWith('/onboarding/complete', { method: 'POST' });
      expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    });
  });
});
