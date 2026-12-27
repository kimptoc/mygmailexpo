import { Observe } from 'expo-observe';
import { GmailApiError } from '@/services/gmailApiAuth';
import { reportFailure } from './report-failure';

jest.mock('expo-observe', () => ({ Observe: { reportError: jest.fn() } }), { virtual: true });

const reportError = Observe.reportError as jest.Mock;

function reported(error: unknown): Error {
  reportError.mockClear();
  reportFailure('Send email', error);
  expect(reportError).toHaveBeenCalledTimes(1);
  expect(reportError.mock.calls[0]).toHaveLength(1);
  return reportError.mock.calls[0][0];
}

describe('reportFailure', () => {
  it('sends the action and HTTP status, not the original message', () => {
    const report = reported(new GmailApiError(400, 'Invalid To header: friend@example.com'));
    expect(report.message).toBe('Send email failed (400)');
    expect(report.stack).not.toContain('friend@example.com');
  });

  it('sends the Google sign-in code', () => {
    expect(reported({ code: 'SIGN_IN_FAILED', message: 'x' }).message).toBe('Send email failed (SIGN_IN_FAILED)');
  });

  it('sends only the action when there is no usable status', () => {
    for (const error of [new Error('friend@example.com'), 'friend@example.com', null, { code: 'friend@example.com' }]) {
      expect(reported(error).message).toBe('Send email failed');
    }
  });
});
