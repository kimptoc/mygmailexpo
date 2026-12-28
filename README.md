[![Tests](https://github.com/kimptoc/mygmailexpo/actions/workflows/test.yml/badge.svg)](https://github.com/kimptoc/mygmailexpo/actions/workflows/test.yml)

# MailRefiler

The app used to be called MyGmail. The repository, the website address and the app ids still say `mygmailexpo`, because updates and sign-in depend on them.

Its a simple gmail client that lists my emails in my inbox
Support google authentication and then show emails in the inbox.
You can change folder (labels).  You can move one or more emails to different labels, or add and remove labels without moving them.  You can also star emails and mark them as unread.
It remembers most recently viewed and moved labels, putting them at the top of the list.


This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

To start the app, in your terminal run:

```bash
npm run start
```

In the output, you'll find options to open the app in:

- [a development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [an Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [an iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Workflows

This project is configured to use [EAS Workflows](https://docs.expo.dev/eas/workflows/get-started/) to automate some development and release processes. These commands are set up in [`package.json`](./package.json) and can be run using NPM scripts in your terminal.

### Previews

Run `npm run draft` to [publish a preview update](https://docs.expo.dev/eas/workflows/examples/publish-preview-update/) of your project, which can be viewed in Expo Go or in a development build, along with a preview of the website. It uses the Expo plan's limited workflow minutes, so it only runs when you start it; pushing a branch doesn't.

### Development Builds

Run `npm run development-builds` to [create a development build](https://docs.expo.dev/eas/workflows/examples/create-development-builds/). Note - you'll need to follow the [Prerequisites](https://docs.expo.dev/eas/workflows/examples/create-development-builds/#prerequisites) to ensure you have the correct emulator setup on your machine.

App builds only start by hand, because the Expo plan has a limited number of them. Merging to `main` doesn't build either app.

### Android Builds

Android is installed directly rather than published on Google Play, as an APK built with the `preview` profile. Start a build in any of these ways, then open the finished build on an Android device to install it:

- Choose "Run workflow" on [the GitHub page for `build-android.yml`](https://github.com/kimptoc/mygmailexpo/actions/workflows/build-android.yml). It needs the `EXPO_TOKEN` secret and uses no Expo workflow minutes.
- On the [Expo builds page](https://expo.dev/accounts/kimptoc/projects/mygmailexpo/builds), choose "Build from GitHub" with ref `main`, platform Android and profile `preview`.
- Run `npm run build:android`, which starts [`build-android.yml`](./.eas/workflows/build-android.yml).

An installed APK can also receive JavaScript changes as an update, without a new build. Merging to `main` sends one through the GitHub Actions workflow [`update-android.yml`](./.github/workflows/update-android.yml), using the same `EXPO_TOKEN` secret as the [website deploy](#web-deployment). To send it by hand, choose "Run workflow" on [its GitHub page](https://github.com/kimptoc/mygmailexpo/actions/workflows/update-android.yml), or run `npm run update:android` from an up-to-date checkout of `main`. None of these use Expo builds or workflow minutes.

Changes to native code, including native packages, still need a new build. Raise `version` in [`app.json`](./app.json) in the same pull request: updates only go to APKs with the same version, so older APKs won't receive JavaScript that expects the new native code.

### Production Deployments (iOS)

To build the iOS app and send it to TestFlight, choose "Run workflow" on [the GitHub page for `build-ios.yml`](https://github.com/kimptoc/mygmailexpo/actions/workflows/build-ios.yml). GitHub only starts the build, using the `EXPO_TOKEN` secret, so a green run means that the build has started. Expo then builds the app and submits it; follow that on the [Expo builds page](https://expo.dev/accounts/kimptoc/projects/mygmailexpo/builds). Every run uses one iOS build. If the build succeeds but its submission fails, run `npx eas-cli@latest submit --platform ios --latest` instead of building again.

Alternatively, `npm run deploy` starts [`deploy-to-production.yml`](./.eas/workflows/deploy-to-production.yml) on Expo, which needs Expo workflow minutes. When the native code hasn't changed since an earlier build, it publishes an update instead and uses no build. Use one or the other, not both. Tags and GitHub releases don't start a build.

"Build from GitHub" on Expo also builds iOS with the `production` profile, but doesn't submit it. Note - you'll need to follow the [Prerequisites](https://docs.expo.dev/eas/workflows/examples/deploy-to-production/#prerequisites) to ensure you're set up to submit to the Apple store.

## Hosting

Expo offers hosting for websites and API functions via EAS Hosting. See the [Getting Started](https://docs.expo.dev/eas/hosting/get-started/) guide to learn more.

### Web Deployment

The web build (including the `/auth/token` API route) is deployed to EAS Hosting at https://mygmailexpo.expo.app/. Merging to `main` deploys it automatically through the GitHub Actions workflow [`deploy-website.yml`](./.github/workflows/deploy-website.yml), which uses no Expo workflow minutes. It signs in to Expo with an [access token](https://expo.dev/settings/access-tokens) saved as the GitHub repository secret `EXPO_TOKEN`.

To redeploy `main` without a merge, open [the workflow on GitHub](https://github.com/kimptoc/mygmailexpo/actions/workflows/deploy-website.yml) and choose "Run workflow".

To export and deploy from your own machine instead, run `npm run deploy:web -- --prod`; without `--prod` it only creates a preview URL and the live site does not change. Both routes use the EAS `production` environment. The Google OAuth client secret is kept server-side in the `/auth/token` route and is supplied as the EAS environment variable `GOOGLE_CLIENT_SECRET` (create it with `npx eas-cli@latest env:set --name GOOGLE_CLIENT_SECRET --value <secret> --environment production --visibility sensitive` — EAS Hosting does not deploy variables with `secret` visibility). It must never be added to `app.json` or bundled into client code.


## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
