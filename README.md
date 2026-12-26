[![Tests](https://github.com/kimptoc/mygmailexpo/actions/workflows/test.yml/badge.svg)](https://github.com/kimptoc/mygmailexpo/actions/workflows/test.yml)

# Welcome to your Expo app 👋

Its a simple gmail client that lists my emails in my inbox
Support google authentication and then show emails in the inbox.
You can change folder (labels).  You can move one or emails to different labels or remove the label.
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

Run `npm run draft` to [publish a preview update](https://docs.expo.dev/eas/workflows/examples/publish-preview-update/) of your project, which can be viewed in Expo Go or in a development build.

### Development Builds

Run `npm run development-builds` to [create a development build](https://docs.expo.dev/eas/workflows/examples/create-development-builds/). Note - you'll need to follow the [Prerequisites](https://docs.expo.dev/eas/workflows/examples/create-development-builds/#prerequisites) to ensure you have the correct emulator setup on your machine.

### Android Builds

Android is installed directly rather than published on Google Play. Merging to `main` runs [`build-android.yml`](./.eas/workflows/build-android.yml), which builds an APK with the `preview` profile. Open the finished build on [expo.dev](https://expo.dev/accounts/kimptoc/projects/mygmailexpo/builds) on an Android device to install it. To start a build without merging, run `npm run build:android`.

### Production Deployments (iOS)

Merging to `main` also runs [`deploy-to-production.yml`](./.eas/workflows/deploy-to-production.yml), which builds the iOS app and submits it to the App Store, or publishes an update when the native code hasn't changed. Run `npm run deploy` to start it by hand. Note - you'll need to follow the [Prerequisites](https://docs.expo.dev/eas/workflows/examples/deploy-to-production/#prerequisites) to ensure you're set up to submit to the Apple store.

## Hosting

Expo offers hosting for websites and API functions via EAS Hosting. See the [Getting Started](https://docs.expo.dev/eas/hosting/get-started/) guide to learn more.

### Web Deployment

The web build (including the `/auth/token` API route) is deployed to EAS Hosting at https://mygmailexpo.expo.app/. Merging to `main` deploys it automatically through [`deploy-website.yml`](./.eas/workflows/deploy-website.yml). To redeploy `main` without a merge:

```bash
npx eas-cli@latest workflow:run deploy-website.yml --ref main
```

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
