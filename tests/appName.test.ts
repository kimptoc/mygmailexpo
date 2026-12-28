import appConfig from '@/app.json';
import { APP_NAME } from '@/constants/app';

describe('app name', () => {
  it('is the same inside the app and under its icon', () => {
    expect(appConfig.expo.name).toBe(APP_NAME);
  });
});
