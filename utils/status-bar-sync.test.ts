import { setStatusBarStyle } from 'expo-status-bar';
import { AppState, Platform } from 'react-native';

import { startStatusBarSync } from './status-bar-sync';

jest.mock('expo-status-bar', () => ({ setStatusBarStyle: jest.fn() }));
jest.mock('react-native', () => ({
  AppState: { addEventListener: jest.fn() },
  Platform: { OS: 'ios' },
}));

const addEventListener = AppState.addEventListener as jest.Mock;
const remove = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  addEventListener.mockReturnValue({ remove });
  Platform.OS = 'ios';
});

describe('startStatusBarSync', () => {
  it('sends the style again only when the app becomes active', () => {
    startStatusBarSync();
    const onChange = addEventListener.mock.calls[0][1];

    onChange('inactive');
    onChange('background');
    expect(setStatusBarStyle).not.toHaveBeenCalled();

    onChange('active');
    expect(setStatusBarStyle).toHaveBeenCalledTimes(1);
    expect(setStatusBarStyle).toHaveBeenCalledWith('auto');
  });

  it('stops listening when stopped', () => {
    startStatusBarSync()();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('does nothing outside iOS', () => {
    Platform.OS = 'android';
    startStatusBarSync()();
    expect(addEventListener).not.toHaveBeenCalled();
  });
});
