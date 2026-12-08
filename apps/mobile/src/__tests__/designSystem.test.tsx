import React from 'react';
import { Text } from 'react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { Badge, Button, Card, ProgressRing, ScreenState } from '../design-system';

describe('Design System primitives (F0.7)', () => {
  it('renders Card, Badge, ProgressRing, and Button press interaction', () => {
    const onPress = jest.fn();
    const { getByText, getByRole } = render(
      <Card>
        <Badge label="Phase 0" tone="primary" />
        <ProgressRing progress={0.75} />
        <Button title="Continue" onPress={onPress} />
      </Card>,
    );

    expect(getByText('Phase 0')).toBeTruthy();
    expect(getByText('75%')).toBeTruthy();
    fireEvent.press(getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders ScreenState loading, error, empty, and content states', () => {
    const onRetry = jest.fn();
    const { getByTestId, getByText, rerender } = render(
      <ScreenState loading>
        <Text>Loaded</Text>
      </ScreenState>,
    );
    expect(getByTestId('screen-loading')).toBeTruthy();

    rerender(
      <ScreenState error="Network timeout" onRetry={onRetry}>
        <Text>Loaded</Text>
      </ScreenState>,
    );
    expect(getByTestId('screen-error')).toBeTruthy();
    fireEvent.press(getByText('Try Again'));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <ScreenState isEmpty emptyTitle="No items">
        <Text>Loaded</Text>
      </ScreenState>,
    );
    expect(getByTestId('screen-empty')).toBeTruthy();

    rerender(
      <ScreenState>
        <Text>Loaded Content</Text>
      </ScreenState>,
    );
    expect(getByText('Loaded Content')).toBeTruthy();
  });
});
